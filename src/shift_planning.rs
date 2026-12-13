//! Shift planning endpoints: propose a rota, apply it as explicit shifts, edit shifts, see who is on call,
//! and record time off. A plan is only a proposal until it is applied. Applied shifts override the schedule's
//! rotation for their period; anywhere no shift applies, the rotation still decides who is on call.

use axum::{ extract::{ Path, Query, State }, http::{ HeaderMap, StatusCode }, Json };
use chrono::{ DateTime, Duration, TimeZone, Utc };
use serde::{ Deserialize, Serialize };
use serde_json::{ json, Value };
use std::collections::HashMap;
use uuid::Uuid;

use crate::relay_workflow::acting;
use crate::shift_planner as sp;
use crate::{ authorized, current_role, require_role, ApiError, AppState };

const READERS: [&str; 4] = ["owner", "admin", "responder", "viewer"];
const MANAGERS: [&str; 2] = ["owner", "admin"];
const WIDTH: usize = 64;
const MAX_SLOTS: usize = 500;
/// shifts x members above this is refused: the search cost grows with both.
const MAX_WORK: usize = 20_000;

fn at_minute(minute: i64) -> DateTime<Utc> {
    Utc.timestamp_opt(minute * 60, 0)
        .single()
        .unwrap_or_default()
}
fn floor_minute(time: DateTime<Utc>) -> i64 {
    time.timestamp().div_euclid(60)
}
fn ceil_minute(time: DateTime<Utc>) -> i64 {
    (time.timestamp() + 59).div_euclid(60)
}

// ---------------------------------------------------------------- who is on call

pub struct OnCall {
    pub handle: String,
    /// "shift" when an applied shift covers the time, "rotation" otherwise.
    pub source: &'static str,
    pub shift_id: Option<Uuid>,
    pub ends_at: Option<DateTime<Utc>>,
}

/// Who is on call for a schedule at `at`: an applied shift if one covers it, otherwise the rotation.
/// The escalation worker and the on-call endpoint both use this, so they always agree.
pub async fn on_call_at(
    conn: &mut sqlx::PgConnection,
    schedule_id: Uuid,
    at: DateTime<Utc>
) -> Result<Option<OnCall>, sqlx::Error> {
    let shift = sqlx
        ::query_as::<_, (Uuid, String, DateTime<Utc>)>(
            "SELECT id,handle,ends_at FROM on_call_shifts WHERE schedule_id=$1 AND starts_at<=$2 AND ends_at>$2 ORDER BY starts_at DESC,created_at DESC LIMIT 1"
        )
        .bind(schedule_id)
        .bind(at)
        .fetch_optional(&mut *conn).await?;
    if let Some((id, handle, ends_at)) = shift {
        return Ok(
            Some(OnCall { handle, source: "shift", shift_id: Some(id), ends_at: Some(ends_at) })
        );
    }
    let schedule = sqlx
        ::query_as::<_, (DateTime<Utc>, i32)>(
            "SELECT rotation_starts_at,rotation_interval_minutes FROM on_call_schedules WHERE id=$1"
        )
        .bind(schedule_id)
        .fetch_optional(&mut *conn).await?;
    let Some((starts_at, interval)) = schedule else {
        return Ok(None);
    };
    let members = sqlx
        ::query_scalar::<_, String>(
            "SELECT handle FROM on_call_schedule_members WHERE schedule_id=$1 ORDER BY position"
        )
        .bind(schedule_id)
        .fetch_all(&mut *conn).await?;
    Ok(match
        (
            sp::rotation_index(members.len(), starts_at, interval, at),
            sp::rotation_position(starts_at, interval, at),
        )
    {
        (Some(index), Some((_, ends_at))) =>
            Some(OnCall {
                handle: members[index].clone(),
                source: "rotation",
                shift_id: None,
                ends_at: Some(ends_at),
            }),
        _ => None,
    })
}

#[derive(Deserialize)]
pub(crate) struct OnCallQuery {
    at: Option<DateTime<Utc>>,
}

pub(crate) async fn on_call_now(
    State(state): State<AppState>,
    headers: HeaderMap,
    Path(id): Path<Uuid>,
    Query(query): Query<OnCallQuery>
) -> Result<Json<Value>, ApiError> {
    let tenant_id = authorized(&headers, &state.api_key)?;
    require_role(&headers, &READERS)?;
    let exists: bool = sqlx
        ::query_scalar(
            "SELECT EXISTS(SELECT 1 FROM on_call_schedules WHERE id=$1 AND tenant_id=$2)"
        )
        .bind(id)
        .bind(tenant_id)
        .fetch_one(&state.db).await?;
    if !exists {
        return Err(ApiError::NotFound);
    }
    let at = query.at.unwrap_or_else(Utc::now);
    let mut conn = state.db.acquire().await?;
    let on_call = on_call_at(&mut conn, id, at).await?;
    Ok(
        Json(match on_call {
            Some(c) =>
                json!({ "at": at, "handle": c.handle, "source": c.source, "shift_id": c.shift_id, "ends_at": c.ends_at }),
            None =>
                json!({ "at": at, "handle": null, "source": null, "shift_id": null, "ends_at": null }),
        })
    )
}

// ---------------------------------------------------------------- planning

fn default_method() -> String {
    "balanced".into()
}

#[derive(Deserialize)]
pub(crate) struct PlanRequest {
    starts_at: DateTime<Utc>,
    weeks: i32,
    shift_hours: i32,
    #[serde(default = "default_method")]
    method: String,
    #[serde(default)]
    members: Option<Vec<String>>,
    #[serde(default)]
    min_rest_hours: Option<i32>,
    #[serde(default)]
    history_days: Option<i32>,
    #[serde(default)]
    relay_minutes: Option<i32>,
}

/// Proposes a rota. Nothing is saved: the result is previewed, optionally edited, and then applied.
pub(crate) async fn plan_shifts(
    State(state): State<AppState>,
    headers: HeaderMap,
    Path(id): Path<Uuid>,
    Json(input): Json<PlanRequest>
) -> Result<Json<Value>, ApiError> {
    let tenant_id = authorized(&headers, &state.api_key)?;
    require_role(&headers, &MANAGERS)?;
    if !(1..=12).contains(&input.weeks) || !(1..=168).contains(&input.shift_hours) {
        return Err(
            ApiError::BadRequest(
                "plan between 1 and 12 weeks, with shifts of 1 to 168 hours".into()
            )
        );
    }
    if input.method != "balanced" && input.method != "rotation" {
        return Err(ApiError::BadRequest("method must be balanced or rotation".into()));
    }
    let min_rest_hours = input.min_rest_hours.unwrap_or(input.shift_hours);
    let history_days = input.history_days.unwrap_or(28);
    let relay_minutes = i64::from(input.relay_minutes.unwrap_or(30));
    if
        !(0..=168).contains(&min_rest_hours) ||
        !(0..=90).contains(&history_days) ||
        !(0..=240).contains(&relay_minutes)
    {
        return Err(
            ApiError::BadRequest(
                "min_rest_hours must be 0 to 168, history_days 0 to 90, and relay_minutes 0 to 240".into()
            )
        );
    }
    let schedule = sqlx
        ::query_as::<_, (String, DateTime<Utc>, i32)>(
            "SELECT name,rotation_starts_at,rotation_interval_minutes FROM on_call_schedules WHERE id=$1 AND tenant_id=$2"
        )
        .bind(id)
        .bind(tenant_id)
        .fetch_optional(&state.db).await?
        .ok_or(ApiError::NotFound)?;
    let all_members = sqlx
        ::query_scalar::<_, String>(
            "SELECT handle FROM on_call_schedule_members WHERE schedule_id=$1 ORDER BY position"
        )
        .bind(id)
        .fetch_all(&state.db).await?;
    let members: Vec<String> = match &input.members {
        Some(requested) => {
            if let Some(unknown) = requested.iter().find(|h| !all_members.contains(h)) {
                return Err(
                    ApiError::BadRequest(format!("{unknown} is not a member of this schedule"))
                );
            }
            all_members
                .iter()
                .filter(|h| requested.contains(h))
                .cloned()
                .collect()
        }
        None => all_members.clone(),
    };
    if members.is_empty() {
        return Err(ApiError::BadRequest("choose at least one member to plan for".into()));
    }

    let start_minute = floor_minute(input.starts_at);
    let end_minute = start_minute + i64::from(input.weeks) * 7 * 24 * 60;
    let slots = sp::make_slots(start_minute, end_minute, i64::from(input.shift_hours) * 60);
    if slots.len() > MAX_SLOTS {
        return Err(
            ApiError::BadRequest(
                format!(
                    "that makes {} shifts; the limit is {MAX_SLOTS}. Use longer shifts or a shorter period",
                    slots.len()
                )
            )
        );
    }
    if slots.len() * members.len() > MAX_WORK {
        return Err(
            ApiError::BadRequest(
                format!(
                    "{} shifts for {} people is too large to plan at once. Use longer shifts, a shorter period, or fewer people",
                    slots.len(),
                    members.len()
                )
            )
        );
    }
    let (plan_start, plan_end) = (at_minute(start_minute), at_minute(end_minute));
    let history_from = plan_start - Duration::days(i64::from(history_days));
    let index_of: HashMap<&str, usize> = members
        .iter()
        .enumerate()
        .map(|(i, h)| (h.as_str(), i))
        .collect();

    // each member's recent workload: shift minutes in the look-back window plus a weight per relay they handled
    let mut initial = vec![0i64; members.len()];
    if history_days > 0 {
        let rows = sqlx
            ::query_as::<_, (String, Option<f64>)>(
                "SELECT handle,(sum(extract(epoch FROM (least(ends_at,$3)-greatest(starts_at,$4)))/60))::float8 FROM on_call_shifts
             WHERE tenant_id=$1 AND handle=ANY($2) AND ends_at>$4 AND starts_at<$3 GROUP BY handle"
            )
            .bind(tenant_id)
            .bind(&members)
            .bind(plan_start)
            .bind(history_from)
            .fetch_all(&state.db).await?;
        for (handle, minutes) in rows {
            if let Some(&i) = index_of.get(handle.as_str()) {
                initial[i] += minutes.unwrap_or(0.0).round() as i64;
            }
        }
    }
    if relay_minutes > 0 {
        let rows = sqlx
            ::query_as::<_, (String, i64)>(
                "SELECT assignee,count(*)::bigint FROM incidents WHERE tenant_id=$1 AND assignee=ANY($2) AND source<>'demo' AND merged_into IS NULL
             AND created_at >= now() - interval '30 days' GROUP BY assignee"
            )
            .bind(tenant_id)
            .bind(&members)
            .fetch_all(&state.db).await?;
        for (handle, count) in rows {
            if let Some(&i) = index_of.get(handle.as_str()) {
                initial[i] += count * relay_minutes;
            }
        }
    }
    let mut last_end: Vec<Option<i64>> = vec![None; members.len()];
    let rows = sqlx
        ::query_as::<_, (String, Option<DateTime<Utc>>)>(
            "SELECT handle,max(ends_at) FROM on_call_shifts WHERE tenant_id=$1 AND handle=ANY($2) AND ends_at<=$3 GROUP BY handle"
        )
        .bind(tenant_id)
        .bind(&members)
        .bind(plan_start)
        .fetch_all(&state.db).await?;
    for (handle, ended) in rows {
        if let (Some(&i), Some(ended)) = (index_of.get(handle.as_str()), ended) {
            last_end[i] = Some(floor_minute(ended));
        }
    }
    let mut away: Vec<Vec<(i64, i64)>> = vec![Vec::new(); members.len()];
    let rows = sqlx
        ::query_as::<_, (String, DateTime<Utc>, DateTime<Utc>)>(
            "SELECT handle,starts_at,ends_at FROM on_call_unavailability WHERE tenant_id=$1 AND handle=ANY($2) AND ends_at>$3 AND starts_at<$4"
        )
        .bind(tenant_id)
        .bind(&members)
        .bind(plan_start)
        .bind(plan_end)
        .fetch_all(&state.db).await?;
    for (handle, from, to) in rows {
        if let Some(&i) = index_of.get(handle.as_str()) {
            away[i].push((floor_minute(from), ceil_minute(to)));
        }
    }
    let replaces: i64 = sqlx
        ::query_scalar(
            "SELECT count(*)::bigint FROM on_call_shifts WHERE schedule_id=$1 AND ends_at>$2 AND starts_at<$3"
        )
        .bind(id)
        .bind(plan_start)
        .bind(plan_end)
        .fetch_one(&state.db).await?;

    let min_rest = i64::from(min_rest_hours) * 60;
    let assignment = if input.method == "rotation" {
        let position = sp
            ::rotation_position(schedule.1, schedule.2, plan_start)
            .map(|(slot, _)| (slot as usize) % all_members.len().max(1))
            .and_then(|i| all_members.get(i));
        let offset = position
            .and_then(|handle| members.iter().position(|m| m == handle))
            .unwrap_or(0);
        sp::rotation_plan(&slots, members.len(), offset, &away)
    } else {
        // the search is CPU-bound: run it off the async worker threads so it cannot stall other requests
        let (job_slots, job_initial, job_last, job_away) = (
            slots.clone(),
            initial.clone(),
            last_end.clone(),
            away.clone(),
        );
        tokio::task
            ::spawn_blocking(move ||
                sp::balanced_plan(&job_slots, &job_initial, &job_last, &job_away, min_rest, WIDTH)
            ).await
            .map_err(|_| ApiError::Internal)?
    };
    let short_rest = sp::short_rest_flags(&slots, &assignment, &last_end, min_rest);

    let mut shifts = vec![0i64; members.len()];
    let mut planned = vec![0i64; members.len()];
    let slot_json: Vec<Value> = slots
        .iter()
        .enumerate()
        .map(|(i, slot)| {
            let mut warnings: Vec<&str> = Vec::new();
            match assignment[i] {
                Some(m) => {
                    shifts[m] += 1;
                    planned[m] += slot.end - slot.start;
                    if short_rest[i] {
                        warnings.push("shorter rest than the minimum");
                    }
                }
                None => warnings.push("nobody is available"),
            }
            let unavailable: Vec<&String> = members
                .iter()
                .enumerate()
                .filter(|(m, _)| away[*m].iter().any(|&(a, b)| a < slot.end && slot.start < b))
                .map(|(_, h)| h)
                .collect();
            json!({ "index": i, "starts_at": at_minute(slot.start), "ends_at": at_minute(slot.end), "handle": assignment[i].map(|m| &members[m]), "unavailable": unavailable, "warnings": warnings })
        })
        .collect();
    let unassigned = assignment
        .iter()
        .filter(|a| a.is_none())
        .count();
    let short_count = short_rest
        .iter()
        .filter(|f| **f)
        .count();
    let mut warnings: Vec<String> = Vec::new();
    if unassigned > 0 {
        warnings.push(
            format!(
                "{unassigned} shift(s) have nobody available. Assign someone by hand or adjust time off."
            )
        );
    }
    if short_count > 0 {
        warnings.push(
            format!(
                "{short_count} shift(s) start sooner after the member's previous shift than the {min_rest_hours} hour minimum rest. With this team and time off there was no way to avoid it."
            )
        );
    }
    let summary: Vec<Value> = members
        .iter()
        .enumerate()
        .map(|(i, handle)| {
            json!({ "handle": handle, "shifts": shifts[i], "planned_hours": planned[i] as f64 / 60.0, "initial_hours": initial[i] as f64 / 60.0, "final_hours": (initial[i] + planned[i]) as f64 / 60.0 })
        })
        .collect();
    Ok(
        Json(
            json!({
        "schedule_id": id, "schedule_name": schedule.0, "method": input.method, "starts_at": plan_start, "ends_at": plan_end,
        "shift_hours": input.shift_hours, "min_rest_hours": min_rest_hours, "replaces": replaces, "slots": slot_json, "members": summary, "warnings": warnings
    })
        )
    )
}

#[derive(Deserialize)]
pub(crate) struct ApplyShift {
    handle: String,
    starts_at: DateTime<Utc>,
    ends_at: DateTime<Utc>,
}

#[derive(Deserialize)]
pub(crate) struct ApplyRequest {
    shifts: Vec<ApplyShift>,
    replace_from: DateTime<Utc>,
    replace_to: DateTime<Utc>,
    #[serde(default)]
    allow_conflicts: bool,
}

#[derive(sqlx::FromRow)]
struct AwayRow {
    handle: String,
    starts_at: DateTime<Utc>,
    ends_at: DateTime<Utc>,
}

fn conflicts<'a>(
    shifts: impl Iterator<Item = (&'a str, DateTime<Utc>, DateTime<Utc>)>,
    away: &[AwayRow]
) -> Vec<String> {
    shifts
        .filter(|(handle, start, end)|
            away.iter().any(|a| a.handle == *handle && a.starts_at < *end && *start < a.ends_at)
        )
        .map(|(handle, start, _)|
            format!(
                "{handle} is marked away during the shift starting {}",
                start.format("%Y-%m-%d %H:%M UTC")
            )
        )
        .collect()
}

/// Saves a plan as explicit shifts, replacing any existing shifts that overlap the planned period.
pub(crate) async fn apply_plan(
    State(state): State<AppState>,
    headers: HeaderMap,
    Path(id): Path<Uuid>,
    Json(input): Json<ApplyRequest>
) -> Result<Json<Value>, ApiError> {
    let tenant_id = authorized(&headers, &state.api_key)?;
    require_role(&headers, &MANAGERS)?;
    if input.shifts.is_empty() || input.shifts.len() > MAX_SLOTS {
        return Err(ApiError::BadRequest(format!("apply between 1 and {MAX_SLOTS} shifts")));
    }
    if
        input.replace_to <= input.replace_from ||
        input.replace_to - input.replace_from > Duration::weeks(13)
    {
        return Err(
            ApiError::BadRequest(
                "the period to replace must be positive and at most 13 weeks".into()
            )
        );
    }
    let members = sqlx
        ::query_scalar::<_, String>(
            "SELECT m.handle FROM on_call_schedule_members m JOIN on_call_schedules s ON s.id=m.schedule_id WHERE s.id=$1 AND s.tenant_id=$2"
        )
        .bind(id)
        .bind(tenant_id)
        .fetch_all(&state.db).await?;
    if members.is_empty() {
        return Err(ApiError::NotFound);
    }
    let mut sorted: Vec<&ApplyShift> = input.shifts.iter().collect();
    sorted.sort_by_key(|s| s.starts_at);
    for (i, shift) in sorted.iter().enumerate() {
        if !members.contains(&shift.handle) {
            return Err(
                ApiError::BadRequest(format!("{} is not a member of this schedule", shift.handle))
            );
        }
        if shift.ends_at <= shift.starts_at || shift.ends_at - shift.starts_at > Duration::days(31) {
            return Err(
                ApiError::BadRequest(
                    "each shift must end after it starts and last at most 31 days".into()
                )
            );
        }
        if shift.starts_at < input.replace_from || shift.ends_at > input.replace_to {
            return Err(
                ApiError::BadRequest(
                    "every shift must fall inside the period being replaced".into()
                )
            );
        }
        if i > 0 && shift.starts_at < sorted[i - 1].ends_at {
            return Err(ApiError::BadRequest("shifts must not overlap each other".into()));
        }
    }
    let handles: Vec<String> = input.shifts
        .iter()
        .map(|s| s.handle.clone())
        .collect();
    let away = sqlx
        ::query_as::<_, AwayRow>(
            "SELECT handle,starts_at,ends_at FROM on_call_unavailability WHERE tenant_id=$1 AND handle=ANY($2) AND ends_at>$3 AND starts_at<$4"
        )
        .bind(tenant_id)
        .bind(&handles)
        .bind(input.replace_from)
        .bind(input.replace_to)
        .fetch_all(&state.db).await?;
    let found = conflicts(
        input.shifts.iter().map(|s| (s.handle.as_str(), s.starts_at, s.ends_at)),
        &away
    );
    if !found.is_empty() && !input.allow_conflicts {
        let shown: Vec<String> = found.iter().take(3).cloned().collect();
        return Err(
            ApiError::Conflict(
                format!("{} conflict(s) with time off: {}{}", found.len(), shown.join("; "), if
                    found.len() > 3
                {
                    "; ..."
                } else {
                    ""
                })
            )
        );
    }
    let me = acting(&state.db, &headers, tenant_id).await?;
    let mut tx = state.db.begin().await?;
    let replaced = sqlx
        ::query(
            "DELETE FROM on_call_shifts WHERE schedule_id=$1 AND tenant_id=$2 AND ends_at>$3 AND starts_at<$4"
        )
        .bind(id)
        .bind(tenant_id)
        .bind(input.replace_from)
        .bind(input.replace_to)
        .execute(&mut *tx).await?
        .rows_affected();
    for shift in &input.shifts {
        sqlx
            ::query(
                "INSERT INTO on_call_shifts(tenant_id,schedule_id,handle,starts_at,ends_at,source,created_by) VALUES($1,$2,$3,$4,$5,'plan',$6)"
            )
            .bind(tenant_id)
            .bind(id)
            .bind(&shift.handle)
            .bind(shift.starts_at)
            .bind(shift.ends_at)
            .bind(&me.label)
            .execute(&mut *tx).await?;
    }
    tx.commit().await?;
    Ok(
        Json(
            json!({ "applied": input.shifts.len(), "replaced": replaced, "conflicts": found.len() })
        )
    )
}

// ---------------------------------------------------------------- shifts

#[derive(Deserialize)]
pub(crate) struct ShiftQuery {
    from: Option<DateTime<Utc>>,
    to: Option<DateTime<Utc>>,
}

#[derive(Serialize, sqlx::FromRow)]
struct ShiftRow {
    id: Uuid,
    handle: String,
    starts_at: DateTime<Utc>,
    ends_at: DateTime<Utc>,
    source: String,
    created_by: String,
}

pub(crate) async fn list_shifts(
    State(state): State<AppState>,
    headers: HeaderMap,
    Path(id): Path<Uuid>,
    Query(query): Query<ShiftQuery>
) -> Result<Json<Value>, ApiError> {
    let tenant_id = authorized(&headers, &state.api_key)?;
    require_role(&headers, &READERS)?;
    let shifts = sqlx
        ::query_as::<_, ShiftRow>(
            "SELECT id,handle,starts_at,ends_at,source,created_by FROM on_call_shifts
         WHERE schedule_id=$1 AND tenant_id=$2 AND ends_at > COALESCE($3, now() - interval '1 day') AND starts_at < COALESCE($4, now() + interval '60 days')
         ORDER BY starts_at LIMIT 500"
        )
        .bind(id)
        .bind(tenant_id)
        .bind(query.from)
        .bind(query.to)
        .fetch_all(&state.db).await?;
    Ok(Json(json!({ "shifts": shifts })))
}

#[derive(Deserialize)]
pub(crate) struct ShiftUpdate {
    handle: String,
    #[serde(default)]
    allow_conflicts: bool,
}

/// Changes who works a shift. The shift becomes `manual` so it is clear it no longer matches the plan.
pub(crate) async fn update_shift(
    State(state): State<AppState>,
    headers: HeaderMap,
    Path((id, shift_id)): Path<(Uuid, Uuid)>,
    Json(input): Json<ShiftUpdate>
) -> Result<Json<Value>, ApiError> {
    let tenant_id = authorized(&headers, &state.api_key)?;
    require_role(&headers, &MANAGERS)?;
    let handle = input.handle.trim().to_string();
    let is_member: bool = sqlx
        ::query_scalar(
            "SELECT EXISTS(SELECT 1 FROM on_call_schedule_members m JOIN on_call_schedules s ON s.id=m.schedule_id WHERE s.id=$1 AND s.tenant_id=$2 AND m.handle=$3)"
        )
        .bind(id)
        .bind(tenant_id)
        .bind(&handle)
        .fetch_one(&state.db).await?;
    if !is_member {
        return Err(ApiError::BadRequest(format!("{handle} is not a member of this schedule")));
    }
    let shift = sqlx
        ::query_as::<_, (DateTime<Utc>, DateTime<Utc>)>(
            "SELECT starts_at,ends_at FROM on_call_shifts WHERE id=$1 AND schedule_id=$2 AND tenant_id=$3"
        )
        .bind(shift_id)
        .bind(id)
        .bind(tenant_id)
        .fetch_optional(&state.db).await?
        .ok_or(ApiError::NotFound)?;
    let away = sqlx
        ::query_as::<_, AwayRow>(
            "SELECT handle,starts_at,ends_at FROM on_call_unavailability WHERE tenant_id=$1 AND handle=$2 AND ends_at>$3 AND starts_at<$4"
        )
        .bind(tenant_id)
        .bind(&handle)
        .bind(shift.0)
        .bind(shift.1)
        .fetch_all(&state.db).await?;
    let found = conflicts(std::iter::once((handle.as_str(), shift.0, shift.1)), &away);
    if !found.is_empty() && !input.allow_conflicts {
        return Err(ApiError::Conflict(found.join("; ")));
    }
    let me = acting(&state.db, &headers, tenant_id).await?;
    let row = sqlx
        ::query_as::<_, ShiftRow>(
            "UPDATE on_call_shifts SET handle=$4,source='manual',created_by=$5 WHERE id=$1 AND schedule_id=$2 AND tenant_id=$3 RETURNING id,handle,starts_at,ends_at,source,created_by"
        )
        .bind(shift_id)
        .bind(id)
        .bind(tenant_id)
        .bind(&handle)
        .bind(&me.label)
        .fetch_one(&state.db).await?;
    Ok(Json(json!({ "shift": row })))
}

/// Removes a shift; the rotation then decides who is on call for that period.
pub(crate) async fn delete_shift(
    State(state): State<AppState>,
    headers: HeaderMap,
    Path((id, shift_id)): Path<(Uuid, Uuid)>
) -> Result<StatusCode, ApiError> {
    let tenant_id = authorized(&headers, &state.api_key)?;
    require_role(&headers, &MANAGERS)?;
    let result = sqlx
        ::query("DELETE FROM on_call_shifts WHERE id=$1 AND schedule_id=$2 AND tenant_id=$3")
        .bind(shift_id)
        .bind(id)
        .bind(tenant_id)
        .execute(&state.db).await?;
    if result.rows_affected() == 0 {
        return Err(ApiError::NotFound);
    }
    Ok(StatusCode::NO_CONTENT)
}

// ---------------------------------------------------------------- time off

#[derive(Deserialize)]
pub(crate) struct AwayQuery {
    handle: Option<String>,
    days: Option<i32>,
}

#[derive(Serialize, sqlx::FromRow)]
struct UnavailabilityRow {
    id: Uuid,
    handle: String,
    starts_at: DateTime<Utc>,
    ends_at: DateTime<Utc>,
    reason: String,
    created_by: String,
}

pub(crate) async fn list_unavailability(
    State(state): State<AppState>,
    headers: HeaderMap,
    Query(query): Query<AwayQuery>
) -> Result<Json<Value>, ApiError> {
    let tenant_id = authorized(&headers, &state.api_key)?;
    require_role(&headers, &READERS)?;
    let days = query.days.unwrap_or(90).clamp(1, 366);
    let rows = sqlx
        ::query_as::<_, UnavailabilityRow>(
            "SELECT id,handle,starts_at,ends_at,reason,created_by FROM on_call_unavailability
         WHERE tenant_id=$1 AND ($2::text IS NULL OR handle=$2) AND ends_at>now() AND starts_at < now() + ($3::int * interval '1 day')
         ORDER BY starts_at LIMIT 200"
        )
        .bind(tenant_id)
        .bind(query.handle.as_deref())
        .bind(days)
        .fetch_all(&state.db).await?;
    Ok(Json(json!({ "unavailability": rows })))
}

#[derive(Deserialize)]
pub(crate) struct AwayInput {
    handle: String,
    starts_at: DateTime<Utc>,
    ends_at: DateTime<Utc>,
    #[serde(default)]
    reason: String,
}

/// Owners and admins can record time off for anyone; a responder can record their own.
async fn may_manage_time_off(
    state: &AppState,
    headers: &HeaderMap,
    tenant_id: Uuid,
    handle: &str
) -> Result<(), ApiError> {
    let role = current_role(headers)?.to_string();
    if role == "owner" || role == "admin" {
        return Ok(());
    }
    let me = acting(&state.db, headers, tenant_id).await?;
    if me.handle.as_deref() == Some(handle) {
        Ok(())
    } else {
        Err(ApiError::Denied("you can only record or remove your own time off".into()))
    }
}

pub(crate) async fn create_unavailability(
    State(state): State<AppState>,
    headers: HeaderMap,
    Json(input): Json<AwayInput>
) -> Result<(StatusCode, Json<Value>), ApiError> {
    let tenant_id = authorized(&headers, &state.api_key)?;
    require_role(&headers, &["owner", "admin", "responder"])?;
    let handle = input.handle.trim().to_string();
    let reason = input.reason.trim().to_string();
    if
        input.ends_at <= input.starts_at ||
        input.ends_at - input.starts_at > Duration::days(366) ||
        input.ends_at <= Utc::now() ||
        reason.chars().count() > 200
    {
        return Err(
            ApiError::BadRequest(
                "time off must end after it starts, be at most 366 days, not already be over, and have a reason of at most 200 characters".into()
            )
        );
    }
    may_manage_time_off(&state, &headers, tenant_id, &handle).await?;
    let known: bool = sqlx
        ::query_scalar(
            "SELECT EXISTS(SELECT 1 FROM notification_recipients WHERE tenant_id=$1 AND handle=$2)"
        )
        .bind(tenant_id)
        .bind(&handle)
        .fetch_one(&state.db).await?;
    if !known {
        return Err(ApiError::BadRequest("that responder is not registered".into()));
    }
    let me = acting(&state.db, &headers, tenant_id).await?;
    let row = sqlx
        ::query_as::<_, UnavailabilityRow>(
            "INSERT INTO on_call_unavailability(tenant_id,handle,starts_at,ends_at,reason,created_by) VALUES($1,$2,$3,$4,$5,$6) RETURNING id,handle,starts_at,ends_at,reason,created_by"
        )
        .bind(tenant_id)
        .bind(&handle)
        .bind(input.starts_at)
        .bind(input.ends_at)
        .bind(&reason)
        .bind(&me.label)
        .fetch_one(&state.db).await?;
    Ok((StatusCode::CREATED, Json(json!({ "unavailability": row }))))
}

pub(crate) async fn delete_unavailability(
    State(state): State<AppState>,
    headers: HeaderMap,
    Path(id): Path<Uuid>
) -> Result<StatusCode, ApiError> {
    let tenant_id = authorized(&headers, &state.api_key)?;
    require_role(&headers, &["owner", "admin", "responder"])?;
    let handle = sqlx
        ::query_scalar::<_, String>(
            "SELECT handle FROM on_call_unavailability WHERE id=$1 AND tenant_id=$2"
        )
        .bind(id)
        .bind(tenant_id)
        .fetch_optional(&state.db).await?
        .ok_or(ApiError::NotFound)?;
    may_manage_time_off(&state, &headers, tenant_id, &handle).await?;
    sqlx
        ::query("DELETE FROM on_call_unavailability WHERE id=$1 AND tenant_id=$2")
        .bind(id)
        .bind(tenant_id)
        .execute(&state.db).await?;
    Ok(StatusCode::NO_CONTENT)
}

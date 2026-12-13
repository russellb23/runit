//! Storm rules.
//!
//! When at least `threshold` relays matching a rule arrive within `window` minutes (counted per service or per
//! source if the rule says so), the rule opens a **storm relay**: one parent relay that pages a broader route
//! once. The related relays are **not** rerouted. They keep their own routes, keep paging, and are grouped under
//! the storm relay. An open storm absorbs further matching relays as long as each arrives within `cooldown`
//! of the previous member; it closes when it goes quiet or when its relay is resolved.
//!
//! The decision itself is a small pure function shared by live detection and by replay, so a replay cannot
//! disagree with what would really happen. `tools/storm_reference.py` is the reference the tests are taken from.

use axum::{ extract::{ Path, Query, State }, http::{ HeaderMap, StatusCode }, Json };
use chrono::{ DateTime, TimeZone, Utc };
use serde::{ Deserialize, Serialize };
use serde_json::{ json, Value };
use sqlx::PgPool;
use std::collections::{ HashMap, VecDeque };
use uuid::Uuid;

use crate::intelligence as ai;
use crate::relay_intelligence::parse_conditions;
use crate::relay_workflow::acting;
use crate::routing::{ queue_notice, record, NewRelay };
use crate::{ authorized, require_role, ApiError, AppState };

const MANAGERS: [&str; 2] = ["owner", "admin"];

// ---------------------------------------------------------------- pure logic

#[derive(Debug, PartialEq, Eq, Clone, Copy)]
pub enum Decision {
    /// An open storm is still absorbing: add this relay to it.
    Attach,
    /// Enough matching relays have arrived: open a storm.
    Open,
    Nothing,
}

/// `open_last_member` is when the open storm last took a member (seconds), if one is open.
/// `recent_in_window` counts matching relays of this group in the window, including the new one.
pub fn decide(
    open_last_member: Option<i64>,
    recent_in_window: usize,
    now: i64,
    cooldown: i64,
    threshold: usize
) -> Decision {
    if let Some(last) = open_last_member {
        if now - last <= cooldown {
            return Decision::Attach;
        }
    }
    if recent_in_window >= threshold {
        Decision::Open
    } else {
        Decision::Nothing
    }
}

#[derive(Debug, PartialEq, Eq, Clone)]
pub struct SimStorm {
    pub group: String,
    pub opened_at: i64,
    pub members_at_open: usize,
    pub absorbed: usize,
    pub last_member: i64,
}

/// What a rule would have done over a stretch of history. `events` are (arrival seconds, group) in any order.
pub fn simulate(
    events: &[(i64, String)],
    window: i64,
    threshold: usize,
    cooldown: i64
) -> Vec<SimStorm> {
    let mut by_group: HashMap<&str, Vec<i64>> = HashMap::new();
    for (time, group) in events {
        by_group.entry(group.as_str()).or_default().push(*time);
    }
    let mut out: Vec<SimStorm> = Vec::new();
    for (group, mut times) in by_group {
        times.sort_unstable();
        let mut recent: VecDeque<i64> = VecDeque::new();
        let mut open: Option<usize> = None;
        for t in times {
            recent.push_back(t);
            while t - recent[0] > window {
                recent.pop_front();
            }
            let last = open.map(|i| out[i].last_member);
            match decide(last, recent.len(), t, cooldown, threshold) {
                Decision::Attach => {
                    if let Some(i) = open {
                        out[i].absorbed += 1;
                        out[i].last_member = t;
                    }
                }
                Decision::Open => {
                    out.push(SimStorm {
                        group: group.to_string(),
                        opened_at: t,
                        members_at_open: recent.len(),
                        absorbed: 0,
                        last_member: t,
                    });
                    open = Some(out.len() - 1);
                }
                Decision::Nothing => {
                    open = None;
                }
            }
        }
    }
    out.sort_by(|a, b| (a.opened_at, &a.group).cmp(&(b.opened_at, &b.group)));
    out
}

pub fn severity_rank(severity: &str) -> u8 {
    match severity {
        "critical" => 4,
        "error" => 3,
        "warning" => 2,
        _ => 1,
    }
}

/// The most severe of a set of severities (info when empty).
pub fn highest_severity<'a>(severities: impl Iterator<Item = &'a str>) -> &'static str {
    match severities.map(severity_rank).max().unwrap_or(1) {
        4 => "critical",
        3 => "error",
        2 => "warning",
        _ => "info",
    }
}

pub fn group_key(group_by: &str, source: &str, service: &str) -> String {
    match group_by {
        "service" => service.to_string(),
        "source" => source.to_string(),
        _ => String::new(),
    }
}

pub fn storm_title(members: usize, group: &str, window_minutes: i32) -> String {
    if group.is_empty() {
        format!("Storm: {members} relays within {window_minutes} minutes")
    } else {
        format!("Storm: {members} relays from {group} within {window_minutes} minutes")
    }
}

// ---------------------------------------------------------------- rows

#[derive(Serialize, sqlx::FromRow)]
struct StormRuleRow {
    id: Uuid,
    name: String,
    mode: String,
    conditions: Value,
    group_by: String,
    window_minutes: i32,
    threshold: i32,
    cooldown_minutes: i32,
    route_id: Option<Uuid>,
    max_storms_per_hour: i32,
    severity: String,
    tripped_at: Option<DateTime<Utc>>,
    activated_at: Option<DateTime<Utc>>,
    created_by: String,
    created_at: DateTime<Utc>,
    updated_at: DateTime<Utc>,
}

const RULE_COLUMNS: &str =
    "id,name,mode,conditions,group_by,window_minutes,threshold,cooldown_minutes,route_id,max_storms_per_hour,severity,tripped_at,activated_at,created_by,created_at,updated_at";

#[derive(sqlx::FromRow)]
struct WindowRow {
    id: Uuid,
    title: String,
    description: String,
    severity: String,
    source: String,
    service: String,
    labels: Value,
}

// ---------------------------------------------------------------- live detection

/// Called for every new relay. Never fails the relay: the caller logs an error and carries on.
pub async fn observe(
    db: &PgPool,
    tenant_id: Uuid,
    relay: &NewRelay<'_>
) -> Result<(), sqlx::Error> {
    let rules = sqlx
        ::query_as::<_, StormRuleRow>(
            &format!(
                "SELECT {RULE_COLUMNS} FROM storm_rules WHERE tenant_id=$1 AND mode<>'off' ORDER BY created_at"
            )
        )
        .bind(tenant_id)
        .fetch_all(db).await?;
    if rules.is_empty() {
        return Ok(());
    }
    let view = ai::RelayView {
        source: relay.source,
        service: relay.service,
        severity: relay.severity,
        title: relay.title,
        description: relay.description,
        status: "triggered",
        assignee: "",
        labels: relay.labels,
    };
    for rule in &rules {
        let Ok(conditions) = parse_conditions(&rule.conditions) else {
            continue;
        };
        if !ai::rule_matches(&conditions, &view) {
            continue;
        }
        let group = group_key(&rule.group_by, relay.source, relay.service);
        if handle_rule(db, tenant_id, rule, &conditions, &group, relay).await? {
            return Ok(());
        }
    }
    Ok(())
}

/// Returns true when the relay now belongs to a storm (real or dry-run), so later rules are not consulted.
async fn handle_rule(
    db: &PgPool,
    tenant_id: Uuid,
    rule: &StormRuleRow,
    conditions: &[ai::RuleCondition],
    group: &str,
    relay: &NewRelay<'_>
) -> Result<bool, sqlx::Error> {
    let (window, cooldown) = (
        i64::from(rule.window_minutes) * 60,
        i64::from(rule.cooldown_minutes) * 60,
    );
    // close storms that are over: quiet for longer than the cooldown, or their relay was resolved
    sqlx
        ::query(
            "UPDATE storms s SET status='closed',closed_at=now() WHERE s.tenant_id=$1 AND s.rule_id=$2 AND s.group_key=$3 AND s.status='open'
         AND (s.last_member_at < now() - ($4::int * interval '1 second') OR EXISTS (SELECT 1 FROM incidents i WHERE i.id=s.incident_id AND i.status='resolved'))"
        )
        .bind(tenant_id)
        .bind(rule.id)
        .bind(group)
        .bind(cooldown as i32)
        .execute(db).await?;
    let open = sqlx
        ::query_as::<_, (Uuid, Option<Uuid>, DateTime<Utc>)>(
            "SELECT id,incident_id,last_member_at FROM storms WHERE tenant_id=$1 AND rule_id=$2 AND group_key=$3 AND status='open' ORDER BY opened_at DESC LIMIT 1"
        )
        .bind(tenant_id)
        .bind(rule.id)
        .bind(group)
        .fetch_optional(db).await?;
    // matching relays of this group in the window; the new relay is already stored, so it is included
    let rows = sqlx
        ::query_as::<_, WindowRow>(
            "SELECT id,title,description,severity,source,service,labels FROM incidents
         WHERE tenant_id=$1 AND source NOT IN ('storm','demo') AND merged_into IS NULL AND created_at >= now() - ($2::int * interval '1 second')
         ORDER BY created_at DESC LIMIT 2000"
        )
        .bind(tenant_id)
        .bind(window as i32)
        .fetch_all(db).await?;
    let matching: Vec<&WindowRow> = rows
        .iter()
        .filter(|r| {
            group_key(&rule.group_by, &r.source, &r.service) == group &&
                ai::rule_matches(
                    conditions,
                    &(ai::RelayView {
                        source: &r.source,
                        service: &r.service,
                        severity: &r.severity,
                        title: &r.title,
                        description: &r.description,
                        status: "triggered",
                        assignee: "",
                        labels: &r.labels,
                    })
                )
        })
        .collect();
    match
        decide(
            open.as_ref().map(|o| o.2.timestamp()),
            matching.len(),
            Utc::now().timestamp(),
            cooldown,
            rule.threshold as usize
        )
    {
        Decision::Nothing => Ok(false),
        Decision::Attach => {
            let Some((storm_id, storm_incident, _)) = open else {
                return Ok(false);
            };
            let added = sqlx
                ::query(
                    "INSERT INTO storm_members(storm_id,incident_id) VALUES($1,$2) ON CONFLICT DO NOTHING"
                )
                .bind(storm_id)
                .bind(relay.id)
                .execute(db).await?
                .rows_affected();
            if added > 0 {
                sqlx
                    ::query(
                        "UPDATE storms SET last_member_at=now(),member_count=member_count+1 WHERE id=$1"
                    )
                    .bind(storm_id)
                    .execute(db).await?;
                if let Some(parent) = storm_incident {
                    let number: Option<String> = sqlx
                        ::query_scalar(
                            "SELECT ('RLY-'||lpad(incident_number::text,8,'0')) FROM incidents WHERE id=$1"
                        )
                        .bind(parent)
                        .fetch_optional(db).await?;
                    sqlx
                        ::query(
                            "INSERT INTO incident_events (incident_id,kind,actor,note) VALUES ($1,'storm_member','storm',$2)"
                        )
                        .bind(relay.id)
                        .bind(
                            format!(
                                "Part of the storm {}; it keeps its own route",
                                number.unwrap_or_default()
                            )
                        )
                        .execute(db).await?;
                }
            }
            Ok(true)
        }
        Decision::Open => open_storm(db, tenant_id, rule, group, &matching, relay).await,
    }
}

async fn open_storm(
    db: &PgPool,
    tenant_id: Uuid,
    rule: &StormRuleRow,
    group: &str,
    matching: &[&WindowRow],
    relay: &NewRelay<'_>
) -> Result<bool, sqlx::Error> {
    let member_ids: Vec<Uuid> = matching
        .iter()
        .map(|r| r.id)
        .collect();
    let count = matching.len();
    // storm rules live in their own table, so decisions carry the rule's name in the reason rather than a rule id
    let name = rule.name.as_str();
    if rule.mode == "dry_run" {
        let inserted = sqlx
            ::query_as::<_, (Uuid,)>(
                "INSERT INTO storms(tenant_id,rule_id,rule_name,group_key,mode,member_count) VALUES($1,$2,$3,$4,'dry_run',$5) ON CONFLICT DO NOTHING RETURNING id"
            )
            .bind(tenant_id)
            .bind(rule.id)
            .bind(name)
            .bind(group)
            .bind(count as i32)
            .fetch_optional(db).await?;
        let Some((storm_id,)) = inserted else {
            return Ok(true);
        };
        sqlx
            ::query(
                "INSERT INTO storm_members(storm_id,incident_id) SELECT $1,unnest($2::uuid[]) ON CONFLICT DO NOTHING"
            )
            .bind(storm_id)
            .bind(&member_ids)
            .execute(db).await?;
        record_storm(
            db,
            tenant_id,
            relay.id,
            name,
            "would_apply",
            None,
            &format!(
                "dry run: {count} matching relays within {} minutes would have opened a storm relay",
                rule.window_minutes
            )
        ).await?;
        return Ok(true);
    }
    let target = match rule.route_id {
        Some(route_id) =>
            sqlx
                ::query_as::<_, (Uuid, String, i64)>(
                    "SELECT id,name,jsonb_array_length(steps)::bigint FROM escalation_policies WHERE id=$1 AND tenant_id=$2"
                )
                .bind(route_id)
                .bind(tenant_id)
                .fetch_optional(db).await?
                .filter(|(_, _, steps)| *steps > 0),
        None => None,
    };
    let Some((route_id, route_name, _)) = target else {
        record_storm(
            db,
            tenant_id,
            relay.id,
            name,
            "failed",
            rule.route_id,
            "the storm rule's route no longer exists or has no steps"
        ).await?;
        return Ok(false);
    };
    // circuit breaker
    let recent: i64 = sqlx
        ::query_scalar(
            "SELECT count(*)::bigint FROM storms WHERE rule_id=$1 AND mode='active' AND opened_at > now() - interval '1 hour'"
        )
        .bind(rule.id)
        .fetch_one(db).await?;
    if recent >= i64::from(rule.max_storms_per_hour) {
        let tripped = sqlx
            ::query(
                "UPDATE storm_rules SET mode='dry_run',tripped_at=now(),updated_at=now() WHERE id=$1 AND mode='active'"
            )
            .bind(rule.id)
            .execute(db).await?
            .rows_affected();
        record_storm(
            db,
            tenant_id,
            relay.id,
            name,
            "skipped",
            Some(route_id),
            "circuit breaker: the storm rule opened too many storms this hour and was switched to dry run"
        ).await?;
        if tripped > 0 {
            queue_notice(
                db,
                tenant_id,
                "storm_breaker",
                &format!("[RelayOps] Storm rule \"{name}\" switched to dry run"),
                &format!(
                    "The storm rule \"{name}\" had opened {recent} storms in the last hour, which reached its limit of {}. It has been switched to dry run, so it no longer opens storm relays. Review it under Routing rules and set it back to Active when you are satisfied (raise the limit or the threshold if this is expected).",
                    rule.max_storms_per_hour
                )
            ).await?;
        }
        return Ok(false);
    }
    let severity = if rule.severity == "auto" {
        highest_severity(matching.iter().map(|r| r.severity.as_str()))
    } else {
        rule.severity.as_str()
    };
    let title = storm_title(count, group, rule.window_minutes);
    let samples: Vec<String> = matching
        .iter()
        .take(5)
        .map(|r| format!("- {}", r.title))
        .collect();
    let description = format!(
        "The storm rule \"{name}\" saw {count} matching relays within {} minutes. The related relays keep their own routes and keep paging; this relay pages \"{route_name}\" once so more people know. Examples:\n{}",
        rule.window_minutes,
        samples.join("\n")
    );
    let mut tx = db.begin().await?;
    let (incident_id, incident_number) = sqlx
        ::query_as::<_, (Uuid, String)>(
            r#"INSERT INTO incidents (tenant_id,dedup_key,title,description,severity,status,source,service,labels,metadata,escalation_policy_id)
           VALUES ($1,$2,$3,$4,$5,'triggered','storm',$6,'{"storm":"true"}'::jsonb,'{}'::jsonb,$7)
           RETURNING id,('RLY-'||lpad(incident_number::text,8,'0'))"#
        )
        .bind(tenant_id)
        .bind(format!("storm-{}", Uuid::new_v4()))
        .bind(&title)
        .bind(&description)
        .bind(severity)
        .bind(group)
        .bind(route_id)
        .fetch_one(&mut *tx).await?;
    let opened = sqlx
        ::query_as::<_, (Uuid,)>(
            "INSERT INTO storms(tenant_id,rule_id,rule_name,group_key,incident_id,mode,member_count) VALUES($1,$2,$3,$4,$5,'active',$6) ON CONFLICT DO NOTHING RETURNING id"
        )
        .bind(tenant_id)
        .bind(rule.id)
        .bind(name)
        .bind(group)
        .bind(incident_id)
        .bind(count as i32)
        .fetch_optional(&mut *tx).await?;
    let Some((storm_id,)) = opened else {
        return Ok(true); // another relay opened this storm a moment ago; dropping the transaction discards ours
    };
    sqlx
        ::query(
            "INSERT INTO storm_members(storm_id,incident_id) SELECT $1,unnest($2::uuid[]) ON CONFLICT DO NOTHING"
        )
        .bind(storm_id)
        .bind(&member_ids)
        .execute(&mut *tx).await?;
    sqlx
        ::query(
            "INSERT INTO incident_escalations (tenant_id,incident_id,policy_id,step_index,cycle,next_run_at,status) VALUES ($1,$2,$3,0,0,now(),'active')"
        )
        .bind(tenant_id)
        .bind(incident_id)
        .bind(route_id)
        .execute(&mut *tx).await?;
    sqlx
        ::query(
            "INSERT INTO incident_events (incident_id,kind,actor,note) VALUES ($1,'storm_opened','storm',$2)"
        )
        .bind(incident_id)
        .bind(
            format!(
                "Opened by the storm rule \"{name}\" for {count} relays; paging \"{route_name}\""
            )
        )
        .execute(&mut *tx).await?;
    sqlx
        ::query(
            "INSERT INTO incident_events (incident_id,kind,actor,note) SELECT unnest($1::uuid[]),'storm_member','storm',$2"
        )
        .bind(&member_ids)
        .bind(format!("Part of the storm {incident_number}; it keeps its own route"))
        .execute(&mut *tx).await?;
    tx.commit().await?;
    record_storm(
        db,
        tenant_id,
        relay.id,
        name,
        "applied",
        Some(route_id),
        &format!("opened the storm relay {incident_number} for {count} relays")
    ).await?;
    queue_notice(
        db,
        tenant_id,
        "storm_opened",
        &format!("[RelayOps] Storm: {count} relays {}", if group.is_empty() {
            String::new()
        } else {
            format!("from {group}")
        }),
        &format!(
            "The storm rule \"{name}\" opened the storm relay {incident_number} for {count} related relays and is paging \"{route_name}\". The related relays keep their own routes and keep paging; they are grouped under the storm relay."
        )
    ).await?;
    Ok(true)
}

async fn record_storm(
    db: &PgPool,
    tenant_id: Uuid,
    incident_id: Uuid,
    rule_name: &str,
    outcome: &str,
    route: Option<Uuid>,
    reason: &str
) -> Result<(), sqlx::Error> {
    record(
        db,
        tenant_id,
        incident_id,
        None,
        "storm",
        outcome,
        None,
        route,
        &format!("{rule_name}: {reason}"),
        "storm rule"
    ).await
}

// ---------------------------------------------------------------- rules API

#[derive(Deserialize)]
pub(crate) struct StormRuleInput {
    name: String,
    #[serde(default = "default_mode")]
    mode: String,
    conditions: Value,
    #[serde(default = "default_group")]
    group_by: String,
    #[serde(default = "default_window")]
    window_minutes: i32,
    #[serde(default = "default_threshold")]
    threshold: i32,
    #[serde(default = "default_cooldown")]
    cooldown_minutes: i32,
    #[serde(default)]
    route_id: Option<Uuid>,
    #[serde(default = "default_max_storms")]
    max_storms_per_hour: i32,
    #[serde(default = "default_severity")]
    severity: String,
}

fn default_mode() -> String {
    "dry_run".into()
}
fn default_group() -> String {
    "none".into()
}
fn default_window() -> i32 {
    10
}
fn default_threshold() -> i32 {
    10
}
fn default_cooldown() -> i32 {
    60
}
fn default_max_storms() -> i32 {
    3
}
fn default_severity() -> String {
    "auto".into()
}

async fn validate(db: &PgPool, tenant_id: Uuid, input: &StormRuleInput) -> Result<(), ApiError> {
    let name = input.name.trim();
    if name.is_empty() || name.chars().count() > 120 {
        return Err(
            ApiError::BadRequest(
                "the rule name is required and may be at most 120 characters".into()
            )
        );
    }
    let bad = |message: &str| Err(ApiError::BadRequest(message.into()));
    if !["off", "dry_run", "active"].contains(&input.mode.as_str()) {
        return bad("mode must be off, dry_run, or active");
    }
    if !["none", "service", "source"].contains(&input.group_by.as_str()) {
        return bad("group_by must be none, service, or source");
    }
    if !["auto", "critical", "error", "warning", "info"].contains(&input.severity.as_str()) {
        return bad("severity must be auto, critical, error, warning, or info");
    }
    if
        !(1..=120).contains(&input.window_minutes) ||
        !(2..=10_000).contains(&input.threshold) ||
        !(5..=1440).contains(&input.cooldown_minutes) ||
        !(1..=100).contains(&input.max_storms_per_hour)
    {
        return bad(
            "window 1 to 120 minutes, threshold 2 to 10000, cooldown 5 to 1440 minutes, and 1 to 100 storms per hour"
        );
    }
    parse_conditions(&input.conditions).map_err(ApiError::BadRequest)?;
    if let Some(route_id) = input.route_id {
        let steps: Option<i64> = sqlx
            ::query_scalar(
                "SELECT jsonb_array_length(steps)::bigint FROM escalation_policies WHERE id=$1 AND tenant_id=$2"
            )
            .bind(route_id)
            .bind(tenant_id)
            .fetch_optional(db).await?;
        match steps {
            None => {
                return bad("that relay route does not exist");
            }
            Some(0) if input.mode == "active" => {
                return bad("an active storm rule needs a route with at least one step");
            }
            _ => {}
        }
    } else if input.mode == "active" {
        return bad("an active storm rule needs a relay route to page");
    }
    Ok(())
}

#[derive(Serialize, Default)]
struct StormStats {
    storms_24h: i64,
    would_open_24h: i64,
    relays_24h: i64,
}

#[derive(Serialize)]
struct StormRuleWithStats {
    #[serde(flatten)]
    rule: StormRuleRow,
    route_name: Option<String>,
    stats: StormStats,
}

pub(crate) async fn list_storm_rules(
    State(state): State<AppState>,
    headers: HeaderMap
) -> Result<Json<Value>, ApiError> {
    let tenant_id = authorized(&headers, &state.api_key)?;
    require_role(&headers, &MANAGERS)?;
    let rules = sqlx
        ::query_as::<_, StormRuleRow>(
            &format!(
                "SELECT {RULE_COLUMNS} FROM storm_rules WHERE tenant_id=$1 ORDER BY created_at"
            )
        )
        .bind(tenant_id)
        .fetch_all(&state.db).await?;
    let counts = sqlx
        ::query_as::<_, (Uuid, i64, i64, i64)>(
            "SELECT rule_id,count(*) FILTER (WHERE mode='active')::bigint,count(*) FILTER (WHERE mode='dry_run')::bigint,COALESCE(sum(member_count),0)::bigint
         FROM storms WHERE tenant_id=$1 AND rule_id IS NOT NULL AND opened_at > now() - interval '24 hours' GROUP BY rule_id"
        )
        .bind(tenant_id)
        .fetch_all(&state.db).await?;
    let stats: HashMap<Uuid, (i64, i64, i64)> = counts
        .into_iter()
        .map(|(id, a, d, r)| (id, (a, d, r)))
        .collect();
    let names: HashMap<Uuid, String> = sqlx
        ::query_as::<_, (Uuid, String)>(
            "SELECT id,name FROM escalation_policies WHERE tenant_id=$1"
        )
        .bind(tenant_id)
        .fetch_all(&state.db).await?
        .into_iter()
        .collect();
    let out: Vec<StormRuleWithStats> = rules
        .into_iter()
        .map(|rule| {
            let route_name = rule.route_id.and_then(|id| names.get(&id).cloned());
            let (storms_24h, would_open_24h, relays_24h) = stats
                .get(&rule.id)
                .copied()
                .unwrap_or((0, 0, 0));
            StormRuleWithStats {
                rule,
                route_name,
                stats: StormStats { storms_24h, would_open_24h, relays_24h },
            }
        })
        .collect();
    Ok(Json(json!({ "rules": out })))
}

pub(crate) async fn create_storm_rule(
    State(state): State<AppState>,
    headers: HeaderMap,
    Json(input): Json<StormRuleInput>
) -> Result<(StatusCode, Json<Value>), ApiError> {
    let tenant_id = authorized(&headers, &state.api_key)?;
    require_role(&headers, &MANAGERS)?;
    validate(&state.db, tenant_id, &input).await?;
    let existing: i64 = sqlx
        ::query_scalar("SELECT count(*)::bigint FROM storm_rules WHERE tenant_id=$1")
        .bind(tenant_id)
        .fetch_one(&state.db).await?;
    if existing >= 25 {
        return Err(ApiError::BadRequest("a tenant can have at most 25 storm rules".into()));
    }
    let me = acting(&state.db, &headers, tenant_id).await?;
    let rule = sqlx
        ::query_as::<_, StormRuleRow>(
            &format!(
                "INSERT INTO storm_rules(tenant_id,name,mode,conditions,group_by,window_minutes,threshold,cooldown_minutes,route_id,max_storms_per_hour,severity,created_by,activated_at)
         VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,CASE WHEN $3='active' THEN now() ELSE NULL END) RETURNING {RULE_COLUMNS}"
            )
        )
        .bind(tenant_id)
        .bind(input.name.trim())
        .bind(&input.mode)
        .bind(&input.conditions)
        .bind(&input.group_by)
        .bind(input.window_minutes)
        .bind(input.threshold)
        .bind(input.cooldown_minutes)
        .bind(input.route_id)
        .bind(input.max_storms_per_hour)
        .bind(&input.severity)
        .bind(&me.label)
        .fetch_one(&state.db).await?;
    Ok((StatusCode::CREATED, Json(json!({ "rule": rule }))))
}

pub(crate) async fn update_storm_rule(
    State(state): State<AppState>,
    headers: HeaderMap,
    Path(id): Path<Uuid>,
    Json(input): Json<StormRuleInput>
) -> Result<Json<Value>, ApiError> {
    let tenant_id = authorized(&headers, &state.api_key)?;
    require_role(&headers, &MANAGERS)?;
    validate(&state.db, tenant_id, &input).await?;
    let rule = sqlx
        ::query_as::<_, StormRuleRow>(
            &format!(
                "UPDATE storm_rules SET name=$3,mode=$4,conditions=$5,group_by=$6,window_minutes=$7,threshold=$8,cooldown_minutes=$9,route_id=$10,max_storms_per_hour=$11,severity=$12,
            activated_at=CASE WHEN $4='active' AND mode<>'active' THEN now() ELSE activated_at END,
            tripped_at=CASE WHEN $4='active' THEN NULL ELSE tripped_at END,
            updated_at=now()
         WHERE id=$1 AND tenant_id=$2 RETURNING {RULE_COLUMNS}"
            )
        )
        .bind(id)
        .bind(tenant_id)
        .bind(input.name.trim())
        .bind(&input.mode)
        .bind(&input.conditions)
        .bind(&input.group_by)
        .bind(input.window_minutes)
        .bind(input.threshold)
        .bind(input.cooldown_minutes)
        .bind(input.route_id)
        .bind(input.max_storms_per_hour)
        .bind(&input.severity)
        .fetch_optional(&state.db).await?
        .ok_or(ApiError::NotFound)?;
    Ok(Json(json!({ "rule": rule })))
}

pub(crate) async fn delete_storm_rule(
    State(state): State<AppState>,
    headers: HeaderMap,
    Path(id): Path<Uuid>
) -> Result<StatusCode, ApiError> {
    let tenant_id = authorized(&headers, &state.api_key)?;
    require_role(&headers, &MANAGERS)?;
    let result = sqlx
        ::query("DELETE FROM storm_rules WHERE id=$1 AND tenant_id=$2")
        .bind(id)
        .bind(tenant_id)
        .execute(&state.db).await?;
    if result.rows_affected() == 0 {
        return Err(ApiError::NotFound);
    }
    Ok(StatusCode::NO_CONTENT)
}

#[derive(Deserialize)]
pub(crate) struct StormReplayInput {
    conditions: Value,
    #[serde(default = "default_group")]
    group_by: String,
    #[serde(default = "default_window")]
    window_minutes: i32,
    #[serde(default = "default_threshold")]
    threshold: i32,
    #[serde(default = "default_cooldown")]
    cooldown_minutes: i32,
    #[serde(default)]
    days: Option<i32>,
}

#[derive(sqlx::FromRow)]
struct HistoryRow {
    title: String,
    description: String,
    severity: String,
    source: String,
    service: String,
    labels: Value,
    created_at: DateTime<Utc>,
}

/// What the rule would have done over recent history, using the same decision function as live detection.
/// It works from arrival times only: in real life a person resolving a storm relay closes the storm earlier.
pub(crate) async fn replay_storm_rule(
    State(state): State<AppState>,
    headers: HeaderMap,
    Json(input): Json<StormReplayInput>
) -> Result<Json<Value>, ApiError> {
    let tenant_id = authorized(&headers, &state.api_key)?;
    require_role(&headers, &MANAGERS)?;
    let days = input.days.unwrap_or(7).clamp(1, 30);
    if
        !["none", "service", "source"].contains(&input.group_by.as_str()) ||
        !(1..=120).contains(&input.window_minutes) ||
        !(2..=10_000).contains(&input.threshold) ||
        !(5..=1440).contains(&input.cooldown_minutes)
    {
        return Err(
            ApiError::BadRequest(
                "window 1 to 120 minutes, threshold 2 to 10000, cooldown 5 to 1440 minutes, and group_by none, service, or source".into()
            )
        );
    }
    let conditions = parse_conditions(&input.conditions).map_err(ApiError::BadRequest)?;
    let rows = sqlx
        ::query_as::<_, HistoryRow>(
            "SELECT title,description,severity,source,service,labels,created_at FROM incidents
         WHERE tenant_id=$1 AND source NOT IN ('storm','demo') AND merged_into IS NULL AND created_at >= now() - ($2::int * interval '1 day') ORDER BY created_at LIMIT 20000"
        )
        .bind(tenant_id)
        .bind(days)
        .fetch_all(&state.db).await?;
    let events: Vec<(i64, String)> = rows
        .iter()
        .filter(|r|
            ai::rule_matches(
                &conditions,
                &(ai::RelayView {
                    source: &r.source,
                    service: &r.service,
                    severity: &r.severity,
                    title: &r.title,
                    description: &r.description,
                    status: "triggered",
                    assignee: "",
                    labels: &r.labels,
                })
            )
        )
        .map(|r| (r.created_at.timestamp(), group_key(&input.group_by, &r.source, &r.service)))
        .collect();
    let storms = simulate(
        &events,
        i64::from(input.window_minutes) * 60,
        input.threshold as usize,
        i64::from(input.cooldown_minutes) * 60
    );
    let list: Vec<Value> = storms
        .iter()
        .take(25)
        .map(|s| {
            json!({
                "group": s.group, "opened_at": Utc.timestamp_opt(s.opened_at, 0).single(), "relays_at_open": s.members_at_open, "absorbed_after": s.absorbed,
                "total_relays": s.members_at_open + s.absorbed, "last_relay_at": Utc.timestamp_opt(s.last_member, 0).single()
            })
        })
        .collect();
    Ok(
        Json(
            json!({
        "days": days, "relays_scanned": rows.len(), "matched": events.len(), "storms": storms.len(), "list": list,
        "note": "Based on arrival times only. A storm closes earlier in real life when someone resolves its relay, and relays that were merged are not counted."
    })
        )
    )
}

// ---------------------------------------------------------------- storms for the interface

#[derive(Serialize, sqlx::FromRow)]
struct StormRow {
    id: Uuid,
    rule_name: String,
    group_key: String,
    mode: String,
    status: String,
    member_count: i32,
    opened_at: DateTime<Utc>,
    last_member_at: DateTime<Utc>,
    incident_id: Option<Uuid>,
    parent_number: Option<String>,
    parent_title: Option<String>,
}

const STORM_SELECT: &str =
    "SELECT s.id,s.rule_name,s.group_key,s.mode,s.status,s.member_count,s.opened_at,s.last_member_at,s.incident_id,
    ('RLY-'||lpad(i.incident_number::text,8,'0')) AS parent_number,i.title AS parent_title FROM storms s LEFT JOIN incidents i ON i.id=s.incident_id";

#[derive(Deserialize)]
pub(crate) struct StormQuery {
    days: Option<i32>,
}

pub(crate) async fn list_storms(
    State(state): State<AppState>,
    headers: HeaderMap,
    Query(query): Query<StormQuery>
) -> Result<Json<Value>, ApiError> {
    let tenant_id = authorized(&headers, &state.api_key)?;
    require_role(&headers, &MANAGERS)?;
    let days = query.days.unwrap_or(7).clamp(1, 90);
    let rows = sqlx
        ::query_as::<_, StormRow>(
            &format!(
                "{STORM_SELECT} WHERE s.tenant_id=$1 AND s.opened_at >= now() - ($2::int * interval '1 day') ORDER BY s.opened_at DESC LIMIT 100"
            )
        )
        .bind(tenant_id)
        .bind(days)
        .fetch_all(&state.db).await?;
    Ok(Json(json!({ "days": days, "storms": rows })))
}

#[derive(Serialize, sqlx::FromRow)]
struct MemberRow {
    id: Uuid,
    incident_number: String,
    title: String,
    severity: String,
    status: String,
    created_at: DateTime<Utc>,
}

/// The storm a relay belongs to (as the parent or as a member) and its related relays. Open to anyone who can see the relay.
pub(crate) async fn incident_storm(
    State(state): State<AppState>,
    headers: HeaderMap,
    Path(id): Path<Uuid>
) -> Result<Json<Value>, ApiError> {
    let tenant_id = authorized(&headers, &state.api_key)?;
    let storm = sqlx
        ::query_as::<_, StormRow>(
            &format!(
                "{STORM_SELECT} WHERE s.tenant_id=$1 AND s.mode='active' AND (s.incident_id=$2 OR s.id IN (SELECT storm_id FROM storm_members WHERE incident_id=$2))
         ORDER BY COALESCE(s.incident_id=$2,false) DESC, s.opened_at DESC LIMIT 1"
            )
        )
        .bind(tenant_id)
        .bind(id)
        .fetch_optional(&state.db).await?;
    let Some(storm) = storm else {
        return Ok(Json(json!({ "role": null, "storm": null, "members": [] })));
    };
    let members = sqlx
        ::query_as::<_, MemberRow>(
            "SELECT i.id,('RLY-'||lpad(i.incident_number::text,8,'0')) AS incident_number,i.title,i.severity,i.status,i.created_at
         FROM storm_members m JOIN incidents i ON i.id=m.incident_id WHERE m.storm_id=$1 ORDER BY i.created_at LIMIT 100"
        )
        .bind(storm.id)
        .fetch_all(&state.db).await?;
    let role = if storm.incident_id == Some(id) { "parent" } else { "member" };
    Ok(Json(json!({ "role": role, "storm": storm, "members": members })))
}

#[cfg(test)]
mod tests {
    use super::*;

    const M: i64 = 60;
    fn events(list: &[(i64, &str)]) -> Vec<(i64, String)> {
        list.iter()
            .map(|(m, g)| (m * M, g.to_string()))
            .collect()
    }
    fn summary(storms: &[SimStorm]) -> Vec<(String, i64, usize, usize, i64)> {
        storms
            .iter()
            .map(|s| (
                s.group.clone(),
                s.opened_at / M,
                s.members_at_open,
                s.absorbed,
                s.last_member / M,
            ))
            .collect()
    }
    fn plain(minutes: &[i64]) -> Vec<(i64, String)> {
        minutes
            .iter()
            .map(|m| (m * M, String::new()))
            .collect()
    }
    fn expect(rows: &[(&str, i64, usize, usize, i64)]) -> Vec<(String, i64, usize, usize, i64)> {
        rows.iter()
            .map(|(g, a, b, c, d)| (g.to_string(), *a, *b, *c, *d))
            .collect()
    }

    #[test]
    fn decide_matches_the_reference() {
        assert_eq!(decide(None, 2, 0, 1800, 3), Decision::Nothing);
        assert_eq!(decide(None, 3, 0, 1800, 3), Decision::Open);
        assert_eq!(decide(Some(0), 1, 1800, 1800, 3), Decision::Attach);
        assert_eq!(decide(Some(0), 1, 1801, 1800, 3), Decision::Nothing);
        assert_eq!(decide(Some(0), 5, 1801, 1800, 3), Decision::Open);
        assert_eq!(decide(Some(0), 5, 10, 1800, 3), Decision::Attach);
    }

    #[test]
    fn a_storm_opens_absorbs_goes_quiet_and_can_open_again() {
        let storms = simulate(&plain(&[0, 2, 4, 6, 20, 70, 72, 74]), 10 * M, 3, 30 * M);
        assert_eq!(
            summary(&storms),
            expect(
                &[
                    ("", 4, 3, 2, 20),
                    ("", 74, 3, 0, 74),
                ]
            )
        );
    }

    #[test]
    fn groups_never_mix() {
        let storms = simulate(
            &events(
                &[
                    (0, "a"),
                    (1, "b"),
                    (2, "a"),
                    (3, "b"),
                    (4, "a"),
                    (5, "b"),
                ]
            ),
            10 * M,
            3,
            30 * M
        );
        assert_eq!(
            summary(&storms),
            expect(
                &[
                    ("a", 4, 3, 0, 4),
                    ("b", 5, 3, 0, 5),
                ]
            )
        );
    }

    #[test]
    fn the_window_boundary_is_inclusive() {
        assert_eq!(
            summary(&simulate(&plain(&[0, 5, 10]), 10 * M, 3, 30 * M)),
            expect(&[("", 10, 3, 0, 10)])
        );
        assert!(simulate(&plain(&[0, 5, 11]), 10 * M, 3, 30 * M).is_empty());
    }

    #[test]
    fn the_cooldown_boundary_is_inclusive() {
        assert_eq!(
            summary(&simulate(&plain(&[0, 1, 2, 32, 63]), 10 * M, 3, 30 * M)),
            expect(&[("", 2, 3, 1, 32)])
        );
    }

    #[test]
    fn input_order_does_not_matter() {
        assert_eq!(
            summary(&simulate(&plain(&[6, 0, 4, 2, 20]), 10 * M, 3, 30 * M)),
            expect(&[("", 4, 3, 2, 20)])
        );
    }

    #[test]
    fn sparse_relays_never_make_a_storm() {
        assert!(simulate(&plain(&[0, 20, 40, 60]), 10 * M, 3, 30 * M).is_empty());
        assert!(simulate(&[], 10 * M, 3, 30 * M).is_empty());
    }

    #[test]
    fn a_steady_drip_keeps_one_storm_alive() {
        assert_eq!(
            summary(&simulate(&plain(&[0, 1, 2, 25, 48, 71, 94]), 10 * M, 3, 30 * M)),
            expect(&[("", 2, 3, 4, 94)])
        );
    }

    #[test]
    fn severity_helpers() {
        assert_eq!(
            highest_severity(["info", "warning", "critical", "error"].into_iter()),
            "critical"
        );
        assert_eq!(highest_severity(["info", "warning"].into_iter()), "warning");
        assert_eq!(highest_severity(std::iter::empty()), "info");
        assert_eq!(highest_severity(["weird"].into_iter()), "info");
        assert!(severity_rank("error") > severity_rank("warning"));
    }

    #[test]
    fn grouping_and_titles() {
        assert_eq!(group_key("service", "prom", "checkout"), "checkout");
        assert_eq!(group_key("source", "prom", "checkout"), "prom");
        assert_eq!(group_key("none", "prom", "checkout"), "");
        assert_eq!(
            storm_title(14, "checkout", 10),
            "Storm: 14 relays from checkout within 10 minutes"
        );
        assert_eq!(storm_title(14, "", 10), "Storm: 14 relays within 10 minutes");
    }
}

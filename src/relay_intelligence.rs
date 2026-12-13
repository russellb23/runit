//! Relay intelligence endpoints: duplicate detection and merging, grouping (rules and text similarity),
//! group rules, and anomaly detection. Everything here is on demand and advisory: nothing is merged,
//! rerouted, or changed unless a person calls the merge/unmerge or rule endpoints.

use axum::{ extract::{ Path, Query, State }, http::{ HeaderMap, StatusCode }, Json };
use chrono::{ DateTime, Utc };
use serde::{ Deserialize, Serialize };
use serde_json::{ json, Value };
use std::collections::HashMap;
use uuid::Uuid;

use crate::intelligence as ai;
use crate::relay_workflow::{ acting, log_event };
use crate::{ authorized, require_role, ApiError, AppState };

const READERS: [&str; 4] = ["owner", "admin", "responder", "viewer"];
const ACTORS: [&str; 3] = ["owner", "admin", "responder"];

struct Sensitivity {
    duplicate_threshold: f64,
    duplicate_window_minutes: i64,
    group_threshold: f64,
}

fn sensitivity(name: Option<&str>) -> Result<(&'static str, Sensitivity), ApiError> {
    match name.unwrap_or("balanced") {
        "strict" =>
            Ok((
                "strict",
                Sensitivity {
                    duplicate_threshold: 0.95,
                    duplicate_window_minutes: 30,
                    group_threshold: 0.7,
                },
            )),
        "balanced" =>
            Ok((
                "balanced",
                Sensitivity {
                    duplicate_threshold: 0.85,
                    duplicate_window_minutes: 60,
                    group_threshold: 0.55,
                },
            )),
        "loose" =>
            Ok((
                "loose",
                Sensitivity {
                    duplicate_threshold: 0.7,
                    duplicate_window_minutes: 180,
                    group_threshold: 0.4,
                },
            )),
        _ => Err(ApiError::BadRequest("sensitivity must be strict, balanced, or loose".into())),
    }
}

#[derive(Deserialize)]
pub(crate) struct ScanQuery {
    hours: Option<i32>,
    sensitivity: Option<String>,
    mode: Option<String>,
    status: Option<String>,
    days: Option<i32>,
}

#[derive(Serialize, sqlx::FromRow)]
struct RelayRow {
    id: Uuid,
    incident_number: String,
    title: String,
    service: String,
    severity: String,
    status: String,
    source: String,
    assignee: Option<String>,
    created_at: DateTime<Utc>,
}

// ---------------------------------------------------------------- duplicates

pub(crate) async fn list_duplicates(
    State(state): State<AppState>,
    headers: HeaderMap,
    Query(query): Query<ScanQuery>
) -> Result<Json<Value>, ApiError> {
    let tenant_id = authorized(&headers, &state.api_key)?;
    require_role(&headers, &READERS)?;
    let hours = query.hours.unwrap_or(24).clamp(1, 168);
    let (level, tuning) = sensitivity(query.sensitivity.as_deref())?;
    let rows = sqlx
        ::query_as::<_, RelayRow>(
            r#"SELECT id,('RLY-'||lpad(incident_number::text,8,'0')) AS incident_number,title,service,severity,status,source,assignee,created_at
           FROM incidents
           WHERE tenant_id=$1 AND source<>'demo' AND merged_into IS NULL AND status<>'resolved'
             AND created_at >= now() - ($2::int * interval '1 hour')
           ORDER BY created_at ASC LIMIT 500"#
        )
        .bind(tenant_id)
        .bind(hours)
        .fetch_all(&state.db).await?;
    let items: Vec<ai::DuplicateItem> = rows
        .iter()
        .map(|r| ai::DuplicateItem {
            title: r.title.clone(),
            service: r.service.clone(),
            minute: r.created_at.timestamp() / 60,
        })
        .collect();
    let clusters: Vec<Value> = ai
        ::duplicate_clusters(&items, tuning.duplicate_threshold, tuning.duplicate_window_minutes)
        .iter()
        .map(|cluster| {
            let primary = &rows[cluster[0]];
            let duplicates: Vec<Value> = cluster[1..]
                .iter()
                .map(
                    |&k|
                        json!({ "relay": &rows[k], "similarity": ai::title_similarity(&primary.title, &rows[k].title) })
                )
                .collect();
            json!({ "primary": primary, "duplicates": duplicates })
        })
        .collect();
    Ok(
        Json(
            json!({
        "hours": hours, "sensitivity": level, "threshold": tuning.duplicate_threshold, "window_minutes": tuning.duplicate_window_minutes,
        "scanned": rows.len(), "clusters": clusters
    })
        )
    )
}

#[derive(Deserialize)]
pub(crate) struct MergeInput {
    duplicate_ids: Vec<Uuid>,
    #[serde(default)]
    note: String,
}

/// Merges duplicates into a primary relay. Duplicates are hidden, resolved, and stop escalating, but are
/// kept (with a timeline entry on both sides) and can be unmerged. Nothing is deleted.
pub(crate) async fn merge_incidents(
    State(state): State<AppState>,
    headers: HeaderMap,
    Path(primary): Path<Uuid>,
    Json(input): Json<MergeInput>
) -> Result<Json<Value>, ApiError> {
    let tenant_id = authorized(&headers, &state.api_key)?;
    require_role(&headers, &ACTORS)?;
    let mut ids = input.duplicate_ids;
    ids.sort();
    ids.dedup();
    let note = input.note.trim().to_string();
    if ids.is_empty() || ids.len() > 50 {
        return Err(ApiError::BadRequest("choose between 1 and 50 relays to merge".into()));
    }
    if ids.contains(&primary) {
        return Err(ApiError::BadRequest("a relay cannot be merged into itself".into()));
    }
    if note.chars().count() > 500 {
        return Err(ApiError::BadRequest("the note may be at most 500 characters".into()));
    }
    let me = acting(&state.db, &headers, tenant_id).await?;
    let mut tx = state.db.begin().await?;
    let (primary_number, primary_merged, primary_status) = sqlx
        ::query_as::<_, (String, Option<Uuid>, String)>(
            "SELECT ('RLY-'||lpad(incident_number::text,8,'0')),merged_into,status FROM incidents WHERE id=$1 AND tenant_id=$2 FOR UPDATE"
        )
        .bind(primary)
        .bind(tenant_id)
        .fetch_optional(&mut *tx).await?
        .ok_or(ApiError::NotFound)?;
    if primary_merged.is_some() {
        return Err(
            ApiError::Conflict(
                "this relay has itself been merged into another relay; merge into that one instead".into()
            )
        );
    }
    if primary_status == "resolved" {
        return Err(ApiError::BadRequest("a resolved relay cannot receive duplicates".into()));
    }
    let found = sqlx
        ::query_as::<_, (Uuid, String)>(
            "SELECT id,('RLY-'||lpad(incident_number::text,8,'0')) FROM incidents WHERE tenant_id=$1 AND id=ANY($2) AND merged_into IS NULL"
        )
        .bind(tenant_id)
        .bind(&ids)
        .fetch_all(&mut *tx).await?;
    if found.len() != ids.len() {
        return Err(
            ApiError::Conflict("some of those relays were not found or are already merged".into())
        );
    }
    sqlx
        ::query(
            "UPDATE incidents SET merged_into=$1,status='resolved',resolved_at=COALESCE(resolved_at,now()),updated_at=now() WHERE tenant_id=$2 AND id=ANY($3)"
        )
        .bind(primary)
        .bind(tenant_id)
        .bind(&ids)
        .execute(&mut *tx).await?;
    // relays that had been merged into one of these now belong to the primary
    sqlx
        ::query("UPDATE incidents SET merged_into=$1 WHERE tenant_id=$2 AND merged_into=ANY($3)")
        .bind(primary)
        .bind(tenant_id)
        .bind(&ids)
        .execute(&mut *tx).await?;
    sqlx
        ::query(
            "UPDATE incident_escalations SET status='cancelled',updated_at=now() WHERE tenant_id=$1 AND incident_id=ANY($2) AND status='active'"
        )
        .bind(tenant_id)
        .bind(&ids)
        .execute(&mut *tx).await?;
    let suffix = if note.is_empty() { String::new() } else { format!(": {note}") };
    let mut numbers: Vec<String> = Vec::new();
    for (id, number) in &found {
        log_event(
            &mut *tx,
            *id,
            "merged",
            &me.label,
            &format!("Merged into {primary_number} as a duplicate{suffix}")
        ).await?;
        numbers.push(number.clone());
    }
    numbers.sort();
    log_event(
        &mut *tx,
        primary,
        "duplicates_merged",
        &me.label,
        &format!("Merged {} duplicate(s): {}{suffix}", numbers.len(), numbers.join(", "))
    ).await?;
    tx.commit().await?;
    Ok(Json(json!({ "merged": numbers.len(), "primary": primary })))
}

/// Reverses a merge: the relay is visible again and, if it has a relay route, escalation restarts.
pub(crate) async fn unmerge_incident(
    State(state): State<AppState>,
    headers: HeaderMap,
    Path(id): Path<Uuid>
) -> Result<Json<Value>, ApiError> {
    let tenant_id = authorized(&headers, &state.api_key)?;
    require_role(&headers, &ACTORS)?;
    let me = acting(&state.db, &headers, tenant_id).await?;
    let mut tx = state.db.begin().await?;
    let merged = sqlx
        ::query_scalar::<_, Option<Uuid>>(
            "SELECT merged_into FROM incidents WHERE id=$1 AND tenant_id=$2 FOR UPDATE"
        )
        .bind(id)
        .bind(tenant_id)
        .fetch_optional(&mut *tx).await?
        .ok_or(ApiError::NotFound)?;
    if merged.is_none() {
        return Err(ApiError::Conflict("this relay is not merged".into()));
    }
    sqlx
        ::query(
            "UPDATE incidents SET merged_into=NULL,status=CASE WHEN acknowledged_at IS NOT NULL THEN 'acknowledged' ELSE 'triggered' END,resolved_at=NULL,updated_at=now() WHERE id=$1 AND tenant_id=$2"
        )
        .bind(id)
        .bind(tenant_id)
        .execute(&mut *tx).await?;
    sqlx
        ::query(
            r#"INSERT INTO incident_escalations (tenant_id,incident_id,policy_id,step_index,cycle,next_run_at,status)
           SELECT tenant_id,id,escalation_policy_id,0,0,now(),'active' FROM incidents
           WHERE id=$1 AND tenant_id=$2 AND status='triggered' AND escalation_policy_id IS NOT NULL
           ON CONFLICT (incident_id) DO UPDATE SET id=gen_random_uuid(),policy_id=EXCLUDED.policy_id,
             tenant_id=EXCLUDED.tenant_id,step_index=0,cycle=0,next_run_at=now(),status='active',last_error='',updated_at=now()
           WHERE incident_escalations.status IN ('completed','cancelled')"#
        )
        .bind(id)
        .bind(tenant_id)
        .execute(&mut *tx).await?;
    log_event(&mut *tx, id, "unmerged", &me.label, "Unmerged and reopened").await?;
    tx.commit().await?;
    Ok(Json(json!({ "unmerged": id })))
}

#[derive(Serialize, sqlx::FromRow)]
struct MergedRow {
    id: Uuid,
    incident_number: String,
    title: String,
    severity: String,
    merged_into: Uuid,
    primary_number: String,
    primary_title: String,
    updated_at: DateTime<Utc>,
}

pub(crate) async fn list_merged(
    State(state): State<AppState>,
    headers: HeaderMap,
    Query(query): Query<ScanQuery>
) -> Result<Json<Value>, ApiError> {
    let tenant_id = authorized(&headers, &state.api_key)?;
    require_role(&headers, &READERS)?;
    let days = query.days.unwrap_or(7).clamp(1, 90);
    let rows = sqlx
        ::query_as::<_, MergedRow>(
            r#"SELECT i.id,('RLY-'||lpad(i.incident_number::text,8,'0')) AS incident_number,i.title,i.severity,i.merged_into,
                  ('RLY-'||lpad(p.incident_number::text,8,'0')) AS primary_number,p.title AS primary_title,i.updated_at
           FROM incidents i JOIN incidents p ON p.id=i.merged_into
           WHERE i.tenant_id=$1 AND i.merged_into IS NOT NULL AND i.updated_at >= now() - ($2::int * interval '1 day')
           ORDER BY i.updated_at DESC LIMIT 100"#
        )
        .bind(tenant_id)
        .bind(days)
        .fetch_all(&state.db).await?;
    Ok(Json(json!({ "days": days, "merged": rows })))
}

// ---------------------------------------------------------------- groups

#[derive(Serialize, sqlx::FromRow)]
struct GroupRelayRow {
    id: Uuid,
    incident_number: String,
    title: String,
    description: String,
    severity: String,
    status: String,
    source: String,
    service: String,
    assignee: Option<String>,
    labels: Value,
    created_at: DateTime<Utc>,
}

fn member(row: &GroupRelayRow) -> Value {
    json!({
        "id": row.id, "incident_number": row.incident_number, "title": row.title, "severity": row.severity, "status": row.status,
        "source": row.source, "service": row.service, "assignee": row.assignee, "created_at": row.created_at
    })
}

#[derive(Serialize, sqlx::FromRow)]
struct GroupRuleRow {
    id: Uuid,
    name: String,
    enabled: bool,
    position: i32,
    conditions: Value,
    group_label: String,
    created_at: DateTime<Utc>,
    updated_at: DateTime<Utc>,
}

pub(crate) fn parse_conditions(value: &Value) -> Result<Vec<ai::RuleCondition>, String> {
    let list = value.as_array().ok_or_else(|| "conditions must be an array".to_string())?;
    if list.is_empty() || list.len() > 10 {
        return Err("a rule needs between 1 and 10 conditions".into());
    }
    let mut out = Vec::new();
    for entry in list {
        let text = |key: &str|
            entry
                .get(key)
                .and_then(Value::as_str)
                .map(|v| v.trim().to_string())
                .unwrap_or_default();
        let (field, op, value) = (text("field"), text("op"), text("value"));
        if !ai::is_valid_rule_field(&field) {
            return Err(
                format!(
                    "unknown field \"{field}\"; use source, service, severity, title, description, status, assignee, or labels.<key>"
                )
            );
        }
        if !ai::RULE_OPS.contains(&op.as_str()) {
            return Err("op must be equals, not_equals, contains, or starts_with".into());
        }
        if value.is_empty() || value.chars().count() > 200 {
            return Err("each condition needs a value of at most 200 characters".into());
        }
        out.push(ai::RuleCondition { field, op, value });
    }
    Ok(out)
}

pub(crate) async fn list_groups(
    State(state): State<AppState>,
    headers: HeaderMap,
    Query(query): Query<ScanQuery>
) -> Result<Json<Value>, ApiError> {
    let tenant_id = authorized(&headers, &state.api_key)?;
    require_role(&headers, &READERS)?;
    let mode = query.mode.as_deref().unwrap_or("nlp").to_string();
    if mode != "nlp" && mode != "rules" {
        return Err(ApiError::BadRequest("mode must be nlp or rules".into()));
    }
    let hours = query.hours.unwrap_or(72).clamp(1, 720);
    let open_only = query.status.as_deref() != Some("all");
    let (level, tuning) = sensitivity(query.sensitivity.as_deref())?;
    let rows = sqlx
        ::query_as::<_, GroupRelayRow>(
            r#"SELECT id,('RLY-'||lpad(incident_number::text,8,'0')) AS incident_number,title,description,severity,status,source,service,assignee,labels,created_at
           FROM incidents
           WHERE tenant_id=$1 AND source<>'demo' AND merged_into IS NULL AND created_at >= now() - ($2::int * interval '1 hour')
             AND ($3::bool = false OR status<>'resolved')
           ORDER BY created_at DESC LIMIT 500"#
        )
        .bind(tenant_id)
        .bind(hours)
        .bind(open_only)
        .fetch_all(&state.db).await?;

    let mut groups: Vec<Value> = Vec::new();
    let mut grouped = 0usize;
    if mode == "nlp" {
        let docs: Vec<Vec<String>> = rows
            .iter()
            .map(|r| ai::document_tokens(&r.title, &r.description))
            .collect();
        let vectors = ai::tfidf(&docs);
        for members in ai::cluster(&vectors, tuning.group_threshold) {
            let terms = ai::top_terms(&vectors, &members, 3);
            grouped += members.len();
            groups.push(
                json!({
                "label": terms.join(" · "), "kind": "nlp", "top_terms": terms, "size": members.len(),
                "relays": members.iter().map(|&k| member(&rows[k])).collect::<Vec<_>>()
            })
            );
        }
    } else {
        let rules = sqlx
            ::query_as::<_, GroupRuleRow>(
                "SELECT id,name,enabled,position,conditions,group_label,created_at,updated_at FROM relay_group_rules WHERE tenant_id=$1 AND enabled ORDER BY position,created_at"
            )
            .bind(tenant_id)
            .fetch_all(&state.db).await?;
        let parsed: Vec<Vec<ai::RuleCondition>> = rules
            .iter()
            .map(|r| parse_conditions(&r.conditions).unwrap_or_default())
            .collect();
        let mut buckets: HashMap<(usize, String), Vec<usize>> = HashMap::new();
        for (index, row) in rows.iter().enumerate() {
            let view = ai::RelayView {
                source: &row.source,
                service: &row.service,
                severity: &row.severity,
                title: &row.title,
                description: &row.description,
                status: &row.status,
                assignee: row.assignee.as_deref().unwrap_or(""),
                labels: &row.labels,
            };
            if
                let Some(rule_index) = parsed
                    .iter()
                    .position(|conditions| ai::rule_matches(conditions, &view))
            {
                buckets
                    .entry((rule_index, ai::group_label(&rules[rule_index].group_label, &view)))
                    .or_default()
                    .push(index);
            }
        }
        let mut keys: Vec<(usize, String)> = buckets.keys().cloned().collect();
        keys.sort();
        for (rule_index, label) in keys {
            let members = &buckets[&(rule_index, label.clone())];
            grouped += members.len();
            groups.push(
                json!({
                "label": label, "kind": "rules", "rule_id": rules[rule_index].id, "rule_name": rules[rule_index].name, "size": members.len(),
                "relays": members.iter().map(|&k| member(&rows[k])).collect::<Vec<_>>()
            })
            );
        }
    }
    Ok(
        Json(
            json!({
        "mode": mode, "hours": hours, "sensitivity": level, "status": if open_only { "open" } else { "all" },
        "scanned": rows.len(), "ungrouped": rows.len() - grouped, "groups": groups
    })
        )
    )
}

// ---------------------------------------------------------------- group rules

#[derive(Deserialize)]
pub(crate) struct GroupRuleInput {
    name: String,
    #[serde(default = "default_true")]
    enabled: bool,
    conditions: Value,
    group_label: String,
}

fn default_true() -> bool {
    true
}

fn validate_rule(input: &GroupRuleInput) -> Result<(), ApiError> {
    let (name, label) = (input.name.trim(), input.group_label.trim());
    if
        name.is_empty() ||
        name.chars().count() > 120 ||
        label.is_empty() ||
        label.chars().count() > 120
    {
        return Err(
            ApiError::BadRequest(
                "name and group label are required and must be at most 120 characters".into()
            )
        );
    }
    parse_conditions(&input.conditions).map_err(ApiError::BadRequest)?;
    Ok(())
}

const RULE_COLUMNS: &str = "id,name,enabled,position,conditions,group_label,created_at,updated_at";

pub(crate) async fn list_group_rules(
    State(state): State<AppState>,
    headers: HeaderMap
) -> Result<Json<Value>, ApiError> {
    let tenant_id = authorized(&headers, &state.api_key)?;
    require_role(&headers, &READERS)?;
    let rules = sqlx
        ::query_as::<_, GroupRuleRow>(
            &format!(
                "SELECT {RULE_COLUMNS} FROM relay_group_rules WHERE tenant_id=$1 ORDER BY position,created_at"
            )
        )
        .bind(tenant_id)
        .fetch_all(&state.db).await?;
    Ok(Json(json!({ "rules": rules })))
}

pub(crate) async fn create_group_rule(
    State(state): State<AppState>,
    headers: HeaderMap,
    Json(input): Json<GroupRuleInput>
) -> Result<(StatusCode, Json<Value>), ApiError> {
    let tenant_id = authorized(&headers, &state.api_key)?;
    require_role(&headers, &["owner", "admin"])?;
    validate_rule(&input)?;
    let existing: i64 = sqlx
        ::query_scalar("SELECT count(*)::bigint FROM relay_group_rules WHERE tenant_id=$1")
        .bind(tenant_id)
        .fetch_one(&state.db).await?;
    if existing >= 50 {
        return Err(ApiError::BadRequest("a tenant can have at most 50 group rules".into()));
    }
    let rule = sqlx
        ::query_as::<_, GroupRuleRow>(
            &format!(
                "INSERT INTO relay_group_rules(tenant_id,name,enabled,position,conditions,group_label) VALUES($1,$2,$3,(SELECT COALESCE(max(position),-1)+1 FROM relay_group_rules WHERE tenant_id=$1),$4,$5) RETURNING {RULE_COLUMNS}"
            )
        )
        .bind(tenant_id)
        .bind(input.name.trim())
        .bind(input.enabled)
        .bind(&input.conditions)
        .bind(input.group_label.trim())
        .fetch_one(&state.db).await?;
    Ok((StatusCode::CREATED, Json(json!({ "rule": rule }))))
}

pub(crate) async fn update_group_rule(
    State(state): State<AppState>,
    headers: HeaderMap,
    Path(id): Path<Uuid>,
    Json(input): Json<GroupRuleInput>
) -> Result<Json<Value>, ApiError> {
    let tenant_id = authorized(&headers, &state.api_key)?;
    require_role(&headers, &["owner", "admin"])?;
    validate_rule(&input)?;
    let rule = sqlx
        ::query_as::<_, GroupRuleRow>(
            &format!(
                "UPDATE relay_group_rules SET name=$3,enabled=$4,conditions=$5,group_label=$6,updated_at=now() WHERE id=$1 AND tenant_id=$2 RETURNING {RULE_COLUMNS}"
            )
        )
        .bind(id)
        .bind(tenant_id)
        .bind(input.name.trim())
        .bind(input.enabled)
        .bind(&input.conditions)
        .bind(input.group_label.trim())
        .fetch_optional(&state.db).await?
        .ok_or(ApiError::NotFound)?;
    Ok(Json(json!({ "rule": rule })))
}

pub(crate) async fn delete_group_rule(
    State(state): State<AppState>,
    headers: HeaderMap,
    Path(id): Path<Uuid>
) -> Result<StatusCode, ApiError> {
    let tenant_id = authorized(&headers, &state.api_key)?;
    require_role(&headers, &["owner", "admin"])?;
    let result = sqlx
        ::query("DELETE FROM relay_group_rules WHERE id=$1 AND tenant_id=$2")
        .bind(id)
        .bind(tenant_id)
        .execute(&state.db).await?;
    if result.rows_affected() == 0 {
        return Err(ApiError::NotFound);
    }
    Ok(StatusCode::NO_CONTENT)
}

#[derive(Deserialize)]
pub(crate) struct ReorderInput {
    ids: Vec<Uuid>,
}

/// Sets the evaluation order of the rules: the first id is checked first.
pub(crate) async fn reorder_group_rules(
    State(state): State<AppState>,
    headers: HeaderMap,
    Json(input): Json<ReorderInput>
) -> Result<StatusCode, ApiError> {
    let tenant_id = authorized(&headers, &state.api_key)?;
    require_role(&headers, &["owner", "admin"])?;
    if input.ids.is_empty() || input.ids.len() > 50 {
        return Err(ApiError::BadRequest("provide between 1 and 50 rule ids".into()));
    }
    let mut tx = state.db.begin().await?;
    for (position, id) in input.ids.iter().enumerate() {
        sqlx
            ::query(
                "UPDATE relay_group_rules SET position=$3,updated_at=now() WHERE id=$1 AND tenant_id=$2"
            )
            .bind(id)
            .bind(tenant_id)
            .bind(position as i32)
            .execute(&mut *tx).await?;
    }
    tx.commit().await?;
    Ok(StatusCode::NO_CONTENT)
}

// ---------------------------------------------------------------- anomalies

#[derive(sqlx::FromRow)]
struct SlowRow {
    id: Uuid,
    incident_number: String,
    title: String,
    severity: String,
    assignee: Option<String>,
    age_seconds: f64,
    p90: Option<f64>,
    samples: Option<i64>,
}

#[derive(sqlx::FromRow)]
struct NoveltyRow {
    id: Uuid,
    incident_number: String,
    title: String,
    description: String,
    severity: String,
    recent: bool,
}

/// Compares the last hour of relays per key with the previous 168 hours (bucket 0 = the last hour).
fn volume_anomalies(dimension: &str, rows: Vec<(String, i32, i64)>, out: &mut Vec<Value>) {
    let mut series: HashMap<String, Vec<f64>> = HashMap::new();
    for (key, bucket, count) in rows {
        if (0..=168).contains(&bucket) {
            series.entry(key).or_insert_with(|| vec![0.0; 169])[bucket as usize] = count as f64;
        }
    }
    for (key, values) in series {
        let count = values[0];
        let (z, mean) = ai::zscore(count, &values[1..]);
        if count >= 5.0 && z >= 3.0 {
            out.push(
                json!({
                "kind": "volume", "dimension": dimension, "severity": if z >= 6.0 { "high" } else { "medium" },
                "title": format!("Unusual volume from {dimension} \"{key}\""),
                "detail": format!("{count:.0} relays in the last hour; usually about {mean:.1} per hour (z-score {z:.1})."),
                "subject": key, "score": z
            })
            );
        }
    }
}

pub(crate) async fn list_anomalies(
    State(state): State<AppState>,
    headers: HeaderMap,
    Query(query): Query<ScanQuery>
) -> Result<Json<Value>, ApiError> {
    let tenant_id = authorized(&headers, &state.api_key)?;
    require_role(&headers, &READERS)?;
    let hours = query.hours.unwrap_or(24).clamp(1, 168);
    let mut anomalies: Vec<Value> = Vec::new();
    let mut notes: Vec<String> = Vec::new();

    // 1. volume spikes, by source and by service
    let by_source = sqlx
        ::query_as::<_, (String, i32, i64)>(
            r#"SELECT COALESCE(NULLIF(source,''),'unknown'),floor(extract(epoch FROM (now()-created_at))/3600)::int,count(*)::bigint
           FROM incidents WHERE tenant_id=$1 AND source<>'demo' AND merged_into IS NULL AND created_at >= now() - interval '169 hours' GROUP BY 1,2"#
        )
        .bind(tenant_id)
        .fetch_all(&state.db).await?;
    volume_anomalies("source", by_source, &mut anomalies);
    let by_service = sqlx
        ::query_as::<_, (String, i32, i64)>(
            r#"SELECT service,floor(extract(epoch FROM (now()-created_at))/3600)::int,count(*)::bigint
           FROM incidents WHERE tenant_id=$1 AND source<>'demo' AND merged_into IS NULL AND service<>'' AND created_at >= now() - interval '169 hours' GROUP BY 1,2"#
        )
        .bind(tenant_id)
        .fetch_all(&state.db).await?;
    volume_anomalies("service", by_service, &mut anomalies);

    // 2. unacknowledged for much longer than relays of the same severity usually are
    let slow = sqlx
        ::query_as::<_, SlowRow>(
            r#"WITH p AS (
               SELECT severity,(percentile_cont(0.9) WITHIN GROUP (ORDER BY (extract(epoch FROM (acknowledged_at-created_at)))::float8))::float8 AS p90,count(*)::bigint AS n
               FROM incidents WHERE tenant_id=$1 AND source<>'demo' AND merged_into IS NULL AND acknowledged_at IS NOT NULL AND created_at >= now() - interval '30 days'
               GROUP BY severity)
           SELECT i.id,('RLY-'||lpad(i.incident_number::text,8,'0')) AS incident_number,i.title,i.severity,i.assignee,
                  extract(epoch FROM (now()-i.created_at))::float8 AS age_seconds,p.p90 AS p90,p.n AS samples
           FROM incidents i LEFT JOIN p ON p.severity=i.severity
           WHERE i.tenant_id=$1 AND i.source<>'demo' AND i.merged_into IS NULL AND i.status='triggered'
           ORDER BY i.created_at ASC LIMIT 200"#
        )
        .bind(tenant_id)
        .fetch_all(&state.db).await?;
    for row in slow {
        let threshold = match (row.p90, row.samples) {
            (Some(p90), Some(samples)) if samples >= 5 => (p90 * 2.0).max(300.0),
            _ => 1800.0,
        };
        if row.age_seconds > threshold {
            let detail = match (row.p90, row.samples) {
                (Some(p90), Some(samples)) if samples >= 5 =>
                    format!(
                        "Unacknowledged for {:.0} min. {} relays are usually acknowledged within {:.0} min (90th percentile of {samples} recent relays).",
                        row.age_seconds / 60.0,
                        row.severity,
                        p90 / 60.0
                    ),
                _ =>
                    format!(
                        "Unacknowledged for {:.0} min, and there is not yet enough history to compare against.",
                        row.age_seconds / 60.0
                    ),
            };
            anomalies.push(
                json!({
                "kind": "slow_ack", "severity": if row.severity == "critical" || row.severity == "error" { "high" } else { "medium" },
                "title": format!("{} has not been acknowledged", row.incident_number), "detail": detail,
                "subject": row.title, "score": row.age_seconds / threshold, "relay": { "id": row.id, "incident_number": row.incident_number, "title": row.title, "assignee": row.assignee }
            })
            );
        }
    }

    // 3. relays unlike anything seen in the previous 30 days
    let rows = sqlx
        ::query_as::<_, NoveltyRow>(
            r#"SELECT id,('RLY-'||lpad(incident_number::text,8,'0')) AS incident_number,title,description,severity,
                  (created_at >= now() - ($2::int * interval '1 hour')) AS recent
           FROM incidents WHERE tenant_id=$1 AND source<>'demo' AND merged_into IS NULL AND created_at >= now() - interval '30 days'
           ORDER BY created_at DESC LIMIT 2000"#
        )
        .bind(tenant_id)
        .bind(hours)
        .fetch_all(&state.db).await?;
    let history: Vec<usize> = rows
        .iter()
        .enumerate()
        .filter(|(_, r)| !r.recent)
        .map(|(i, _)| i)
        .collect();
    if history.len() < 20 {
        notes.push(
            "Unfamiliar-relay detection needs at least 20 earlier relays to compare against; it will start working as history builds up.".to_string()
        );
    } else {
        let docs: Vec<Vec<String>> = rows
            .iter()
            .map(|r| ai::document_tokens(&r.title, &r.description))
            .collect();
        let vectors = ai::tfidf(&docs);
        for (index, row) in rows
            .iter()
            .enumerate()
            .filter(|(_, r)| r.recent)
            .take(200) {
            if vectors[index].is_empty() {
                continue;
            }
            let closest = history
                .iter()
                .map(|&h| ai::cosine(&vectors[index], &vectors[h]))
                .fold(0.0, f64::max);
            if closest < 0.2 {
                anomalies.push(
                    json!({
                    "kind": "unfamiliar", "severity": if row.severity == "critical" { "high" } else { "medium" },
                    "title": format!("{} looks new", row.incident_number),
                    "detail": format!("Unlike any relay in the previous 30 days (closest match {:.0}%). This may be a new kind of problem.", closest * 100.0),
                    "subject": row.title, "score": 1.0 - closest,
                    "relay": { "id": row.id, "incident_number": row.incident_number, "title": row.title }
                })
                );
            }
        }
    }

    anomalies.sort_by(|a, b|
        b["score"].as_f64().partial_cmp(&a["score"].as_f64()).unwrap_or(std::cmp::Ordering::Equal)
    );
    anomalies.truncate(50);
    Ok(Json(json!({ "hours": hours, "anomalies": anomalies, "notes": notes })))
}

//! Automated routing.
//!
//! A routing rule gives a route to a **new relay that arrived without one**. It never replaces a route chosen by
//! the sender, so a rule can only add paging that would not otherwise have happened. Each rule is `off`,
//! `dry_run` (recorded, nothing changes), or `active`. An active rule that routes `hourly_limit` relays within an
//! hour switches itself to dry run (the circuit breaker) and notifies the owners. Every decision, including dry
//! runs, is logged and can be reviewed per relay, and a person can change or revert any relay's route.
//!
//! Evaluating rules can never make things worse than today: any failure leaves the relay exactly as it arrived.

use axum::{ extract::{ Path, Query, State }, http::{ HeaderMap, StatusCode }, Json };
use chrono::{ DateTime, Utc };
use lettre::{
    message::{ header::ContentType, Mailbox },
    AsyncSmtpTransport,
    AsyncTransport,
    Message,
    Tokio1Executor,
};
use serde::{ Deserialize, Serialize };
use serde_json::{ json, Value };
use sqlx::PgPool;
use std::{ collections::HashMap, env, sync::atomic::{ AtomicI64, Ordering } };
use uuid::Uuid;

use crate::intelligence as ai;
use crate::relay_intelligence::parse_conditions;
use crate::relay_workflow::acting;
use crate::{ authorized, require_role, ApiError, AppState };

const MANAGERS: [&str; 2] = ["owner", "admin"];

// ---------------------------------------------------------------- pure helpers

/// True when a rule has already routed as many relays this hour as it is allowed to.
pub fn should_trip(recent_applied: i64, hourly_limit: i32) -> bool {
    recent_applied >= i64::from(hourly_limit)
}

/// The most events falling inside any single rolling hour. `times` need not be sorted.
pub fn peak_per_hour(times: &[DateTime<Utc>]) -> usize {
    let mut sorted: Vec<i64> = times
        .iter()
        .map(|t| t.timestamp())
        .collect();
    sorted.sort_unstable();
    let (mut best, mut start) = (0usize, 0usize);
    for end in 0..sorted.len() {
        while sorted[end] - sorted[start] >= 3600 {
            start += 1;
        }
        best = best.max(end - start + 1);
    }
    best
}

/// A limit with headroom over what a replay saw: double the peak, never below 10.
pub fn suggested_limit(peak: usize) -> i32 {
    (peak * 2).max(10).min(10_000) as i32
}

// ---------------------------------------------------------------- types

/// What the rule engine needs to know about a relay that has just been created.
pub struct NewRelay<'a> {
    pub id: Uuid,
    pub incident_number: &'a str,
    pub title: &'a str,
    pub description: &'a str,
    pub severity: &'a str,
    pub source: &'a str,
    pub service: &'a str,
    pub labels: &'a Value,
}

#[derive(Serialize, sqlx::FromRow)]
struct RuleRow {
    id: Uuid,
    name: String,
    mode: String,
    position: i32,
    conditions: Value,
    route_id: Option<Uuid>,
    hourly_limit: i32,
    tripped_at: Option<DateTime<Utc>>,
    activated_at: Option<DateTime<Utc>>,
    first_fired_notified: bool,
    created_by: String,
    created_at: DateTime<Utc>,
    updated_at: DateTime<Utc>,
}

const RULE_COLUMNS: &str =
    "id,name,mode,position,conditions,route_id,hourly_limit,tripped_at,activated_at,first_fired_notified,created_by,created_at,updated_at";

#[derive(Serialize, Default)]
struct RuleStats {
    applied_24h: i64,
    would_apply_24h: i64,
    failed_24h: i64,
    applied_1h: i64,
}

#[derive(Serialize)]
struct RuleWithStats {
    #[serde(flatten)]
    rule: RuleRow,
    route_name: Option<String>,
    stats: RuleStats,
}

#[derive(Serialize, sqlx::FromRow)]
struct DecisionRow {
    id: Uuid,
    incident_id: Uuid,
    incident_number: String,
    incident_title: String,
    rule_id: Option<Uuid>,
    rule_name: String,
    kind: String,
    outcome: String,
    from_route: Option<String>,
    to_route: Option<String>,
    from_route_id: Option<Uuid>,
    to_route_id: Option<Uuid>,
    reason: String,
    actor: String,
    created_at: DateTime<Utc>,
}

const DECISION_SELECT: &str =
    r#"SELECT d.id,d.incident_id,('RLY-'||lpad(i.incident_number::text,8,'0')) AS incident_number,i.title AS incident_title,
        d.rule_id,d.rule_name,d.kind,d.outcome,pf.name AS from_route,pt.name AS to_route,d.from_route_id,d.to_route_id,d.reason,d.actor,d.created_at
    FROM routing_decisions d JOIN incidents i ON i.id=d.incident_id
    LEFT JOIN escalation_policies pf ON pf.id=d.from_route_id LEFT JOIN escalation_policies pt ON pt.id=d.to_route_id"#;

// ---------------------------------------------------------------- the ingest hook

#[allow(clippy::too_many_arguments)]
pub(crate) async fn record(
    db: &PgPool,
    tenant_id: Uuid,
    incident_id: Uuid,
    rule: Option<(&Uuid, &str)>,
    kind: &str,
    outcome: &str,
    from: Option<Uuid>,
    to: Option<Uuid>,
    reason: &str,
    actor: &str
) -> Result<(), sqlx::Error> {
    sqlx
        ::query(
            "INSERT INTO routing_decisions(tenant_id,incident_id,rule_id,rule_name,kind,outcome,from_route_id,to_route_id,reason,actor) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)"
        )
        .bind(tenant_id)
        .bind(incident_id)
        .bind(rule.map(|r| *r.0))
        .bind(rule.map(|r| r.1).unwrap_or(""))
        .bind(kind)
        .bind(outcome)
        .bind(from)
        .bind(to)
        .bind(reason)
        .bind(actor)
        .execute(db).await?;
    Ok(())
}

async fn timeline(
    db: &PgPool,
    incident_id: Uuid,
    kind: &str,
    actor: &str,
    note: &str
) -> Result<(), sqlx::Error> {
    sqlx
        ::query("INSERT INTO incident_events (incident_id,kind,actor,note) VALUES ($1,$2,$3,$4)")
        .bind(incident_id)
        .bind(kind)
        .bind(actor)
        .bind(note)
        .execute(db).await?;
    Ok(())
}

/// Called for a relay that was just created without a route. Returns the route an active rule gave it, if any.
/// Dry-run rules only log what they would have done and never stop later rules from applying.
pub async fn apply_rules(
    db: &PgPool,
    tenant_id: Uuid,
    relay: &NewRelay<'_>
) -> Result<Option<Uuid>, sqlx::Error> {
    let rules = sqlx
        ::query_as::<_, RuleRow>(
            &format!(
                "SELECT {RULE_COLUMNS} FROM routing_rules WHERE tenant_id=$1 AND mode<>'off' ORDER BY position,created_at"
            )
        )
        .bind(tenant_id)
        .fetch_all(db).await?;
    if rules.is_empty() {
        return Ok(None);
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
        let rule_ref = Some((&rule.id, rule.name.as_str()));
        let Some((route_id, route_name, _)) = target else {
            record(
                db,
                tenant_id,
                relay.id,
                rule_ref,
                "rule",
                "failed",
                None,
                rule.route_id,
                "the rule's route no longer exists or has no steps",
                "routing rule"
            ).await?;
            continue;
        };
        if rule.mode == "dry_run" {
            record(
                db,
                tenant_id,
                relay.id,
                rule_ref,
                "rule",
                "would_apply",
                None,
                Some(route_id),
                "dry run: nothing was changed",
                "routing rule"
            ).await?;
            continue;
        }
        // active: the circuit breaker first
        let recent: i64 = sqlx
            ::query_scalar(
                "SELECT count(*)::bigint FROM routing_decisions WHERE rule_id=$1 AND outcome='applied' AND created_at > now() - interval '1 hour'"
            )
            .bind(rule.id)
            .fetch_one(db).await?;
        if should_trip(recent, rule.hourly_limit) {
            let tripped = sqlx
                ::query(
                    "UPDATE routing_rules SET mode='dry_run',tripped_at=now(),updated_at=now() WHERE id=$1 AND mode='active'"
                )
                .bind(rule.id)
                .execute(db).await?
                .rows_affected();
            record(
                db,
                tenant_id,
                relay.id,
                rule_ref,
                "rule",
                "skipped",
                None,
                Some(route_id),
                "circuit breaker: the rule reached its hourly limit and was switched to dry run",
                "routing rule"
            ).await?;
            if tripped > 0 {
                queue_notice(
                    db,
                    tenant_id,
                    "routing_breaker",
                    &format!("[RelayOps] Routing rule \"{}\" switched to dry run", rule.name),
                    &format!(
                        "The routing rule \"{}\" had routed {} relays in the last hour, which reached its limit of {}. It has been switched to dry run, so it no longer changes any routes. Review it under Routing rules, and set it back to Active when you are satisfied (raise the limit if this volume is expected).",
                        rule.name,
                        recent,
                        rule.hourly_limit
                    )
                ).await?;
            }
            continue;
        }
        let changed = sqlx
            ::query(
                "UPDATE incidents SET escalation_policy_id=$3 WHERE id=$1 AND tenant_id=$2 AND escalation_policy_id IS NULL"
            )
            .bind(relay.id)
            .bind(tenant_id)
            .bind(route_id)
            .execute(db).await?
            .rows_affected();
        if changed == 0 {
            continue; // someone gave the relay a route in the meantime; theirs wins
        }
        record(
            db,
            tenant_id,
            relay.id,
            rule_ref,
            "rule",
            "applied",
            None,
            Some(route_id),
            "matched the rule's conditions",
            "routing rule"
        ).await?;
        timeline(
            db,
            relay.id,
            "routed",
            "routing rule",
            &format!("Routed to \"{route_name}\" by the rule \"{}\"", rule.name)
        ).await?;
        let first = sqlx
            ::query(
                "UPDATE routing_rules SET first_fired_notified=true WHERE id=$1 AND first_fired_notified=false"
            )
            .bind(rule.id)
            .execute(db).await?
            .rows_affected();
        if first > 0 {
            queue_notice(
                db,
                tenant_id,
                "routing_first_fire",
                &format!("[RelayOps] Routing rule \"{}\" routed its first relay", rule.name),
                &format!(
                    "The routing rule \"{}\" is Active and has just routed {} (\"{}\") to the route \"{}\". Every routing is recorded and can be reverted from the relay. This notice is sent once per activation.",
                    rule.name,
                    relay.incident_number,
                    relay.title,
                    route_name
                )
            ).await?;
        }
        return Ok(Some(route_id));
    }
    Ok(None)
}

// ---------------------------------------------------------------- owner notices

pub async fn queue_notice(
    db: &PgPool,
    tenant_id: Uuid,
    kind: &str,
    subject: &str,
    body: &str
) -> Result<(), sqlx::Error> {
    sqlx
        ::query("INSERT INTO system_notices(tenant_id,kind,subject,body) VALUES($1,$2,$3,$4)")
        .bind(tenant_id)
        .bind(kind)
        .bind(subject)
        .bind(body)
        .execute(db).await?;
    Ok(())
}

async fn send_notice_email(to: &str, subject: &str, body: &str) -> Result<(), String> {
    let smtp_url = env::var("SMTP_URL").map_err(|_| "SMTP_URL is not configured".to_string())?;
    let from: Mailbox = env
        ::var("SMTP_FROM")
        .map_err(|_| "SMTP_FROM is not configured".to_string())?
        .parse()
        .map_err(|e| format!("invalid SMTP_FROM: {e}"))?;
    let to: Mailbox = to.parse().map_err(|e| format!("invalid owner e-mail address: {e}"))?;
    let message = Message::builder()
        .from(from)
        .to(to)
        .subject(subject)
        .header(ContentType::TEXT_PLAIN)
        .body(body.to_string())
        .map_err(|e| format!("could not build email: {e}"))?;
    let sender = AsyncSmtpTransport::<Tokio1Executor>
        ::from_url(&smtp_url)
        .map_err(|e| format!("invalid SMTP_URL: {e}"))?
        .build();
    sender
        .send(message).await
        .map(|_| ())
        .map_err(|e| format!("SMTP delivery failed: {e}"))
}

static LAST_CLEANUP: AtomicI64 = AtomicI64::new(0);

/// Run on every worker tick: e-mails due notices to the tenant's active owner logins, and once an hour deletes
/// routing decisions and notices older than 90 days. A notice is claimed with a short lease so two workers never send it twice.
pub async fn process_system_notices(db: &PgPool) -> Result<(), sqlx::Error> {
    let now = Utc::now().timestamp();
    if now - LAST_CLEANUP.load(Ordering::Relaxed) > 3600 {
        LAST_CLEANUP.store(now, Ordering::Relaxed);
        sqlx
            ::query("DELETE FROM routing_decisions WHERE created_at < now() - interval '90 days'")
            .execute(db).await?;
        sqlx
            ::query("DELETE FROM system_notices WHERE created_at < now() - interval '90 days'")
            .execute(db).await?;
    }
    let due = sqlx
        ::query_as::<_, (Uuid, Uuid, String, String, i32)>(
            r#"UPDATE system_notices SET attempts=attempts+1,next_attempt_at=now()+interval '2 minutes'
           WHERE id IN (SELECT id FROM system_notices WHERE status='pending' AND next_attempt_at<=now() ORDER BY created_at LIMIT 10 FOR UPDATE SKIP LOCKED)
           RETURNING id,tenant_id,subject,body,attempts"#
        )
        .fetch_all(db).await?;
    for (id, tenant_id, subject, body, attempts) in due {
        let owners = sqlx
            ::query_scalar::<_, String>(
                "SELECT email FROM tenant_users WHERE tenant_id=$1 AND role='owner' AND active AND NOT is_product_owner AND btrim(email)<>''"
            )
            .bind(tenant_id)
            .fetch_all(db).await?;
        if owners.is_empty() {
            sqlx
                ::query(
                    "UPDATE system_notices SET status='failed',last_error='no active owner login has an e-mail address' WHERE id=$1"
                )
                .bind(id)
                .execute(db).await?;
            continue;
        }
        let mut errors: Vec<String> = Vec::new();
        for owner in &owners {
            if let Err(error) = send_notice_email(owner, &subject, &body).await {
                errors.push(format!("{owner}: {error}"));
            }
        }
        if errors.len() < owners.len() {
            sqlx
                ::query(
                    "UPDATE system_notices SET status='sent',sent_at=now(),last_error=$2 WHERE id=$1"
                )
                .bind(id)
                .bind(errors.join("; "))
                .execute(db).await?;
        } else {
            let give_up = attempts >= 5 || errors.iter().any(|e| e.contains("is not configured"));
            sqlx
                ::query(
                    "UPDATE system_notices SET status=CASE WHEN $3 THEN 'failed' ELSE 'pending' END,last_error=$2,next_attempt_at=now()+(($4::int*$4::int)*interval '1 minute') WHERE id=$1"
                )
                .bind(id)
                .bind(errors.join("; "))
                .bind(give_up)
                .bind(attempts)
                .execute(db).await?;
        }
    }
    Ok(())
}

#[derive(Serialize, sqlx::FromRow)]
struct NoticeRow {
    id: Uuid,
    kind: String,
    subject: String,
    body: String,
    status: String,
    last_error: String,
    created_at: DateTime<Utc>,
    sent_at: Option<DateTime<Utc>>,
}

pub(crate) async fn list_notices(
    State(state): State<AppState>,
    headers: HeaderMap
) -> Result<Json<Value>, ApiError> {
    let tenant_id = authorized(&headers, &state.api_key)?;
    require_role(&headers, &MANAGERS)?;
    let notices = sqlx
        ::query_as::<_, NoticeRow>(
            "SELECT id,kind,subject,body,status,last_error,created_at,sent_at FROM system_notices WHERE tenant_id=$1 ORDER BY created_at DESC LIMIT 50"
        )
        .bind(tenant_id)
        .fetch_all(&state.db).await?;
    Ok(Json(json!({ "notices": notices })))
}

// ---------------------------------------------------------------- rules

#[derive(Deserialize)]
pub(crate) struct RuleInput {
    name: String,
    #[serde(default = "default_mode")]
    mode: String,
    conditions: Value,
    #[serde(default)]
    route_id: Option<Uuid>,
    #[serde(default)]
    hourly_limit: Option<i32>,
}

fn default_mode() -> String {
    "dry_run".into()
}

async fn validate_rule(db: &PgPool, tenant_id: Uuid, input: &RuleInput) -> Result<(), ApiError> {
    let name = input.name.trim();
    if name.is_empty() || name.chars().count() > 120 {
        return Err(
            ApiError::BadRequest(
                "the rule name is required and may be at most 120 characters".into()
            )
        );
    }
    if !["off", "dry_run", "active"].contains(&input.mode.as_str()) {
        return Err(ApiError::BadRequest("mode must be off, dry_run, or active".into()));
    }
    if !(1..=10_000).contains(&input.hourly_limit.unwrap_or(60)) {
        return Err(ApiError::BadRequest("the hourly limit must be between 1 and 10000".into()));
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
                return Err(ApiError::BadRequest("that relay route does not exist".into()));
            }
            Some(0) if input.mode == "active" => {
                return Err(
                    ApiError::BadRequest(
                        "an active rule needs a route with at least one step".into()
                    )
                );
            }
            _ => {}
        }
    } else if input.mode == "active" {
        return Err(ApiError::BadRequest("an active rule needs a relay route".into()));
    }
    Ok(())
}

pub(crate) async fn list_rules(
    State(state): State<AppState>,
    headers: HeaderMap
) -> Result<Json<Value>, ApiError> {
    let tenant_id = authorized(&headers, &state.api_key)?;
    require_role(&headers, &MANAGERS)?;
    let rules = sqlx
        ::query_as::<_, RuleRow>(
            &format!(
                "SELECT {RULE_COLUMNS} FROM routing_rules WHERE tenant_id=$1 ORDER BY position,created_at"
            )
        )
        .bind(tenant_id)
        .fetch_all(&state.db).await?;
    let counts = sqlx
        ::query_as::<_, (Uuid, i64, i64, i64, i64)>(
            r#"SELECT rule_id,
                  count(*) FILTER (WHERE outcome='applied')::bigint,
                  count(*) FILTER (WHERE outcome='would_apply')::bigint,
                  count(*) FILTER (WHERE outcome='failed')::bigint,
                  count(*) FILTER (WHERE outcome='applied' AND created_at > now() - interval '1 hour')::bigint
           FROM routing_decisions WHERE tenant_id=$1 AND rule_id IS NOT NULL AND created_at > now() - interval '24 hours' GROUP BY rule_id"#
        )
        .bind(tenant_id)
        .fetch_all(&state.db).await?;
    let stats: HashMap<Uuid, RuleStats> = counts
        .into_iter()
        .map(|(id, a, w, f, h)| (
            id,
            RuleStats { applied_24h: a, would_apply_24h: w, failed_24h: f, applied_1h: h },
        ))
        .collect();
    let names: HashMap<Uuid, String> = sqlx
        ::query_as::<_, (Uuid, String)>(
            "SELECT id,name FROM escalation_policies WHERE tenant_id=$1"
        )
        .bind(tenant_id)
        .fetch_all(&state.db).await?
        .into_iter()
        .collect();
    let out: Vec<RuleWithStats> = rules
        .into_iter()
        .map(|rule| {
            let route_name = rule.route_id.and_then(|id| names.get(&id).cloned());
            let stats = stats
                .get(&rule.id)
                .map(|s| RuleStats {
                    applied_24h: s.applied_24h,
                    would_apply_24h: s.would_apply_24h,
                    failed_24h: s.failed_24h,
                    applied_1h: s.applied_1h,
                })
                .unwrap_or_default();
            RuleWithStats { rule, route_name, stats }
        })
        .collect();
    Ok(Json(json!({ "rules": out })))
}

pub(crate) async fn create_rule(
    State(state): State<AppState>,
    headers: HeaderMap,
    Json(input): Json<RuleInput>
) -> Result<(StatusCode, Json<Value>), ApiError> {
    let tenant_id = authorized(&headers, &state.api_key)?;
    require_role(&headers, &MANAGERS)?;
    validate_rule(&state.db, tenant_id, &input).await?;
    let existing: i64 = sqlx
        ::query_scalar("SELECT count(*)::bigint FROM routing_rules WHERE tenant_id=$1")
        .bind(tenant_id)
        .fetch_one(&state.db).await?;
    if existing >= 50 {
        return Err(ApiError::BadRequest("a tenant can have at most 50 routing rules".into()));
    }
    let me = acting(&state.db, &headers, tenant_id).await?;
    let rule = sqlx
        ::query_as::<_, RuleRow>(
            &format!(
                "INSERT INTO routing_rules(tenant_id,name,mode,position,conditions,route_id,hourly_limit,created_by,activated_at)
         VALUES($1,$2,$3,(SELECT COALESCE(max(position),-1)+1 FROM routing_rules WHERE tenant_id=$1),$4,$5,$6,$7,CASE WHEN $3='active' THEN now() ELSE NULL END) RETURNING {RULE_COLUMNS}"
            )
        )
        .bind(tenant_id)
        .bind(input.name.trim())
        .bind(&input.mode)
        .bind(&input.conditions)
        .bind(input.route_id)
        .bind(input.hourly_limit.unwrap_or(60))
        .bind(&me.label)
        .fetch_one(&state.db).await?;
    Ok((StatusCode::CREATED, Json(json!({ "rule": rule }))))
}

pub(crate) async fn update_rule(
    State(state): State<AppState>,
    headers: HeaderMap,
    Path(id): Path<Uuid>,
    Json(input): Json<RuleInput>
) -> Result<Json<Value>, ApiError> {
    let tenant_id = authorized(&headers, &state.api_key)?;
    require_role(&headers, &MANAGERS)?;
    validate_rule(&state.db, tenant_id, &input).await?;
    // switching a rule to active starts a fresh activation: the breaker is cleared and the first-fire notice re-arms
    let rule = sqlx
        ::query_as::<_, RuleRow>(
            &format!(
                "UPDATE routing_rules SET name=$3,mode=$4,conditions=$5,route_id=$6,hourly_limit=$7,
            activated_at=CASE WHEN $4='active' AND mode<>'active' THEN now() ELSE activated_at END,
            first_fired_notified=CASE WHEN $4='active' AND mode<>'active' THEN false ELSE first_fired_notified END,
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
        .bind(input.route_id)
        .bind(input.hourly_limit.unwrap_or(60))
        .fetch_optional(&state.db).await?
        .ok_or(ApiError::NotFound)?;
    Ok(Json(json!({ "rule": rule })))
}

pub(crate) async fn delete_rule(
    State(state): State<AppState>,
    headers: HeaderMap,
    Path(id): Path<Uuid>
) -> Result<StatusCode, ApiError> {
    let tenant_id = authorized(&headers, &state.api_key)?;
    require_role(&headers, &MANAGERS)?;
    let result = sqlx
        ::query("DELETE FROM routing_rules WHERE id=$1 AND tenant_id=$2")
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

pub(crate) async fn reorder_rules(
    State(state): State<AppState>,
    headers: HeaderMap,
    Json(input): Json<ReorderInput>
) -> Result<StatusCode, ApiError> {
    let tenant_id = authorized(&headers, &state.api_key)?;
    require_role(&headers, &MANAGERS)?;
    if input.ids.is_empty() || input.ids.len() > 50 {
        return Err(ApiError::BadRequest("provide between 1 and 50 rule ids".into()));
    }
    let mut tx = state.db.begin().await?;
    for (position, id) in input.ids.iter().enumerate() {
        sqlx
            ::query(
                "UPDATE routing_rules SET position=$3,updated_at=now() WHERE id=$1 AND tenant_id=$2"
            )
            .bind(id)
            .bind(tenant_id)
            .bind(position as i32)
            .execute(&mut *tx).await?;
    }
    tx.commit().await?;
    Ok(StatusCode::NO_CONTENT)
}

// ---------------------------------------------------------------- replay

#[derive(Deserialize)]
pub(crate) struct ReplayInput {
    conditions: Value,
    #[serde(default)]
    days: Option<i32>,
}

#[derive(sqlx::FromRow)]
struct ReplayRow {
    id: Uuid,
    incident_number: String,
    title: String,
    description: String,
    severity: String,
    source: String,
    service: String,
    assignee: Option<String>,
    labels: Value,
    created_at: DateTime<Utc>,
}

/// Shows what a rule's conditions would have matched among recent relays, without changing anything.
/// Only relays that currently have no route are considered, since those are the ones a rule can act on.
pub(crate) async fn replay_rule(
    State(state): State<AppState>,
    headers: HeaderMap,
    Json(input): Json<ReplayInput>
) -> Result<Json<Value>, ApiError> {
    let tenant_id = authorized(&headers, &state.api_key)?;
    require_role(&headers, &MANAGERS)?;
    let days = input.days.unwrap_or(7).clamp(1, 30);
    let conditions = parse_conditions(&input.conditions).map_err(ApiError::BadRequest)?;
    let rows = sqlx
        ::query_as::<_, ReplayRow>(
            r#"SELECT id,('RLY-'||lpad(incident_number::text,8,'0')) AS incident_number,title,description,severity,source,service,assignee,labels,created_at
           FROM incidents WHERE tenant_id=$1 AND source<>'demo' AND merged_into IS NULL AND escalation_policy_id IS NULL AND created_at >= now() - ($2::int * interval '1 day')
           ORDER BY created_at DESC LIMIT 2000"#
        )
        .bind(tenant_id)
        .bind(days)
        .fetch_all(&state.db).await?;
    let window_total: i64 = sqlx
        ::query_scalar(
            "SELECT count(*)::bigint FROM incidents WHERE tenant_id=$1 AND source<>'demo' AND merged_into IS NULL AND created_at >= now() - ($2::int * interval '1 day')"
        )
        .bind(tenant_id)
        .bind(days)
        .fetch_one(&state.db).await?;
    let matched: Vec<&ReplayRow> = rows
        .iter()
        .filter(|r| {
            let view = ai::RelayView {
                source: &r.source,
                service: &r.service,
                severity: &r.severity,
                title: &r.title,
                description: &r.description,
                status: "triggered",
                assignee: "",
                labels: &r.labels,
            };
            ai::rule_matches(&conditions, &view)
        })
        .collect();
    let peak = peak_per_hour(
        &matched
            .iter()
            .map(|r| r.created_at)
            .collect::<Vec<_>>()
    );
    let mut by_severity: HashMap<&str, usize> = HashMap::new();
    let mut by_assignee: HashMap<&str, usize> = HashMap::new();
    for r in &matched {
        *by_severity.entry(r.severity.as_str()).or_insert(0) += 1;
        *by_assignee.entry(r.assignee.as_deref().unwrap_or("unassigned")).or_insert(0) += 1;
    }
    let mut assignees: Vec<(&str, usize)> = by_assignee.into_iter().collect();
    assignees.sort_by(|a, b| b.1.cmp(&a.1).then(a.0.cmp(b.0)));
    let samples: Vec<Value> = matched
        .iter()
        .take(15)
        .map(
            |r|
                json!({ "id": r.id, "incident_number": r.incident_number, "title": r.title, "severity": r.severity, "service": r.service, "assignee": r.assignee, "created_at": r.created_at })
        )
        .collect();
    Ok(
        Json(
            json!({
        "days": days, "relays_in_window": window_total, "unrouted_scanned": rows.len(), "matched": matched.len(),
        "peak_per_hour": peak, "suggested_hourly_limit": suggested_limit(peak),
        "by_severity": by_severity, "top_assignees": assignees.into_iter().take(5).map(|(h, n)| json!({ "handle": h, "relays": n })).collect::<Vec<_>>(),
        "samples": samples,
        "note": "Only relays that currently have no route are scanned, because those are the ones a rule can act on."
    })
        )
    )
}

// ---------------------------------------------------------------- decisions, per relay and overall

#[derive(Deserialize)]
pub(crate) struct DecisionQuery {
    rule_id: Option<Uuid>,
    outcome: Option<String>,
    days: Option<i32>,
}

pub(crate) async fn list_decisions(
    State(state): State<AppState>,
    headers: HeaderMap,
    Query(query): Query<DecisionQuery>
) -> Result<Json<Value>, ApiError> {
    let tenant_id = authorized(&headers, &state.api_key)?;
    require_role(&headers, &MANAGERS)?;
    let days = query.days.unwrap_or(7).clamp(1, 90);
    let rows = sqlx
        ::query_as::<_, DecisionRow>(
            &format!(
                "{DECISION_SELECT} WHERE d.tenant_id=$1 AND ($2::uuid IS NULL OR d.rule_id=$2) AND ($3::text IS NULL OR d.outcome=$3) AND d.created_at >= now() - ($4::int * interval '1 day') ORDER BY d.created_at DESC LIMIT 200"
            )
        )
        .bind(tenant_id)
        .bind(query.rule_id)
        .bind(query.outcome.as_deref())
        .bind(days)
        .fetch_all(&state.db).await?;
    Ok(Json(json!({ "days": days, "decisions": rows })))
}

/// Why a relay has the route it has: its decision history and current route. Open to anyone who can see the relay.
pub(crate) async fn incident_routing(
    State(state): State<AppState>,
    headers: HeaderMap,
    Path(id): Path<Uuid>
) -> Result<Json<Value>, ApiError> {
    let tenant_id = authorized(&headers, &state.api_key)?;
    let current = sqlx
        ::query_as::<_, (Option<Uuid>, Option<String>, String)>(
            "SELECT i.escalation_policy_id,p.name,i.status FROM incidents i LEFT JOIN escalation_policies p ON p.id=i.escalation_policy_id WHERE i.id=$1 AND i.tenant_id=$2"
        )
        .bind(id)
        .bind(tenant_id)
        .fetch_optional(&state.db).await?
        .ok_or(ApiError::NotFound)?;
    let decisions = sqlx
        ::query_as::<_, DecisionRow>(
            &format!(
                "{DECISION_SELECT} WHERE d.incident_id=$1 AND d.tenant_id=$2 ORDER BY d.created_at DESC LIMIT 50"
            )
        )
        .bind(id)
        .bind(tenant_id)
        .fetch_all(&state.db).await?;
    // the latest applied change can be undone while the relay still has the route it set
    let revertible =
        decisions
            .iter()
            .find(|d| d.outcome == "applied")
            .map(|d| d.to_route_id == current.0)
            .unwrap_or(false) && current.2 != "resolved";
    Ok(
        Json(
            json!({ "route_id": current.0, "route_name": current.1, "status": current.2, "can_revert": revertible, "decisions": decisions })
        )
    )
}

// ---------------------------------------------------------------- manual reroute and revert

/// Stops the relay's active escalation, then (when it is still triggered and has a route) starts it again from step one.
async fn restart_escalation(
    conn: &mut sqlx::PgConnection,
    tenant_id: Uuid,
    incident_id: Uuid
) -> Result<(), sqlx::Error> {
    sqlx
        ::query(
            "UPDATE incident_escalations SET status='cancelled',updated_at=now() WHERE tenant_id=$1 AND incident_id=$2 AND status='active'"
        )
        .bind(tenant_id)
        .bind(incident_id)
        .execute(&mut *conn).await?;
    sqlx
        ::query(
            r#"INSERT INTO incident_escalations (tenant_id,incident_id,policy_id,step_index,cycle,next_run_at,status)
           SELECT tenant_id,id,escalation_policy_id,0,0,now(),'active' FROM incidents
           WHERE id=$1 AND tenant_id=$2 AND status='triggered' AND escalation_policy_id IS NOT NULL
           ON CONFLICT (incident_id) DO UPDATE SET id=gen_random_uuid(),policy_id=EXCLUDED.policy_id,
             tenant_id=EXCLUDED.tenant_id,step_index=0,cycle=0,next_run_at=now(),status='active',last_error='',updated_at=now()
           WHERE incident_escalations.status IN ('completed','cancelled')"#
        )
        .bind(incident_id)
        .bind(tenant_id)
        .execute(&mut *conn).await?;
    Ok(())
}

#[derive(Deserialize)]
pub(crate) struct RerouteInput {
    route_id: Uuid,
    #[serde(default)]
    reason: String,
}

/// Locks the relay and returns (current route, status, merged_into). Resolved and merged relays cannot be rerouted.
async fn lock_for_routing(
    tx: &mut sqlx::PgConnection,
    tenant_id: Uuid,
    id: Uuid
) -> Result<(Option<Uuid>, String), ApiError> {
    let (route, status, merged) = sqlx
        ::query_as::<_, (Option<Uuid>, String, Option<Uuid>)>(
            "SELECT escalation_policy_id,status,merged_into FROM incidents WHERE id=$1 AND tenant_id=$2 FOR UPDATE"
        )
        .bind(id)
        .bind(tenant_id)
        .fetch_optional(&mut *tx).await?
        .ok_or(ApiError::NotFound)?;
    if status == "resolved" || merged.is_some() {
        return Err(ApiError::BadRequest("a resolved or merged relay cannot be rerouted".into()));
    }
    Ok((route, status))
}

pub(crate) async fn reroute_incident(
    State(state): State<AppState>,
    headers: HeaderMap,
    Path(id): Path<Uuid>,
    Json(input): Json<RerouteInput>
) -> Result<Json<Value>, ApiError> {
    let tenant_id = authorized(&headers, &state.api_key)?;
    require_role(&headers, &MANAGERS)?;
    let reason = input.reason.trim().to_string();
    if reason.chars().count() > 500 {
        return Err(ApiError::BadRequest("the reason may be at most 500 characters".into()));
    }
    let route = sqlx
        ::query_as::<_, (String, i64)>(
            "SELECT name,jsonb_array_length(steps)::bigint FROM escalation_policies WHERE id=$1 AND tenant_id=$2"
        )
        .bind(input.route_id)
        .bind(tenant_id)
        .fetch_optional(&state.db).await?
        .ok_or_else(|| ApiError::BadRequest("that relay route does not exist".into()))?;
    if route.1 == 0 {
        return Err(
            ApiError::BadRequest(
                "that relay route has no steps, so nobody would be notified".into()
            )
        );
    }
    let me = acting(&state.db, &headers, tenant_id).await?;
    let mut tx = state.db.begin().await?;
    let (previous, _) = lock_for_routing(&mut tx, tenant_id, id).await?;
    if previous == Some(input.route_id) {
        return Err(ApiError::Conflict("the relay already uses that route".into()));
    }
    sqlx
        ::query("UPDATE incidents SET escalation_policy_id=$3 WHERE id=$1 AND tenant_id=$2")
        .bind(id)
        .bind(tenant_id)
        .bind(input.route_id)
        .execute(&mut *tx).await?;
    restart_escalation(&mut tx, tenant_id, id).await?;
    sqlx
        ::query(
            "INSERT INTO routing_decisions(tenant_id,incident_id,kind,outcome,from_route_id,to_route_id,reason,actor) VALUES($1,$2,'manual','applied',$3,$4,$5,$6)"
        )
        .bind(tenant_id)
        .bind(id)
        .bind(previous)
        .bind(input.route_id)
        .bind(&reason)
        .bind(&me.label)
        .execute(&mut *tx).await?;
    let suffix = if reason.is_empty() { String::new() } else { format!(": {reason}") };
    sqlx
        ::query(
            "INSERT INTO incident_events (incident_id,kind,actor,note) VALUES ($1,'rerouted',$2,$3)"
        )
        .bind(id)
        .bind(&me.label)
        .bind(format!("Route changed to \"{}\"{suffix}", route.0))
        .execute(&mut *tx).await?;
    tx.commit().await?;
    Ok(Json(json!({ "route_id": input.route_id, "route_name": route.0 })))
}

/// Undoes the latest applied routing change, restoring the route the relay had before it (possibly none).
pub(crate) async fn revert_route(
    State(state): State<AppState>,
    headers: HeaderMap,
    Path(id): Path<Uuid>
) -> Result<Json<Value>, ApiError> {
    let tenant_id = authorized(&headers, &state.api_key)?;
    require_role(&headers, &MANAGERS)?;
    let me = acting(&state.db, &headers, tenant_id).await?;
    let mut tx = state.db.begin().await?;
    let (current, _) = lock_for_routing(&mut tx, tenant_id, id).await?;
    let last = sqlx
        ::query_as::<_, (Option<Uuid>, Option<Uuid>)>(
            "SELECT from_route_id,to_route_id FROM routing_decisions WHERE incident_id=$1 AND tenant_id=$2 AND outcome='applied' ORDER BY created_at DESC LIMIT 1"
        )
        .bind(id)
        .bind(tenant_id)
        .fetch_optional(&mut *tx).await?
        .ok_or_else(|| ApiError::Conflict("there is no routing change to revert".into()))?;
    if last.1 != current {
        return Err(
            ApiError::Conflict(
                "the route has changed since then, so there is nothing to revert".into()
            )
        );
    }
    sqlx
        ::query("UPDATE incidents SET escalation_policy_id=$3 WHERE id=$1 AND tenant_id=$2")
        .bind(id)
        .bind(tenant_id)
        .bind(last.0)
        .execute(&mut *tx).await?;
    restart_escalation(&mut tx, tenant_id, id).await?;
    sqlx
        ::query(
            "INSERT INTO routing_decisions(tenant_id,incident_id,kind,outcome,from_route_id,to_route_id,reason,actor) VALUES($1,$2,'revert','reverted',$3,$4,'routing change reverted',$5)"
        )
        .bind(tenant_id)
        .bind(id)
        .bind(current)
        .bind(last.0)
        .bind(&me.label)
        .execute(&mut *tx).await?;
    sqlx
        ::query(
            "INSERT INTO incident_events (incident_id,kind,actor,note) VALUES ($1,'route_reverted',$2,$3)"
        )
        .bind(id)
        .bind(&me.label)
        .bind(
            if last.0.is_some() {
                "Route restored to what it was before the last change"
            } else {
                "Route removed: the relay is back to having no route"
            }
        )
        .execute(&mut *tx).await?;
    tx.commit().await?;
    Ok(Json(json!({ "route_id": last.0 })))
}

#[cfg(test)]
mod tests {
    use super::*;
    use chrono::TimeZone;

    fn at(minutes: i64) -> DateTime<Utc> {
        Utc.with_ymd_and_hms(2026, 1, 1, 0, 0, 0).unwrap() + chrono::Duration::minutes(minutes)
    }

    #[test]
    fn the_breaker_trips_at_the_limit_not_after_it() {
        assert!(!should_trip(59, 60));
        assert!(should_trip(60, 60));
        assert!(should_trip(500, 60));
        assert!(!should_trip(0, 1));
        assert!(should_trip(1, 1));
    }

    #[test]
    fn peak_per_hour_finds_the_busiest_rolling_hour() {
        assert_eq!(peak_per_hour(&[]), 0);
        assert_eq!(peak_per_hour(&[at(5)]), 1);
        // 0,10,20,59 fit inside one hour (4); 10,20,59,61,62 span 52 minutes (5)
        assert_eq!(peak_per_hour(&[at(0), at(10), at(20), at(59), at(61), at(62)]), 5);
        // an event exactly one hour after the first is outside that hour
        assert_eq!(peak_per_hour(&[at(0), at(60)]), 1);
        assert_eq!(peak_per_hour(&[at(62), at(0), at(61), at(10)]), 3);
        // order does not matter
        let mut shuffled = vec![at(61), at(0), at(62), at(59), at(20), at(10)];
        assert_eq!(peak_per_hour(&shuffled), 5);
        shuffled.reverse();
        assert_eq!(peak_per_hour(&shuffled), 5);
    }

    #[test]
    fn the_suggested_limit_leaves_headroom() {
        assert_eq!(suggested_limit(0), 10);
        assert_eq!(suggested_limit(3), 10);
        assert_eq!(suggested_limit(8), 16);
        assert_eq!(suggested_limit(100), 200);
        assert_eq!(suggested_limit(1_000_000), 10_000);
    }
}

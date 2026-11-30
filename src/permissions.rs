//! Role-based configuration.
//!
//! One catalog (`permissions/catalog.json`) names every capability, the API routes it governs, and the UI
//! elements that depend on it. Defaults reproduce the roles that were hard-coded in the handlers, and
//! `frontend/scripts/permission-catalog.test.js` checks that against the Rust source so the two cannot drift.
//!
//! A tenant owner can change which roles hold each capability. Only differences from the defaults are stored
//! (`role_permissions`). A middleware looks up the capability for each protected route and answers 403 when
//! the caller's role does not hold it; when it does, it marks the request so `require_role` in the handler
//! agrees. The owner role always holds everything and cannot be edited, and sensitive capabilities cannot be
//! granted to anyone beyond their defaults.

use axum::{
    extract::{ MatchedPath, Request, State },
    http::{ HeaderMap, HeaderValue, Method, StatusCode },
    middleware::Next,
    response::Response,
    Json,
};
use serde::{ Deserialize, Serialize };
use serde_json::{ json, Value };
use sqlx::PgPool;
use std::{ collections::HashMap, sync::{ Arc, Mutex, OnceLock }, time::{ Duration, Instant } };
use uuid::Uuid;

use crate::relay_workflow::acting;
use crate::{ authorized, current_role, require_role, ApiError, AppState };

/// Set by the middleware (never trusted from a client) when the permission matrix allows the request.
pub const CAP_HEADER: &str = "x-relayops-cap-allowed";

#[derive(Serialize, Deserialize, Clone)]
pub struct Capability {
    pub id: String,
    pub group: String,
    pub label: String,
    pub description: String,
    pub default_roles: Vec<String>,
    pub editable_roles: Vec<String>,
    #[serde(default)]
    pub requires: Vec<String>,
    #[serde(default)]
    pub sensitive: bool,
    pub api: Vec<String>,
    pub ui: Vec<String>,
}

#[derive(Deserialize)]
struct CatalogFile {
    roles: Vec<String>,
    capabilities: Vec<Capability>,
}

static CATALOG: OnceLock<CatalogFile> = OnceLock::new();
static ROUTES: OnceLock<HashMap<(Method, String), usize>> = OnceLock::new();

fn catalog() -> &'static CatalogFile {
    CATALOG.get_or_init(||
        serde_json
            ::from_str(include_str!("permissions/catalog.json"))
            .expect("permissions/catalog.json must be valid")
    )
}

pub fn capabilities() -> &'static [Capability] {
    &catalog().capabilities
}

pub fn roles() -> &'static [String] {
    &catalog().roles
}

pub fn capability_by_id(id: &str) -> Option<&'static Capability> {
    capabilities()
        .iter()
        .find(|c| c.id == id)
}

/// The capability governing a route, if it is governed (public and identity routes are not).
pub fn capability_for(method: &Method, matched_path: &str) -> Option<&'static Capability> {
    let routes = ROUTES.get_or_init(|| {
        let mut map = HashMap::new();
        for (index, capability) in capabilities().iter().enumerate() {
            for route in &capability.api {
                if let Some((verb, path)) = route.split_once(' ') {
                    if let Ok(method) = Method::from_bytes(verb.as_bytes()) {
                        map.insert((method, path.to_string()), index);
                    }
                }
            }
        }
        map
    });
    // axum answers HEAD with the GET handler, so HEAD must be held to the same permission as GET
    let method = if method == Method::HEAD { Method::GET } else { method.clone() };
    routes.get(&(method, matched_path.to_string())).map(|&i| &capabilities()[i])
}

/// Overrides stored for a tenant: (role, capability) -> allowed.
pub type Overrides = HashMap<(String, String), bool>;

/// Whether `role` holds `capability`. Owners always do. A role that may not be edited for this capability
/// always gets the default, whatever is stored.
pub fn effective(capability: &Capability, role: &str, overrides: &Overrides) -> bool {
    if role == "owner" {
        return true;
    }
    let default = capability.default_roles.iter().any(|r| r == role);
    if !capability.editable_roles.iter().any(|r| r == role) {
        return default;
    }
    overrides.get(&(role.to_string(), capability.id.clone())).copied().unwrap_or(default)
}

// ---------------------------------------------------------------- cache

type Cache = Mutex<HashMap<Uuid, (Instant, Arc<Overrides>)>>;
static CACHE: OnceLock<Cache> = OnceLock::new();
const TTL: Duration = Duration::from_secs(5);

fn cache() -> &'static Cache {
    CACHE.get_or_init(|| Mutex::new(HashMap::new()))
}

/// A tenant's overrides. Cached for a few seconds per process, so a change made on another instance can take
/// up to that long to be seen there; the instance that handled the change sees it immediately.
pub async fn overrides_for(db: &PgPool, tenant_id: Uuid) -> Result<Arc<Overrides>, sqlx::Error> {
    if
        let Some((at, found)) = cache()
            .lock()
            .unwrap_or_else(|e| e.into_inner())
            .get(&tenant_id)
    {
        if at.elapsed() < TTL {
            return Ok(found.clone());
        }
    }
    let rows = sqlx
        ::query_as::<_, (String, String, bool)>(
            "SELECT role,capability,allowed FROM role_permissions WHERE tenant_id=$1"
        )
        .bind(tenant_id)
        .fetch_all(db).await?;
    let map: Arc<Overrides> = Arc::new(
        rows
            .into_iter()
            .map(|(role, capability, allowed)| ((role, capability), allowed))
            .collect()
    );
    cache()
        .lock()
        .unwrap_or_else(|e| e.into_inner())
        .insert(tenant_id, (Instant::now(), map.clone()));
    Ok(map)
}

fn invalidate(tenant_id: Uuid) {
    cache()
        .lock()
        .unwrap_or_else(|e| e.into_inner())
        .remove(&tenant_id);
}

// ---------------------------------------------------------------- enforcement

/// Runs after authentication on every protected route. Any `x-relayops-cap-allowed` header the client sent is
/// discarded first, so it can only ever be set here.
pub async fn enforce(
    State(state): State<AppState>,
    matched: MatchedPath,
    mut request: Request,
    next: Next
) -> Result<Response, ApiError> {
    request.headers_mut().remove(CAP_HEADER);
    let Some(capability) = capability_for(request.method(), matched.as_str()) else {
        return Ok(next.run(request).await);
    };
    let role = request
        .headers()
        .get("x-relayops-role")
        .and_then(|v| v.to_str().ok())
        .map(str::to_string)
        .ok_or(ApiError::Unauthorized)?;
    let tenant_id = request
        .headers()
        .get("x-relayops-tenant-id")
        .and_then(|v| v.to_str().ok())
        .and_then(|v| v.parse::<Uuid>().ok())
        .ok_or(ApiError::Unauthorized)?;
    let overrides = overrides_for(&state.db, tenant_id).await?;
    if !effective(capability, &role, &overrides) {
        return Err(
            ApiError::Denied(
                format!("your role ({role}) does not have the \"{}\" permission", capability.label)
            )
        );
    }
    request.headers_mut().insert(CAP_HEADER, HeaderValue::from_static("1"));
    Ok(next.run(request).await)
}

/// True when the permission matrix has already allowed this request (see `enforce`).
pub fn cap_allowed(headers: &HeaderMap) -> Option<bool> {
    headers.get(CAP_HEADER).map(|v| v.as_bytes() == b"1")
}

// ---------------------------------------------------------------- endpoints

/// The capabilities the caller's role holds. Every signed-in caller may ask: the UI uses this to decide what to show.
pub(crate) async fn my_permissions(
    State(state): State<AppState>,
    headers: HeaderMap
) -> Result<Json<Value>, ApiError> {
    let tenant_id = authorized(&headers, &state.api_key)?;
    let role = current_role(&headers)?.to_string();
    let overrides = overrides_for(&state.db, tenant_id).await?;
    let held: Vec<&str> = capabilities()
        .iter()
        .filter(|c| effective(c, &role, &overrides))
        .map(|c| c.id.as_str())
        .collect();
    Ok(Json(json!({ "role": role, "capabilities": held })))
}

#[derive(sqlx::FromRow)]
struct OverrideRow {
    role: String,
    capability: String,
    allowed: bool,
    updated_by: String,
    updated_at: chrono::DateTime<chrono::Utc>,
}

async fn matrix(db: &PgPool, tenant_id: Uuid) -> Result<Value, ApiError> {
    let rows = sqlx
        ::query_as::<_, OverrideRow>(
            "SELECT role,capability,allowed,updated_by,updated_at FROM role_permissions WHERE tenant_id=$1 ORDER BY capability,role"
        )
        .bind(tenant_id)
        .fetch_all(db).await?;
    let overrides: Overrides = rows
        .iter()
        .map(|r| ((r.role.clone(), r.capability.clone()), r.allowed))
        .collect();
    let list: Vec<Value> = capabilities()
        .iter()
        .map(|c| {
            let effective_map: HashMap<&str, bool> = roles()
                .iter()
                .map(|r| (r.as_str(), effective(c, r, &overrides)))
                .collect();
            let default_map: HashMap<&str, bool> = roles()
                .iter()
                .map(|r| (r.as_str(), c.default_roles.contains(r)))
                .collect();
            json!({
                "id": c.id, "group": c.group, "label": c.label, "description": c.description, "sensitive": c.sensitive,
                "editable_roles": c.editable_roles, "requires": c.requires, "api": c.api, "ui": c.ui,
                "defaults": default_map, "effective": effective_map
            })
        })
        .collect();
    let changed: Vec<Value> = rows
        .iter()
        .filter(|r|
            capability_by_id(&r.capability).is_some_and(|c| c.editable_roles.contains(&r.role))
        )
        .map(
            |r|
                json!({ "role": r.role, "capability": r.capability, "allowed": r.allowed, "updated_by": r.updated_by, "updated_at": r.updated_at })
        )
        .collect();
    Ok(json!({ "roles": roles(), "capabilities": list, "overrides": changed }))
}

pub(crate) async fn get_permissions(
    State(state): State<AppState>,
    headers: HeaderMap
) -> Result<Json<Value>, ApiError> {
    let tenant_id = authorized(&headers, &state.api_key)?;
    require_role(&headers, &["owner", "admin"])?;
    Ok(Json(matrix(&state.db, tenant_id).await?))
}

#[derive(Deserialize)]
pub(crate) struct Change {
    role: String,
    capability: String,
    allowed: bool,
}

#[derive(Deserialize)]
pub(crate) struct ChangeSet {
    changes: Vec<Change>,
}

/// Applies a set of cell changes atomically. Setting a cell back to its default removes the stored override.
pub(crate) async fn update_permissions(
    State(state): State<AppState>,
    headers: HeaderMap,
    Json(input): Json<ChangeSet>
) -> Result<Json<Value>, ApiError> {
    let tenant_id = authorized(&headers, &state.api_key)?;
    require_role(&headers, &["owner"])?;
    if input.changes.is_empty() || input.changes.len() > 300 {
        return Err(ApiError::BadRequest("send between 1 and 300 changes".into()));
    }
    for change in &input.changes {
        let capability = capability_by_id(&change.capability).ok_or_else(||
            ApiError::BadRequest(format!("unknown capability {}", change.capability))
        )?;
        if change.role == "owner" {
            return Err(
                ApiError::BadRequest(
                    "the owner role always has every permission and cannot be changed".into()
                )
            );
        }
        if !capability.editable_roles.contains(&change.role) {
            return Err(
                ApiError::BadRequest(
                    format!(
                        "\"{}\" cannot be changed for the {} role",
                        capability.label,
                        change.role
                    )
                )
            );
        }
    }
    let me = acting(&state.db, &headers, tenant_id).await?;
    let mut tx = state.db.begin().await?;
    for change in &input.changes {
        let capability = capability_by_id(&change.capability).ok_or(ApiError::Internal)?;
        let default = capability.default_roles.contains(&change.role);
        if change.allowed == default {
            sqlx
                ::query(
                    "DELETE FROM role_permissions WHERE tenant_id=$1 AND role=$2 AND capability=$3"
                )
                .bind(tenant_id)
                .bind(&change.role)
                .bind(&change.capability)
                .execute(&mut *tx).await?;
        } else {
            sqlx
                ::query(
                    "INSERT INTO role_permissions(tenant_id,role,capability,allowed,updated_by) VALUES($1,$2,$3,$4,$5)
                 ON CONFLICT (tenant_id,role,capability) DO UPDATE SET allowed=EXCLUDED.allowed,updated_by=EXCLUDED.updated_by,updated_at=now()"
                )
                .bind(tenant_id)
                .bind(&change.role)
                .bind(&change.capability)
                .bind(change.allowed)
                .bind(&me.label)
                .execute(&mut *tx).await?;
        }
    }
    tx.commit().await?;
    invalidate(tenant_id);
    Ok(Json(matrix(&state.db, tenant_id).await?))
}

/// Removes every override, returning the tenant to the defaults.
pub(crate) async fn reset_permissions(
    State(state): State<AppState>,
    headers: HeaderMap
) -> Result<StatusCode, ApiError> {
    let tenant_id = authorized(&headers, &state.api_key)?;
    require_role(&headers, &["owner"])?;
    sqlx
        ::query("DELETE FROM role_permissions WHERE tenant_id=$1")
        .bind(tenant_id)
        .execute(&state.db).await?;
    invalidate(tenant_id);
    Ok(StatusCode::NO_CONTENT)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn none() -> Overrides {
        HashMap::new()
    }
    fn set(role: &str, capability: &str, allowed: bool) -> Overrides {
        HashMap::from([((role.to_string(), capability.to_string()), allowed)])
    }
    fn cap(id: &str) -> &'static Capability {
        capability_by_id(id).unwrap_or_else(|| panic!("no capability {id}"))
    }

    #[test]
    fn the_catalog_parses_and_every_route_has_one_owner() {
        assert!(capabilities().len() >= 25);
        let mut seen = std::collections::HashSet::new();
        for c in capabilities() {
            for route in &c.api {
                assert!(seen.insert(route.clone()), "{route} is listed twice");
            }
        }
        assert_eq!(roles()[0], "owner");
    }

    #[test]
    fn route_lookup_uses_method_and_path() {
        assert_eq!(
            capability_for(&Method::GET, "/v1/incidents").map(|c| c.id.as_str()),
            Some("relays.view")
        );
        assert_eq!(
            capability_for(&Method::POST, "/v1/incidents/:id/resolve").map(|c| c.id.as_str()),
            Some("relays.respond")
        );
        assert_eq!(
            capability_for(&Method::DELETE, "/v1/schedules/:id/shifts/:shift_id").map(|c|
                c.id.as_str()
            ),
            Some("shifts.manage")
        );
        assert!(capability_for(&Method::POST, "/v1/auth/login").is_none());
        assert!(capability_for(&Method::GET, "/v1/permissions/me").is_none());
        assert!(capability_for(&Method::PATCH, "/v1/incidents").is_none());
    }

    #[test]
    fn head_requests_are_held_to_the_same_permission_as_get() {
        assert_eq!(
            capability_for(&Method::HEAD, "/v1/incidents").map(|c| c.id.as_str()),
            Some("relays.view")
        );
        assert_eq!(
            capability_for(&Method::HEAD, "/v1/schedules").map(|c| c.id.as_str()),
            Some("schedules.view")
        );
        // a route that only has POST is not reachable by HEAD, and HEAD does not borrow POST's permission
        assert!(capability_for(&Method::HEAD, "/v1/alerts").is_none());
    }

    #[test]
    fn defaults_apply_when_nothing_is_overridden() {
        assert!(effective(cap("relays.respond"), "responder", &none()));
        assert!(!effective(cap("relays.respond"), "viewer", &none()));
        assert!(effective(cap("relays.view"), "integration", &none()));
        assert!(!effective(cap("users.manage"), "responder", &none()));
        assert!(effective(cap("users.manage"), "admin", &none()));
    }

    #[test]
    fn owners_always_have_everything_and_cannot_be_overridden() {
        for c in capabilities() {
            assert!(effective(c, "owner", &none()));
            assert!(effective(c, "owner", &set("owner", &c.id, false)));
        }
    }

    #[test]
    fn an_override_can_grant_and_revoke_for_editable_roles() {
        assert!(effective(cap("relays.respond"), "viewer", &set("viewer", "relays.respond", true)));
        assert!(
            !effective(
                cap("relays.respond"),
                "responder",
                &set("responder", "relays.respond", false)
            )
        );
        assert!(
            !effective(cap("relays.view"), "integration", &set("integration", "relays.view", false))
        );
    }

    #[test]
    fn overrides_for_roles_that_may_not_be_edited_are_ignored() {
        // integration keys can never be given user management, and responders can never get permission management
        assert!(
            !effective(
                cap("users.manage"),
                "integration",
                &set("integration", "users.manage", true)
            )
        );
        assert!(
            !effective(
                cap("permissions.manage"),
                "admin",
                &set("admin", "permissions.manage", true)
            )
        );
        assert!(!effective(cap("access.recover"), "admin", &set("admin", "access.recover", true)));
        assert!(
            !effective(cap("access.keys"), "responder", &set("responder", "access.keys", true))
        );
        // but an admin can have API key management taken away
        assert!(!effective(cap("access.keys"), "admin", &set("admin", "access.keys", false)));
    }

    #[test]
    fn sensitive_capabilities_are_never_grantable_beyond_admin() {
        for c in capabilities()
            .iter()
            .filter(|c| c.sensitive) {
            assert!(
                c.editable_roles.iter().all(|r| r == "admin"),
                "{} is sensitive but editable for {:?}",
                c.id,
                c.editable_roles
            );
        }
        assert!(cap("permissions.manage").editable_roles.is_empty());
    }

    #[test]
    fn integration_keys_are_limited_to_alerts_and_read_access() {
        for c in capabilities()
            .iter()
            .filter(|c| c.editable_roles.iter().any(|r| r == "integration")) {
            assert!(
                [
                    "relays.view",
                    "relays.create",
                    "analytics.counts",
                    "routes.view",
                    "schedules.view",
                ].contains(&c.id.as_str()),
                "{} is editable for integration",
                c.id
            );
        }
    }

    #[test]
    fn requirements_exist_and_defaults_never_start_half_working() {
        for c in capabilities() {
            for required in &c.requires {
                let need = cap(required);
                for role in &c.default_roles {
                    assert!(
                        need.default_roles.contains(role),
                        "{}: default role {role} lacks required {required}",
                        c.id
                    );
                }
            }
        }
    }

    #[test]
    fn the_header_helper_reads_the_marker() {
        let mut headers = HeaderMap::new();
        assert_eq!(cap_allowed(&headers), None);
        headers.insert(CAP_HEADER, HeaderValue::from_static("1"));
        assert_eq!(cap_allowed(&headers), Some(true));
        headers.insert(CAP_HEADER, HeaderValue::from_static("0"));
        assert_eq!(cap_allowed(&headers), Some(false));
    }
}

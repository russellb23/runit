use axum::{
    routing::{get, post},
    Router,
};

use crate::{routing as w, AppState};

/// Routing rules, their decision log, owner notices, and changing or reverting a relay's route.
pub(super) fn router() -> Router<AppState> {
    Router::new()
        .route("/v1/routing-rules", get(w::list_rules).post(w::create_rule))
        .route("/v1/routing-rules/reorder", post(w::reorder_rules))
        .route("/v1/routing-rules/replay", post(w::replay_rule))
        .route("/v1/routing-rules/:id", axum::routing::put(w::update_rule).delete(w::delete_rule))
        .route("/v1/routing-decisions", get(w::list_decisions))
        .route("/v1/storm-rules", get(crate::storms::list_storm_rules).post(crate::storms::create_storm_rule))
        .route("/v1/storm-rules/replay", post(crate::storms::replay_storm_rule))
        .route("/v1/storm-rules/:id", axum::routing::put(crate::storms::update_storm_rule).delete(crate::storms::delete_storm_rule))
        .route("/v1/storms", get(crate::storms::list_storms))
        .route("/v1/incidents/:id/storm", get(crate::storms::incident_storm))
        .route("/v1/system-notices", get(w::list_notices))
        .route("/v1/incidents/:id/routing", get(w::incident_routing))
        .route("/v1/incidents/:id/route", post(w::reroute_incident))
        .route("/v1/incidents/:id/route/revert", post(w::revert_route))
}

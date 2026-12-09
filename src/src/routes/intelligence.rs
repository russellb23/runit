use axum::{
    routing::{get, post, put},
    Router,
};

use crate::{relay_intelligence as w, AppState};

/// Duplicates and merging, grouping, group rules, and anomaly detection.
pub(super) fn router() -> Router<AppState> {
    Router::new()
        .route("/v1/intelligence/duplicates", get(w::list_duplicates))
        .route("/v1/intelligence/merged", get(w::list_merged))
        .route("/v1/intelligence/groups", get(w::list_groups))
        .route("/v1/intelligence/anomalies", get(w::list_anomalies))
        .route("/v1/incidents/:id/merge", post(w::merge_incidents))
        .route("/v1/incidents/:id/unmerge", post(w::unmerge_incident))
        .route("/v1/relay-group-rules", get(w::list_group_rules).post(w::create_group_rule))
        .route("/v1/relay-group-rules/reorder", post(w::reorder_group_rules))
        .route("/v1/relay-group-rules/:id", put(w::update_group_rule).delete(w::delete_group_rule))
}

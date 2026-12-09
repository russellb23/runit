use axum::{
    routing::{get, post},
    Router,
};

use crate::{permissions as w, AppState};

/// The permission matrix (owner edits it) and the caller's own effective permissions.
pub(super) fn router() -> Router<AppState> {
    Router::new()
        .route("/v1/permissions", get(w::get_permissions).put(w::update_permissions))
        .route("/v1/permissions/me", get(w::my_permissions))
        .route("/v1/permissions/reset", post(w::reset_permissions))
}

use axum::{
    routing::{delete, get, post, put},
    Router,
};

use crate::{shift_planning as w, AppState};

/// Shift plans, shifts, who is on call, and time off.
pub(super) fn router() -> Router<AppState> {
    Router::new()
        .route("/v1/schedules/:id/plan", post(w::plan_shifts))
        .route("/v1/schedules/:id/plan/apply", post(w::apply_plan))
        .route("/v1/schedules/:id/shifts", get(w::list_shifts))
        .route("/v1/schedules/:id/shifts/:shift_id", put(w::update_shift).delete(w::delete_shift))
        .route("/v1/schedules/:id/on-call", get(w::on_call_now))
        .route("/v1/unavailability", get(w::list_unavailability).post(w::create_unavailability))
        .route("/v1/unavailability/:id", delete(w::delete_unavailability))
}

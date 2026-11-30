-- Shift planning: explicit on-call shifts that override a schedule's rotation, and members' time off.

-- A shift names who is on call for a schedule over a period. Where a shift covers the current time it takes
-- precedence over the schedule's rotation; where none does, the rotation applies as before.
-- `source` is 'plan' for shifts created by applying a plan and 'manual' once a person has changed one.
CREATE TABLE on_call_shifts (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    schedule_id uuid NOT NULL REFERENCES on_call_schedules(id) ON DELETE CASCADE,
    handle text NOT NULL CHECK (length(btrim(handle)) > 0),
    starts_at timestamptz NOT NULL,
    ends_at timestamptz NOT NULL,
    source text NOT NULL DEFAULT 'plan' CHECK (source IN ('plan','manual')),
    created_by text NOT NULL DEFAULT '',
    created_at timestamptz NOT NULL DEFAULT now(),
    CHECK (ends_at > starts_at AND ends_at - starts_at <= interval '31 days')
);
CREATE INDEX on_call_shifts_schedule_idx ON on_call_shifts(schedule_id, starts_at, ends_at);
CREATE INDEX on_call_shifts_handle_idx ON on_call_shifts(tenant_id, handle, ends_at);

-- Time a responder is unavailable. The planner will not schedule them during it.
CREATE TABLE on_call_unavailability (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    handle text NOT NULL CHECK (length(btrim(handle)) > 0),
    starts_at timestamptz NOT NULL,
    ends_at timestamptz NOT NULL,
    reason text NOT NULL DEFAULT '' CHECK (length(reason) <= 200),
    created_by text NOT NULL DEFAULT '',
    created_at timestamptz NOT NULL DEFAULT now(),
    CHECK (ends_at > starts_at AND ends_at - starts_at <= interval '366 days')
);
CREATE INDEX on_call_unavailability_idx ON on_call_unavailability(tenant_id, handle, starts_at, ends_at);

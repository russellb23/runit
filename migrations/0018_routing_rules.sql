-- Automated routing: rules that choose a relay route for relays that arrive without one, a log of every
-- routing decision (including dry runs), and a small queue of notices to tenant owners.

-- A rule matches new relays that have no route and gives them one. mode: off = ignored, dry_run = only
-- recorded, active = applied. If an active rule routes `hourly_limit` relays within an hour it switches itself
-- to dry_run (the circuit breaker) and tells the owners. When a route is deleted, route_id becomes NULL and the
-- rule can no longer apply.
CREATE TABLE routing_rules (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    name text NOT NULL CHECK (length(btrim(name)) > 0 AND length(name) <= 120),
    mode text NOT NULL DEFAULT 'dry_run' CHECK (mode IN ('off','dry_run','active')),
    position integer NOT NULL DEFAULT 0,
    conditions jsonb NOT NULL CHECK (jsonb_typeof(conditions) = 'array'),
    route_id uuid REFERENCES escalation_policies(id) ON DELETE SET NULL,
    hourly_limit integer NOT NULL DEFAULT 60 CHECK (hourly_limit BETWEEN 1 AND 10000),
    tripped_at timestamptz,
    activated_at timestamptz,
    first_fired_notified boolean NOT NULL DEFAULT false,
    created_by text NOT NULL DEFAULT '',
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX routing_rules_tenant_idx ON routing_rules(tenant_id, position, created_at);

-- Every routing decision: by a rule (applied, would_apply in a dry run, skipped by the breaker, or failed),
-- by a person (manual), or an undo (revert). Kept for 90 days.
CREATE TABLE routing_decisions (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    incident_id uuid NOT NULL REFERENCES incidents(id) ON DELETE CASCADE,
    rule_id uuid REFERENCES routing_rules(id) ON DELETE SET NULL,
    rule_name text NOT NULL DEFAULT '',
    kind text NOT NULL CHECK (kind IN ('rule','manual','revert')),
    outcome text NOT NULL CHECK (outcome IN ('applied','would_apply','skipped','failed','reverted')),
    from_route_id uuid,
    to_route_id uuid,
    reason text NOT NULL DEFAULT '',
    actor text NOT NULL DEFAULT '',
    created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX routing_decisions_incident_idx ON routing_decisions(incident_id, created_at DESC);
CREATE INDEX routing_decisions_tenant_idx ON routing_decisions(tenant_id, created_at DESC);
CREATE INDEX routing_decisions_rule_applied_idx ON routing_decisions(rule_id, created_at DESC) WHERE outcome = 'applied';

-- Notices for tenant owners (a breaker tripped, a rule routed its first relay, ...). Shown in the interface and
-- e-mailed to active owner logins. Deliberately separate from the escalation outbox so it can never delay a page.
CREATE TABLE system_notices (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    kind text NOT NULL CHECK (length(kind) BETWEEN 1 AND 64),
    subject text NOT NULL,
    body text NOT NULL,
    status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','sent','failed')),
    attempts integer NOT NULL DEFAULT 0,
    next_attempt_at timestamptz NOT NULL DEFAULT now(),
    last_error text NOT NULL DEFAULT '',
    created_at timestamptz NOT NULL DEFAULT now(),
    sent_at timestamptz
);
CREATE INDEX system_notices_due_idx ON system_notices(next_attempt_at) WHERE status = 'pending';
CREATE INDEX system_notices_tenant_idx ON system_notices(tenant_id, created_at DESC);

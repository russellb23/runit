-- Storm rules: when many related relays arrive at once, open one parent "storm" relay that pages a broader
-- route once. The related relays are NOT rerouted: they keep their own routes and keep paging, and are grouped
-- under the storm relay.

CREATE TABLE storm_rules (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    name text NOT NULL CHECK (length(btrim(name)) > 0 AND length(name) <= 120),
    mode text NOT NULL DEFAULT 'dry_run' CHECK (mode IN ('off','dry_run','active')),
    conditions jsonb NOT NULL CHECK (jsonb_typeof(conditions) = 'array'),
    -- storms are counted separately per group: none = one storm for the whole rule
    group_by text NOT NULL DEFAULT 'none' CHECK (group_by IN ('none','service','source')),
    window_minutes integer NOT NULL DEFAULT 10 CHECK (window_minutes BETWEEN 1 AND 120),
    threshold integer NOT NULL DEFAULT 10 CHECK (threshold BETWEEN 2 AND 10000),
    -- an open storm keeps absorbing matching relays while each arrives within this long of the previous one
    cooldown_minutes integer NOT NULL DEFAULT 60 CHECK (cooldown_minutes BETWEEN 5 AND 1440),
    route_id uuid REFERENCES escalation_policies(id) ON DELETE SET NULL,
    -- circuit breaker: an active rule that opens this many storms in an hour switches itself to dry_run
    max_storms_per_hour integer NOT NULL DEFAULT 3 CHECK (max_storms_per_hour BETWEEN 1 AND 100),
    severity text NOT NULL DEFAULT 'auto' CHECK (severity IN ('auto','critical','error','warning','info')),
    tripped_at timestamptz,
    activated_at timestamptz,
    created_by text NOT NULL DEFAULT '',
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX storm_rules_tenant_idx ON storm_rules(tenant_id, created_at);

-- A storm. mode = active has a parent relay (incident_id); a dry_run storm has none and only records what would
-- have happened. At most one storm is open per rule and group, which also stops two concurrent relays opening two.
CREATE TABLE storms (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    rule_id uuid REFERENCES storm_rules(id) ON DELETE SET NULL,
    rule_name text NOT NULL DEFAULT '',
    group_key text NOT NULL DEFAULT '',
    incident_id uuid REFERENCES incidents(id) ON DELETE SET NULL,
    mode text NOT NULL CHECK (mode IN ('active','dry_run')),
    status text NOT NULL DEFAULT 'open' CHECK (status IN ('open','closed')),
    member_count integer NOT NULL DEFAULT 0,
    opened_at timestamptz NOT NULL DEFAULT now(),
    last_member_at timestamptz NOT NULL DEFAULT now(),
    closed_at timestamptz
);
CREATE UNIQUE INDEX storms_one_open_idx ON storms(tenant_id, rule_id, group_key) WHERE status = 'open';
CREATE INDEX storms_incident_idx ON storms(incident_id) WHERE incident_id IS NOT NULL;
CREATE INDEX storms_tenant_idx ON storms(tenant_id, opened_at DESC);

CREATE TABLE storm_members (
    storm_id uuid NOT NULL REFERENCES storms(id) ON DELETE CASCADE,
    incident_id uuid NOT NULL REFERENCES incidents(id) ON DELETE CASCADE,
    added_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (storm_id, incident_id)
);
CREATE INDEX storm_members_incident_idx ON storm_members(incident_id);

-- the routing decision log also records storm decisions
DO $$
DECLARE c record;
BEGIN
    FOR c IN SELECT conname FROM pg_constraint
             WHERE conrelid = 'routing_decisions'::regclass AND contype = 'c' AND pg_get_constraintdef(oid) ILIKE '%kind%'
    LOOP
        EXECUTE format('ALTER TABLE routing_decisions DROP CONSTRAINT %I', c.conname);
    END LOOP;
END $$;
ALTER TABLE routing_decisions ADD CONSTRAINT routing_decisions_kind_check CHECK (kind IN ('rule','manual','revert','storm'));

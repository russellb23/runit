-- Relay intelligence: merging duplicate relays and rule-based relay groups.

-- A merged relay points at the relay it was merged into. Merged relays are hidden from the Relay desk and
-- from analytics, kept for audit, and can be unmerged. Deleting the primary frees its duplicates.
ALTER TABLE incidents ADD COLUMN merged_into uuid REFERENCES incidents(id) ON DELETE SET NULL;
CREATE INDEX incidents_merged_into_idx ON incidents(merged_into) WHERE merged_into IS NOT NULL;
CREATE INDEX incidents_unmerged_created_idx ON incidents(tenant_id, created_at DESC) WHERE merged_into IS NULL;

-- Rules that put relays into named groups. The first enabled rule (lowest position) that matches wins.
-- `conditions` is an array of {field, op, value}; all must hold. `group_label` may contain
-- {service}, {source}, and {severity}.
CREATE TABLE relay_group_rules (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    name text NOT NULL CHECK (length(btrim(name)) > 0 AND length(name) <= 120),
    enabled boolean NOT NULL DEFAULT true,
    position integer NOT NULL DEFAULT 0,
    conditions jsonb NOT NULL CHECK (jsonb_typeof(conditions) = 'array'),
    group_label text NOT NULL CHECK (length(btrim(group_label)) > 0 AND length(group_label) <= 120),
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX relay_group_rules_tenant_idx ON relay_group_rules(tenant_id, position, created_at);

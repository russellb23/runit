-- Role-based configuration: per-tenant overrides of which roles hold which capability.
-- Only differences from the defaults in src/permissions/catalog.json are stored; a tenant with no rows here
-- behaves exactly as before. The owner role always holds every capability and is never stored.
CREATE TABLE role_permissions (
    tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    role text NOT NULL CHECK (role IN ('admin','responder','viewer','integration')),
    capability text NOT NULL CHECK (length(capability) BETWEEN 3 AND 64),
    allowed boolean NOT NULL,
    updated_by text NOT NULL DEFAULT '',
    updated_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (tenant_id, role, capability)
);

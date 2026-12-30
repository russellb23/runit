import { localDateTime, pretty } from "../../lib/format";
import type { AppModel } from "../../hooks/useRelayOps";

export function TenantMenu({ m }: { m: AppModel }) {
  const { loadManagedTenantKeys, ping, setTenantMenu, tenantMenu } = m;
  return (
    <>
      {tenantMenu && (
        <div className="context-backdrop" onClick={() => setTenantMenu(null)}>
          <div
            className="context-menu"
            style={{
              left: Math.min(tenantMenu.x, window.innerWidth - 230),
              top: Math.min(tenantMenu.y, window.innerHeight - 110),
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <strong>{tenantMenu.tenant.name}</strong>
            <button onClick={() => loadManagedTenantKeys(tenantMenu.tenant)}>Manage API keys</button>
            <button
              onClick={() =>
                navigator.clipboard.writeText(tenantMenu.tenant.id).then(() => {
                  ping("Tenant ID copied");
                  setTenantMenu(null);
                })
              }
            >
              Copy tenant ID
            </button>
          </div>
        </div>
      )}
    </>
  );
}

export function ManagedTenantDialog({ m }: { m: AppModel }) {
  const {
    managedExpiryDrafts,
    managedTenant,
    managedTenantKeys,
    managedTenantSecret,
    ping,
    revokeManagedKey,
    rotateManagedKey,
    saveManagedExpiration,
    setManagedExpiryDrafts,
    setManagedTenant,
  } = m;
  return (
    <>
      {managedTenant && (
        <div
          className="veil"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setManagedTenant(null);
          }}
        >
          <section className="modal tenant-keys-modal">
            <div className="heading">
              <div>
                <h3>{managedTenant.name} API keys</h3>
                <p>Rotate, revoke, or update expiration for this tenant.</p>
              </div>
              <button className="btn" onClick={() => setManagedTenant(null)}>
                Close
              </button>
            </div>
            {managedTenantSecret && (
              <div className="warning">
                Copy this replacement secret now. It is shown only once.<div className="key">{managedTenantSecret}</div>
                <button
                  className="btn"
                  style={{ marginTop: 8 }}
                  onClick={() =>
                    navigator.clipboard.writeText(managedTenantSecret).then(() => ping("Replacement key copied"))
                  }
                >
                  Copy key
                </button>
              </div>
            )}
            {managedTenantKeys.length ? (
              managedTenantKeys.map((k) => (
                <article className="accessrow tenant-key-row" key={k.id}>
                  <div>
                    <strong>{k.name}</strong>
                    <small>
                      {k.role} ·{" "}
                      {k.active
                        ? "Active"
                        : k.expires_at && new Date(k.expires_at) <= new Date()
                          ? "Expired"
                          : "Revoked"}
                      {k.last_used_at ? ` · Used ${pretty(k.last_used_at)}` : ""}
                      {k.expires_at ? ` · Expires ${pretty(k.expires_at)}` : " · No expiry"}
                    </small>
                    <label className="field" style={{ marginTop: 8 }}>
                      Expiration (your local time)
                      <input
                        type="datetime-local"
                        value={managedExpiryDrafts[k.id] ?? (k.expires_at ? localDateTime(k.expires_at) : "")}
                        onChange={(e) => setManagedExpiryDrafts({ ...managedExpiryDrafts, [k.id]: e.target.value })}
                      />
                    </label>
                    <button className="btn" style={{ marginTop: 7 }} onClick={() => saveManagedExpiration(k.id)}>
                      Save expiration
                    </button>
                  </div>
                  <div className="row-actions">
                    <button
                      title={!k.active ? "This key is already revoked" : undefined}
                      className="btn"
                      disabled={!k.active}
                      onClick={() => rotateManagedKey(k.id)}
                    >
                      Change key
                    </button>
                    <button className="btn danger" onClick={() => revokeManagedKey(k.id)}>
                      Revoke
                    </button>
                  </div>
                </article>
              ))
            ) : (
              <div className="empty">No API keys are configured for this tenant.</div>
            )}
          </section>
        </div>
      )}
    </>
  );
}

import { roles } from "../../lib/labels";
import { localDateTime, pretty } from "../../lib/format";
import type { AppModel } from "../../hooks/useRelayOps";

export function ApiConnectionDialog({ m }: { m: AppModel }) {
  const { key, navPosition, saveSettings, setKey, setNavPosition, setSettings, settings } = m;
  return (
    <>
      {settings && (
        <div
          className="veil"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setSettings(false);
          }}
        >
          <section className="modal">
            <h3>Connect to the Rust API</h3>
            <p>Enter the tenant API key. Access and role checks are performed by the backend.</p>
            <label className="field">
              Tenant API key
              <input
                type="password"
                value={key}
                onChange={(e) => setKey(e.target.value)}
                placeholder="Paste a tenant API key"
              />
            </label>
            <label className="field" style={{ marginTop: 14 }}>
              Navigation location
              <select
                value={navPosition}
                onChange={(e) => {
                  const p = e.target.value as "left" | "right" | "top" | "bottom";
                  setNavPosition(p);
                  localStorage.setItem("relayops.navPosition", p);
                }}
              >
                <option value="left">Left</option>
                <option value="right">Right</option>
                <option value="top">Top</option>
                <option value="bottom">Bottom</option>
              </select>
            </label>
            <div className="warning">
              The key is stored in this browser's local storage. Use an individual key and avoid shared computers. The
              Next.js service forwards API requests to Rust.
            </div>
            <div className="modalactions">
              <button className="btn" onClick={() => setSettings(false)}>
                Cancel
              </button>
              <button className="btn primary" onClick={saveSettings}>
                Connect
              </button>
            </div>
          </section>
        </div>
      )}
    </>
  );
}

export function AccessDialog({ m }: { m: AppModel }) {
  const {
    access,
    can,
    createKey,
    keyExpiryDrafts,
    keys,
    newKeyExpiry,
    newKeyName,
    newKeyRole,
    ping,
    revoke,
    role,
    rotateKey,
    saveKeyExpiry,
    secret,
    setAccess,
    setKeyExpiryDrafts,
    setNewKeyExpiry,
    setNewKeyName,
    setNewKeyRole,
  } = m;
  return (
    <>
      {access && (
        <div
          className="veil"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setAccess(false);
          }}
        >
          <section className="modal">
            <h3>Access & roles</h3>
            <p>
              Your access role: <strong>{role || "unknown"}</strong>. Role checks are enforced by Rust middleware.
            </p>
            {can("access.keys") ? (
              <>
                <div className="notice">
                  API keys belong to the tenant: use them for integrations and administration. People on your team sign
                  in with their e-mail and never need a key.
                </div>
                <form onSubmit={createKey}>
                  <div className="form">
                    <label className="field">
                      Key name
                      <input
                        required
                        maxLength={120}
                        value={newKeyName}
                        onChange={(e) => setNewKeyName(e.target.value)}
                        placeholder="Monitoring connection"
                      />
                    </label>
                    <label className="field">
                      Role
                      <select value={newKeyRole} onChange={(e) => setNewKeyRole(e.target.value)}>
                        {(role === "owner" ? roles : roles.slice(2)).map((r) => (
                          <option key={r}>{r}</option>
                        ))}
                      </select>
                    </label>
                    <label className="field">
                      Expires (optional)
                      <input
                        type="datetime-local"
                        value={newKeyExpiry}
                        onChange={(e) => setNewKeyExpiry(e.target.value)}
                      />
                    </label>
                  </div>
                  <div className="modalactions">
                    <button className="btn primary">Create API key</button>
                  </div>
                </form>
                {secret && (
                  <div className="warning">
                    Copy this key now. It is shown only once.<div className="key">{secret}</div>
                    <button
                      className="btn"
                      style={{ marginTop: 8 }}
                      onClick={() => navigator.clipboard.writeText(secret).then(() => ping("Key copied"))}
                    >
                      Copy key
                    </button>
                  </div>
                )}
                {keys.map((k) => (
                  <div className="accessrow" key={k.id}>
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
                          value={keyExpiryDrafts[k.id] ?? (k.expires_at ? localDateTime(k.expires_at) : "")}
                          onChange={(e) => setKeyExpiryDrafts({ ...keyExpiryDrafts, [k.id]: e.target.value })}
                        />
                      </label>
                      <button className="btn" style={{ marginTop: 7 }} onClick={() => saveKeyExpiry(k.id)}>
                        Save expiration
                      </button>
                    </div>
                    <div className="row-actions">
                      <button
                        title={!k.active ? "This key is already revoked" : undefined}
                        className="btn"
                        disabled={!k.active}
                        onClick={() => rotateKey(k.id)}
                      >
                        Change key
                      </button>
                      <button className="btn" onClick={() => revoke(k.id)}>
                        Revoke
                      </button>
                    </div>
                  </div>
                ))}
              </>
            ) : (
              <div className="notice">
                Key management requires an owner or admin role. Relay access available to this key is controlled by its
                role.
              </div>
            )}
            <div className="modalactions">
              <button className="btn" onClick={() => setAccess(false)}>
                Done
              </button>
            </div>
          </section>
        </div>
      )}
    </>
  );
}

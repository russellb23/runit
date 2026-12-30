import type { AppModel } from "../../hooks/useRelayOps";

export function TenantsPage({ m }: { m: AppModel }) {
  const { createTenant, page, ping, productOwner, setTenantMenu, tenantSecret, tenants } = m;
  return (
    <>
      {
        <section className="panel settings-page">
          <div className="heading">
            <div>
              <h2>Tenants</h2>
              <p>{productOwner ? "Product owner tenant administration." : "Your tenant workspace."}</p>
            </div>
          </div>
          {productOwner && (
            <form onSubmit={createTenant}>
              <div className="form">
                <label className="field">
                  Tenant name
                  <input name="name" required maxLength={120} />
                </label>
                <label className="field">
                  Slug
                  <input name="slug" required minLength={2} maxLength={60} pattern="[a-z0-9-]+" />
                </label>
              </div>
              <div className="modalactions">
                <button className="btn primary">Create tenant</button>
              </div>
            </form>
          )}
          {tenantSecret && (
            <div className="warning">
              Copy this tenant key now. It is shown only once.<div className="key">{tenantSecret}</div>
              <button
                className="btn"
                onClick={() => navigator.clipboard.writeText(tenantSecret).then(() => ping("Tenant key copied"))}
              >
                Copy key
              </button>
            </div>
          )}
          {tenants.map((t) => (
            <article
              className="accessrow tenant-row"
              key={t.id}
              onContextMenu={(e) => {
                if (!productOwner) return;
                e.preventDefault();
                setTenantMenu({ tenant: t, x: e.clientX, y: e.clientY });
              }}
            >
              <div>
                <strong>{t.name}</strong>
                <small>
                  {t.slug} · {t.id}
                  {productOwner ? " · Right-click to manage API keys" : ""}
                </small>
              </div>
            </article>
          ))}
        </section>
      }
    </>
  );
}

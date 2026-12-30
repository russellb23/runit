import type { AppModel } from "../../hooks/useRelayOps";

export function RoutesPage({ m }: { m: AppModel }) {
  const { can, page, policies, removePolicy, setPolicyModal } = m;
  return (
    <>
      {
        <section className="panel settings-page">
          <div className="heading">
            <div>
              <h2>Relay routes</h2>
              <p>Configure ordered notification steps stored in PostgreSQL.</p>
            </div>
            <button
              title={!can("routes.manage") ? "Your role does not have this permission" : undefined}
              className="btn primary"
              disabled={!can("routes.manage")}
              onClick={() => setPolicyModal(true)}
            >
              ＋ New relay route
            </button>
          </div>
          {policies.length ? (
            policies.map((p) => (
              <article className="accessrow" key={p.id}>
                <div>
                  <strong>
                    {p.name}
                    {p.name.startsWith("Default · ") && <span className="meta-label">default route</span>}
                  </strong>
                  <small>
                    {p.timezone} · {p.steps?.length || 0} step(s)
                    {p.repeat_count ? ` · repeats ${p.repeat_count}× every ${p.repeat_every_minutes} min` : ""}
                  </small>
                  <small>
                    {(p.steps || [])
                      .map(
                        (st, i) =>
                          `${i + 1}. ${st.delay_minutes ? `after ${st.delay_minutes} min` : "immediately"} → ${st.target_type}: ${st.target}`,
                      )
                      .join("  ·  ")}
                  </small>
                </div>
                <div className="row-actions">
                  <button
                    title={!can("routes.manage") ? "Your role does not have this permission" : undefined}
                    className="btn danger"
                    disabled={!can("routes.manage")}
                    onClick={() => removePolicy(p)}
                  >
                    Delete
                  </button>
                </div>
              </article>
            ))
          ) : (
            <div className="empty">No relay routes configured yet.</div>
          )}
        </section>
      }
    </>
  );
}

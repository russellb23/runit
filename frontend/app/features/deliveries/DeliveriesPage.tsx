import type { AppModel } from "../../hooks/useRelayOps";

export function DeliveriesPage({ m }: { m: AppModel }) {
  const { can, deliveries, openDeliveries, page, retryDelivery } = m;
  return (
    <>
      {
        <section className="panel settings-page">
          <div className="heading">
            <div>
              <h2>Notification deliveries</h2>
              <p>Queued messages, retries, and dead-letter notifications.</p>
            </div>
            <button
              title={!can("deliveries.view") ? "Your role does not have this permission" : undefined}
              className="btn"
              disabled={!can("deliveries.view")}
              onClick={openDeliveries}
            >
              ↻ Refresh
            </button>
          </div>
          {!can("deliveries.view") ? (
            <div className="empty">Your role does not have permission to use this.</div>
          ) : deliveries.length ? (
            deliveries.map((d) => (
              <article className="accessrow" key={d.id}>
                <div>
                  <strong>
                    {d.channel} · {d.status}
                  </strong>
                  <small>
                    {d.attempts} attempt(s) · {d.last_error || d.next_attempt_at || d.id}
                  </small>
                </div>
                {d.status === "dead" && (
                  <button className="btn" onClick={() => retryDelivery(d.id)}>
                    Retry
                  </button>
                )}
              </article>
            ))
          ) : (
            <div className="empty">No notification deliveries yet.</div>
          )}
        </section>
      }
    </>
  );
}

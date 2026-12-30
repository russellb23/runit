import { LEGACY_OUTBOUND } from "../../lib/connectors";
import type { PayloadField } from "../../types";
import type { AppModel } from "../../hooks/useRelayOps";

export function ConnectionsPage({ m }: { m: AppModel }) {
  const {
    beginIntegration,
    can,
    connectors,
    integrations,
    openIntegrations,
    page,
    removeIntegration,
    setConnectorPicker,
    validateIntegration,
  } = m;
  return (
    <>
      {
        <section className="panel settings-page">
          <div className="heading">
            <div>
              <h2>Connections</h2>
              <p>
                Connections bring alerts into RelayOps from another system. Only inbound connections are supported for
                now; outbound notification channels are set up per responder under Users & channels.
              </p>
            </div>
            <div className="integration-page-actions">
              <button
                title={!can("connections.manage") ? "Your role does not have this permission" : undefined}
                className="btn"
                disabled={!can("connections.manage")}
                onClick={openIntegrations}
              >
                ↻ Refresh
              </button>
              <button
                title={!can("connections.manage") ? "Your role does not have this permission" : undefined}
                className="btn primary"
                disabled={!can("connections.manage")}
                onClick={() => setConnectorPicker(true)}
              >
                ＋ Add connection
              </button>
            </div>
          </div>
          {!can("connections.manage") ? (
            <div className="empty">Your role does not have permission to use this.</div>
          ) : (
            <>
              <h3>Configured connections</h3>
              {integrations.length ? (
                <div className="integration-list">
                  {integrations.map((i) => {
                    const c = connectors.find((x) => x.key === i.connector_key);
                    const legacy = LEGACY_OUTBOUND.includes(i.connector_key);
                    const saved = Array.isArray(i.configuration.payload_fields)
                      ? (i.configuration.payload_fields as PayloadField[])
                      : [];
                    const lockedCount = c ? c.payload_fields.filter((f) => f.mandatory).length : 0;
                    return (
                      <article className="integration-row" key={i.id}>
                        <div className="integration-main">
                          <strong>{i.name}</strong>
                          <span className="meta-label">
                            {legacy ? "outbound · not supported" : `${c?.category || i.connector_key} · inbound`}
                          </span>
                          <small>
                            {c?.name || i.connector_key}
                            {c ? ` · ${c.format}` : ""} · {i.enabled ? "Enabled" : "Disabled"} ·{" "}
                            {i.validation_status.replace("_", " ")}
                            {i.credential_reference ? ` · Credential: ${i.credential_reference}` : ""}
                          </small>
                          <small>
                            {Object.entries(i.configuration || {})
                              .filter(([k]) => k !== "payload_fields")
                              .map(([k, v]) => `${k}: ${String(v)}`)
                              .join(" · ") || "No connector fields set"}
                          </small>
                          <small>
                            {legacy
                              ? "This outbound connection predates inbound-only connections. It can only be removed."
                              : `${saved.length} payload field(s), ${lockedCount} mandatory`}
                          </small>
                        </div>
                        <div className="integration-actions">
                          <button
                            className="btn"
                            disabled={!c || legacy}
                            title={
                              legacy
                                ? "Outbound connections are not supported. Remove it and add an inbound connection."
                                : !c
                                  ? "This connector is no longer available"
                                  : undefined
                            }
                            onClick={() => c && beginIntegration(c, i)}
                          >
                            Edit
                          </button>
                          <button
                            className="btn"
                            disabled={legacy}
                            title={legacy ? "Outbound connections are not supported" : undefined}
                            onClick={() => validateIntegration(i.id)}
                          >
                            Validate fields
                          </button>
                          <button className="btn danger" onClick={() => removeIntegration(i.id)}>
                            Remove
                          </button>
                        </div>
                      </article>
                    );
                  })}
                </div>
              ) : (
                <div className="empty">No connections configured for this tenant.</div>
              )}
              <div className="notice">
                Add a connection to choose a source system. Each connector defines the payload format it sends, which
                fields are mandatory, and sensible defaults. Mandatory fields cannot be removed. Formats are defined for
                every connector; a receiver that accepts a provider's native payload directly is only installed for the
                RelayOps Alert API so far.
              </div>
            </>
          )}
        </section>
      }
    </>
  );
}

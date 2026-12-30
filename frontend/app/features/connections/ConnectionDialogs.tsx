import { MAPS_TO_TARGETS } from "../../connectorMapping";
import { connectorIcon, defaultPayloadFields } from "../../lib/connectors";
import type { PayloadField } from "../../types";
import type { AppModel } from "../../hooks/useRelayOps";
import { makeRenderPreview } from "../../components/PayloadPreview";

export function ConnectorPickerDialog({ m }: { m: AppModel }) {
  const {
    chooseConnector,
    connectorCategory,
    connectorPicker,
    connectorSearch,
    connectors,
    setConnectorCategory,
    setConnectorPicker,
    setConnectorSearch,
  } = m;
  return (
    <>
      {connectorPicker && (
        <div
          className="veil"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setConnectorPicker(false);
          }}
        >
          <section className="modal connector-picker">
            <div className="heading">
              <div>
                <h3>Choose a connector</h3>
                <p>
                  {connectors.length} inbound connectors. Each one defines the payload format the source system sends.
                </p>
              </div>
              <button type="button" className="btn" onClick={() => setConnectorPicker(false)}>
                Close
              </button>
            </div>
            <div className="connector-filters">
              <input
                type="search"
                className="connector-search"
                aria-label="Search connectors"
                placeholder="Search connectors"
                value={connectorSearch}
                onChange={(e) => setConnectorSearch(e.target.value)}
              />
              <div className="chip-row" role="group" aria-label="Connector category">
                {["All", ...Array.from(new Set(connectors.map((c) => c.category)))].map((cat) => (
                  <button
                    type="button"
                    key={cat}
                    className={`btn ${connectorCategory === cat ? "primary" : ""}`}
                    aria-pressed={connectorCategory === cat}
                    onClick={() => setConnectorCategory(cat)}
                  >
                    {cat} ({cat === "All" ? connectors.length : connectors.filter((c) => c.category === cat).length})
                  </button>
                ))}
              </div>
            </div>
            {(() => {
              const term = connectorSearch.trim().toLowerCase();
              const shown = connectors.filter(
                (c) =>
                  (connectorCategory === "All" || c.category === connectorCategory) &&
                  (!term || `${c.name} ${c.key} ${c.category} ${c.format} ${c.summary}`.toLowerCase().includes(term)),
              );
              return shown.length ? (
                <div className="catalog-grid">
                  {shown.map((c) => (
                    <article className="connector-card" key={c.key}>
                      <div className="connector-icon">{connectorIcon(c.category)}</div>
                      <div className="connector-info">
                        <strong>{c.name}</strong>
                        <span className="meta-label">{c.category} · inbound</span>
                        <small>{c.summary}</small>
                        <small>Format: {c.format}</small>
                        <div data-audit-ok className={c.supported ? "connector-status" : "connector-status pending"}>
                          {c.supported ? "● Receiver available" : "◌ Format defined · receiver not installed"}
                        </div>
                        <button type="button" className="btn primary" onClick={() => chooseConnector(c)}>
                          Choose connector
                        </button>
                      </div>
                    </article>
                  ))}
                </div>
              ) : (
                <div className="empty">
                  No connector matches.{" "}
                  <button
                    type="button"
                    className="linklike"
                    onClick={() => {
                      setConnectorSearch("");
                      setConnectorCategory("All");
                    }}
                  >
                    Clear filters
                  </button>
                </div>
              );
            })()}
          </section>
        </div>
      )}
    </>
  );
}

export function ConnectionDialog({ m }: { m: AppModel }) {
  const {
    configValues,
    editingConnector,
    editingIntegration,
    formatOpen,
    integrationModal,
    payloadFields,
    ping,
    previewText,
    saveIntegration,
    setConfigValues,
    setFormatOpen,
    setIntegrationModal,
    setPayloadFields,
    setPreviewText,
  } = m;
  const renderPreview = makeRenderPreview(m);
  return (
    <>
      {integrationModal && editingConnector && (
        <div
          className="veil"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setIntegrationModal(false);
          }}
        >
          <section className="modal connection-modal">
            <h3>
              {editingIntegration ? "Edit" : "Configure"} {editingConnector.name}
            </h3>
            <p>{editingConnector.summary}</p>
            <form key={editingConnector.key + (editingIntegration?.id || "new")} onSubmit={saveIntegration}>
              <div className="form">
                <label className="field full">
                  Connection name
                  <input
                    name="name"
                    required
                    maxLength={120}
                    defaultValue={editingIntegration?.name || editingConnector.name}
                  />
                </label>
                {editingConnector.config_fields.map((field) => (
                  <label className="field" key={field.key}>
                    {field.label}
                    {field.required ? " *" : ""}
                    {field.kind === "select" ? (
                      <select
                        required={field.required}
                        value={configValues[field.key] ?? ""}
                        onChange={(e) => setConfigValues({ ...configValues, [field.key]: e.target.value })}
                      >
                        {!field.required && <option value="">Not set</option>}
                        {(field.options || []).map((o) => (
                          <option key={o} value={o}>
                            {o}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <input
                        required={field.required}
                        maxLength={200}
                        value={configValues[field.key] ?? ""}
                        placeholder={field.placeholder || field.default || ""}
                        onChange={(e) => setConfigValues({ ...configValues, [field.key]: e.target.value })}
                      />
                    )}
                    {field.help && <small className="field-help">{field.help}</small>}
                  </label>
                ))}
                <div className="payload-config field full">
                  <div className="payload-head">
                    <div>
                      <strong>Payload fields</strong>
                      <small>
                        How this source's payload maps onto a relay. Paths are dot-separated; use a number for an array
                        position. Mandatory fields cannot be removed or made optional, but their path can be changed to
                        match your sender.
                      </small>
                    </div>
                    <div className="payload-head-actions">
                      <button
                        type="button"
                        className="btn"
                        onClick={() => {
                          if (window.confirm("Reset the payload fields to this connector's defaults?"))
                            setPayloadFields(defaultPayloadFields(editingConnector));
                        }}
                      >
                        Reset to defaults
                      </button>
                      <button
                        type="button"
                        className="btn"
                        onClick={() =>
                          setPayloadFields([
                            ...payloadFields,
                            { path: "", type: "string", required: false, description: "", maps_to: "" },
                          ])
                        }
                      >
                        ＋ Add field
                      </button>
                    </div>
                  </div>
                  {payloadFields.map((field, index) => (
                    <div className="payload-row" key={index}>
                      <label className="field">
                        Payload path{field.mandatory && <span className="meta-label">mandatory</span>}
                        <input
                          required
                          maxLength={200}
                          value={field.path}
                          placeholder="data.region"
                          onChange={(e) =>
                            setPayloadFields(
                              payloadFields.map((x, i) => (i === index ? { ...x, path: e.target.value } : x)),
                            )
                          }
                        />
                      </label>
                      <label className="field">
                        Feeds
                        <select
                          value={field.maps_to || ""}
                          disabled={!!field.mandatory}
                          title={field.mandatory ? "Mandatory fields always feed this relay field" : undefined}
                          onChange={(e) =>
                            setPayloadFields(
                              payloadFields.map((x, i) => (i === index ? { ...x, maps_to: e.target.value } : x)),
                            )
                          }
                        >
                          <option value="">Not used</option>
                          {MAPS_TO_TARGETS.map((t) => (
                            <option key={t} value={t}>
                              {t.replace("_", " ")}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className="field">
                        Type
                        <select
                          value={field.type}
                          disabled={!!field.mandatory}
                          title={field.mandatory ? "The type of a mandatory field is fixed" : undefined}
                          onChange={(e) =>
                            setPayloadFields(
                              payloadFields.map((x, i) =>
                                i === index ? { ...x, type: e.target.value as PayloadField["type"] } : x,
                              ),
                            )
                          }
                        >
                          {["string", "number", "boolean", "object", "array"].map((t) => (
                            <option key={t}>{t}</option>
                          ))}
                        </select>
                      </label>
                      <label className="field">
                        Description
                        <input
                          maxLength={300}
                          value={field.description}
                          placeholder="Region where relay originated"
                          onChange={(e) =>
                            setPayloadFields(
                              payloadFields.map((x, i) => (i === index ? { ...x, description: e.target.value } : x)),
                            )
                          }
                        />
                      </label>
                      <label
                        className="field payload-required"
                        title={field.mandatory ? "Mandatory fields are always required" : undefined}
                      >
                        <input
                          type="checkbox"
                          checked={field.required}
                          disabled={!!field.mandatory}
                          onChange={(e) =>
                            setPayloadFields(
                              payloadFields.map((x, i) => (i === index ? { ...x, required: e.target.checked } : x)),
                            )
                          }
                        />{" "}
                        Required
                      </label>
                      <button
                        type="button"
                        className="btn danger"
                        disabled={!!field.mandatory}
                        title={
                          field.mandatory
                            ? `Mandatory: this field feeds the relay's ${(field.maps_to || "").replace("_", " ")}`
                            : undefined
                        }
                        onClick={() => setPayloadFields(payloadFields.filter((_, i) => i !== index))}
                      >
                        Remove
                      </button>
                    </div>
                  ))}
                </div>
                <div className="field full format-block">
                  <button
                    type="button"
                    className="btn"
                    aria-expanded={formatOpen}
                    onClick={() => setFormatOpen((v) => !v)}
                  >
                    {formatOpen ? "Hide" : "Show"} payload format and test mapping
                  </button>
                  {formatOpen && (
                    <div className="format-panel">
                      <p>
                        <strong>{editingConnector.format}.</strong> Severity values are translated as shown; anything
                        else uses the default severity.
                      </p>
                      {editingConnector.severity_map.length > 0 && (
                        <table className="sev-table">
                          <thead>
                            <tr>
                              <th>Source severity</th>
                              <th>Relay severity</th>
                            </tr>
                          </thead>
                          <tbody>
                            {editingConnector.severity_map.map((m) => (
                              <tr key={m.from}>
                                <td>{m.from}</td>
                                <td>{m.to}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      )}
                      {editingConnector.sender_template && (
                        <div className="sample-block">
                          <div className="sample-head">
                            <strong>Template to paste into {editingConnector.name}</strong>
                            <button
                              type="button"
                              className="btn"
                              onClick={() =>
                                navigator.clipboard
                                  .writeText(editingConnector.sender_template || "")
                                  .then(() => ping("Template copied"))
                              }
                            >
                              Copy template
                            </button>
                          </div>
                          <pre className="sample">{editingConnector.sender_template}</pre>
                        </div>
                      )}
                      <div className="sample-block">
                        <div className="sample-head">
                          <strong>Test mapping</strong>
                          <div className="sample-actions">
                            <button
                              type="button"
                              className="btn"
                              onClick={() => setPreviewText(JSON.stringify(editingConnector.sample_payload, null, 2))}
                            >
                              Reset to sample
                            </button>
                            <button
                              type="button"
                              className="btn"
                              onClick={() =>
                                navigator.clipboard
                                  .writeText(JSON.stringify(editingConnector.sample_payload, null, 2))
                                  .then(() => ping("Sample payload copied"))
                              }
                            >
                              Copy sample
                            </button>
                          </div>
                        </div>
                        <textarea
                          className="sample-input"
                          rows={9}
                          spellCheck={false}
                          aria-label="Payload to test"
                          value={previewText}
                          onChange={(e) => setPreviewText(e.target.value)}
                        />
                        {renderPreview()}
                      </div>
                    </div>
                  )}
                </div>
                <label className="field full">
                  Credential reference (optional)
                  <input
                    name="credential_reference"
                    defaultValue={editingIntegration?.credential_reference || ""}
                    placeholder="alertmanager-integration-key"
                  />
                  <small className="field-help">
                    A name or vault path that identifies the credential this source uses, such as the name of its
                    integration-role API key. Never paste the secret itself.
                  </small>
                </label>
                <label className="field full checkbox-field">
                  <input name="enabled" type="checkbox" defaultChecked={editingIntegration?.enabled ?? true} /> Enable
                  this connection
                </label>
              </div>
              <div className="notice">
                Raw tokens and passwords are rejected by the API. Fields marked * are required; missing optional values
                use the defaults shown.
              </div>
              <div className="modalactions">
                <button type="button" className="btn" onClick={() => setIntegrationModal(false)}>
                  Cancel
                </button>
                <button className="btn primary">Save connection</button>
              </div>
            </form>
          </section>
        </div>
      )}
    </>
  );
}

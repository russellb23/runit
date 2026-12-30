import { OUTCOME_LABEL } from "../../lib/labels";
import { fmtWhen } from "../../lib/format";
import type { AppModel } from "../../hooks/useRelayOps";

export function DemoFlowDialog({ m }: { m: AppModel }) {
  const { busy, modal, policies, setModal, submitDemo } = m;
  return (
    <>
      {modal === "test" && (
        <div
          className="veil"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setModal(null);
          }}
        >
          <section className="modal">
            <h3>Demo flow</h3>
            <p>
              Rehearse the whole relay lifecycle without notifying anyone. Acknowledge, assign, raise a spike, and
              resolve the demo relay just like a real one.
            </p>
            <form onSubmit={submitDemo}>
              <div className="form">
                <label className="field">
                  Severity
                  <select name="severity" defaultValue="warning">
                    {["critical", "error", "warning", "info"].map((x) => (
                      <option key={x} value={x}>
                        {x[0].toUpperCase() + x.slice(1)}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="field full">
                  Preview a relay route (optional)
                  <select name="policy" defaultValue="">
                    <option value="">No route</option>
                    {policies.map((p) => (
                      <option value={p.id} key={p.id}>
                        {p.name} · {p.timezone}
                      </option>
                    ))}
                  </select>
                  <small className="field-help">
                    The timeline lists who the route would have notified. Nothing is sent.
                  </small>
                </label>
              </div>
              <div className="demo-note">
                Demo relays are marked DEMO, are never queued for delivery, and use no real channels.
              </div>
              <div className="modalactions">
                <button type="button" className="btn" onClick={() => setModal(null)}>
                  Cancel
                </button>
                <button className="btn primary" disabled={busy}>
                  {busy ? "Creating…" : "Start demo"}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}
    </>
  );
}

export function NewRelayDialog({ m }: { m: AppModel }) {
  const { busy, modal, policies, setModal, submitIncident } = m;
  return (
    <>
      {modal === "incident" && (
        <div
          className="veil"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setModal(null);
          }}
        >
          <section className="modal">
            <h3>Create a relay</h3>
            <p>Submit a manual relay into the relay workflow.</p>
            <form onSubmit={(e) => submitIncident(e, false)}>
              <div className="form">
                <label className="field full">
                  Title
                  <input name="title" required maxLength={200} defaultValue="" placeholder="Describe the relay" />
                </label>
                {modal === "incident" && (
                  <label className="field">
                    Deduplication key
                    <input name="dedup_key" required placeholder="service/condition" />
                  </label>
                )}
                <label className="field">
                  Service
                  <input name="service" required placeholder="payments-api" />
                </label>
                {modal === "incident" && (
                  <label className="field">
                    Source
                    <input name="source" defaultValue="manual" />
                    <small className="field-help">
                      Source identifies the system or workflow that raised this relay (for example, Prometheus, a
                      deployment monitor, or manual). It is a label for filtering and reporting; it does not select a
                      notification channel.
                    </small>
                  </label>
                )}
                <label className="field">
                  Severity
                  <select name="severity" defaultValue="warning">
                    {["critical", "error", "warning", "info"].map((x) => (
                      <option key={x} value={x}>
                        {x[0].toUpperCase() + x.slice(1)}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="field full">
                  Relay route
                  <select name="policy" defaultValue="">
                    <option value="">No relay route</option>
                    {policies.map((p) => (
                      <option value={p.id} key={p.id}>
                        {p.name} · {p.timezone}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="field full">
                  Description
                  <textarea name="description" defaultValue="" maxLength={1000} />
                </label>
              </div>
              <div className="modalactions">
                <button className="btn" type="button" onClick={() => setModal(null)}>
                  Cancel
                </button>
                <button className="btn primary" disabled={busy}>
                  {busy ? "Creating…" : "Create relay"}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}
    </>
  );
}

export function RouteHistoryDialog({ m }: { m: AppModel }) {
  const {
    can,
    policies,
    relayRouting,
    rerouteChoice,
    rerouteReason,
    revertRoute,
    routingBusy,
    setRerouteChoice,
    setRerouteReason,
    setWhyRelay,
    submitReroute,
    whyRelay,
  } = m;
  return (
    <>
      {whyRelay && (
        <div
          className="veil"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setWhyRelay(null);
          }}
        >
          <section className="modal rules-modal">
            <div className="heading">
              <div>
                <h3>Why {whyRelay.incident_number} has this route</h3>
                <p>
                  {relayRouting ? (
                    relayRouting.route_id ? (
                      <>
                        Current route: <strong>{relayRouting.route_name || "a relay route"}</strong>
                      </>
                    ) : (
                      "This relay has no route, so nobody is paged automatically."
                    )
                  ) : (
                    "Loading…"
                  )}
                </p>
              </div>
              <button type="button" className="btn" onClick={() => setWhyRelay(null)}>
                Close
              </button>
            </div>
            {relayRouting && (
              <>
                {relayRouting.decisions.length ? (
                  <ol className="rule-list">
                    {relayRouting.decisions.map((d) => (
                      <li key={d.id}>
                        <div className="rule-main">
                          <strong>
                            {OUTCOME_LABEL[d.outcome] || d.outcome}: {d.from_route || "no route"} →{" "}
                            {d.to_route || "no route"}
                          </strong>
                          <small>
                            {fmtWhen(d.created_at)} ·{" "}
                            {d.kind === "rule" ? `rule "${d.rule_name || "deleted rule"}"` : d.actor}
                          </small>
                          <small>{d.reason || "No reason recorded."}</small>
                        </div>
                      </li>
                    ))}
                  </ol>
                ) : (
                  <div className="empty">
                    Nobody and no rule has changed this relay's route. It has the route it arrived with.
                  </div>
                )}
                {can("relays.reroute") && relayRouting.status !== "resolved" && (
                  <>
                    <form className="form" onSubmit={submitReroute}>
                      <label className="field">
                        Change the route to
                        <select required value={rerouteChoice} onChange={(e) => setRerouteChoice(e.target.value)}>
                          <option value="" disabled>
                            Choose a relay route
                          </option>
                          {policies
                            .filter((p) => p.id !== relayRouting.route_id)
                            .map((p) => (
                              <option key={p.id} value={p.id}>
                                {p.name}
                              </option>
                            ))}
                        </select>
                      </label>
                      <label className="field">
                        Reason (optional)
                        <input
                          maxLength={500}
                          value={rerouteReason}
                          onChange={(e) => setRerouteReason(e.target.value)}
                        />
                      </label>
                      <div className="modalactions">
                        <button
                          type="button"
                          className="btn"
                          disabled={routingBusy || !relayRouting.can_revert}
                          title={
                            !relayRouting.can_revert
                              ? "There is no routing change to undo"
                              : "Go back to the route this relay had before the last change"
                          }
                          onClick={revertRoute}
                        >
                          Revert last change
                        </button>
                        <button
                          className="btn primary"
                          disabled={routingBusy || !rerouteChoice}
                          title={!rerouteChoice ? "Choose a route first" : undefined}
                        >
                          Change route
                        </button>
                      </div>
                    </form>
                  </>
                )}
              </>
            )}
          </section>
        </div>
      )}
    </>
  );
}

export function AssignDialog({ m }: { m: AppModel }) {
  const {
    assignChoice,
    assignTarget,
    assignsDirectly,
    busy,
    myResp,
    responders,
    setAssignChoice,
    setAssignTarget,
    submitAssign,
  } = m;
  return (
    <>
      {assignTarget && (
        <div
          className="veil"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setAssignTarget(null);
          }}
        >
          <section className="modal">
            <h3>Assign {assignTarget.incident_number}</h3>
            <p>{assignTarget.title}</p>
            <form onSubmit={submitAssign}>
              <div className="form">
                <label className="field full">
                  Assign to
                  <select required value={assignChoice} onChange={(e) => setAssignChoice(e.target.value)}>
                    <option value="" disabled>
                      Choose a responder
                    </option>
                    {responders.map((r) => (
                      <option key={r.handle} value={r.handle}>
                        {r.handle}
                        {r.team ? ` · ${r.team}` : ""}
                        {myResp?.handle === r.handle ? " (you)" : ""}
                      </option>
                    ))}
                  </select>
                </label>
                {assignChoice && (
                  <div className={`hint ${assignsDirectly(assignChoice) ? "ok" : ""}`}>
                    {myResp?.handle === assignChoice
                      ? "You are taking this relay yourself."
                      : assignsDirectly(assignChoice)
                        ? "You lead this team, so the assignment takes effect immediately."
                        : `${assignChoice} will be asked to accept first. Only a team lead can assign a relay without the assignee's permission.${myResp?.handle ? "" : " Your login is not linked to a responder; add your login e-mail as an e-mail channel under Users & channels."}`}
                  </div>
                )}
                <label className="field full">
                  Note (optional)
                  <textarea name="note" maxLength={500} />
                </label>
              </div>
              <div className="modalactions">
                <button type="button" className="btn" onClick={() => setAssignTarget(null)}>
                  Cancel
                </button>
                <button
                  title={!assignChoice ? "Choose a responder first" : undefined}
                  className="btn primary"
                  disabled={busy || !assignChoice}
                >
                  {assignChoice && assignsDirectly(assignChoice) ? "Assign" : "Send request"}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}
    </>
  );
}

export function ResolveDialog({ m }: { m: AppModel }) {
  const { busy, resolveTarget, setResolveTarget, submitResolve } = m;
  return (
    <>
      {resolveTarget && (
        <div
          className="veil"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setResolveTarget(null);
          }}
        >
          <section className="modal">
            <h3>Resolve {resolveTarget.incident_number}</h3>
            <p>A resolution note is required to complete a relay.</p>
            <form onSubmit={submitResolve}>
              <label className="field full">
                Resolution
                <textarea
                  name="note"
                  required
                  minLength={3}
                  maxLength={2000}
                  rows={4}
                  autoFocus
                  placeholder="What was wrong, and what fixed it?"
                />
              </label>
              <div className="modalactions">
                <button type="button" className="btn" onClick={() => setResolveTarget(null)}>
                  Cancel
                </button>
                <button className="btn primary" disabled={busy}>
                  {busy ? "Resolving…" : "Resolve relay"}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}
    </>
  );
}

export function SpikeDialog({ m }: { m: AppModel }) {
  const { busy, setSpikeTarget, spikeTarget, submitSpike } = m;
  return (
    <>
      {spikeTarget && (
        <div
          className="veil"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setSpikeTarget(null);
          }}
        >
          <section className="modal">
            <h3>Raise a spike on {spikeTarget.incident_number}</h3>
            <p>
              Tell your team lead this relay was assigned to you by mistake. They can reassign it or keep it with you.
            </p>
            <form onSubmit={submitSpike}>
              <label className="field full">
                Why is this not yours?
                <textarea
                  name="reason"
                  required
                  minLength={3}
                  maxLength={1000}
                  rows={3}
                  autoFocus
                  placeholder="For example: this is a database alert and I am on the web team."
                />
              </label>
              <div className="modalactions">
                <button type="button" className="btn" onClick={() => setSpikeTarget(null)}>
                  Cancel
                </button>
                <button className="btn primary" disabled={busy}>
                  {busy ? "Sending…" : "Raise spike"}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}
    </>
  );
}

export function SpikeAnswerDialog({ m }: { m: AppModel }) {
  const { answerSpike, busy, responders, setSpikeAnswer, spikeAnswer } = m;
  return (
    <>
      {spikeAnswer && (
        <div
          className="veil"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setSpikeAnswer(null);
          }}
        >
          <section className="modal">
            <h3>Spike on {spikeAnswer.incident_number}</h3>
            <p>
              {spikeAnswer.raised_by}: “{spikeAnswer.reason}”
            </p>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const f = new FormData(e.currentTarget);
                answerSpike(spikeAnswer, "reassign", String(f.get("assignee") || ""), String(f.get("note") || ""));
              }}
            >
              <div className="form">
                <label className="field full">
                  Reassign to
                  <select name="assignee" defaultValue="">
                    <option value="" disabled>
                      Choose a responder
                    </option>
                    {responders
                      .filter((r) => r.handle !== spikeAnswer.raised_by)
                      .map((r) => (
                        <option key={r.handle} value={r.handle}>
                          {r.handle}
                          {r.team ? ` · ${r.team}` : ""}
                        </option>
                      ))}
                  </select>
                </label>
                <label className="field full">
                  Note (optional)
                  <textarea name="note" maxLength={1000} />
                </label>
              </div>
              <div className="modalactions">
                <button type="button" className="btn" onClick={() => setSpikeAnswer(null)}>
                  Cancel
                </button>
                <button
                  type="button"
                  className="btn"
                  disabled={busy}
                  onClick={(e) => {
                    const f = new FormData(e.currentTarget.form as HTMLFormElement);
                    answerSpike(spikeAnswer, "dismiss", "", String(f.get("note") || ""));
                  }}
                >
                  Keep with {spikeAnswer.raised_by}
                </button>
                <button className="btn primary" disabled={busy}>
                  Reassign
                </button>
              </div>
            </form>
          </section>
        </div>
      )}
    </>
  );
}

export function RelayContextMenu({ m }: { m: AppModel }) {
  const { actOnIncident, canRespond, choose, incidentMenu, ping, setAssignChoice, setAssignTarget, setIncidentMenu } =
    m;
  return (
    <>
      {incidentMenu && (
        <div className="context-backdrop" onClick={() => setIncidentMenu(null)}>
          <div
            className="context-menu"
            style={{
              left: Math.min(incidentMenu.x, window.innerWidth - 220),
              top: Math.min(incidentMenu.y, window.innerHeight - 190),
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <strong>{incidentMenu.incident.incident_number}</strong>
            <button
              onClick={() => {
                choose(incidentMenu.incident);
                setIncidentMenu(null);
              }}
            >
              View details
            </button>
            {canRespond &&
              incidentMenu.incident.status !== "acknowledged" &&
              incidentMenu.incident.status !== "resolved" && (
                <button onClick={() => actOnIncident(incidentMenu.incident, "acknowledge")}>Acknowledge</button>
              )}
            {canRespond && incidentMenu.incident.status !== "resolved" && (
              <button onClick={() => actOnIncident(incidentMenu.incident, "resolve")}>Resolve</button>
            )}
            {canRespond && incidentMenu.incident.status !== "resolved" && (
              <button
                onClick={() => {
                  setAssignChoice("");
                  setAssignTarget(incidentMenu.incident);
                  setIncidentMenu(null);
                }}
              >
                Assign…
              </button>
            )}
            <button
              onClick={() =>
                navigator.clipboard.writeText(incidentMenu.incident.incident_number).then(() => {
                  ping("Relay ID copied");
                  setIncidentMenu(null);
                })
              }
            >
              Copy relay ID
            </button>
          </div>
        </div>
      )}
    </>
  );
}

import { fmtWhen } from "../../lib/format";
import { describeConditions } from "../../lib/rules";
import { OUTCOME_LABEL } from "../../lib/labels";
import type { AppModel } from "../../hooks/useRelayOps";

export function RoutingRulesPage({ m }: { m: AppModel }) {
  const {
    can,
    decisionFilter,
    deleteRoutingRule,
    deleteStormRule,
    editRule,
    editStormRule,
    loadRouting,
    moveRoutingRule,
    newRuleEditor,
    newStormEditor,
    notices,
    page,
    routingBusy,
    routingDecisions,
    routingRules,
    setDecisionFilter,
    setReplay,
    setRuleEditor,
    setRuleMode,
    setStormEditor,
    setStormMode,
    setStormReplay,
    stormRules,
    storms,
    viewRelay,
  } = m;
  return (
    <>
      {can("routing.view") && (
        <section className="panel settings-page routing-page">
          <div className="heading">
            <div>
              <h2>Routing rules</h2>
              <p>
                A rule gives a route to new relays that arrive without one, so nothing that matches goes unpaged. A rule
                never replaces a route the sender chose. Start in <strong>Dry run</strong>: it records what it would
                have done and changes nothing. A rule that routes too many relays in an hour switches itself back to dry
                run and notifies the owners.
              </p>
            </div>
            <div className="refresh-control">
              <button className="btn" disabled={routingBusy} onClick={() => loadRouting()}>
                {routingBusy ? "Loading…" : "↻ Refresh"}
              </button>
              <button
                className="btn primary"
                disabled={!can("routing.manage")}
                title={!can("routing.manage") ? "Your role does not have this permission" : undefined}
                onClick={() => {
                  setReplay(null);
                  setRuleEditor(newRuleEditor());
                }}
              >
                ＋ New rule
              </button>
            </div>
          </div>
          {notices.length > 0 && (
            <div className="notice-list">
              <h3>Notices for owners</h3>
              {notices.slice(0, 5).map((n) => (
                <div className={`owner-notice ${n.kind}`} key={n.id}>
                  <strong>{n.subject.replace("[RelayOps] ", "")}</strong>
                  <small>
                    {fmtWhen(n.created_at)} ·{" "}
                    {n.status === "sent"
                      ? "e-mailed to the owners"
                      : n.status === "pending"
                        ? "e-mail pending"
                        : `not e-mailed${n.last_error ? `: ${n.last_error}` : ""}`}
                  </small>
                  <p>{n.body}</p>
                </div>
              ))}
            </div>
          )}
          {routingRules.length ? (
            <ol className="rule-list routing-list">
              {routingRules.map((r, i) => (
                <li key={r.id} className={`rule-card ${r.mode}`}>
                  <div className="rule-main">
                    <strong>{r.name}</strong>
                    <small>When {describeConditions(r.conditions)}</small>
                    <small>
                      {r.route_id ? (
                        <>
                          Gives the relay: <strong>{r.route_name || "a relay route"}</strong>
                        </>
                      ) : (
                        <span className="perm-warning">
                          Its route was deleted, so it cannot apply. Edit it to choose another.
                        </span>
                      )}
                    </small>
                    <small>
                      Last 24 hours: {r.stats.applied_24h} applied · {r.stats.would_apply_24h} would apply ·{" "}
                      {r.stats.failed_24h} failed · this hour {r.stats.applied_1h} of {r.hourly_limit} allowed
                    </small>
                    {r.tripped_at && r.mode !== "active" && (
                      <small className="perm-warning">
                        Switched to dry run by the circuit breaker on {fmtWhen(r.tripped_at)}.
                      </small>
                    )}
                  </div>
                  <div className="rule-actions">
                    <label className="rows-per-page">
                      Mode{" "}
                      <select
                        className="control"
                        aria-label={`Mode of ${r.name}`}
                        value={r.mode}
                        disabled={!can("routing.manage")}
                        title={!can("routing.manage") ? "Your role does not have this permission" : undefined}
                        onChange={(e) => setRuleMode(r, e.target.value as "off" | "dry_run" | "active")}
                      >
                        <option value="off">Off</option>
                        <option value="dry_run">Dry run</option>
                        <option value="active">Active</option>
                      </select>
                    </label>
                    <button
                      type="button"
                      className="btn"
                      disabled={!can("routing.manage") || i === 0}
                      title={
                        !can("routing.manage")
                          ? "Your role does not have this permission"
                          : i === 0
                            ? "Already first"
                            : "Check this rule earlier"
                      }
                      onClick={() => moveRoutingRule(r, -1)}
                      aria-label={`Move ${r.name} earlier`}
                    >
                      ↑
                    </button>
                    <button
                      type="button"
                      className="btn"
                      disabled={!can("routing.manage") || i === routingRules.length - 1}
                      title={
                        !can("routing.manage")
                          ? "Your role does not have this permission"
                          : i === routingRules.length - 1
                            ? "Already last"
                            : "Check this rule later"
                      }
                      onClick={() => moveRoutingRule(r, 1)}
                      aria-label={`Move ${r.name} later`}
                    >
                      ↓
                    </button>
                    <button
                      type="button"
                      className="btn"
                      disabled={!can("routing.manage")}
                      title={!can("routing.manage") ? "Your role does not have this permission" : undefined}
                      onClick={() => editRule(r)}
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      className="btn danger"
                      disabled={!can("routing.manage")}
                      title={!can("routing.manage") ? "Your role does not have this permission" : undefined}
                      onClick={() => deleteRoutingRule(r)}
                    >
                      Delete
                    </button>
                  </div>
                </li>
              ))}
            </ol>
          ) : (
            <div className="empty">
              No routing rules yet. Relays without a route are not paged until someone assigns one.
            </div>
          )}
          <div className="heading">
            <div>
              <h3>Storm rules</h3>
              <p>
                When many matching relays arrive together, open <strong>one storm relay</strong> that pages a broader
                route once. The related relays are <strong>not</strong> rerouted: they keep their own routes and keep
                paging, and are grouped under the storm relay. A storm stays open while matching relays keep arriving,
                and closes when it goes quiet or its relay is resolved.
              </p>
            </div>
            <div className="refresh-control">
              <button
                className="btn primary"
                disabled={!can("routing.manage")}
                title={!can("routing.manage") ? "Your role does not have this permission" : undefined}
                onClick={() => {
                  setStormReplay(null);
                  setStormEditor(newStormEditor());
                }}
              >
                ＋ New storm rule
              </button>
            </div>
          </div>
          {stormRules.length ? (
            <ol className="rule-list routing-list">
              {stormRules.map((r) => (
                <li key={r.id} className={`rule-card ${r.mode}`}>
                  <div className="rule-main">
                    <strong>{r.name}</strong>
                    <small>When {describeConditions(r.conditions)}</small>
                    <small>
                      {r.threshold} or more within {r.window_minutes} minutes
                      {r.group_by !== "none" ? `, counted separately for each ${r.group_by}` : ""} opens a storm relay
                      that pages{" "}
                      {r.route_id ? (
                        <strong>{r.route_name || "a relay route"}</strong>
                      ) : (
                        <span className="perm-warning">no route (its route was deleted)</span>
                      )}
                    </small>
                    <small>
                      Last 24 hours: {r.stats.storms_24h} opened · {r.stats.would_open_24h} would open (dry run) ·{" "}
                      {r.stats.relays_24h} relays grouped · at most {r.max_storms_per_hour} per hour
                    </small>
                    {r.tripped_at && r.mode !== "active" && (
                      <small className="perm-warning">
                        Switched to dry run by the circuit breaker on {fmtWhen(r.tripped_at)}.
                      </small>
                    )}
                  </div>
                  <div className="rule-actions">
                    <label className="rows-per-page">
                      Mode{" "}
                      <select
                        className="control"
                        aria-label={`Mode of ${r.name}`}
                        value={r.mode}
                        disabled={!can("routing.manage")}
                        title={!can("routing.manage") ? "Your role does not have this permission" : undefined}
                        onChange={(e) => setStormMode(r, e.target.value as "off" | "dry_run" | "active")}
                      >
                        <option value="off">Off</option>
                        <option value="dry_run">Dry run</option>
                        <option value="active">Active</option>
                      </select>
                    </label>
                    <button
                      type="button"
                      className="btn"
                      disabled={!can("routing.manage")}
                      title={!can("routing.manage") ? "Your role does not have this permission" : undefined}
                      onClick={() => editStormRule(r)}
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      className="btn danger"
                      disabled={!can("routing.manage")}
                      title={!can("routing.manage") ? "Your role does not have this permission" : undefined}
                      onClick={() => deleteStormRule(r)}
                    >
                      Delete
                    </button>
                  </div>
                </li>
              ))}
            </ol>
          ) : (
            <div className="empty">
              No storm rules yet. Without one, a flood of related relays pages each route separately and nobody is told
              it is a flood.
            </div>
          )}
          {storms.length > 0 && (
            <>
              <h4 className="intel-sub">Recent storms</h4>
              <div className="chart-scroll">
                <table className="perf-table plan-table">
                  <thead>
                    <tr>
                      <th>Opened</th>
                      <th>Rule</th>
                      <th>Group</th>
                      <th>Relays</th>
                      <th>Storm relay</th>
                      <th>State</th>
                    </tr>
                  </thead>
                  <tbody>
                    {storms.map((st) => (
                      <tr key={st.id}>
                        <td>{fmtWhen(st.opened_at)}</td>
                        <td>{st.rule_name}</td>
                        <td>{st.group_key || "all"}</td>
                        <td>{st.member_count}</td>
                        <td>
                          {st.incident_id ? (
                            <button type="button" className="linklike" onClick={() => viewRelay(st.incident_id!)}>
                              {st.parent_number}
                            </button>
                          ) : (
                            "none (dry run)"
                          )}
                        </td>
                        <td>{st.mode === "dry_run" ? "dry run" : st.status}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
          <div className="heading">
            <div>
              <h3>Decision log</h3>
              <p>
                Every routing decision from the last 7 days, including dry runs, so you can see what a rule would have
                done before you switch it on.
              </p>
            </div>
            <div className="refresh-control">
              <label className="rows-per-page">
                Rule{" "}
                <select
                  className="control"
                  aria-label="Filter by rule"
                  value={decisionFilter.rule}
                  onChange={(e) => setDecisionFilter({ ...decisionFilter, rule: e.target.value })}
                >
                  <option value="">All rules</option>
                  {routingRules.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="rows-per-page">
                Outcome{" "}
                <select
                  className="control"
                  aria-label="Filter by outcome"
                  value={decisionFilter.outcome}
                  onChange={(e) => setDecisionFilter({ ...decisionFilter, outcome: e.target.value })}
                >
                  <option value="">All</option>
                  {Object.entries(OUTCOME_LABEL).map(([k, l]) => (
                    <option key={k} value={k}>
                      {l}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          </div>
          {routingDecisions.length ? (
            <div className="chart-scroll">
              <table className="perf-table plan-table">
                <thead>
                  <tr>
                    <th>When</th>
                    <th>Relay</th>
                    <th>Decision</th>
                    <th>Route change</th>
                    <th>Why</th>
                  </tr>
                </thead>
                <tbody>
                  {routingDecisions.map((d) => (
                    <tr key={d.id}>
                      <td>{fmtWhen(d.created_at)}</td>
                      <td>
                        <button type="button" className="linklike" onClick={() => viewRelay(d.incident_id)}>
                          {d.incident_number}
                        </button>
                        <small className="cell-sub">{d.incident_title}</small>
                      </td>
                      <td>
                        {OUTCOME_LABEL[d.outcome] || d.outcome}
                        <small className="cell-sub">
                          {d.kind === "rule"
                            ? `rule: ${d.rule_name || "deleted rule"}`
                            : d.kind === "storm"
                              ? "storm rule"
                              : d.kind === "manual"
                                ? `by ${d.actor}`
                                : `reverted by ${d.actor}`}
                        </small>
                      </td>
                      <td>
                        {d.from_route || "no route"} → {d.to_route || "no route"}
                      </td>
                      <td>{d.reason || "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="empty">No routing decisions in the last 7 days.</div>
          )}
        </section>
      )}
    </>
  );
}

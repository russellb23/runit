import { RULE_FIELDS, RULE_OPS } from "../../lib/rules";
import { fmtWhen } from "../../lib/format";
import type { AppModel } from "../../hooks/useRelayOps";

export function RoutingRuleDialog({ m }: { m: AppModel }) {
  const {
    policies,
    replay,
    replayDays,
    routingBusy,
    ruleEditor,
    runReplay,
    saveRoutingRule,
    setEditorCondition,
    setReplay,
    setReplayDays,
    setRuleEditor,
    viewRelay,
  } = m;
  return (
    <>
      {ruleEditor && (
        <div
          className="veil"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) {
              setRuleEditor(null);
              setReplay(null);
            }
          }}
        >
          <section className="modal rules-modal">
            <h3>{ruleEditor.id ? "Edit routing rule" : "New routing rule"}</h3>
            <p>
              Matches new relays that have no route and gives them one. Matching is case-insensitive and all conditions
              must hold.
            </p>
            <form onSubmit={saveRoutingRule}>
              <div className="form">
                <label className="field">
                  Rule name
                  <input
                    required
                    maxLength={120}
                    value={ruleEditor.name}
                    placeholder="Checkout database alerts"
                    onChange={(e) => setRuleEditor({ ...ruleEditor, name: e.target.value })}
                  />
                </label>
                <label className="field">
                  Give matching relays this route
                  <select
                    required
                    value={ruleEditor.route_id}
                    onChange={(e) => setRuleEditor({ ...ruleEditor, route_id: e.target.value })}
                  >
                    <option value="" disabled>
                      Choose a relay route
                    </option>
                    {policies.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                        {(p.steps || []).length ? "" : " (no steps)"}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="field">
                  Mode
                  <select
                    value={ruleEditor.mode}
                    onChange={(e) =>
                      setRuleEditor({ ...ruleEditor, mode: e.target.value as "off" | "dry_run" | "active" })
                    }
                  >
                    <option value="off">Off: ignored</option>
                    <option value="dry_run">Dry run: only recorded</option>
                    <option value="active">Active: routes relays and pages people</option>
                  </select>
                </label>
                <label className="field">
                  Circuit breaker: most relays per hour
                  <input
                    type="number"
                    min={1}
                    max={10000}
                    required
                    value={ruleEditor.hourly_limit}
                    onChange={(e) => setRuleEditor({ ...ruleEditor, hourly_limit: Number(e.target.value) })}
                  />
                  <small className="field-help">
                    If an active rule routes this many relays within an hour it switches itself to dry run and tells the
                    owners.
                  </small>
                </label>
                <div className="field full">
                  <span>When all of these are true</span>
                  {ruleEditor.conditions.map((c, i) => (
                    <div className="condition-row" key={i}>
                      <select
                        aria-label="Field"
                        value={c.field.startsWith("labels.") ? "labels." : c.field}
                        onChange={(e) =>
                          setEditorCondition(i, {
                            field:
                              e.target.value === "labels."
                                ? `labels.${c.field.startsWith("labels.") ? c.field.slice(7) : ""}`
                                : e.target.value,
                          })
                        }
                      >
                        {RULE_FIELDS.filter((f) => f !== "status" && f !== "assignee").map((f) => (
                          <option key={f} value={f}>
                            {f === "labels." ? "label…" : f}
                          </option>
                        ))}
                      </select>
                      {c.field.startsWith("labels.") && (
                        <input
                          aria-label="Label name"
                          required
                          maxLength={64}
                          placeholder="label name"
                          value={c.field.slice(7)}
                          onChange={(e) => setEditorCondition(i, { field: `labels.${e.target.value}` })}
                        />
                      )}
                      <select
                        aria-label="Condition"
                        value={c.op}
                        onChange={(e) => setEditorCondition(i, { op: e.target.value })}
                      >
                        {Object.entries(RULE_OPS).map(([k, l]) => (
                          <option key={k} value={k}>
                            {l}
                          </option>
                        ))}
                      </select>
                      <input
                        aria-label="Value"
                        required
                        maxLength={200}
                        placeholder="value"
                        value={c.value}
                        onChange={(e) => setEditorCondition(i, { value: e.target.value })}
                      />
                      <button
                        type="button"
                        className="btn danger"
                        disabled={ruleEditor.conditions.length === 1}
                        title={ruleEditor.conditions.length === 1 ? "A rule needs at least one condition" : undefined}
                        onClick={() =>
                          setRuleEditor({ ...ruleEditor, conditions: ruleEditor.conditions.filter((_, k) => k !== i) })
                        }
                      >
                        Remove
                      </button>
                    </div>
                  ))}
                  <button
                    type="button"
                    className="btn"
                    disabled={ruleEditor.conditions.length >= 10}
                    title={ruleEditor.conditions.length >= 10 ? "A rule can have at most 10 conditions" : undefined}
                    onClick={() =>
                      setRuleEditor({
                        ...ruleEditor,
                        conditions: [...ruleEditor.conditions, { field: "service", op: "equals", value: "" }],
                      })
                    }
                  >
                    ＋ Add condition
                  </button>
                </div>
                <div className="field full replay-box">
                  <div className="replay-head">
                    <strong>Try it on recent relays first</strong>
                    <div className="sample-actions">
                      <label className="rows-per-page">
                        Look back{" "}
                        <select
                          className="control"
                          aria-label="Replay period"
                          value={replayDays}
                          onChange={(e) => setReplayDays(Number(e.target.value))}
                        >
                          {[1, 3, 7, 14, 30].map((d) => (
                            <option key={d} value={d}>
                              {d} day{d > 1 ? "s" : ""}
                            </option>
                          ))}
                        </select>
                      </label>
                      <button
                        type="button"
                        className="btn"
                        disabled={routingBusy || ruleEditor.conditions.some((c) => !c.value.trim())}
                        title={
                          ruleEditor.conditions.some((c) => !c.value.trim())
                            ? "Fill in every condition first"
                            : undefined
                        }
                        onClick={runReplay}
                      >
                        {routingBusy ? "Running…" : "Replay"}
                      </button>
                    </div>
                  </div>
                  {replay && (
                    <div className="replay-result">
                      <p>
                        <strong>{replay.matched}</strong> of the {replay.unrouted_scanned} relays without a route in the
                        last {replay.days} day{replay.days > 1 ? "s" : ""} would have matched ({replay.relays_in_window}{" "}
                        relays in total). At its busiest, {replay.peak_per_hour} matched within a single hour.
                      </p>
                      {replay.peak_per_hour >= ruleEditor.hourly_limit && (
                        <p className="perm-warning">
                          That peak reaches the circuit breaker limit of {ruleEditor.hourly_limit}, so the rule would
                          have switched itself off.{" "}
                          <button
                            type="button"
                            className="linklike"
                            onClick={() =>
                              setRuleEditor({ ...ruleEditor, hourly_limit: replay.suggested_hourly_limit })
                            }
                          >
                            Use {replay.suggested_hourly_limit}
                          </button>
                        </p>
                      )}
                      {replay.matched > 0 && (
                        <>
                          <p>
                            By severity:{" "}
                            {Object.entries(replay.by_severity)
                              .map(([k, v]) => `${v} ${k}`)
                              .join(" · ")}
                            . Handled by:{" "}
                            {replay.top_assignees.map((a) => `${a.handle} (${a.relays})`).join(", ") || "nobody yet"}.
                            Check that these are the people on the route you chose.
                          </p>
                          <ul className="intel-members">
                            {replay.samples.map((x) => (
                              <li key={x.id}>
                                <button type="button" className="linklike" onClick={() => viewRelay(x.id)}>
                                  {x.incident_number}
                                </button>
                                <span>{x.title}</span>
                                <small>
                                  {x.severity} · {x.service || "no service"}
                                </small>
                              </li>
                            ))}
                          </ul>
                        </>
                      )}
                      <small className="field-help">{replay.note}</small>
                    </div>
                  )}
                </div>
              </div>
              <div className="modalactions">
                <button
                  type="button"
                  className="btn"
                  onClick={() => {
                    setRuleEditor(null);
                    setReplay(null);
                  }}
                >
                  Cancel
                </button>
                <button className="btn primary" disabled={routingBusy}>
                  Save rule
                </button>
              </div>
            </form>
          </section>
        </div>
      )}
    </>
  );
}

export function StormRuleDialog({ m }: { m: AppModel }) {
  const {
    policies,
    routingBusy,
    runStormReplay,
    saveStormRule,
    setStormCondition,
    setStormEditor,
    setStormReplay,
    setStormReplayDays,
    stormEditor,
    stormReplay,
    stormReplayDays,
  } = m;
  return (
    <>
      {stormEditor && (
        <div
          className="veil"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) {
              setStormEditor(null);
              setStormReplay(null);
            }
          }}
        >
          <section className="modal rules-modal">
            <h3>{stormEditor.id ? "Edit storm rule" : "New storm rule"}</h3>
            <p>
              Opens one storm relay when many matching relays arrive together. It never changes the route of any related
              relay.
            </p>
            <form onSubmit={saveStormRule}>
              <div className="form">
                <label className="field">
                  Rule name
                  <input
                    required
                    maxLength={120}
                    value={stormEditor.name}
                    placeholder="Checkout storm"
                    onChange={(e) => setStormEditor({ ...stormEditor, name: e.target.value })}
                  />
                </label>
                <label className="field">
                  Page this broader route, once
                  <select
                    required
                    value={stormEditor.route_id}
                    onChange={(e) => setStormEditor({ ...stormEditor, route_id: e.target.value })}
                  >
                    <option value="" disabled>
                      Choose a relay route
                    </option>
                    {policies.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                        {(p.steps || []).length ? "" : " (no steps)"}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="field">
                  Mode
                  <select
                    value={stormEditor.mode}
                    onChange={(e) =>
                      setStormEditor({ ...stormEditor, mode: e.target.value as "off" | "dry_run" | "active" })
                    }
                  >
                    <option value="off">Off: ignored</option>
                    <option value="dry_run">Dry run: only recorded</option>
                    <option value="active">Active: opens storm relays and pages people</option>
                  </select>
                </label>
                <label className="field">
                  Count relays
                  <select
                    value={stormEditor.group_by}
                    onChange={(e) =>
                      setStormEditor({ ...stormEditor, group_by: e.target.value as "none" | "service" | "source" })
                    }
                  >
                    <option value="none">All together</option>
                    <option value="service">Separately for each service</option>
                    <option value="source">Separately for each source</option>
                  </select>
                </label>
                <label className="field">
                  How many relays
                  <input
                    type="number"
                    min={2}
                    max={10000}
                    required
                    value={stormEditor.threshold}
                    onChange={(e) => setStormEditor({ ...stormEditor, threshold: Number(e.target.value) })}
                  />
                </label>
                <label className="field">
                  Within (minutes)
                  <input
                    type="number"
                    min={1}
                    max={120}
                    required
                    value={stormEditor.window_minutes}
                    onChange={(e) => setStormEditor({ ...stormEditor, window_minutes: Number(e.target.value) })}
                  />
                </label>
                <label className="field">
                  Keep the storm open while relays keep arriving, until quiet for (minutes)
                  <input
                    type="number"
                    min={5}
                    max={1440}
                    required
                    value={stormEditor.cooldown_minutes}
                    onChange={(e) => setStormEditor({ ...stormEditor, cooldown_minutes: Number(e.target.value) })}
                  />
                </label>
                <label className="field">
                  Storm relay severity
                  <select
                    value={stormEditor.severity}
                    onChange={(e) => setStormEditor({ ...stormEditor, severity: e.target.value })}
                  >
                    <option value="auto">Automatic: the most severe related relay</option>
                    <option value="critical">Critical</option>
                    <option value="error">Error</option>
                    <option value="warning">Warning</option>
                    <option value="info">Info</option>
                  </select>
                </label>
                <label className="field">
                  Circuit breaker: most storms per hour
                  <input
                    type="number"
                    min={1}
                    max={100}
                    required
                    value={stormEditor.max_storms_per_hour}
                    onChange={(e) => setStormEditor({ ...stormEditor, max_storms_per_hour: Number(e.target.value) })}
                  />
                  <small className="field-help">
                    If an active rule opens this many storms within an hour it switches itself to dry run and tells the
                    owners.
                  </small>
                </label>
                <div className="field full">
                  <span>Count relays that match all of these</span>
                  {stormEditor.conditions.map((c, i) => (
                    <div className="condition-row" key={i}>
                      <select
                        aria-label="Field"
                        value={c.field.startsWith("labels.") ? "labels." : c.field}
                        onChange={(e) =>
                          setStormCondition(i, {
                            field:
                              e.target.value === "labels."
                                ? `labels.${c.field.startsWith("labels.") ? c.field.slice(7) : ""}`
                                : e.target.value,
                          })
                        }
                      >
                        {RULE_FIELDS.filter((f) => f !== "status" && f !== "assignee").map((f) => (
                          <option key={f} value={f}>
                            {f === "labels." ? "label…" : f}
                          </option>
                        ))}
                      </select>
                      {c.field.startsWith("labels.") && (
                        <input
                          aria-label="Label name"
                          required
                          maxLength={64}
                          placeholder="label name"
                          value={c.field.slice(7)}
                          onChange={(e) => setStormCondition(i, { field: `labels.${e.target.value}` })}
                        />
                      )}
                      <select
                        aria-label="Condition"
                        value={c.op}
                        onChange={(e) => setStormCondition(i, { op: e.target.value })}
                      >
                        {Object.entries(RULE_OPS).map(([k, l]) => (
                          <option key={k} value={k}>
                            {l}
                          </option>
                        ))}
                      </select>
                      <input
                        aria-label="Value"
                        required
                        maxLength={200}
                        placeholder="value"
                        value={c.value}
                        onChange={(e) => setStormCondition(i, { value: e.target.value })}
                      />
                      <button
                        type="button"
                        className="btn danger"
                        disabled={stormEditor.conditions.length === 1}
                        title={stormEditor.conditions.length === 1 ? "A rule needs at least one condition" : undefined}
                        onClick={() =>
                          setStormEditor({
                            ...stormEditor,
                            conditions: stormEditor.conditions.filter((_, k) => k !== i),
                          })
                        }
                      >
                        Remove
                      </button>
                    </div>
                  ))}
                  <button
                    type="button"
                    className="btn"
                    disabled={stormEditor.conditions.length >= 10}
                    title={stormEditor.conditions.length >= 10 ? "A rule can have at most 10 conditions" : undefined}
                    onClick={() =>
                      setStormEditor({
                        ...stormEditor,
                        conditions: [...stormEditor.conditions, { field: "service", op: "equals", value: "" }],
                      })
                    }
                  >
                    ＋ Add condition
                  </button>
                </div>
                <div className="field full replay-box">
                  <div className="replay-head">
                    <strong>Try it on recent history first</strong>
                    <div className="sample-actions">
                      <label className="rows-per-page">
                        Look back{" "}
                        <select
                          className="control"
                          aria-label="Replay period"
                          value={stormReplayDays}
                          onChange={(e) => setStormReplayDays(Number(e.target.value))}
                        >
                          {[1, 3, 7, 14, 30].map((d) => (
                            <option key={d} value={d}>
                              {d} day{d > 1 ? "s" : ""}
                            </option>
                          ))}
                        </select>
                      </label>
                      <button
                        type="button"
                        className="btn"
                        disabled={routingBusy || stormEditor.conditions.some((c) => !c.value.trim())}
                        title={
                          stormEditor.conditions.some((c) => !c.value.trim())
                            ? "Fill in every condition first"
                            : undefined
                        }
                        onClick={runStormReplay}
                      >
                        {routingBusy ? "Running…" : "Replay"}
                      </button>
                    </div>
                  </div>
                  {stormReplay && (
                    <div className="replay-result">
                      <p>
                        Of {stormReplay.relays_scanned} relays in the last {stormReplay.days} day
                        {stormReplay.days > 1 ? "s" : ""}, <strong>{stormReplay.matched}</strong> matched. This rule
                        would have opened <strong>{stormReplay.storms}</strong> storm
                        {stormReplay.storms === 1 ? "" : "s"}.
                      </p>
                      {stormReplay.storms > 0 && (
                        <>
                          <p>
                            If that is more than you expect, raise the number of relays or shorten the time window. If
                            it is zero and you expected storms, lower the number.
                          </p>
                          <ul className="intel-members">
                            {stormReplay.list.map((x, i) => (
                              <li key={i}>
                                <span>
                                  {fmtWhen(x.opened_at)}
                                  {x.group ? ` · ${x.group}` : ""}
                                </span>
                                <span>
                                  {x.total_relays} relays ({x.relays_at_open} at the start, {x.absorbed_after} joined
                                  later)
                                </span>
                                <small>until {fmtWhen(x.last_relay_at)}</small>
                              </li>
                            ))}
                          </ul>
                        </>
                      )}
                      <small className="field-help">{stormReplay.note}</small>
                    </div>
                  )}
                </div>
              </div>
              <div className="modalactions">
                <button
                  type="button"
                  className="btn"
                  onClick={() => {
                    setStormEditor(null);
                    setStormReplay(null);
                  }}
                >
                  Cancel
                </button>
                <button className="btn primary" disabled={routingBusy}>
                  Save storm rule
                </button>
              </div>
            </form>
          </section>
        </div>
      )}
    </>
  );
}

import { describeRule, RULE_FIELDS, RULE_OPS } from "../../lib/rules";
import type { AppModel } from "../../hooks/useRelayOps";

export function GroupRulesDialog({ m }: { m: AppModel }) {
  const {
    can,
    deleteRule,
    groupRules,
    moveRule,
    ruleDraft,
    rulesModal,
    saveRule,
    setDraftCondition,
    setRuleDraft,
    setRulesModal,
    toggleRule,
  } = m;
  return (
    <>
      {rulesModal && (
        <div
          className="veil"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) {
              setRulesModal(false);
              setRuleDraft(null);
            }
          }}
        >
          <section className="modal rules-modal">
            <div className="heading">
              <div>
                <h3>Group rules</h3>
                <p>
                  The first enabled rule that matches a relay decides its group. Use {"{service}"}, {"{source}"}, or{" "}
                  {"{severity}"} in a group name to split a rule into several groups.
                </p>
              </div>
              <button
                type="button"
                className="btn"
                onClick={() => {
                  setRulesModal(false);
                  setRuleDraft(null);
                }}
              >
                Close
              </button>
            </div>
            {!ruleDraft ? (
              <>
                {groupRules.length ? (
                  <ol className="rule-list">
                    {groupRules.map((r, i) => (
                      <li key={r.id} className={r.enabled ? "" : "disabled"}>
                        <div className="rule-main">
                          <strong>{r.name}</strong>
                          <small>{describeRule(r)}</small>
                          <small>Group: {r.group_label}</small>
                        </div>
                        <div className="rule-actions">
                          <button
                            type="button"
                            className="btn"
                            disabled={!can("intelligence.rules")}
                            title={
                              !can("intelligence.rules")
                                ? "Your role does not have this permission"
                                : r.enabled
                                  ? "Disable this rule"
                                  : "Enable this rule"
                            }
                            onClick={() => toggleRule(r)}
                          >
                            {r.enabled ? "Disable" : "Enable"}
                          </button>
                          <button
                            type="button"
                            className="btn"
                            disabled={!can("intelligence.rules") || i === 0}
                            title={
                              !can("intelligence.rules")
                                ? "Your role does not have this permission"
                                : i === 0
                                  ? "Already first"
                                  : "Check this rule earlier"
                            }
                            onClick={() => moveRule(r, -1)}
                            aria-label={`Move ${r.name} earlier`}
                          >
                            ↑
                          </button>
                          <button
                            type="button"
                            className="btn"
                            disabled={!can("intelligence.rules") || i === groupRules.length - 1}
                            title={
                              !can("intelligence.rules")
                                ? "Your role does not have this permission"
                                : i === groupRules.length - 1
                                  ? "Already last"
                                  : "Check this rule later"
                            }
                            onClick={() => moveRule(r, 1)}
                            aria-label={`Move ${r.name} later`}
                          >
                            ↓
                          </button>
                          <button
                            type="button"
                            className="btn"
                            disabled={!can("intelligence.rules")}
                            title={!can("intelligence.rules") ? "Your role does not have this permission" : undefined}
                            onClick={() =>
                              setRuleDraft({
                                id: r.id,
                                name: r.name,
                                enabled: r.enabled,
                                group_label: r.group_label,
                                conditions: r.conditions.map((c) => ({ ...c })),
                              })
                            }
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            className="btn danger"
                            disabled={!can("intelligence.rules")}
                            title={!can("intelligence.rules") ? "Your role does not have this permission" : undefined}
                            onClick={() => deleteRule(r)}
                          >
                            Delete
                          </button>
                        </div>
                      </li>
                    ))}
                  </ol>
                ) : (
                  <div className="empty">No rules yet.</div>
                )}
                <div className="modalactions">
                  <button
                    type="button"
                    className="btn primary"
                    disabled={!can("intelligence.rules")}
                    title={!can("intelligence.rules") ? "Your role does not have this permission" : undefined}
                    onClick={() =>
                      setRuleDraft({
                        name: "",
                        enabled: true,
                        group_label: "",
                        conditions: [{ field: "service", op: "equals", value: "" }],
                      })
                    }
                  >
                    ＋ New rule
                  </button>
                </div>
              </>
            ) : (
              <form onSubmit={saveRule}>
                <div className="form">
                  <label className="field">
                    Rule name
                    <input
                      required
                      maxLength={120}
                      value={ruleDraft.name}
                      placeholder="Checkout problems"
                      onChange={(e) => setRuleDraft({ ...ruleDraft, name: e.target.value })}
                    />
                  </label>
                  <label className="field">
                    Group name
                    <input
                      required
                      maxLength={120}
                      value={ruleDraft.group_label}
                      placeholder="Checkout ({severity})"
                      onChange={(e) => setRuleDraft({ ...ruleDraft, group_label: e.target.value })}
                    />
                  </label>
                  <div className="field full">
                    <span>When all of these are true</span>
                    {ruleDraft.conditions.map((c, i) => (
                      <div className="condition-row" key={i}>
                        <select
                          aria-label="Field"
                          value={c.field.startsWith("labels.") ? "labels." : c.field}
                          onChange={(e) =>
                            setDraftCondition(i, {
                              field:
                                e.target.value === "labels."
                                  ? `labels.${c.field.startsWith("labels.") ? c.field.slice(7) : ""}`
                                  : e.target.value,
                            })
                          }
                        >
                          {RULE_FIELDS.map((f) => (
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
                            onChange={(e) => setDraftCondition(i, { field: `labels.${e.target.value}` })}
                          />
                        )}
                        <select
                          aria-label="Condition"
                          value={c.op}
                          onChange={(e) => setDraftCondition(i, { op: e.target.value })}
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
                          onChange={(e) => setDraftCondition(i, { value: e.target.value })}
                        />
                        <button
                          type="button"
                          className="btn danger"
                          disabled={ruleDraft.conditions.length === 1}
                          title={ruleDraft.conditions.length === 1 ? "A rule needs at least one condition" : undefined}
                          onClick={() =>
                            setRuleDraft({ ...ruleDraft, conditions: ruleDraft.conditions.filter((_, k) => k !== i) })
                          }
                        >
                          Remove
                        </button>
                      </div>
                    ))}
                    <button
                      type="button"
                      className="btn"
                      disabled={ruleDraft.conditions.length >= 10}
                      title={ruleDraft.conditions.length >= 10 ? "A rule can have at most 10 conditions" : undefined}
                      onClick={() =>
                        setRuleDraft({
                          ...ruleDraft,
                          conditions: [...ruleDraft.conditions, { field: "service", op: "equals", value: "" }],
                        })
                      }
                    >
                      ＋ Add condition
                    </button>
                  </div>
                  <label className="field full checkbox-field">
                    <input
                      type="checkbox"
                      checked={ruleDraft.enabled}
                      onChange={(e) => setRuleDraft({ ...ruleDraft, enabled: e.target.checked })}
                    />{" "}
                    Enabled
                  </label>
                </div>
                <div className="modalactions">
                  <button type="button" className="btn" onClick={() => setRuleDraft(null)}>
                    Cancel
                  </button>
                  <button className="btn primary">Save rule</button>
                </div>
              </form>
            )}
          </section>
        </div>
      )}
    </>
  );
}

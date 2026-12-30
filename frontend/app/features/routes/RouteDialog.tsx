import { isDeliverable } from "../../lib/people";
import type { AppModel } from "../../hooks/useRelayOps";

export function RouteDialog({ m }: { m: AppModel }) {
  const { draftSteps, groupChoices, policyModal, savePolicy, schedules, setDraftSteps, setPolicyModal, users } = m;
  return (
    <>
      {policyModal && (
        <div className="veil">
          <section className="modal policy-modal">
            <h3>New relay route</h3>
            <p>The first target step starts immediately.</p>
            <form onSubmit={savePolicy}>
              <div className="form">
                <label className="field">
                  Name
                  <input name="name" required maxLength={120} />
                </label>
                <label className="field">
                  IANA time zone
                  <input name="timezone" required defaultValue="Asia/Kolkata" />
                </label>
                <label className="field full">
                  Description
                  <input name="description" maxLength={1000} />
                </label>
                <label className="field">
                  Repeat count
                  <input name="repeat_count" type="number" min="0" max="20" defaultValue="0" />
                </label>
                <label className="field">
                  Repeat interval (minutes)
                  <input name="repeat_every_minutes" type="number" min="1" max="10080" defaultValue="30" />
                </label>
              </div>
              <h4>Escalation steps</h4>
              {draftSteps.map((step, i) => (
                <div className="form stepform" key={i}>
                  <label className="field">
                    Wait minutes
                    <input
                      type="number"
                      min="0"
                      max="10080"
                      value={step.delay_minutes}
                      onChange={(e) =>
                        setDraftSteps(
                          draftSteps.map((s, j) => (j === i ? { ...s, delay_minutes: Number(e.target.value) } : s)),
                        )
                      }
                    />
                  </label>
                  <label className="field">
                    Target type
                    <select
                      value={step.target_type}
                      onChange={(e) =>
                        setDraftSteps(
                          draftSteps.map((s, j) => (j === i ? { ...s, target_type: e.target.value, target: "" } : s)),
                        )
                      }
                    >
                      {["user", "team", "schedule", "channel"].map((x) => (
                        <option key={x}>{x}</option>
                      ))}
                    </select>
                  </label>
                  <label className="field">
                    Who should be notified?
                    <select
                      required
                      value={step.target}
                      onChange={(e) =>
                        setDraftSteps(draftSteps.map((s, j) => (j === i ? { ...s, target: e.target.value } : s)))
                      }
                    >
                      <option value="" disabled>
                        Select a recipient or group
                      </option>
                      {step.target_type === "user"
                        ? users.map((u) => (
                            <option key={u.handle} value={u.handle}>
                              {u.handle}
                            </option>
                          ))
                        : step.target_type === "team"
                          ? groupChoices.map((g) => (
                              <option key={g} value={g}>
                                {g}
                              </option>
                            ))
                          : step.target_type === "schedule"
                            ? schedules.map((s) => (
                                <option key={s.id} value={s.name}>
                                  {s.name} · {s.timezone}
                                </option>
                              ))
                            : users.flatMap((u) =>
                                Object.entries(u.channels || {})
                                  .filter(([k, c]) => c.active && isDeliverable(k))
                                  .map(([channel, c]) => (
                                    <option key={`${u.handle}-${channel}`} value={c.destination}>
                                      {u.handle} · {channel} ({c.destination})
                                    </option>
                                  )),
                              )}
                    </select>
                  </label>
                  <button
                    title={draftSteps.length === 1 ? "A relay route needs at least one step" : undefined}
                    className="btn"
                    type="button"
                    disabled={draftSteps.length === 1}
                    onClick={() => setDraftSteps(draftSteps.filter((_, j) => j !== i))}
                  >
                    Remove
                  </button>
                </div>
              ))}
              <button
                title={draftSteps.length >= 10 ? "A relay route can have at most 10 steps" : undefined}
                className="btn"
                type="button"
                disabled={draftSteps.length >= 10}
                onClick={() => setDraftSteps([...draftSteps, { delay_minutes: 10, target_type: "user", target: "" }])}
              >
                ＋ Add step
              </button>
              <div className="modalactions">
                <button type="button" className="btn" onClick={() => setPolicyModal(false)}>
                  Cancel
                </button>
                <button className="btn primary">Save relay route</button>
              </div>
            </form>
          </section>
        </div>
      )}
    </>
  );
}

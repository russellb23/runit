import { fmtWhen } from "../../lib/format";
import type { AppModel } from "../../hooks/useRelayOps";

export function PlanShiftsDialog({ m }: { m: AppModel }) {
  const {
    applyPlan,
    changePlanSlot,
    closePlanner,
    generatePlan,
    openAway,
    planBusy,
    planForm,
    planResult,
    planSchedule,
    planSlots,
    planTotals,
    setPlanForm,
    setPlanResult,
    setPlanSlots,
  } = m;
  return (
    <>
      {planSchedule && (
        <div
          className="veil"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) closePlanner();
          }}
        >
          <section className="modal planner-modal">
            <div className="heading">
              <div>
                <h3>Plan shifts for {planSchedule.name}</h3>
                <p>
                  Proposes who is on call, shift by shift. Nothing is saved until you apply it. Applied shifts override
                  the rotation for the planned period; everywhere else the rotation still decides.
                </p>
              </div>
              <button type="button" className="btn" onClick={closePlanner}>
                Close
              </button>
            </div>
            <form className="form planner-form" onSubmit={generatePlan}>
              <label className="field">
                Start
                <input
                  type="datetime-local"
                  required
                  value={planForm.starts}
                  onChange={(e) => setPlanForm({ ...planForm, starts: e.target.value })}
                />
              </label>
              <label className="field">
                Period
                <select
                  value={planForm.weeks}
                  onChange={(e) => setPlanForm({ ...planForm, weeks: Number(e.target.value) })}
                >
                  {[1, 2, 4, 8, 12].map((w) => (
                    <option key={w} value={w}>
                      {w} week{w > 1 ? "s" : ""}
                    </option>
                  ))}
                </select>
              </label>
              <label className="field">
                Shift length
                <select
                  value={planForm.shiftHours}
                  onChange={(e) => {
                    const h = Number(e.target.value);
                    setPlanForm({ ...planForm, shiftHours: h, minRest: h });
                  }}
                >
                  {(
                    [
                      [8, "8 hours"],
                      [12, "12 hours"],
                      [24, "1 day"],
                      [48, "2 days"],
                      [168, "1 week"],
                    ] as [number, string][]
                  ).map(([h, l]) => (
                    <option key={h} value={h}>
                      {l}
                    </option>
                  ))}
                </select>
              </label>
              <label className="field">
                Method
                <select
                  value={planForm.method}
                  onChange={(e) => setPlanForm({ ...planForm, method: e.target.value as "balanced" | "rotation" })}
                >
                  <option value="balanced">Balanced: fair, uses recent workload</option>
                  <option value="rotation">Rotation: simple round robin</option>
                </select>
                <small className="field-help">
                  {planForm.method === "balanced"
                    ? "Gives fewer shifts to people who carried more recently, avoids breaking the rest rule where possible, and spaces each person's shifts evenly."
                    : "Continues the current rotation order and skips anyone who is away."}
                </small>
              </label>
              <label className="field">
                Minimum rest between a person's shifts (hours)
                <input
                  type="number"
                  min={0}
                  max={168}
                  required
                  value={planForm.minRest}
                  onChange={(e) => setPlanForm({ ...planForm, minRest: Number(e.target.value) })}
                />
              </label>
              <div className="field full">
                <span>Who to include</span>
                <div className="chip-row" role="group" aria-label="Members to include">
                  {planSchedule.members.map((h) => (
                    <button
                      type="button"
                      key={h}
                      className={`btn ${planForm.members.includes(h) ? "primary" : ""}`}
                      aria-pressed={planForm.members.includes(h)}
                      onClick={() =>
                        setPlanForm({
                          ...planForm,
                          members: planForm.members.includes(h)
                            ? planForm.members.filter((x) => x !== h)
                            : [...planForm.members, h],
                        })
                      }
                    >
                      {h}
                    </button>
                  ))}
                </div>
              </div>
              <div className="modalactions">
                <button type="button" className="btn" onClick={openAway}>
                  Time off
                </button>
                <button
                  className="btn primary"
                  disabled={planBusy || !planForm.members.length}
                  title={!planForm.members.length ? "Choose at least one member" : undefined}
                >
                  {planBusy ? "Planning…" : planResult ? "Regenerate" : "Generate plan"}
                </button>
              </div>
            </form>
            {planResult && (
              <div className="plan-result">
                {planResult.warnings.map((w, i) => (
                  <div className="notice" key={i}>
                    {w}
                  </div>
                ))}
                <h4>Workload</h4>
                <div className="load-list">
                  {(() => {
                    const totals = planTotals();
                    const peak = Math.max(1, ...totals.map((t) => t.final_hours));
                    return totals.map((t) => (
                      <div className="load-row" key={t.handle}>
                        <strong>{t.handle}</strong>
                        <div
                          className="load-bar"
                          title={`${t.initial_hours.toFixed(0)} h recent + ${t.planned_hours.toFixed(0)} h planned`}
                        >
                          <span className="before" style={{ width: `${(t.initial_hours / peak) * 100}%` }} />
                          <span className="added" style={{ width: `${(t.planned_hours / peak) * 100}%` }} />
                        </div>
                        <small>
                          {t.shifts} shift{t.shifts === 1 ? "" : "s"} · {t.planned_hours.toFixed(0)} h planned ·{" "}
                          {t.final_hours.toFixed(0)} h total with recent work
                        </small>
                      </div>
                    ));
                  })()}
                </div>
                <h4>Shifts</h4>
                <div className="chart-scroll">
                  <table className="perf-table plan-table">
                    <thead>
                      <tr>
                        <th>Shift</th>
                        <th>On call</th>
                        <th>Notes</th>
                      </tr>
                    </thead>
                    <tbody>
                      {planSlots.map((x) => (
                        <tr
                          key={x.index}
                          className={x.warnings.length || (x.handle && x.unavailable.includes(x.handle)) ? "warn" : ""}
                        >
                          <td>
                            {fmtWhen(x.starts_at)} → {fmtWhen(x.ends_at)}
                          </td>
                          <td>
                            <select
                              aria-label={`Who is on call for shift ${x.index + 1}`}
                              value={x.handle || ""}
                              onChange={(e) => changePlanSlot(x.index, e.target.value)}
                            >
                              <option value="">Nobody (use the rotation)</option>
                              {planForm.members.map((h) => (
                                <option key={h} value={h}>
                                  {h}
                                  {x.unavailable.includes(h) ? " (away)" : ""}
                                </option>
                              ))}
                            </select>
                          </td>
                          <td>
                            {[
                              ...x.warnings,
                              ...(x.handle && x.unavailable.includes(x.handle) ? ["marked away"] : []),
                            ].join(" · ") || "—"}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <div className="modalactions">
                  <small className="plan-note">
                    {planResult.replaces
                      ? `Applying replaces ${planResult.replaces} existing shift${planResult.replaces === 1 ? "" : "s"} in this period.`
                      : "No existing shifts in this period."}
                  </small>
                  <button
                    type="button"
                    className="btn"
                    onClick={() => {
                      setPlanResult(null);
                      setPlanSlots([]);
                    }}
                  >
                    Discard plan
                  </button>
                  <button
                    type="button"
                    className="btn primary"
                    disabled={planBusy || !planSlots.some((x) => x.handle)}
                    title={!planSlots.some((x) => x.handle) ? "Assign at least one shift" : undefined}
                    onClick={() => applyPlan()}
                  >
                    Apply {planSlots.filter((x) => x.handle).length} shifts
                  </button>
                </div>
              </div>
            )}
          </section>
        </div>
      )}
    </>
  );
}

export function ShiftsDialog({ m }: { m: AppModel }) {
  const { changeShift, openPlanner, removeShift, setShiftsSchedule, shiftRows, shiftsSchedule } = m;
  return (
    <>
      {shiftsSchedule && (
        <div
          className="veil"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setShiftsSchedule(null);
          }}
        >
          <section className="modal planner-modal">
            <div className="heading">
              <div>
                <h3>Shifts for {shiftsSchedule.name}</h3>
                <p>
                  Planned shifts override the rotation. Change who works one, or remove it to let the rotation decide
                  again.
                </p>
              </div>
              <button type="button" className="btn" onClick={() => setShiftsSchedule(null)}>
                Close
              </button>
            </div>
            {shiftRows.length ? (
              <div className="chart-scroll">
                <table className="perf-table plan-table">
                  <thead>
                    <tr>
                      <th>When</th>
                      <th>On call</th>
                      <th>Source</th>
                      <th></th>
                    </tr>
                  </thead>
                  <tbody>
                    {shiftRows.map((r) => (
                      <tr key={r.id}>
                        <td>
                          {fmtWhen(r.starts_at)} → {fmtWhen(r.ends_at)}
                        </td>
                        <td>
                          <select
                            aria-label={`Who works the shift starting ${fmtWhen(r.starts_at)}`}
                            value={r.handle}
                            onChange={(e) => changeShift(r, e.target.value)}
                          >
                            {shiftsSchedule.members.map((h) => (
                              <option key={h} value={h}>
                                {h}
                              </option>
                            ))}
                            {!shiftsSchedule.members.includes(r.handle) && (
                              <option value={r.handle}>{r.handle} (no longer a member)</option>
                            )}
                          </select>
                        </td>
                        <td>
                          {r.source === "plan" ? "planned" : "edited by hand"}
                          {r.created_by ? ` · ${r.created_by}` : ""}
                        </td>
                        <td>
                          <button type="button" className="btn danger" onClick={() => removeShift(r)}>
                            Remove
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="empty">
                No shifts from yesterday to the next 60 days. Use Plan shifts to create some; until then the rotation
                decides.
              </div>
            )}
            <div className="modalactions">
              <button
                type="button"
                className="btn primary"
                onClick={() => {
                  const sc = shiftsSchedule;
                  setShiftsSchedule(null);
                  openPlanner(sc);
                }}
              >
                Plan shifts
              </button>
            </div>
          </section>
        </div>
      )}
    </>
  );
}

export function TimeOffDialog({ m }: { m: AppModel }) {
  const { addAway, awayForm, awayModal, awayRows, isAdmin, myResp, removeAway, responders, setAwayForm, setAwayModal } =
    m;
  return (
    <>
      {awayModal && (
        <div
          className="veil"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setAwayModal(false);
          }}
        >
          <section className="modal planner-modal">
            <div className="heading">
              <div>
                <h3>On-call time off</h3>
                <p>
                  People marked away are not scheduled by the planner. Existing shifts are not changed automatically;
                  they are flagged when you plan or edit.
                </p>
              </div>
              <button type="button" className="btn" onClick={() => setAwayModal(false)}>
                Close
              </button>
            </div>
            {!isAdmin && !myResp?.handle ? (
              <div className="notice">
                Your login is not linked to a responder, so you cannot record time off. Add your login e-mail as an
                e-mail channel under Users & channels.
              </div>
            ) : (
              <form className="form planner-form" onSubmit={addAway}>
                <label className="field">
                  Who
                  <select
                    required
                    value={awayForm.handle}
                    disabled={!isAdmin}
                    title={!isAdmin ? "You can only record your own time off" : undefined}
                    onChange={(e) => setAwayForm({ ...awayForm, handle: e.target.value })}
                  >
                    <option value="" disabled>
                      Choose a responder
                    </option>
                    {(isAdmin ? responders.map((r) => r.handle) : [myResp?.handle || ""]).map((h) => (
                      <option key={h} value={h}>
                        {h}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="field">
                  From
                  <input
                    type="datetime-local"
                    required
                    value={awayForm.from}
                    onChange={(e) => setAwayForm({ ...awayForm, from: e.target.value })}
                  />
                </label>
                <label className="field">
                  Until
                  <input
                    type="datetime-local"
                    required
                    value={awayForm.to}
                    onChange={(e) => setAwayForm({ ...awayForm, to: e.target.value })}
                  />
                </label>
                <label className="field">
                  Reason (optional)
                  <input
                    maxLength={200}
                    value={awayForm.reason}
                    placeholder="Holiday"
                    onChange={(e) => setAwayForm({ ...awayForm, reason: e.target.value })}
                  />
                </label>
                <div className="modalactions">
                  <button className="btn primary">Add time off</button>
                </div>
              </form>
            )}
            {awayRows.length ? (
              <div className="chart-scroll">
                <table className="perf-table plan-table">
                  <thead>
                    <tr>
                      <th>Who</th>
                      <th>When</th>
                      <th>Reason</th>
                      <th></th>
                    </tr>
                  </thead>
                  <tbody>
                    {awayRows.map((a) => (
                      <tr key={a.id}>
                        <td>{a.handle}</td>
                        <td>
                          {fmtWhen(a.starts_at)} → {fmtWhen(a.ends_at)}
                        </td>
                        <td>{a.reason || "—"}</td>
                        <td>
                          <button
                            type="button"
                            className="btn danger"
                            disabled={!isAdmin && a.handle !== myResp?.handle}
                            title={
                              !isAdmin && a.handle !== myResp?.handle
                                ? "You can only remove your own time off"
                                : undefined
                            }
                            onClick={() => removeAway(a)}
                          >
                            Remove
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="empty">No upcoming time off recorded.</div>
            )}
          </section>
        </div>
      )}
    </>
  );
}

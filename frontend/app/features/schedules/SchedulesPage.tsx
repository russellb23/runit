import { moveItem } from "../../lib/collections";
import { userTeams } from "../../lib/people";
import { fmtWhen } from "../../lib/format";
import type { AppModel } from "../../hooks/useRelayOps";

export function SchedulesPage({ m }: { m: AppModel }) {
  const {
    can,
    clearScheduleDraft,
    editSchedule,
    editingScheduleId,
    groupChoices,
    onCallNow,
    openAway,
    openPlanner,
    openShifts,
    openUsers,
    page,
    removeSchedule,
    saveSchedule,
    scheduleBlockReason,
    scheduleInterval,
    scheduleMembers,
    scheduleName,
    scheduleStartsAt,
    scheduleTeam,
    scheduleTimezone,
    schedules,
    setScheduleInterval,
    setScheduleMembers,
    setScheduleName,
    setScheduleStartsAt,
    setScheduleTeam,
    setScheduleTimezone,
    users,
  } = m;
  return (
    <>
      {
        <section className="panel settings-page">
          <div className="heading">
            <div>
              <h2>On-call schedules</h2>
              <p>
                Create rotating responder schedules, then use the schedule name as the target in an escalation step set
                to “schedule”. The rotation anchor is entered in your browser’s local time and stored as UTC; the IANA
                timezone controls schedule display. Use Plan shifts to propose a fair rota, and Time off to record when
                people are away.
              </p>
            </div>
            {can("timeoff.view") && (
              <div className="refresh-control">
                <button className="btn" onClick={openAway}>
                  Time off
                </button>
              </div>
            )}
          </div>
          {!can("schedules.manage") ? (
            <div className="empty">Your role does not have permission to use this.</div>
          ) : (
            <>
              <form className="form schedule-form" onSubmit={saveSchedule}>
                <label className="field">
                  Schedule name
                  <input
                    required
                    maxLength={120}
                    value={scheduleName}
                    onChange={(e) => setScheduleName(e.target.value)}
                    placeholder="Primary on-call"
                  />
                </label>
                <label className="field">
                  IANA timezone
                  <input
                    required
                    value={scheduleTimezone}
                    onChange={(e) => setScheduleTimezone(e.target.value)}
                    placeholder="America/New_York"
                  />
                </label>
                <label className="field">
                  Rotation interval (minutes)
                  <input
                    required
                    type="number"
                    min={15}
                    max={43200}
                    value={scheduleInterval}
                    onChange={(e) => setScheduleInterval(Number(e.target.value))}
                  />
                </label>
                <label className="field">
                  First rotation starts
                  <input
                    required
                    type="datetime-local"
                    value={scheduleStartsAt}
                    onChange={(e) => setScheduleStartsAt(e.target.value)}
                  />
                </label>
                <label className="field">
                  Team (optional)
                  <select value={scheduleTeam} onChange={(e) => setScheduleTeam(e.target.value)}>
                    <option value="">Any registered responder</option>
                    {groupChoices.map((g) => (
                      <option key={g} value={g}>
                        {g}
                      </option>
                    ))}
                  </select>
                  <small>With a team chosen, responders who belong only to other teams cannot join the rotation.</small>
                </label>
                <div className="field schedule-members">
                  <span>Responders in rotation (order = rotation order)</span>
                  {scheduleMembers.length ? (
                    <ol className="member-order">
                      {scheduleMembers.map((h, i) => (
                        <li key={h}>
                          <span className="member-handle">
                            {i + 1}. {h}
                          </span>
                          <button
                            type="button"
                            className="btn"
                            disabled={i === 0}
                            aria-label={`Move ${h} earlier`}
                            onClick={() => setScheduleMembers(moveItem(scheduleMembers, i, i - 1))}
                          >
                            ↑
                          </button>
                          <button
                            type="button"
                            className="btn"
                            disabled={i === scheduleMembers.length - 1}
                            aria-label={`Move ${h} later`}
                            onClick={() => setScheduleMembers(moveItem(scheduleMembers, i, i + 1))}
                          >
                            ↓
                          </button>
                          <button
                            type="button"
                            className="btn"
                            aria-label={`Remove ${h} from the rotation`}
                            onClick={() => setScheduleMembers(scheduleMembers.filter((x) => x !== h))}
                          >
                            Remove
                          </button>
                        </li>
                      ))}
                    </ol>
                  ) : (
                    <small>No responders chosen yet. Pick from the registered responders below.</small>
                  )}
                  <div className="member-picker">
                    {users
                      .filter((u) => !scheduleMembers.includes(u.handle))
                      .map((u) => {
                        const reason = scheduleBlockReason(u);
                        return (
                          <button
                            type="button"
                            key={u.handle}
                            className="btn member-choice"
                            disabled={!!reason}
                            title={reason || `Add ${u.handle} to the rotation`}
                            onClick={() => setScheduleMembers([...scheduleMembers, u.handle])}
                          >
                            ＋ {u.handle}
                            {userTeams(u).length ? ` · ${userTeams(u).join(", ")}` : ""}
                          </button>
                        );
                      })}
                    {!users.length && (
                      <small>No registered responders yet. Add them under Users & channels first.</small>
                    )}
                  </div>
                </div>
                <div className="schedule-actions">
                  <button className="btn primary">{editingScheduleId ? "Save schedule" : "Create schedule"}</button>
                  {editingScheduleId && (
                    <button type="button" className="btn" onClick={clearScheduleDraft}>
                      Cancel edit
                    </button>
                  )}
                </div>
              </form>
              {schedules.length ? (
                schedules.map((s) => {
                  const elapsed = Date.now() - new Date(s.rotation_starts_at).getTime();
                  const slot =
                    elapsed < 0 ? null : Math.floor(elapsed / (s.rotation_interval_minutes * 60000)) % s.members.length;
                  const nextAt =
                    elapsed < 0
                      ? new Date(s.rotation_starts_at)
                      : new Date(
                          new Date(s.rotation_starts_at).getTime() +
                            (Math.floor(elapsed / (s.rotation_interval_minutes * 60000)) + 1) *
                              s.rotation_interval_minutes *
                              60000,
                        );
                  return (
                    <article className="accessrow" key={s.id}>
                      <div>
                        <strong>
                          {s.name}
                          {s.team && (
                            <button
                              type="button"
                              className="integration-tag"
                              title={`Manage the ${s.team} team`}
                              onClick={openUsers}
                            >
                              {s.team}
                            </button>
                          )}
                        </strong>
                        <small>
                          {s.timezone} · every {s.rotation_interval_minutes} minutes ·{" "}
                          {slot === null
                            ? `Starts ${new Intl.DateTimeFormat([], { timeZone: s.timezone, dateStyle: "medium", timeStyle: "short" }).format(new Date(s.rotation_starts_at))}`
                            : `On call: ${s.members[slot]}`}{" "}
                          · Next rotation{" "}
                          {new Intl.DateTimeFormat([], {
                            timeZone: s.timezone,
                            dateStyle: "medium",
                            timeStyle: "short",
                          }).format(nextAt)}
                        </small>
                        <small>
                          {onCallNow[s.id]?.handle
                            ? `On call now: ${onCallNow[s.id]!.handle} (${onCallNow[s.id]!.source === "shift" ? "planned shift" : "rotation"}${onCallNow[s.id]!.ends_at ? ` until ${fmtWhen(onCallNow[s.id]!.ends_at!)}` : ""})`
                            : "Nobody is on call right now"}
                        </small>
                        <small>Rotation order: {s.members.join(" → ")}</small>
                      </div>
                      <div className="row-actions">
                        {can("shifts.manage") && (
                          <button className="btn primary" onClick={() => openPlanner(s)}>
                            Plan shifts
                          </button>
                        )}
                        {can("shifts.view") && (
                          <button className="btn" onClick={() => openShifts(s)}>
                            Shifts
                          </button>
                        )}
                        <button className="btn" onClick={() => editSchedule(s)}>
                          Edit
                        </button>
                        <button className="btn danger" onClick={() => removeSchedule(s.id)}>
                          Delete
                        </button>
                      </div>
                    </article>
                  );
                })
              ) : (
                <div className="empty">
                  No schedules configured. Add responder channels first, then create a schedule.
                </div>
              )}
            </>
          )}
        </section>
      }
    </>
  );
}

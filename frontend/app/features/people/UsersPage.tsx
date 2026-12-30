import { channelLabel } from "../../lib/labels";
import { isDeliverable, userTeams } from "../../lib/people";
import type { AppModel } from "../../hooks/useRelayOps";

export function UsersPage({ m }: { m: AppModel }) {
  const {
    can,
    clearLead,
    groupChoices,
    leads,
    openUserModal,
    page,
    pauseUser,
    removeUser,
    resumeUser,
    setLead,
    users,
  } = m;
  return (
    <>
      {
        <section className="panel settings-page">
          <div className="heading">
            <div>
              <h2>Users & channels</h2>
              <p>
                Add, edit, pause, or remove responders and choose how each one is reached. E-mail, Slack, Discord, and
                signed webhooks are delivered; mobile, phone, and WhatsApp are stored as contact details.
              </p>
            </div>
            <button
              title={!can("users.manage") ? "Your role does not have this permission" : undefined}
              className="btn primary"
              disabled={!can("users.manage")}
              onClick={() => openUserModal(null)}
            >
              ＋ Add user
            </button>
          </div>
          {!can("users.manage") ? (
            <div className="empty">Your role does not have permission to use this.</div>
          ) : users.length ? (
            users.map((u) => {
              const paused = Object.values(u.channels || {}).every((c) => !c.active);
              return (
                <article className="accessrow" key={u.handle}>
                  <div>
                    <strong>
                      {u.handle}
                      {paused && (
                        <button
                          type="button"
                          className="integration-tag paused-tag"
                          title="Paused. Click to resume this responder."
                          onClick={() => resumeUser(u)}
                        >
                          Paused
                        </button>
                      )}
                    </strong>
                    <small>
                      Team: {u.team || "—"} · Groups: {(u.groups || []).join(", ") || "—"}
                    </small>
                    <div className="channel-tags">
                      {Object.entries(u.channels || {}).map(([c, v]) => (
                        <button
                          type="button"
                          key={c}
                          className={`integration-tag ${v.active ? "" : "paused-tag"}`}
                          onClick={() => openUserModal(u)}
                          title={`${channelLabel(c)}: ${v.destination}${v.active ? "" : " (paused)"}${isDeliverable(c) ? "" : " · stored contact only"}. Click to edit.`}
                        >
                          {channelLabel(c)}
                          {isDeliverable(c) ? "" : " · contact"}: {v.destination}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="row-actions">
                    <button className="btn" onClick={() => openUserModal(u)}>
                      Edit
                    </button>
                    {paused ? (
                      <button className="btn" onClick={() => resumeUser(u)}>
                        Resume
                      </button>
                    ) : (
                      <button className="btn" onClick={() => pauseUser(u)}>
                        Pause
                      </button>
                    )}
                    <button className="btn danger" onClick={() => removeUser(u)}>
                      Remove
                    </button>
                  </div>
                </article>
              );
            })
          ) : (
            <div className="empty">No responders configured yet.</div>
          )}
          {can("teamleads.manage") && groupChoices.length > 0 && (
            <div className="team-leads">
              <h3>Team leads</h3>
              <p>
                A team lead can assign relays to members of their team without asking, and receives spikes from members
                who were assigned a relay by mistake. Logins are matched to responders by e-mail address.
              </p>
              {groupChoices.map((g) => {
                const lead = leads.find((l) => l.team === g)?.handle || "";
                const members = users.filter((u) => userTeams(u).includes(g));
                return (
                  <div className="lead-row" key={g}>
                    <strong>{g}</strong>
                    <select
                      aria-label={`Team lead for ${g}`}
                      value={lead}
                      onChange={(e) => {
                        if (e.target.value) setLead(g, e.target.value);
                      }}
                    >
                      <option value="" disabled>
                        No lead set
                      </option>
                      {members.map((u) => (
                        <option key={u.handle} value={u.handle}>
                          {u.handle}
                        </option>
                      ))}
                    </select>
                    <button
                      title={!lead ? "No team lead is set for this team" : "Clear the team lead"}
                      className="btn"
                      disabled={!lead}
                      onClick={() => clearLead(g)}
                    >
                      Clear
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      }
    </>
  );
}

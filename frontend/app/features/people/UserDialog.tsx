import { CHANNELS } from "../../lib/labels";
import type { AppModel } from "../../hooks/useRelayOps";

export function UserDialog({ m }: { m: AppModel }) {
  const {
    closeUserModal,
    editingUser,
    groupChoices,
    groupDraftName,
    saveUser,
    selectedGroups,
    setGroupDraftName,
    setSelectedGroups,
    userModal,
  } = m;
  return (
    <>
      {userModal && (
        <div className="veil">
          <section className="modal user-modal">
            <h3>{editingUser ? `Edit ${editingUser.handle}` : "Add responder"}</h3>
            <p>
              Configure at least one channel. Leave a channel blank to disable it. A default relay route is created for
              new responders and new groups.
            </p>
            <form key={editingUser?.handle || "new"} onSubmit={saveUser}>
              <div className="form">
                <label className="field">
                  Handle
                  <input
                    name="handle"
                    required
                    maxLength={120}
                    placeholder="alex-oncall"
                    defaultValue={editingUser?.handle || ""}
                    readOnly={!!editingUser}
                    title={editingUser ? "The handle cannot be changed after creation" : undefined}
                  />
                </label>
                <label className="field">
                  Primary team / schedule group
                  <input
                    name="team"
                    maxLength={120}
                    placeholder="platform-oncall"
                    defaultValue={editingUser?.team || ""}
                  />
                </label>
                <label className="field full">
                  Team and group memberships
                  <div className="group-membership">
                    {groupChoices.length ? (
                      groupChoices.map((g) => (
                        <label className="group-check" key={g}>
                          <input
                            type="checkbox"
                            checked={selectedGroups.includes(g)}
                            onChange={(e) =>
                              setSelectedGroups(
                                e.target.checked ? [...selectedGroups, g] : selectedGroups.filter((x) => x !== g),
                              )
                            }
                          />
                          {g}
                        </label>
                      ))
                    ) : (
                      <small>No existing groups yet. Add one below.</small>
                    )}
                    <div className="group-add">
                      <input
                        value={groupDraftName}
                        maxLength={120}
                        placeholder="Add a group, e.g. database-oncall"
                        onChange={(e) => setGroupDraftName(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            const name = groupDraftName.trim();
                            if (name && !selectedGroups.includes(name)) setSelectedGroups([...selectedGroups, name]);
                            setGroupDraftName("");
                          }
                        }}
                      />
                      <button
                        type="button"
                        className="btn"
                        onClick={() => {
                          const name = groupDraftName.trim();
                          if (name && !selectedGroups.includes(name)) setSelectedGroups([...selectedGroups, name]);
                          setGroupDraftName("");
                        }}
                      >
                        Add group
                      </button>
                    </div>
                    {selectedGroups.map((g) => (
                      <button
                        type="button"
                        className="integration-tag"
                        key={g}
                        title={`Remove ${g}`}
                        onClick={() => setSelectedGroups((cur) => cur.filter((x) => x !== g))}
                      >
                        {g} ✕
                      </button>
                    ))}
                  </div>
                </label>
                <div className="field full channel-grid">
                  <span>Channels</span>
                  {CHANNELS.map((c) => {
                    const cur = editingUser?.channels?.[c.key];
                    return (
                      <div className="channel-row" key={c.key}>
                        <label className="channel-input">
                          <span>
                            {c.label}
                            <em className={c.deliverable ? "deliver" : "contact"}>
                              {c.deliverable ? "Delivered" : "Contact only"}
                            </em>
                          </span>
                          <input
                            name={`ch_${c.key}`}
                            type={c.type}
                            placeholder={c.placeholder}
                            defaultValue={cur?.destination || ""}
                            title={c.hint}
                          />
                        </label>
                        <label className="channel-active">
                          <input type="checkbox" name={`ch_${c.key}_active`} defaultChecked={cur ? cur.active : true} />{" "}
                          Active
                        </label>
                      </div>
                    );
                  })}
                </div>
              </div>
              <div className="modalactions">
                <button type="button" className="btn" onClick={closeUserModal}>
                  Cancel
                </button>
                <button className="btn primary">{editingUser ? "Save changes" : "Save user"}</button>
              </div>
            </form>
          </section>
        </div>
      )}
    </>
  );
}

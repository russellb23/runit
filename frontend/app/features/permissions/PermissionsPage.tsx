import { Fragment } from "react";
import type { AppModel } from "../../hooks/useRelayOps";

export function PermissionsPage({ m }: { m: AppModel }) {
  const {
    can,
    cellValue,
    missingNeeds,
    page,
    permBusy,
    permDraft,
    permMatrix,
    permViewAs,
    resetPermissions,
    savePermissions,
    setPermDraft,
    setPermViewAs,
    toggleCell,
  } = m;
  return (
    <>
      {
        <section className="panel settings-page permissions-page">
          <div className="heading">
            <div>
              <h2>Roles & permissions</h2>
              <p>
                Choose what each role can do. The API enforces these permissions, and the interface shows only what a
                role is allowed to use. Owners always have every permission.{" "}
                {can("permissions.manage")
                  ? "Changes take effect within a few seconds."
                  : "Only owners can change them."}
              </p>
            </div>
            <div className="refresh-control">
              <button
                className="btn primary"
                disabled={permBusy || !Object.keys(permDraft).length}
                title={!Object.keys(permDraft).length ? "No changes to save" : undefined}
                onClick={savePermissions}
              >
                Save changes{Object.keys(permDraft).length ? ` (${Object.keys(permDraft).length})` : ""}
              </button>
              <button
                className="btn"
                disabled={!Object.keys(permDraft).length}
                title={!Object.keys(permDraft).length ? "No unsaved changes" : undefined}
                onClick={() => setPermDraft({})}
              >
                Discard
              </button>
              <button
                className="btn danger"
                disabled={permBusy || !can("permissions.manage")}
                title={
                  !can("permissions.manage") ? "Your role does not have this permission" : "Remove every custom change"
                }
                onClick={resetPermissions}
              >
                Reset to defaults
              </button>
            </div>
          </div>
          {!permMatrix ? (
            <div className="empty">Loading…</div>
          ) : (
            <>
              {(() => {
                const previewRole = permViewAs;
                const held = permMatrix.capabilities.filter((c) => cellValue(c, previewRole));
                const menu = held.flatMap((c) => c.ui.filter((u) => u.startsWith("nav:")).map((u) => u.slice(4)));
                const features = held.flatMap((c) => c.ui.filter((u) => !u.startsWith("nav:")));
                return (
                  <div className="perm-preview">
                    <label className="rows-per-page">
                      Preview as{" "}
                      <select
                        className="control"
                        aria-label="Preview as role"
                        value={previewRole}
                        onChange={(e) => setPermViewAs(e.target.value)}
                      >
                        {permMatrix.roles.map((r) => (
                          <option key={r} value={r}>
                            {r}
                          </option>
                        ))}
                      </select>
                    </label>
                    <div>
                      <strong>Menu items</strong>
                      <p>{menu.length ? menu.join(" · ") : "None"}</p>
                      <strong>Other features</strong>
                      <p>{features.length ? features.join(" · ") : "None"}</p>
                    </div>
                  </div>
                );
              })()}
              <div className="chart-scroll">
                <table className="perf-table perm-table">
                  <thead>
                    <tr>
                      <th>Capability</th>
                      {permMatrix.roles.map((r) => (
                        <th key={r}>{r}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {Array.from(new Set(permMatrix.capabilities.map((c) => c.group))).map((group) => (
                      <Fragment key={group}>
                        <tr className="perm-group">
                          <th colSpan={permMatrix.roles.length + 1}>{group}</th>
                        </tr>
                        {permMatrix.capabilities
                          .filter((c) => c.group === group)
                          .map((c) => (
                            <tr key={c.id}>
                              <td>
                                <details className="perm-detail">
                                  <summary>
                                    <strong>{c.label}</strong>
                                    {c.sensitive && <span className="meta-label">sensitive</span>}
                                    <small>{c.description}</small>
                                  </summary>
                                  <div className="perm-mapping">
                                    <div>
                                      <strong>API calls it allows</strong>
                                      <ul>
                                        {c.api.map((a) => (
                                          <li key={a}>
                                            <code>{a}</code>
                                          </li>
                                        ))}
                                      </ul>
                                    </div>
                                    <div>
                                      <strong>Interface it controls</strong>
                                      <ul>
                                        {c.ui.map((u) => (
                                          <li key={u}>{u.startsWith("nav:") ? `Menu item: ${u.slice(4)}` : u}</li>
                                        ))}
                                      </ul>
                                    </div>
                                    {c.requires.length > 0 && (
                                      <div>
                                        <strong>Works fully only with</strong>
                                        <ul>
                                          {c.requires.map((q) => (
                                            <li key={q}>
                                              {permMatrix.capabilities.find((x) => x.id === q)?.label || q}
                                            </li>
                                          ))}
                                        </ul>
                                      </div>
                                    )}
                                  </div>
                                </details>
                                {permMatrix.roles
                                  .filter((r) => r !== "owner" && cellValue(c, r) && missingNeeds(c, r).length > 0)
                                  .map((r) => (
                                    <small className="perm-warning" key={r}>
                                      {r} also needs: {missingNeeds(c, r).join(", ")}
                                    </small>
                                  ))}
                              </td>
                              {permMatrix.roles.map((r) => {
                                const k = `${r}|${c.id}`;
                                const editable =
                                  r !== "owner" && c.editable_roles.includes(r) && can("permissions.manage");
                                const why =
                                  r === "owner"
                                    ? "Owners always have every permission"
                                    : !c.editable_roles.includes(r)
                                      ? "This cannot be changed for this role"
                                      : !can("permissions.manage")
                                        ? "Only owners can change permissions"
                                        : undefined;
                                return (
                                  <td
                                    key={r}
                                    className={`perm-cell ${k in permDraft ? "pending" : cellValue(c, r) !== c.defaults[r] ? "changed" : ""}`}
                                  >
                                    <input
                                      type="checkbox"
                                      checked={cellValue(c, r)}
                                      disabled={!editable}
                                      title={
                                        why ||
                                        (cellValue(c, r) ? "Allowed. Click to remove." : "Not allowed. Click to allow.")
                                      }
                                      aria-label={`${r}: ${c.label}`}
                                      onChange={() => toggleCell(c, r)}
                                    />
                                  </td>
                                );
                              })}
                            </tr>
                          ))}
                      </Fragment>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="intel-help">
                Highlighted cells differ from the defaults. {permMatrix.overrides.length} custom change
                {permMatrix.overrides.length === 1 ? "" : "s"} saved.
              </p>
            </>
          )}
        </section>
      }
    </>
  );
}

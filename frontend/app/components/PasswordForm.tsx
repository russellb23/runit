import type { AppModel } from "../hooks/useRelayOps";

/** Returns the render helper "renderPasswordForm" bound to the application model. */
export function makeRenderPasswordForm(m: AppModel) {
  const { pwBusy, pwForm, setPwForm, submitPasswordChange } = m;
  const renderPasswordForm = (forced: boolean) => (
    <form className={forced ? "auth-form" : ""} onSubmit={(e) => submitPasswordChange(e, forced)}>
      <div className={forced ? "" : "form"}>
        <label className="field">
          {forced ? "Temporary passcode" : "Current password"}
          <input
            type="password"
            required
            autoComplete="current-password"
            value={pwForm.current}
            onChange={(e) => setPwForm({ ...pwForm, current: e.target.value })}
          />
        </label>
        <label className="field">
          New password (12 characters minimum)
          <input
            type="password"
            required
            minLength={12}
            maxLength={1024}
            autoComplete="new-password"
            value={pwForm.next}
            onChange={(e) => setPwForm({ ...pwForm, next: e.target.value })}
          />
          <small className="field-help">Use something only you know. It must not contain your e-mail address.</small>
        </label>
        <label className="field">
          Repeat the new password
          <input
            type="password"
            required
            minLength={12}
            maxLength={1024}
            autoComplete="new-password"
            value={pwForm.confirm}
            onChange={(e) => setPwForm({ ...pwForm, confirm: e.target.value })}
          />
        </label>
        {pwForm.confirm && pwForm.next !== pwForm.confirm && (
          <small className="perm-warning">The two new passwords do not match.</small>
        )}
      </div>
      <div className={forced ? "" : "modalactions"}>
        <button
          className="btn primary"
          disabled={pwBusy || !pwForm.next || pwForm.next !== pwForm.confirm}
          title={pwForm.next && pwForm.next !== pwForm.confirm ? "The two new passwords do not match" : undefined}
        >
          {pwBusy ? "Saving…" : forced ? "Set my password and continue" : "Change password"}
        </button>
      </div>
    </form>
  );
  return renderPasswordForm;
}

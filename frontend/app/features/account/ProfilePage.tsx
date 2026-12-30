import { fmtWhen, pretty, TIME_ZONES } from "../../lib/format";
import { channelLabel, ROLE_HELP } from "../../lib/labels";
import type { AppModel } from "../../hooks/useRelayOps";
import { makeRenderPasswordForm } from "../../components/PasswordForm";

export function ProfilePage({ m }: { m: AppModel }) {
  const {
    browserSessions,
    can,
    createLoginAccount,
    currentUser,
    emailOnReset,
    loginAccounts,
    openAway,
    page,
    profile,
    profileForm,
    profileResponder,
    resetAccountPasscode,
    revokeBrowserSession,
    role,
    saveProfile,
    setAccountActive,
    setEmailOnReset,
    setProfileForm,
  } = m;
  const renderPasswordForm = makeRenderPasswordForm(m);
  return (
    <>
      {
        <section className="panel settings-page">
          <div className="heading">
            <div>
              <h2>My profile</h2>
              <p>
                {currentUser?.email} · {currentUser?.role}. This is your own profile and password. Nobody else can see
                or change your password.
              </p>
            </div>
          </div>
          <h3>Your details</h3>
          <form onSubmit={saveProfile}>
            <div className="form">
              <label className="field">
                Name
                <input
                  required
                  maxLength={120}
                  value={profileForm.display_name}
                  onChange={(e) => setProfileForm({ ...profileForm, display_name: e.target.value })}
                />
              </label>
              <label className="field">
                E-mail (you sign in with this)
                <input
                  value={profile?.email || currentUser?.email || ""}
                  readOnly
                  title="Ask an administrator if your e-mail has to change"
                />
              </label>
              <label className="field">
                Job title
                <input
                  maxLength={80}
                  value={profileForm.job_title}
                  onChange={(e) => setProfileForm({ ...profileForm, job_title: e.target.value })}
                />
              </label>
              <label className="field">
                Phone
                <input
                  maxLength={40}
                  inputMode="tel"
                  placeholder="+91 98765 43210"
                  value={profileForm.phone}
                  onChange={(e) => setProfileForm({ ...profileForm, phone: e.target.value })}
                />
              </label>
              <label className="field">
                Time zone
                <input
                  required
                  list="timezone-list"
                  placeholder="Asia/Kolkata"
                  value={profileForm.timezone}
                  onChange={(e) => setProfileForm({ ...profileForm, timezone: e.target.value })}
                />
                <datalist id="timezone-list">
                  {TIME_ZONES.map((z) => (
                    <option key={z} value={z} />
                  ))}
                </datalist>
              </label>
              <label className="field">
                Role
                <input value={profile?.role || role} readOnly title="Only an administrator can change your role" />
              </label>
            </div>
            <div className="modalactions">
              <button className="btn primary">Save profile</button>
            </div>
          </form>
          <p className="intel-help">
            {profileResponder
              ? `Linked to the responder "${profileResponder.handle}"${profileResponder.team ? ` (team ${profileResponder.team})` : ""}. Channels: ${profileResponder.channels.map((c) => `${channelLabel(c.channel)}${c.active ? "" : " (paused)"}`).join(", ") || "none"}.`
              : "Not linked to a responder yet. To receive pages and be assigned relays, ask an administrator to add your sign-in e-mail as an e-mail channel under Users & channels."}
          </p>
          {profile && (
            <p className="intel-help">
              Account created {fmtWhen(profile.created_at)}
              {profile.last_login_at ? ` · last signed in ${fmtWhen(profile.last_login_at)}` : ""}
              {profile.password_changed_at ? ` · password changed ${fmtWhen(profile.password_changed_at)}` : ""}
            </p>
          )}
          <h3>Change password</h3>
          {renderPasswordForm(false)}
          {can("timeoff.manage") && (
            <div className="account-extra">
              <div>
                <strong>On-call time off</strong>
                <small>Record when you are away so shift plans do not schedule you.</small>
              </div>
              <button className="btn" onClick={openAway}>
                Manage time off
              </button>
            </div>
          )}
          <h3>Active sessions</h3>
          {browserSessions.length ? (
            browserSessions.map((x) => (
              <article className="accessrow" key={x.id}>
                <div>
                  <strong>{x.current ? "This session" : "Other session"}</strong>
                  <small>
                    Last active {pretty(x.last_seen_at)} · Expires {pretty(x.expires_at)} · {x.user_agent || "Browser"}
                  </small>
                </div>
                <button className="btn danger" onClick={() => revokeBrowserSession(x.id)}>
                  Revoke
                </button>
              </article>
            ))
          ) : (
            <div className="empty">No active browser sessions.</div>
          )}
          {can("access.accounts") && (
            <>
              <h3>People who can sign in</h3>
              <p className="intel-help">
                Add a person and RelayOps gives them a one-time temporary passcode. They sign in with their e-mail and
                that passcode, then choose their own password, so you never see or choose anyone's password. API keys
                are for the tenant's integrations and administration; team members never need one.
              </p>
              <form onSubmit={createLoginAccount}>
                <div className="form">
                  <label className="field">
                    Name
                    <input name="display_name" required maxLength={120} />
                  </label>
                  <label className="field">
                    E-mail
                    <input name="email" type="email" required maxLength={320} autoComplete="off" />
                  </label>
                  <label className="field">
                    Role
                    <select name="role" defaultValue="responder">
                      {(role === "owner" ? ["owner", "admin", "responder", "viewer"] : ["responder", "viewer"]).map(
                        (r) => (
                          <option key={r} value={r}>
                            {r}: {ROLE_HELP[r]}
                          </option>
                        ),
                      )}
                    </select>
                  </label>
                  <label className="field full checkbox-field">
                    <input name="send_email" type="checkbox" /> E-mail the sign-in details to them (needs the mail
                    server set up)
                  </label>
                </div>
                <div className="modalactions">
                  <button className="btn primary">Add person</button>
                </div>
              </form>
              <label className="field checkbox-field">
                <input type="checkbox" checked={emailOnReset} onChange={(e) => setEmailOnReset(e.target.checked)} />{" "}
                E-mail new passcodes when I issue them
              </label>
              {loginAccounts.map((a) => {
                const waiting = !!a.must_change_password;
                const expired =
                  waiting && !!a.temp_password_expires_at && new Date(a.temp_password_expires_at) < new Date();
                const locked =
                  a.id === currentUser?.id ||
                  !!a.is_product_owner ||
                  (role !== "owner" && ["owner", "admin"].includes(a.role));
                const why =
                  a.id === currentUser?.id
                    ? "You cannot change your own account here; use Change password"
                    : a.is_product_owner
                      ? "Product owner accounts cannot be changed here"
                      : role !== "owner" && ["owner", "admin"].includes(a.role)
                        ? "Only an owner can change owner or admin accounts"
                        : undefined;
                return (
                  <article className="accessrow" key={a.id}>
                    <div>
                      <strong>
                        {a.display_name}
                        {a.id === currentUser?.id && <span className="meta-label">you</span>}
                      </strong>
                      <small>
                        {a.email} · {a.role} ·{" "}
                        {!a.active
                          ? "Disabled"
                          : expired
                            ? "Passcode expired: issue a new one"
                            : waiting
                              ? `Waiting for first sign-in (passcode valid until ${fmtWhen(a.temp_password_expires_at || "")})`
                              : `Active${a.last_login_at ? ` · last signed in ${fmtWhen(a.last_login_at)}` : ""}`}
                      </small>
                    </div>
                    <div className="row-actions">
                      <button
                        className="btn"
                        disabled={locked}
                        title={why || "Issue a new one-time passcode and sign them out everywhere"}
                        onClick={() => resetAccountPasscode(a)}
                      >
                        New passcode
                      </button>
                      <button
                        className={`btn ${a.active ? "danger" : ""}`}
                        disabled={locked}
                        title={
                          why ||
                          (a.active
                            ? "Disable this login and sign it out everywhere"
                            : "Allow this login to sign in again")
                        }
                        onClick={() => setAccountActive(a, !a.active)}
                      >
                        {a.active ? "Disable" : "Enable"}
                      </button>
                    </div>
                  </article>
                );
              })}
            </>
          )}
        </section>
      }
    </>
  );
}

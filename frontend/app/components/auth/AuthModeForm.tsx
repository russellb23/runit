import type { AppModel } from "../../hooks/useRelayOps";

/** Returns the render helper "authModeForm" bound to the application model. */
export function makeAuthModeForm(m: AppModel) {
  const {
    authBusy,
    authError,
    bootstrapKey,
    loginEmail,
    loginMode,
    loginName,
    loginPassword,
    loginTenant,
    setBootstrapKey,
    setLoginEmail,
    setLoginName,
    setLoginPassword,
    setLoginTenant,
    submitLogin,
    submitRecovery,
    submitSetup,
  } = m;
  const authModeForm =
    loginMode === "recover" ? (
      <form className="auth-form" onSubmit={submitRecovery}>
        <p>
          For the tenant owner only. Reset an owner login with the tenant owner API key. Active sessions for that
          account will be revoked. Team members who forgot their password ask an administrator for a new passcode
          instead.
        </p>
        <label className="field">
          Tenant owner API key
          <input
            required
            type="password"
            value={bootstrapKey}
            onChange={(e) => setBootstrapKey(e.target.value)}
            autoComplete="off"
          />
        </label>
        <label className="field">
          Account email
          <input
            required
            type="email"
            value={loginEmail}
            onChange={(e) => setLoginEmail(e.target.value)}
            autoComplete="username"
          />
        </label>
        <label className="field">
          New password (12 characters minimum)
          <input
            required
            type="password"
            minLength={12}
            maxLength={1024}
            value={loginPassword}
            onChange={(e) => setLoginPassword(e.target.value)}
            autoComplete="new-password"
          />
        </label>
        {authError && <div className="warning">{authError}</div>}
        <button className="btn primary" disabled={authBusy}>
          {authBusy ? "Resetting…" : "Reset password"}
        </button>
      </form>
    ) : loginMode === "login" ? (
      <form className="auth-form" onSubmit={submitLogin}>
        <label className="field">
          Organization (tenant slug)
          <input
            required
            value={loginTenant}
            onChange={(e) => setLoginTenant(e.target.value)}
            placeholder="acme"
            autoComplete="organization"
          />
        </label>
        <label className="field">
          Email
          <input
            required
            type="email"
            value={loginEmail}
            onChange={(e) => setLoginEmail(e.target.value)}
            autoComplete="username"
          />
        </label>
        <label className="field">
          Password or temporary passcode
          <input
            required
            type="password"
            value={loginPassword}
            onChange={(e) => setLoginPassword(e.target.value)}
            autoComplete="current-password"
          />
          <small className="field-help">
            First time? Use the temporary passcode your administrator gave you. You will choose your own password next.
          </small>
        </label>
        {authError && <div className="warning">{authError}</div>}
        <button className="btn primary" disabled={authBusy}>
          {authBusy ? "Signing in…" : "Sign in"}
        </button>
      </form>
    ) : (
      <form className="auth-form" onSubmit={submitSetup}>
        <p>
          Only the tenant uses an API key. Use it once to create the first owner login; it is not saved. Then add your
          team from My profile: each person gets a one-time passcode and signs in with their own e-mail. Team members
          never need an API key.
        </p>
        <label className="field">
          Tenant API key
          <input
            required
            type="password"
            value={bootstrapKey}
            onChange={(e) => setBootstrapKey(e.target.value)}
            autoComplete="off"
          />
        </label>
        <label className="field">
          Display name
          <input required maxLength={120} value={loginName} onChange={(e) => setLoginName(e.target.value)} />
        </label>
        <label className="field">
          Email
          <input
            required
            type="email"
            value={loginEmail}
            onChange={(e) => setLoginEmail(e.target.value)}
            autoComplete="username"
          />
        </label>
        <label className="field">
          Password (12 characters minimum)
          <input
            required
            type="password"
            minLength={12}
            maxLength={1024}
            value={loginPassword}
            onChange={(e) => setLoginPassword(e.target.value)}
            autoComplete="new-password"
          />
        </label>
        {authError && <div className="warning">{authError}</div>}
        <button className="btn primary" disabled={authBusy}>
          {authBusy ? "Creating account…" : "Create owner login"}
        </button>
      </form>
    );
  return authModeForm;
}

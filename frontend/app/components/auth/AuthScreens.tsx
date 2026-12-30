import type { AppModel } from "../../hooks/useRelayOps";
import { makeAuthModeForm } from "./AuthModeForm";
import { makeRenderPasswordForm } from "../PasswordForm";

export function CheckingScreen({ m }: { m: AppModel }) {
  return (
    <div className="auth-screen">
      <section className="auth-card">
        <div className="logo">R</div>
        <h1>RelayOps</h1>
        <p>Checking your sign-in session…</p>
      </section>
    </div>
  );
}

export function ChooseNewPasswordScreen({ m }: { m: AppModel }) {
  const { signOut } = m;
  const renderPasswordForm = makeRenderPasswordForm(m);
  return (
    <div className="auth-screen">
      <section className="auth-card">
        <div className="logo">R</div>
        <h1>Choose your password</h1>
        <p>
          You signed in with a temporary passcode. Before you continue, choose a password that only you know. Nobody
          else, including your administrator, will ever see it.
        </p>
        {renderPasswordForm(true)}
        <button type="button" className="btn" onClick={signOut}>
          Sign out
        </button>
      </section>
    </div>
  );
}

export function SignInScreen({ m }: { m: AppModel }) {
  const { loginMode, setAuthError, setLoginMode } = m;
  const authModeForm = makeAuthModeForm(m);
  return (
    <div className="auth-screen">
      <section className="auth-card">
        <div className="logo">R</div>
        <h1>RelayOps</h1>
        <p>Sign in to your tenant workspace.</p>
        <div className="auth-tabs">
          <button
            type="button"
            className={loginMode === "login" ? "selected" : ""}
            onClick={() => {
              setLoginMode("login");
              setAuthError("");
            }}
          >
            Sign in
          </button>
          <button
            type="button"
            className={loginMode === "setup" ? "selected" : ""}
            onClick={() => {
              setLoginMode("setup");
              setAuthError("");
            }}
          >
            Tenant first-time setup
          </button>
          <button
            type="button"
            className={loginMode === "recover" ? "selected" : ""}
            onClick={() => {
              setLoginMode("recover");
              setAuthError("");
            }}
          >
            Tenant recovery
          </button>
        </div>
        {authModeForm}
      </section>
    </div>
  );
}

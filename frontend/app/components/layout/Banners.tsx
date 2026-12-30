import type { AppModel } from "../../hooks/useRelayOps";

export function WelcomeBanner({ m }: { m: AppModel }) {
  const { can, dismissWelcome, loginAccounts, openAccountPage, page, welcomeDismissed } = m;
  return (
    <>
      {can("access.accounts") &&
        !welcomeDismissed &&
        page === "incidents" &&
        loginAccounts.filter((a) => !a.is_product_owner).length <= 1 && (
          <div className="notice welcome">
            <div>
              <strong>Welcome to RelayOps. Add your team.</strong>
              <p>
                You are the only person who can sign in so far. Add your team members, choose each person's role, and
                give each a one-time passcode. They sign in with their own e-mail and choose their own password, so
                nobody shares credentials or API keys.
              </p>
            </div>
            <div className="row-actions">
              <button type="button" className="btn primary" onClick={() => openAccountPage()}>
                Add team members
              </button>
              <button type="button" className="btn" onClick={dismissWelcome}>
                Dismiss
              </button>
            </div>
          </div>
        )}
    </>
  );
}

export function PermissionsFailedBanner({ m }: { m: AppModel }) {
  const { perms, permsFailed, refresh, role } = m;
  return (
    <>
      {role && !perms && permsFailed && (
        <div className="notice">
          Could not load your permissions, so the menu is hidden.{" "}
          <button type="button" className="linklike" onClick={() => refresh()}>
            Retry
          </button>
        </div>
      )}
    </>
  );
}

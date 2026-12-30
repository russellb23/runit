import type { AppModel } from "../../hooks/useRelayOps";

export function Sidebar({ m }: { m: AppModel }) {
  const {
    can,
    currentUser,
    navActive,
    navCollapsed,
    navGroupsClosed,
    openAccess,
    openAccountPage,
    openDeliveries,
    openIntegrations,
    openPermissions,
    openPolicies,
    openSchedules,
    openTenants,
    openUsers,
    productOwner,
    role,
    setModal,
    setNavActive,
    setNavCollapsed,
    setPage,
    setSettings,
    signOut,
    toggleNavGroup,
  } = m;
  return (
    <nav className="navigation" aria-label="Main navigation">
      <div className="navbrand">
        <button
          type="button"
          className="brand-link nav-home"
          title="Go to Relay desk"
          onClick={() => {
            setNavActive("incidents");
            setPage("incidents");
          }}
        >
          <span className="logo">R</span>
          <strong>RelayOps</strong>
        </button>
        <button
          className="navtoggle"
          title={navCollapsed ? "Expand navigation" : "Collapse navigation"}
          aria-label={navCollapsed ? "Expand navigation" : "Collapse navigation"}
          onClick={() => {
            const next = !navCollapsed;
            setNavCollapsed(next);
            localStorage.setItem("relayops.navCollapsed", String(next));
          }}
        >
          {navCollapsed ? "»" : "«"}
        </button>
      </div>
      {(can("relays.view") || can("relays.create") || can("relays.demo")) && (
        <>
          <button
            type="button"
            className="navgroup"
            aria-expanded={!navGroupsClosed.includes("Operations")}
            title={navGroupsClosed.includes("Operations") ? "Show Operations" : "Hide Operations"}
            onClick={() => toggleNavGroup("Operations")}
          >
            <span>Operations</span>
            <i aria-hidden="true">{navGroupsClosed.includes("Operations") ? "▸" : "▾"}</i>
          </button>
          <div className="navgroup-items" hidden={navGroupsClosed.includes("Operations")}>
            {can("relays.view") && (
              <button
                className={`navitem ${navActive === "incidents" ? "active" : ""}`}
                aria-label="Relay desk"
                title="Relay desk"
                onClick={() => {
                  setNavActive("incidents");
                  setPage("incidents");
                }}
              >
                ▦ <span>Relay desk</span>
              </button>
            )}
            {can("relays.create") && (
              <button
                className="navitem"
                aria-label="New relay"
                title="New relay"
                onClick={() => {
                  setNavActive("create");
                  setModal("incident");
                }}
              >
                ＋ <span>New relay</span>
              </button>
            )}
            {can("relays.demo") && (
              <button
                className="navitem"
                aria-label="Demo flow"
                title="Demo flow: rehearse a relay without notifying anyone"
                onClick={() => {
                  setNavActive("test");
                  setModal("test");
                }}
              >
                ⇄ <span>Demo flow</span>
              </button>
            )}
          </div>
        </>
      )}
      {(can("analytics.performance") || can("intelligence.view")) && (
        <>
          <button
            type="button"
            className="navgroup"
            aria-expanded={!navGroupsClosed.includes("Insights")}
            title={navGroupsClosed.includes("Insights") ? "Show Insights" : "Hide Insights"}
            onClick={() => toggleNavGroup("Insights")}
          >
            <span>Insights</span>
            <i aria-hidden="true">{navGroupsClosed.includes("Insights") ? "▸" : "▾"}</i>
          </button>
          <div className="navgroup-items" hidden={navGroupsClosed.includes("Insights")}>
            {can("analytics.performance") && (
              <button
                className={`navitem ${navActive === "analysis" ? "active" : ""}`}
                title="Analysis"
                onClick={() => {
                  setNavActive("analysis");
                  setPage("analysis");
                }}
              >
                ▤ <span>Analysis</span>
              </button>
            )}
            {can("intelligence.view") && (
              <button
                className={`navitem ${navActive === "intelligence" ? "active" : ""}`}
                title="Intelligence: duplicates, groups, and anomalies"
                onClick={() => {
                  setNavActive("intelligence");
                  setPage("intelligence");
                }}
              >
                ◈ <span>Intelligence</span>
              </button>
            )}
          </div>
        </>
      )}
      {(can("users.manage") || can("schedules.manage")) && (
        <>
          <button
            type="button"
            className="navgroup"
            aria-expanded={!navGroupsClosed.includes("People")}
            title={navGroupsClosed.includes("People") ? "Show People" : "Hide People"}
            onClick={() => toggleNavGroup("People")}
          >
            <span>People</span>
            <i aria-hidden="true">{navGroupsClosed.includes("People") ? "▸" : "▾"}</i>
          </button>
          <div className="navgroup-items" hidden={navGroupsClosed.includes("People")}>
            {can("users.manage") && (
              <button
                className={`navitem ${navActive === "users" ? "active" : ""}`}
                title="Users & channels"
                onClick={openUsers}
              >
                ♙ <span>Users & channels</span>
              </button>
            )}
            {can("schedules.manage") && (
              <button
                className={`navitem ${navActive === "schedules" ? "active" : ""}`}
                title="On-call schedules"
                onClick={openSchedules}
              >
                ◷ <span>On-call schedules</span>
              </button>
            )}
          </div>
        </>
      )}
      {(can("routes.manage") || can("routing.view") || can("deliveries.view") || can("connections.manage")) && (
        <>
          <button
            type="button"
            className="navgroup"
            aria-expanded={!navGroupsClosed.includes("Routing")}
            title={navGroupsClosed.includes("Routing") ? "Show Routing" : "Hide Routing"}
            onClick={() => toggleNavGroup("Routing")}
          >
            <span>Routing</span>
            <i aria-hidden="true">{navGroupsClosed.includes("Routing") ? "▸" : "▾"}</i>
          </button>
          <div className="navgroup-items" hidden={navGroupsClosed.includes("Routing")}>
            {can("routes.manage") && (
              <button
                className={`navitem ${navActive === "policies" ? "active" : ""}`}
                title="Relay routes"
                onClick={openPolicies}
              >
                ⇧ <span>Relay routes</span>
              </button>
            )}
            {can("routing.view") && (
              <button
                className={`navitem ${navActive === "routingrules" ? "active" : ""}`}
                title="Routing rules: automatically choose a route for new relays"
                onClick={() => {
                  setNavActive("routingrules");
                  setPage("routingrules");
                }}
              >
                ⇢ <span>Routing rules</span>
              </button>
            )}
            {can("deliveries.view") && (
              <button
                className={`navitem ${navActive === "deliveries" ? "active" : ""}`}
                title="Notification deliveries"
                onClick={openDeliveries}
              >
                ↗ <span>Notification deliveries</span>
              </button>
            )}
            {can("connections.manage") && (
              <button
                className={`navitem ${navActive === "integrations" ? "active" : ""}`}
                title="Connections"
                onClick={openIntegrations}
              >
                ◈ <span>Connections</span>
              </button>
            )}
          </div>
        </>
      )}
      <button
        type="button"
        className="navgroup"
        aria-expanded={!navGroupsClosed.includes("Administration")}
        title={navGroupsClosed.includes("Administration") ? "Show Administration" : "Hide Administration"}
        onClick={() => toggleNavGroup("Administration")}
      >
        <span>Administration</span>
        <i aria-hidden="true">{navGroupsClosed.includes("Administration") ? "▸" : "▾"}</i>
      </button>
      <div className="navgroup-items" hidden={navGroupsClosed.includes("Administration")}>
        {can("tenants.manage") && (
          <button
            className={`navitem ${navActive === "tenants" ? "active" : ""}`}
            title="Tenants"
            onClick={openTenants}
          >
            ▤ <span>Tenants</span>
          </button>
        )}
        {currentUser && !productOwner && (
          <button
            className={`navitem ${navActive === "account" ? "active" : ""}`}
            title="My profile"
            onClick={openAccountPage}
          >
            ♙ <span>My profile</span>
          </button>
        )}
        {can("access.keys") && (
          <button
            className="navitem"
            title="Access & roles"
            onClick={() => {
              setNavActive("access");
              openAccess();
            }}
          >
            ⚿ <span>Access & roles</span>
          </button>
        )}
        {can("permissions.view") && (
          <button
            className={`navitem ${navActive === "permissions" ? "active" : ""}`}
            title="Roles & permissions"
            onClick={openPermissions}
          >
            ⚿ <span>Roles & permissions</span>
          </button>
        )}
        <button
          className="navitem"
          title="Settings"
          onClick={() => {
            setNavActive("settings");
            setSettings(true);
          }}
        >
          ⚙ <span>Settings</span>
        </button>
        {role && (
          <button className="navitem" title="Sign out" onClick={signOut}>
            ⇥ <span>Sign out</span>
          </button>
        )}
      </div>
    </nav>
  );
}

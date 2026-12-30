import type { AppModel } from "../../hooks/useRelayOps";

export function Header({ m }: { m: AppModel }) {
  const {
    queryInput,
    role,
    setNavActive,
    setPage,
    setQuery,
    setQueryInput,
    setSettings,
    setSeverity,
    setStatus,
    setSummaryFilter,
    tenant,
  } = m;
  return (
    <header className="top">
      <div
        className="brand brand-link"
        role="button"
        tabIndex={0}
        title="Go to Relay desk"
        onClick={() => {
          setNavActive("incidents");
          setPage("incidents");
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            setNavActive("incidents");
            setPage("incidents");
          }
        }}
      >
        <div className="logo">R</div>
        <div>
          <h1>RelayOps</h1>
          <p>{tenant || "Incident relay workspace"}</p>
        </div>
      </div>
      <form
        className="global-search"
        onSubmit={(e) => {
          e.preventDefault();
          setPage("incidents");
          setNavActive("incidents");
          setSummaryFilter(null);
          setStatus("all");
          setSeverity("all");
          setQuery(queryInput);
        }}
      >
        <span aria-hidden="true">⌕</span>
        <input
          aria-label="Search relays by relay key"
          placeholder="Search by relay key or title"
          value={queryInput}
          onChange={(e) => {
            setQueryInput(e.target.value);
            setSummaryFilter(null);
          }}
          onKeyDown={(e) => {
            if (e.key === "Escape") {
              setQueryInput("");
              setQuery("");
            }
          }}
        />
        {queryInput && (
          <button
            type="button"
            aria-label="Clear relay search"
            onClick={() => {
              setQueryInput("");
              setQuery("");
              setPage("incidents");
              setNavActive("incidents");
              setStatus("all");
              setSeverity("all");
              setSummaryFilter(null);
            }}
          >
            ×
          </button>
        )}
        <button type="submit">Search</button>
      </form>
      <div className="actions">
        <button
          type="button"
          className="conn"
          title="Open connection settings"
          onClick={() => {
            setNavActive("settings");
            setSettings(true);
          }}
        >
          <i className={`dot ${role ? "ok" : "bad"}`} />
          {role ? `Connected · ${role}` : "Not connected"}
        </button>
      </div>
    </header>
  );
}

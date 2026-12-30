import { pretty } from "../../lib/format";
import type { AppModel } from "../../hooks/useRelayOps";
import { makeLiveChart } from "../../components/LiveChart";

export function RelayDesk({ m }: { m: AppModel }) {
  const {
    acked,
    act,
    active,
    answerRequest,
    applySummaryFilter,
    assignRequests,
    can,
    canRespond,
    choose,
    critical,
    events,
    lastUpdated,
    matchingIncidents,
    myResp,
    openWhy,
    page,
    pageCount,
    pageRows,
    pageSize,
    perms,
    policies,
    queryInput,
    refresh,
    refreshing,
    resolved,
    role,
    safePage,
    selected,
    setAssignChoice,
    setAssignTarget,
    setIncidentMenu,
    setPageIndex,
    setPageSize,
    setQuery,
    setQueryInput,
    setSeverity,
    setSpikeAnswer,
    setSpikeTarget,
    setStatus,
    setSummaryFilter,
    setUnassignedOnly,
    severity,
    spikes,
    status,
    stormInfo,
    summaryFilter,
    unassignedOnly,
    viewRelay,
    visible,
  } = m;
  const liveChart = makeLiveChart(m);
  return (
    <>
      {perms && !can("relays.view") && (
        <section className="panel">
          <div className="empty">
            Your role does not have permission to see relays. An owner can change this under Roles & permissions.
          </div>
        </section>
      )}
      {can("relays.view") && (
        <>
          <section className="heading">
            <div>
              <h2>Relay desk</h2>
              <p>Review relays, respond, and confirm your notification flow.</p>
            </div>
            <div className="refresh-control">
              <span className="refresh-time">
                {refreshing ? "Refreshing…" : lastUpdated ? `Updated ${lastUpdated}` : "Not refreshed yet"}
              </span>
              <button className="btn" disabled={refreshing} onClick={refresh}>
                {refreshing ? "↻ Refreshing" : "↻ Refresh"}
              </button>
            </div>
          </section>
          {(() => {
            const mine = assignRequests.filter((q) => !!myResp?.handle && q.assignee === myResp.handle);
            const waiting = assignRequests.filter((q) => !mine.includes(q));
            const toMe = spikes.filter((sp) => (myResp?.handle ? sp.team_lead === myResp.handle : role === "owner"));
            const sent = spikes.filter((sp) => !toMe.includes(sp));
            if (!mine.length && !waiting.length && !toMe.length && !sent.length) return null;
            return (
              <section className="attention" aria-label="Needs your attention">
                <h3>Needs your attention</h3>
                {mine.map((q) => (
                  <div className="attention-row" key={q.id}>
                    <span>
                      <strong>{q.requested_by}</strong> asked you to take{" "}
                      <button className="linklike" onClick={() => viewRelay(q.incident_id)}>
                        {q.incident_number}
                      </button>{" "}
                      — {q.title}
                      {q.note ? ` (“${q.note}”)` : ""}
                    </span>
                    <button className="btn primary" onClick={() => answerRequest(q, true)}>
                      Accept
                    </button>
                    <button className="btn" onClick={() => answerRequest(q, false)}>
                      Decline
                    </button>
                  </div>
                ))}
                {toMe.map((sp) => (
                  <div className="attention-row" key={sp.id}>
                    <span>
                      <strong>{sp.raised_by}</strong> says{" "}
                      <button className="linklike" onClick={() => viewRelay(sp.incident_id)}>
                        {sp.incident_number}
                      </button>{" "}
                      was assigned by mistake: “{sp.reason}”
                    </span>
                    <button className="btn primary" onClick={() => setSpikeAnswer(sp)}>
                      Answer spike
                    </button>
                  </div>
                ))}
                {waiting.map((q) => (
                  <div className="attention-row" key={q.id}>
                    <span>
                      Waiting for <strong>{q.assignee}</strong> to accept{" "}
                      <button className="linklike" onClick={() => viewRelay(q.incident_id)}>
                        {q.incident_number}
                      </button>{" "}
                      — {q.title}
                    </span>
                    <button className="btn" onClick={() => viewRelay(q.incident_id)}>
                      View
                    </button>
                  </div>
                ))}
                {sent.map((sp) => (
                  <div className="attention-row" key={sp.id}>
                    <span>
                      Spike on{" "}
                      <button className="linklike" onClick={() => viewRelay(sp.incident_id)}>
                        {sp.incident_number}
                      </button>{" "}
                      is waiting for team lead <strong>{sp.team_lead}</strong>
                    </span>
                    <button className="btn" onClick={() => viewRelay(sp.incident_id)}>
                      View
                    </button>
                  </div>
                ))}
              </section>
            );
          })()}
          <section className="stats stats-live">
            {liveChart()}
            <div className="status-stats">
              <button
                type="button"
                aria-pressed={summaryFilter === "open"}
                className={`stat ${summaryFilter === "open" ? "stat-selected" : ""}`}
                onClick={() => applySummaryFilter("open")}
              >
                <span>Open relays</span>
                <strong>{active.length}</strong>
                <small>Need follow-up · click to filter</small>
              </button>
              <button
                type="button"
                aria-pressed={summaryFilter === "critical"}
                className={`stat ${summaryFilter === "critical" ? "stat-selected" : ""}`}
                onClick={() => applySummaryFilter("critical")}
              >
                <span>Critical</span>
                <strong className="critical">{critical}</strong>
                <small>Highest urgency · click to filter</small>
              </button>
              <button
                type="button"
                aria-pressed={summaryFilter === "acknowledged"}
                className={`stat ${summaryFilter === "acknowledged" ? "stat-selected" : ""}`}
                onClick={() => applySummaryFilter("acknowledged")}
              >
                <span>Acknowledged</span>
                <strong className="ack">{acked}</strong>
                <small>Being investigated · click to filter</small>
              </button>
              <button
                type="button"
                aria-pressed={summaryFilter === "resolvedToday"}
                className={`stat ${summaryFilter === "resolvedToday" ? "stat-selected" : ""}`}
                onClick={() => applySummaryFilter("resolvedToday")}
              >
                <span>Resolved today</span>
                <strong className="resolved">{resolved}</strong>
                <small>Closed today · click to filter</small>
              </button>
            </div>
          </section>
          <section className="board">
            <div className="toolbar">
              <select
                className="control"
                value={status}
                onChange={(e) => {
                  setStatus(e.target.value);
                  setSummaryFilter(null);
                }}
              >
                <option value="open">Open relays</option>
                <option value="all">All statuses</option>
                <option value="triggered">Triggered</option>
                <option value="acknowledged">Acknowledged</option>
                <option value="resolved">Resolved</option>
              </select>
              <select
                className="control"
                value={severity}
                onChange={(e) => {
                  setSeverity(e.target.value);
                  setSummaryFilter(null);
                }}
              >
                <option value="all">All severities</option>
                {["critical", "error", "warning", "info"].map((x) => (
                  <option key={x} value={x}>
                    {x[0].toUpperCase() + x.slice(1)}
                  </option>
                ))}
              </select>
              {unassignedOnly && (
                <button
                  type="button"
                  className="btn chip-clear"
                  title="Show assigned relays again"
                  onClick={() => setUnassignedOnly(false)}
                >
                  Unassigned only ✕
                </button>
              )}
            </div>
            <div className="grid">
              <div className="list">
                <div className="listhead">
                  <span>Relay</span>
                  <span>Severity</span>
                  <span>Updated</span>
                </div>
                {visible.length ? (
                  pageRows.map((x) => (
                    <div
                      key={x.id}
                      className={`incident ${selected?.id === x.id ? "selected" : ""}`}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.target !== e.currentTarget) return;
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          choose(x);
                        }
                      }}
                      onClick={() => choose(x)}
                      onContextMenu={(e) => {
                        e.preventDefault();
                        setIncidentMenu({ incident: x, x: e.clientX, y: e.clientY });
                      }}
                    >
                      <div>
                        <div className="title">{x.title}</div>
                        <div className="sub">
                          {x.incident_number} · {x.service || x.source || x.dedup_key} ·{" "}
                          {x.assignee ? `assigned to ${x.assignee}` : "unassigned"}
                          {x.source === "demo" ? " · DEMO" : ""}
                        </div>
                      </div>
                      <button
                        type="button"
                        className={`badge ${x.severity}`}
                        title={`Show only ${x.severity} relays`}
                        onClick={(e) => {
                          e.stopPropagation();
                          setSeverity(x.severity);
                          setSummaryFilter(null);
                        }}
                      >
                        {x.severity}
                      </button>
                      <span data-audit-ok className={`time status ${x.status}`}>
                        {pretty(x.updated_at)}
                      </span>
                    </div>
                  ))
                ) : (
                  <div className="empty">No relays match these filters.</div>
                )}
                <div className="pager">
                  <span>
                    {queryInput.trim() ? `${matchingIncidents} matching relays · ` : ""}
                    {visible.length
                      ? `Showing ${safePage * pageSize + 1}–${Math.min((safePage + 1) * pageSize, visible.length)} of ${visible.length}`
                      : "No relays to show"}
                  </span>
                  <div className="pager-controls">
                    <label className="rows-per-page">
                      Rows per page{" "}
                      <select
                        className="control"
                        aria-label="Rows per page"
                        value={pageSize}
                        onChange={(e) => {
                          const n = Number(e.target.value);
                          setPageSize(n);
                          localStorage.setItem("relayops.pageSize", String(n));
                        }}
                      >
                        {[10, 20, 50, 100, 500].map((n) => (
                          <option key={n} value={n}>
                            {n}
                          </option>
                        ))}
                      </select>
                    </label>
                    <button
                      className="btn"
                      disabled={safePage <= 0}
                      onClick={() => setPageIndex(safePage - 1)}
                      aria-label="Previous page"
                    >
                      ‹ Prev
                    </button>
                    <span className="page-indicator">
                      {safePage + 1} / {pageCount}
                    </span>
                    <button
                      className="btn"
                      disabled={safePage >= pageCount - 1}
                      onClick={() => setPageIndex(safePage + 1)}
                      aria-label="Next page"
                    >
                      Next ›
                    </button>
                    <button className="btn" onClick={refresh}>
                      Refresh list
                    </button>
                  </div>
                </div>
              </div>
              <aside className="detail">
                {selected ? (
                  <>
                    <button
                      type="button"
                      className={`badge ${selected.severity}`}
                      title={`Show only ${selected.severity} relays`}
                      onClick={() => {
                        setSeverity(selected.severity);
                        setSummaryFilter(null);
                      }}
                    >
                      {selected.severity}
                    </button>
                    <h3>{selected.title}</h3>
                    <button
                      type="button"
                      className={`status ${selected.status}`}
                      title={`Show ${selected.status} relays`}
                      onClick={() => {
                        setStatus(selected.status);
                        setSummaryFilter(null);
                      }}
                    >
                      {selected.status}
                    </button>
                    {selected.source === "demo" && (
                      <button
                        type="button"
                        className="integration-tag"
                        title="Rehearsal relay; nothing was sent. Click to list all demo relays."
                        onClick={() => {
                          setStatus("all");
                          setSeverity("all");
                          setSummaryFilter(null);
                          setUnassignedOnly(false);
                          setQuery("demo");
                          setQueryInput("demo");
                        }}
                      >
                        Demo
                      </button>
                    )}
                    <div className="row-actions" style={{ marginTop: 14 }}>
                      {canRespond && selected.status !== "acknowledged" && selected.status !== "resolved" && (
                        <button className="btn primary" onClick={() => act("acknowledge")}>
                          Acknowledge
                        </button>
                      )}
                      {canRespond && selected.status !== "resolved" && (
                        <button className="btn" onClick={() => act("resolve")}>
                          Resolve
                        </button>
                      )}
                      {canRespond && selected.status !== "resolved" && (
                        <button
                          className="btn"
                          onClick={() => {
                            setAssignChoice("");
                            setAssignTarget(selected);
                          }}
                        >
                          Assign…
                        </button>
                      )}
                      {canRespond &&
                        selected.status !== "resolved" &&
                        !!myResp?.handle &&
                        selected.assignee === myResp.handle && (
                          <button className="btn" onClick={() => setSpikeTarget(selected)}>
                            Raise spike
                          </button>
                        )}
                    </div>
                    <p className="description">{selected.description || "No description provided."}</p>
                    {stormInfo?.storm && (
                      <div className="storm-box">
                        <strong>
                          {stormInfo.role === "parent"
                            ? `Storm relay: ${stormInfo.members.length} related relay${stormInfo.members.length === 1 ? "" : "s"}`
                            : `Part of the storm ${stormInfo.storm.parent_number || ""}`}
                        </strong>
                        <small>
                          {stormInfo.role === "parent"
                            ? "The related relays keep their own routes and keep paging. This relay pages the broader route once, so more people know."
                            : `${stormInfo.storm.parent_title || "A storm relay"}. This relay keeps its own route.`}
                        </small>
                        {stormInfo.role === "member" && stormInfo.storm.incident_id && (
                          <button
                            type="button"
                            className="btn"
                            onClick={() => viewRelay(stormInfo.storm!.incident_id!)}
                          >
                            Open the storm relay
                          </button>
                        )}
                        <details className="intel-card group-card">
                          <summary>
                            {stormInfo.role === "parent" ? "Related relays" : "Other relays in this storm"} (
                            {stormInfo.members.filter((m) => m.id !== selected.id).length})
                          </summary>
                          <ul className="intel-members">
                            {stormInfo.members
                              .filter((m) => m.id !== selected.id)
                              .map((m) => (
                                <li key={m.id}>
                                  <button type="button" className="linklike" onClick={() => viewRelay(m.id)}>
                                    {m.incident_number}
                                  </button>
                                  <span>{m.title}</span>
                                  <small>
                                    {m.severity} · {m.status}
                                  </small>
                                </li>
                              ))}
                          </ul>
                        </details>
                      </div>
                    )}
                    <dl className="kv">
                      <dt>Route</dt>
                      <dd>
                        {selected.escalation_policy_id
                          ? policies.find((p) => p.id === selected.escalation_policy_id)?.name || "A relay route"
                          : "No route"}{" "}
                        <button type="button" className="linklike" onClick={() => openWhy(selected)}>
                          Why this route?
                        </button>
                      </dd>
                      <dt>Assigned to</dt>
                      <dd>{selected.assignee || "Unassigned"}</dd>
                      <dt>Service</dt>
                      <dd>{selected.service || "—"}</dd>
                      <dt>Source</dt>
                      <dd>{selected.source || "—"}</dd>
                      <dt>Relay ID</dt>
                      <dd>{selected.incident_number}</dd>
                      <dt>Internal ID</dt>
                      <dd>{selected.id}</dd>
                      <dt>Dedup key</dt>
                      <dd>{selected.dedup_key}</dd>
                      <dt>Created</dt>
                      <dd>{pretty(selected.created_at)}</dd>
                    </dl>
                    <div className="timeline-title">Response timeline</div>
                    {events.map((a) => (
                      <div className="event" key={a.id}>
                        <strong>{a.kind.replace(/_/g, " ")}</strong> · {a.actor}
                        {a.note ? ` — ${a.note}` : ""}
                        <time>{pretty(a.created_at)}</time>
                      </div>
                    ))}
                  </>
                ) : (
                  <div className="empty">Select a relay to view details and its response timeline.</div>
                )}
              </aside>
            </div>
          </section>
        </>
      )}
    </>
  );
}

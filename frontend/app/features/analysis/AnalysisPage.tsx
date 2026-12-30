import { fmtDuration } from "../../lib/format";
import type { AppModel } from "../../hooks/useRelayOps";
import { makePerfTable } from "../../components/PerfTable";

export function AnalysisPage({ m }: { m: AppModel }) {
  const {
    analytics,
    goDesk,
    goDeskSearch,
    goDeskUnassigned,
    leaderAll,
    leaderMetric,
    leaderRows,
    leaderScope,
    loadPerformance,
    page,
    perfDays,
    performance,
    setLeaderAll,
    setLeaderMetric,
    setLeaderScope,
    setNavActive,
    setPage,
    setPerfDays,
    sortBy,
  } = m;
  const perfTable = makePerfTable(m);
  return (
    <>
      {
        <section className="panel settings-page analysis-page">
          <div className="heading">
            <div>
              <h2>Relay analysis</h2>
              <p>
                How quickly relays are acknowledged and completed, by person and by team. Demo relays are excluded. The
                live relay graph is on the Relay desk.
              </p>
            </div>
            <div className="refresh-control">
              <label className="rows-per-page">
                Period{" "}
                <select
                  className="control"
                  aria-label="Analysis period"
                  value={perfDays}
                  onChange={(e) => setPerfDays(Number(e.target.value))}
                >
                  <option value={7}>Last 7 days</option>
                  <option value={30}>Last 30 days</option>
                  <option value={90}>Last 90 days</option>
                  <option value={0}>All time</option>
                </select>
              </label>
              <button className="btn" onClick={loadPerformance}>
                ↻ Refresh
              </button>
              <button
                className="btn"
                onClick={() => {
                  setNavActive("incidents");
                  setPage("incidents");
                }}
              >
                Open live graph
              </button>
            </div>
          </div>
          <div className="perf-kpis">
            <button
              type="button"
              className="count-tile kpi"
              title="Relays created in this period. Click to open the Relay desk with every status."
              onClick={() => goDesk("all")}
            >
              <small>Relays in period</small>
              <strong>{performance ? performance.overall.handled : "…"}</strong>
              <span>open the Relay desk</span>
            </button>
            <button
              type="button"
              className="count-tile kpi"
              title="Relays resolved. Click to list resolved relays."
              onClick={() => goDesk("resolved")}
            >
              <small>Resolved</small>
              <strong>{performance ? performance.overall.resolved : "…"}</strong>
              <span>list resolved relays</span>
            </button>
            <button
              type="button"
              className="count-tile kpi"
              title="Mean turnaround time (MTAT): from a relay being created to its first acknowledgement. Click to sort the tables by it."
              onClick={() => sortBy("mtat_seconds")}
            >
              <small>Mean turnaround (MTAT)</small>
              <strong>{performance ? fmtDuration(performance.overall.mtat_seconds) : "…"}</strong>
              <span>created → acknowledged</span>
            </button>
            <button
              type="button"
              className="count-tile kpi"
              title="Mean time to complete (MTTR): from a relay being created to its resolution. Click to sort the tables by it."
              onClick={() => sortBy("mttr_seconds")}
            >
              <small>Mean time to complete (MTTR)</small>
              <strong>{performance ? fmtDuration(performance.overall.mttr_seconds) : "…"}</strong>
              <span>created → resolved</span>
            </button>
          </div>
          <div className="perf-grid">
            <section>
              <h3>By person</h3>
              <p>Relays are credited to their current assignee. Click a column to sort.</p>
              {perfTable(performance?.by_user || [], "Person")}
            </section>
            <section>
              <h3>By team</h3>
              <p>A person counts towards every team or group they belong to.</p>
              {perfTable(performance?.by_team || [], "Team")}
            </section>
          </div>
          <section className="leaderboard-card">
            <div className="heading">
              <div>
                <h3>Leaderboard</h3>
                <p>
                  {leaderMetric === "resolved"
                    ? "Most relays resolved"
                    : leaderMetric === "mttr"
                      ? "Fastest mean time to complete"
                      : "Fastest mean turnaround"}{" "}
                  · {perfDays ? `last ${perfDays} days` : "all time"}
                </p>
              </div>
              <div className="refresh-control">
                <div className="seg" role="group" aria-label="Leaderboard scope">
                  <button
                    type="button"
                    className={`btn ${leaderScope === "people" ? "primary" : ""}`}
                    aria-pressed={leaderScope === "people"}
                    onClick={() => setLeaderScope("people")}
                  >
                    People
                  </button>
                  <button
                    type="button"
                    className={`btn ${leaderScope === "teams" ? "primary" : ""}`}
                    aria-pressed={leaderScope === "teams"}
                    onClick={() => setLeaderScope("teams")}
                  >
                    Teams
                  </button>
                </div>
                <label className="rows-per-page">
                  Rank by{" "}
                  <select
                    className="control"
                    aria-label="Rank by"
                    value={leaderMetric}
                    onChange={(e) => setLeaderMetric(e.target.value as "resolved" | "mttr" | "mtat")}
                  >
                    <option value="resolved">Relays resolved</option>
                    <option value="mttr">Mean time to complete</option>
                    <option value="mtat">Mean turnaround</option>
                  </select>
                </label>
              </div>
            </div>
            {leaderRows.length ? (
              <ol className="leaderboard">
                {(leaderAll ? leaderRows : leaderRows.slice(0, 10)).map((r, i) => (
                  <li key={r.name} className={i < 3 ? `podium p${i + 1}` : ""}>
                    <span className="rank">{i + 1}</span>
                    <strong>{r.name}</strong>
                    <span className="lb-main">
                      {leaderMetric === "resolved"
                        ? `${r.resolved} resolved`
                        : fmtDuration(leaderMetric === "mttr" ? r.mttr_seconds : r.mtat_seconds)}
                    </span>
                    <small>
                      {r.resolved} resolved · MTTR {fmtDuration(r.mttr_seconds)} · MTAT {fmtDuration(r.mtat_seconds)}
                    </small>
                  </li>
                ))}
              </ol>
            ) : (
              <div className="empty">
                {performance ? "Nothing to rank yet. Acknowledge or resolve a relay first." : "Loading…"}
              </div>
            )}
            {leaderRows.length > 10 && (
              <button className="btn" onClick={() => setLeaderAll((v) => !v)}>
                {leaderAll ? "Show top 10" : `Show all ${leaderRows.length}`}
              </button>
            )}
          </section>
          <div className="analysis-groups">
            <section>
              <h3>Relays by connection / source</h3>
              <p>Grouped by the source value submitted when the relay was created.</p>
              <div className="count-tiles">
                {analytics ? (
                  analytics.by_integration.length ? (
                    analytics.by_integration.map(([label, count]) => (
                      <button
                        type="button"
                        className="count-tile kpi"
                        key={label}
                        title={`List relays from ${label}`}
                        onClick={() => goDeskSearch(label)}
                      >
                        <small>{label}</small>
                        <strong>{count}</strong>
                        <span>relays · click to list</span>
                      </button>
                    ))
                  ) : (
                    <div className="empty">No relays recorded yet.</div>
                  )
                ) : (
                  <div className="empty">Loading source counts…</div>
                )}
              </div>
            </section>
            <section>
              <h3>Relays by user</h3>
              <p>Grouped by current assignee; unassigned incidents are shown separately.</p>
              <div className="count-tiles">
                {analytics ? (
                  analytics.by_user.length ? (
                    analytics.by_user.map(([label, count]) => (
                      <button
                        type="button"
                        className="count-tile kpi"
                        key={label}
                        title={
                          label === "Unassigned"
                            ? "List relays that nobody owns yet"
                            : `List relays assigned to ${label}`
                        }
                        onClick={() => (label === "Unassigned" ? goDeskUnassigned() : goDeskSearch(label))}
                      >
                        <small>{label}</small>
                        <strong>{count}</strong>
                        <span>relays · click to list</span>
                      </button>
                    ))
                  ) : (
                    <div className="empty">No relays recorded yet.</div>
                  )
                ) : (
                  <div className="empty">Loading user counts…</div>
                )}
              </div>
            </section>
          </div>
        </section>
      }
    </>
  );
}

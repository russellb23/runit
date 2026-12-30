import { clusterKey, severityMix } from "../../lib/relays";
import type { IntelTab } from "../../types";
import type { AppModel } from "../../hooks/useRelayOps";

export function IntelligencePage({ m }: { m: AppModel }) {
  const {
    anomalyRes,
    can,
    canRespond,
    dismissCluster,
    dismissed,
    dupes,
    goDeskSearch,
    groupMode,
    groupsRes,
    intelBusy,
    intelHours,
    intelSens,
    intelTab,
    loadIntelligence,
    mergeCluster,
    mergedList,
    openRules,
    page,
    restoreDismissed,
    setGroupMode,
    setIntelHours,
    setIntelSens,
    setIntelTab,
    unmergeRelay,
    viewRelay,
  } = m;
  return (
    <>
      {
        <section className="panel settings-page intelligence-page">
          <div className="heading">
            <div>
              <h2>Relay intelligence</h2>
              <p>
                Finds duplicate relays, groups related ones, and flags unusual activity. Everything here is a
                suggestion: nothing changes until you act on it. Matching compares wording, not meaning, so it will miss
                relays that describe the same problem in different words.
              </p>
            </div>
            <div className="refresh-control">
              <label className="rows-per-page">
                Look back{" "}
                <select
                  className="control"
                  aria-label="Look back"
                  value={intelHours}
                  onChange={(e) => setIntelHours(Number(e.target.value))}
                >
                  {[
                    [6, "6 hours"],
                    [24, "24 hours"],
                    [72, "3 days"],
                    [168, "7 days"],
                  ].map(([v, l]) => (
                    <option key={v} value={v}>
                      {l}
                    </option>
                  ))}
                </select>
              </label>
              {intelTab !== "anomalies" && (
                <label className="rows-per-page">
                  Sensitivity{" "}
                  <select
                    className="control"
                    aria-label="Sensitivity"
                    value={intelSens}
                    onChange={(e) => setIntelSens(e.target.value as "strict" | "balanced" | "loose")}
                  >
                    <option value="strict">Strict</option>
                    <option value="balanced">Balanced</option>
                    <option value="loose">Loose</option>
                  </select>
                </label>
              )}
              <button className="btn" disabled={intelBusy} onClick={() => loadIntelligence()}>
                {intelBusy ? "Scanning…" : "↻ Rescan"}
              </button>
            </div>
          </div>
          <div className="seg tabs" role="tablist" aria-label="Intelligence views">
            {(
              [
                [
                  "duplicates",
                  "Duplicates",
                  dupes ? dupes.clusters.filter((c) => !dismissed.includes(clusterKey(c))).length : null,
                ],
                ["groups", "Groups", groupsRes ? groupsRes.groups.length : null],
                ["anomalies", "Anomalies", anomalyRes ? anomalyRes.anomalies.length : null],
              ] as [IntelTab, string, number | null][]
            ).map(([t, l, n]) => (
              <button
                type="button"
                role="tab"
                aria-selected={intelTab === t}
                className={`btn ${intelTab === t ? "primary" : ""}`}
                key={t}
                onClick={() => setIntelTab(t)}
              >
                {l}
                {n !== null ? ` (${n})` : ""}
              </button>
            ))}
          </div>
          {intelTab === "duplicates" && (
            <div className="intel-pane">
              <p className="intel-help">
                Relays with the same service and near-identical titles, created close together, with identical numbers.
                Different hosts or values are never suggested as duplicates. Merging hides the duplicates and stops
                their escalation; nothing is deleted and you can unmerge.
              </p>
              {!dupes ? (
                <div className="empty">Scanning…</div>
              ) : (
                (() => {
                  const visibleClusters = dupes.clusters.filter((c) => !dismissed.includes(clusterKey(c)));
                  return (
                    <>
                      {visibleClusters.length ? (
                        visibleClusters.map((c) => (
                          <article className="intel-card" key={clusterKey(c)}>
                            <div className="intel-card-head">
                              <div>
                                <strong>{c.primary.title}</strong>
                                <small>
                                  Keep{" "}
                                  <button type="button" className="linklike" onClick={() => viewRelay(c.primary.id)}>
                                    {c.primary.incident_number}
                                  </button>{" "}
                                  · {c.primary.service || "no service"} · {c.primary.severity} · the earliest of{" "}
                                  {c.duplicates.length + 1}
                                </small>
                              </div>
                              <div className="intel-actions">
                                <button
                                  className="btn primary"
                                  disabled={!canRespond || intelBusy}
                                  title={!canRespond ? "Your role does not have this permission" : undefined}
                                  onClick={() => mergeCluster(c)}
                                >
                                  Merge {c.duplicates.length} into {c.primary.incident_number}
                                </button>
                                <button
                                  className="btn"
                                  onClick={() => dismissCluster(c)}
                                  title="Hide this suggestion on this device"
                                >
                                  Not duplicates
                                </button>
                              </div>
                            </div>
                            <ul className="intel-members">
                              {c.duplicates.map((d) => (
                                <li key={d.relay.id}>
                                  <button type="button" className="linklike" onClick={() => viewRelay(d.relay.id)}>
                                    {d.relay.incident_number}
                                  </button>
                                  <span>{d.relay.title}</span>
                                  <small>
                                    {d.relay.source || "no source"} · {Math.round(d.similarity * 100)}% alike
                                  </small>
                                </li>
                              ))}
                            </ul>
                          </article>
                        ))
                      ) : (
                        <div className="empty">
                          {dupes.scanned
                            ? `No duplicates among ${dupes.scanned} open relays in this period.`
                            : "No open relays in this period."}
                          {dismissed.length > 0 && (
                            <>
                              {" "}
                              <button type="button" className="linklike" onClick={restoreDismissed}>
                                Show {dismissed.length} dismissed
                              </button>
                            </>
                          )}
                        </div>
                      )}
                      {visibleClusters.length > 0 && dismissed.length > 0 && (
                        <button type="button" className="btn" onClick={restoreDismissed}>
                          Show {dismissed.length} dismissed suggestion{dismissed.length > 1 ? "s" : ""}
                        </button>
                      )}
                      <h3 className="intel-sub">Recently merged</h3>
                      {mergedList.length ? (
                        <ul className="intel-members merged">
                          {mergedList.map((m) => (
                            <li key={m.id}>
                              <button type="button" className="linklike" onClick={() => viewRelay(m.id)}>
                                {m.incident_number}
                              </button>
                              <span>
                                {m.title}
                                <small>
                                  {" "}
                                  merged into{" "}
                                  <button type="button" className="linklike" onClick={() => viewRelay(m.merged_into)}>
                                    {m.primary_number}
                                  </button>
                                </small>
                              </span>
                              <button
                                type="button"
                                className="btn"
                                disabled={!canRespond || intelBusy}
                                title={
                                  !canRespond
                                    ? "Your role does not have this permission"
                                    : "Make this relay visible again and restart its escalation"
                                }
                                onClick={() => unmergeRelay(m)}
                              >
                                Unmerge
                              </button>
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <div className="empty">Nothing merged in the last 7 days.</div>
                      )}
                    </>
                  );
                })()
              )}
            </div>
          )}
          {intelTab === "groups" && (
            <div className="intel-pane">
              <div className="intel-toolbar">
                <div className="seg" role="group" aria-label="Grouping method">
                  <button
                    type="button"
                    className={`btn ${groupMode === "nlp" ? "primary" : ""}`}
                    aria-pressed={groupMode === "nlp"}
                    onClick={() => setGroupMode("nlp")}
                  >
                    Text similarity
                  </button>
                  <button
                    type="button"
                    className={`btn ${groupMode === "rules" ? "primary" : ""}`}
                    aria-pressed={groupMode === "rules"}
                    onClick={() => setGroupMode("rules")}
                  >
                    Rules
                  </button>
                </div>
                <button type="button" className="btn" onClick={openRules}>
                  {can("intelligence.rules") ? "Manage rules" : "View rules"}
                </button>
              </div>
              <p className="intel-help">
                {groupMode === "nlp"
                  ? "Open relays whose wording is similar are grouped, and each group is named by its most characteristic words. Numbers and host names are ignored, so the same problem on several hosts lands together."
                  : "Your rules put relays into named groups. The first enabled rule that matches a relay decides its group."}
              </p>
              {!groupsRes ? (
                <div className="empty">Scanning…</div>
              ) : (
                <>
                  <div className="intel-summary">
                    {groupsRes.scanned} open relays scanned · {groupsRes.groups.length} group
                    {groupsRes.groups.length === 1 ? "" : "s"} · {groupsRes.ungrouped} not in any group
                  </div>
                  {groupsRes.groups.length ? (
                    groupsRes.groups.map((g, gi) => (
                      <details className="intel-card group-card" key={`${g.kind}-${gi}-${g.label}`}>
                        <summary>
                          <strong>{g.label}</strong>
                          <small>
                            {g.size} relays · {severityMix(g.relays)}
                            {g.kind === "rules" && g.rule_name ? ` · rule: ${g.rule_name}` : ""}
                          </small>
                        </summary>
                        <ul className="intel-members">
                          {g.relays.map((r) => (
                            <li key={r.id}>
                              <button type="button" className="linklike" onClick={() => viewRelay(r.id)}>
                                {r.incident_number}
                              </button>
                              <span>{r.title}</span>
                              <small>
                                {r.severity} · {r.status} · {r.assignee || "unassigned"}
                              </small>
                            </li>
                          ))}
                        </ul>
                      </details>
                    ))
                  ) : (
                    <div className="empty">
                      {groupMode === "rules"
                        ? "No relay matches an enabled rule yet."
                        : "No related relays found. Try a looser sensitivity or a longer period."}
                      {groupMode === "rules" && (
                        <>
                          {" "}
                          <button type="button" className="linklike" onClick={openRules}>
                            {can("intelligence.rules") ? "Add a rule" : "View rules"}
                          </button>
                        </>
                      )}
                    </div>
                  )}
                </>
              )}
            </div>
          )}
          {intelTab === "anomalies" && (
            <div className="intel-pane">
              <p className="intel-help">
                Looks for sudden spikes in relay volume by source or service (compared with the previous 7 days), relays
                left unacknowledged far longer than usual, and relays unlike anything seen in the last 30 days.
              </p>
              {!anomalyRes ? (
                <div className="empty">Scanning…</div>
              ) : (
                <>
                  {anomalyRes.notes.map((n, i) => (
                    <div className="notice" key={i}>
                      {n}
                    </div>
                  ))}
                  {anomalyRes.anomalies.length ? (
                    anomalyRes.anomalies.map((a, i) => (
                      <article className={`intel-card anomaly ${a.severity}`} key={`${a.kind}-${i}-${a.subject}`}>
                        <div className="intel-card-head">
                          <div>
                            <strong>{a.title}</strong>
                            <small>
                              {a.kind === "volume"
                                ? "Volume spike"
                                : a.kind === "slow_ack"
                                  ? "Slow acknowledgement"
                                  : "Unfamiliar relay"}{" "}
                              · {a.severity === "high" ? "needs attention" : "worth a look"}
                            </small>
                            <p>{a.detail}</p>
                            {a.kind !== "volume" && <small className="intel-subject">{a.subject}</small>}
                          </div>
                          <div className="intel-actions">
                            {a.kind === "volume" ? (
                              <button className="btn primary" onClick={() => goDeskSearch(a.subject)}>
                                Show relays from {a.subject}
                              </button>
                            ) : (
                              a.relay && (
                                <button className="btn primary" onClick={() => viewRelay(a.relay!.id)}>
                                  View {a.relay.incident_number}
                                </button>
                              )
                            )}
                          </div>
                        </div>
                      </article>
                    ))
                  ) : (
                    <div className="empty">No anomalies found. Activity looks normal for this period.</div>
                  )}
                </>
              )}
            </div>
          )}
        </section>
      }
    </>
  );
}

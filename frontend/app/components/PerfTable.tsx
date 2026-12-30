import { fmtDuration } from "../lib/format";
import type { PerfKey, PerfRow } from "../types";
import type { AppModel } from "../hooks/useRelayOps";

/** Returns the render helper "perfTable" bound to the application model. */
export function makePerfTable(m: AppModel) {
  const { perfSort, performance, sortBy, sortedPerf } = m;
  const perfTable = (list: PerfRow[], label: string) =>
    list.length ? (
      <div className="chart-scroll">
        <table className="perf-table">
          <thead>
            <tr>
              {(
                [
                  ["name", label],
                  ["handled", "Handled"],
                  ["resolved", "Resolved"],
                  ["mtat_seconds", "MTAT"],
                  ["mttr_seconds", "MTTR"],
                ] as [PerfKey, string][]
              ).map(([k, t]) => (
                <th key={k}>
                  <button type="button" className="th-sort" title={`Sort by ${t}`} onClick={() => sortBy(k)}>
                    {t}
                    {perfSort.key === k ? (perfSort.dir === 1 ? " ▲" : " ▼") : ""}
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {sortedPerf(list).map((r) => (
              <tr key={r.name}>
                <td>{r.name}</td>
                <td>{r.handled}</td>
                <td>{r.resolved}</td>
                <td>{fmtDuration(r.mtat_seconds)}</td>
                <td>{fmtDuration(r.mttr_seconds)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    ) : (
      <div className="empty">{performance ? "No assigned relays in this period." : "Loading…"}</div>
    );
  return perfTable;
}

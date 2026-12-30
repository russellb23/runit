import type { DupCluster, IntelRelay } from "../types";

export const clusterKey = (c: DupCluster) =>
  `${c.primary.id}:${c.duplicates
    .map((d) => d.relay.id)
    .sort()
    .join(",")}`;

export const severityMix = (rs: IntelRelay[]) =>
  ["critical", "error", "warning", "info"]
    .map((sv) => [sv, rs.filter((r) => r.severity === sv).length] as const)
    .filter(([, n]) => n > 0)
    .map(([sv, n]) => `${n} ${sv}`)
    .join(" · ");

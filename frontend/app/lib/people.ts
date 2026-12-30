import { CHANNELS } from "./labels";
import type { NotifyUser } from "../types";

export const isDeliverable = (key: string) => !!CHANNELS.find((c) => c.key === key)?.deliverable;

export const userTeams = (u: NotifyUser) =>
  Array.from(new Set([u.team, ...(u.groups || [])].map((x) => (x || "").trim()).filter(Boolean)));

export const hasDeliverableChannel = (u: NotifyUser) =>
  Object.entries(u.channels || {}).some(([k, c]) => c.active && isDeliverable(k));

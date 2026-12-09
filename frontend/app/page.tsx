"use client";

import {
  FormEvent,
  Fragment,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { MAPS_TO_TARGETS, previewMapping } from "./connectorMapping";

type Incident = {
  escalation_policy_id?: string | null;
  id: string;
  incident_number: string;
  title: string;
  description: string;
  severity: string;
  status: string;
  source: string;
  service: string;
  dedup_key: string;
  assignee?: string | null;
  created_at: string;
  updated_at: string;
};
type Policy = {
  id: string;
  name: string;
  description: string;
  timezone: string;
  repeat_count: number;
  repeat_every_minutes: number;
  steps: { delay_minutes: number; target_type: string; target: string }[];
};
type NotifyUser = {
  handle: string;
  team: string;
  groups: string[];
  channels: Record<string, { destination: string; active: boolean }>;
};
type EventRow = {
  id: number;
  kind: string;
  actor: string;
  note: string;
  created_at: string;
};
type ApiKey = {
  id: string;
  name: string;
  role: string;
  active: boolean;
  last_used_at?: string | null;
  expires_at?: string | null;
};
type Delivery = {
  id: string;
  channel: string;
  status: string;
  attempts: number;
  next_attempt_at: string;
  last_error: string;
};
type TenantRecord = {
  id: string;
  name: string;
  slug: string;
  created_at: string;
};
type TenantMenu = { tenant: TenantRecord; x: number; y: number };
type IncidentMenu = { incident: Incident; x: number; y: number };
type ConfigFieldDef = {
  key: string;
  label: string;
  kind: "text" | "select";
  required: boolean;
  default?: string;
  options?: string[];
  help?: string;
  placeholder?: string;
};
type ConnectorDefinition = {
  key: string;
  name: string;
  category: string;
  direction: string;
  supported: boolean;
  summary: string;
  format: string;
  fields: string[];
  config_fields: ConfigFieldDef[];
  payload_fields: PayloadField[];
  severity_map: { from: string; to: string }[];
  sender_template?: string | null;
  sample_payload: unknown;
};
type PayloadField = {
  path: string;
  type: "string" | "number" | "boolean" | "object" | "array";
  required: boolean;
  description: string;
  maps_to?: string;
  mandatory?: boolean;
};
type TenantIntegration = {
  id: string;
  connector_key: string;
  name: string;
  enabled: boolean;
  configuration: Record<string, unknown>;
  credential_reference?: string | null;
  validation_status: string;
  last_validated_at?: string | null;
};
type AnalyticsCounts = {
  total: number;
  by_integration: [string, number][];
  by_user: [string, number][];
};
type ChartPoint = { at: number; total: number };
type PerfKey =
  | "name"
  | "handled"
  | "resolved"
  | "mtat_seconds"
  | "mttr_seconds";
type PerfRow = {
  name: string;
  handled: number;
  acknowledged: number;
  resolved: number;
  mtat_seconds: number | null;
  mttr_seconds: number | null;
};
type Performance = {
  days: number | null;
  overall: PerfRow;
  by_user: PerfRow[];
  by_team: PerfRow[];
};
type IntelTab = "duplicates" | "groups" | "anomalies";
type IntelRelay = {
  id: string;
  incident_number: string;
  title: string;
  service: string;
  severity: string;
  status: string;
  source: string;
  assignee?: string | null;
  created_at: string;
};
type DupCluster = {
  primary: IntelRelay;
  duplicates: { relay: IntelRelay; similarity: number }[];
};
type DupResult = {
  hours: number;
  sensitivity: string;
  threshold: number;
  window_minutes: number;
  scanned: number;
  clusters: DupCluster[];
};
type MergedRow = {
  id: string;
  incident_number: string;
  title: string;
  severity: string;
  merged_into: string;
  primary_number: string;
  primary_title: string;
  updated_at: string;
};
type RelayGroup = {
  label: string;
  kind: "nlp" | "rules";
  rule_id?: string;
  rule_name?: string;
  top_terms?: string[];
  size: number;
  relays: IntelRelay[];
};
type GroupsResult = {
  mode: string;
  hours: number;
  sensitivity: string;
  status: string;
  scanned: number;
  ungrouped: number;
  groups: RelayGroup[];
};
type Anomaly = {
  kind: "volume" | "slow_ack" | "unfamiliar";
  dimension?: string;
  severity: "high" | "medium";
  title: string;
  detail: string;
  subject: string;
  score: number;
  relay?: {
    id: string;
    incident_number: string;
    title: string;
    assignee?: string | null;
  };
};
type AnomalyResult = { hours: number; anomalies: Anomaly[]; notes: string[] };
type RuleCondition = { field: string; op: string; value: string };
type GroupRule = {
  id: string;
  name: string;
  enabled: boolean;
  position: number;
  conditions: RuleCondition[];
  group_label: string;
};
type RuleDraft = {
  id?: string;
  name: string;
  enabled: boolean;
  conditions: RuleCondition[];
  group_label: string;
};
type AuthAccount = {
  id: string;
  email: string;
  display_name: string;
  role: string;
  active: boolean;
  is_product_owner?: boolean;
  created_at: string;
};
type BrowserSession = {
  id: string;
  created_at: string;
  last_seen_at: string;
  expires_at: string;
  user_agent: string;
  current: boolean;
};
type OnCallSchedule = {
  id: string;
  name: string;
  timezone: string;
  rotation_interval_minutes: number;
  rotation_starts_at: string;
  members: string[];
  team?: string;
  created_at: string;
  updated_at: string;
};
type ShiftSlot = {
  index: number;
  starts_at: string;
  ends_at: string;
  handle: string | null;
  unavailable: string[];
  warnings: string[];
};
type PlanMember = {
  handle: string;
  shifts: number;
  planned_hours: number;
  initial_hours: number;
  final_hours: number;
};
type PlanResult = {
  schedule_id: string;
  schedule_name: string;
  method: string;
  starts_at: string;
  ends_at: string;
  shift_hours: number;
  min_rest_hours: number;
  replaces: number;
  slots: ShiftSlot[];
  members: PlanMember[];
  warnings: string[];
};
type ShiftRow = {
  id: string;
  handle: string;
  starts_at: string;
  ends_at: string;
  source: "plan" | "manual";
  created_by: string;
};
type AwayRow = {
  id: string;
  handle: string;
  starts_at: string;
  ends_at: string;
  reason: string;
  created_by: string;
};
type OnCallNow = {
  handle: string | null;
  source: "shift" | "rotation" | null;
  ends_at: string | null;
};
type RoutingRule = {
  id: string;
  name: string;
  mode: "off" | "dry_run" | "active";
  position: number;
  conditions: RuleCondition[];
  route_id: string | null;
  route_name: string | null;
  hourly_limit: number;
  tripped_at: string | null;
  activated_at: string | null;
  created_by: string;
  stats: {
    applied_24h: number;
    would_apply_24h: number;
    failed_24h: number;
    applied_1h: number;
  };
};
type RoutingDecision = {
  id: string;
  incident_id: string;
  incident_number: string;
  incident_title: string;
  rule_id: string | null;
  rule_name: string;
  kind: "rule" | "manual" | "revert" | "storm";
  outcome: "applied" | "would_apply" | "skipped" | "failed" | "reverted";
  from_route: string | null;
  to_route: string | null;
  from_route_id: string | null;
  to_route_id: string | null;
  reason: string;
  actor: string;
  created_at: string;
};
type SystemNotice = {
  id: string;
  kind: string;
  subject: string;
  body: string;
  status: "pending" | "sent" | "failed";
  last_error: string;
  created_at: string;
  sent_at: string | null;
};
type ReplayResult = {
  days: number;
  relays_in_window: number;
  unrouted_scanned: number;
  matched: number;
  peak_per_hour: number;
  suggested_hourly_limit: number;
  by_severity: Record<string, number>;
  top_assignees: { handle: string; relays: number }[];
  samples: {
    id: string;
    incident_number: string;
    title: string;
    severity: string;
    service: string;
    assignee: string | null;
    created_at: string;
  }[];
  note: string;
};
type RuleEditor = {
  id?: string;
  name: string;
  mode: "off" | "dry_run" | "active";
  conditions: RuleCondition[];
  route_id: string;
  hourly_limit: number;
};
type RelayRouting = {
  route_id: string | null;
  route_name: string | null;
  status: string;
  can_revert: boolean;
  decisions: RoutingDecision[];
};
type StormRule = {
  id: string;
  name: string;
  mode: "off" | "dry_run" | "active";
  conditions: RuleCondition[];
  group_by: "none" | "service" | "source";
  window_minutes: number;
  threshold: number;
  cooldown_minutes: number;
  route_id: string | null;
  route_name: string | null;
  max_storms_per_hour: number;
  severity: string;
  tripped_at: string | null;
  stats: { storms_24h: number; would_open_24h: number; relays_24h: number };
};
type StormRow = {
  id: string;
  rule_name: string;
  group_key: string;
  mode: "active" | "dry_run";
  status: "open" | "closed";
  member_count: number;
  opened_at: string;
  last_member_at: string;
  incident_id: string | null;
  parent_number: string | null;
  parent_title: string | null;
};
type StormEditor = {
  id?: string;
  name: string;
  mode: "off" | "dry_run" | "active";
  conditions: RuleCondition[];
  group_by: "none" | "service" | "source";
  window_minutes: number;
  threshold: number;
  cooldown_minutes: number;
  route_id: string;
  max_storms_per_hour: number;
  severity: string;
};
type StormReplay = {
  days: number;
  relays_scanned: number;
  matched: number;
  storms: number;
  list: {
    group: string;
    opened_at: string;
    relays_at_open: number;
    absorbed_after: number;
    total_relays: number;
    last_relay_at: string;
  }[];
  note: string;
};
type StormInfo = {
  role: "parent" | "member" | null;
  storm: StormRow | null;
  members: {
    id: string;
    incident_number: string;
    title: string;
    severity: string;
    status: string;
    created_at: string;
  }[];
};
type PermCapability = {
  id: string;
  group: string;
  label: string;
  description: string;
  sensitive: boolean;
  editable_roles: string[];
  requires: string[];
  api: string[];
  ui: string[];
  defaults: Record<string, boolean>;
  effective: Record<string, boolean>;
};
type PermMatrix = {
  roles: string[];
  capabilities: PermCapability[];
  overrides: {
    role: string;
    capability: string;
    allowed: boolean;
    updated_by: string;
    updated_at: string;
  }[];
};
type MyResponder = {
  handle: string | null;
  label: string;
  led_teams: string[];
};
type Responder = { handle: string; team: string; groups: string[] };
type TeamLead = { team: string; handle: string };
type AssignRequest = {
  id: string;
  incident_id: string;
  incident_number: string;
  title: string;
  requested_by: string;
  assignee: string;
  note: string;
  created_at: string;
};
type SpikeRow = {
  id: string;
  incident_id: string;
  incident_number: string;
  title: string;
  raised_by: string;
  team_lead: string;
  reason: string;
  created_at: string;
};
const pretty = (d: string) =>
  new Date(d).toLocaleString([], {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
const localDateTime = (value: string) => {
  const date = new Date(value);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 16);
};
const roles = ["owner", "admin", "responder", "integration", "viewer"];

type ChannelDef = {
  key: string;
  label: string;
  type: string;
  placeholder: string;
  deliverable: boolean;
  hint: string;
};
const CHANNELS: ChannelDef[] = [
  {
    key: "email",
    label: "E-mail",
    type: "email",
    placeholder: "oncall@example.com",
    deliverable: true,
    hint: "Sent through SMTP",
  },
  {
    key: "mobile",
    label: "Mobile",
    type: "tel",
    placeholder: "+14155550123",
    deliverable: false,
    hint: "Stored contact only",
  },
  {
    key: "phone",
    label: "Phone",
    type: "tel",
    placeholder: "+14155550124",
    deliverable: false,
    hint: "Stored contact only",
  },
  {
    key: "whatsapp",
    label: "WhatsApp",
    type: "tel",
    placeholder: "+14155550125",
    deliverable: false,
    hint: "Stored contact only",
  },
  {
    key: "slack",
    label: "Slack",
    type: "url",
    placeholder: "https://hooks.slack.com/services/T000/B000/XXXX",
    deliverable: true,
    hint: "Slack incoming webhook URL",
  },
  {
    key: "discord",
    label: "Discord",
    type: "url",
    placeholder: "https://discord.com/api/webhooks/ID/TOKEN",
    deliverable: true,
    hint: "Discord webhook URL",
  },
  {
    key: "webhook",
    label: "Signed webhook",
    type: "url",
    placeholder: "https://hooks.example.com/alert",
    deliverable: true,
    hint: "HMAC-signed HTTPS POST",
  },
];
const fmtDuration = (seconds: number | null | undefined) => {
  if (seconds === null || seconds === undefined || !isFinite(seconds))
    return "—";
  const t = Math.max(0, Math.round(seconds));
  if (t < 60) return `${t}s`;
  const m = Math.floor(t / 60);
  if (m < 60) return `${m}m ${String(t % 60).padStart(2, "0")}s`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ${String(m % 60).padStart(2, "0")}m`;
  return `${Math.floor(h / 24)}d ${h % 24}h`;
};
const toLocalInput = (d: Date) => {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
};
const fmtWhen = (iso: string) =>
  new Date(iso).toLocaleString([], {
    weekday: "short",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
const hoursBetween = (a: string, b: string) =>
  (new Date(b).getTime() - new Date(a).getTime()) / 3600000;
const clusterKey = (c: DupCluster) =>
  `${c.primary.id}:${c.duplicates
    .map((d) => d.relay.id)
    .sort()
    .join(",")}`;
const severityMix = (rs: IntelRelay[]) =>
  ["critical", "error", "warning", "info"]
    .map((sv) => [sv, rs.filter((r) => r.severity === sv).length] as const)
    .filter(([, n]) => n > 0)
    .map(([sv, n]) => `${n} ${sv}`)
    .join(" · ");
const RULE_FIELDS = [
  "source",
  "service",
  "severity",
  "title",
  "description",
  "status",
  "assignee",
  "labels.",
];
const RULE_OPS: Record<string, string> = {
  equals: "is",
  not_equals: "is not",
  contains: "contains",
  starts_with: "starts with",
};
const describeConditions = (c: RuleCondition[]) =>
  c
    .map((x) => `${x.field} ${RULE_OPS[x.op] || x.op} "${x.value}"`)
    .join(" and ");
const MODE_LABEL: Record<string, string> = {
  off: "Off",
  dry_run: "Dry run",
  active: "Active",
};
const OUTCOME_LABEL: Record<string, string> = {
  applied: "Applied",
  would_apply: "Would apply (dry run)",
  skipped: "Skipped",
  failed: "Failed",
  reverted: "Reverted",
};
const describeRule = (r: GroupRule) =>
  r.conditions
    .map((c) => `${c.field} ${RULE_OPS[c.op] || c.op} "${c.value}"`)
    .join(" and ");
const LEGACY_OUTBOUND = [
  "smtp_email",
  "signed_webhook",
  "slack",
  "microsoft_teams",
  "jira",
  "servicenow",
];
const defaultPayloadFields = (c: ConnectorDefinition): PayloadField[] =>
  c.payload_fields.map((f) => ({ ...f }));
const withMandatory = (
  c: ConnectorDefinition,
  saved: PayloadField[],
): PayloadField[] => {
  const locked = new Set(
    c.payload_fields.filter((f) => f.mandatory).map((f) => f.maps_to),
  );
  const merged = saved.map((f) =>
    f.maps_to && locked.has(f.maps_to)
      ? { ...f, required: true, mandatory: true }
      : f,
  );
  const have = new Set(merged.filter((f) => f.mandatory).map((f) => f.maps_to));
  return [
    ...c.payload_fields
      .filter((f) => f.mandatory && !have.has(f.maps_to))
      .map((f) => ({ ...f })),
    ...merged,
  ];
};
const connectorIcon = (category: string) =>
  category === "Cloud"
    ? "☁"
    : category === "Uptime"
      ? "◉"
      : category === "CI/CD"
        ? "⚙"
        : "⌁";
const channelLabel = (key: string) =>
  CHANNELS.find((c) => c.key === key)?.label || key;
const isDeliverable = (key: string) =>
  !!CHANNELS.find((c) => c.key === key)?.deliverable;
const userTeams = (u: NotifyUser) =>
  Array.from(
    new Set(
      [u.team, ...(u.groups || [])]
        .map((x) => (x || "").trim())
        .filter(Boolean),
    ),
  );
const hasDeliverableChannel = (u: NotifyUser) =>
  Object.entries(u.channels || {}).some(
    ([k, c]) => c.active && isDeliverable(k),
  );
const moveItem = (list: string[], from: number, to: number) => {
  const next = [...list];
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item);
  return next;
};

export default function Home() {
  const [key, setKey] = useState("");
  const [role, setRole] = useState("");
  const [tenant, setTenant] = useState("");
  const [productOwner, setProductOwner] = useState(false);
  const [authReady, setAuthReady] = useState(false);
  const [loginRequired, setLoginRequired] = useState(true);
  const [loginMode, setLoginMode] = useState<"login" | "setup" | "recover">(
    "login",
  );
  const [loginTenant, setLoginTenant] = useState("default");
  const [loginEmail, setLoginEmail] = useState("owner@relayops.local");
  const [loginName, setLoginName] = useState("");
  const [loginPassword, setLoginPassword] = useState("");
  const [bootstrapKey, setBootstrapKey] = useState("");
  const [authError, setAuthError] = useState("");
  const [authBusy, setAuthBusy] = useState(false);
  const [currentUser, setCurrentUser] = useState<AuthAccount | null>(null);
  const [browserSessions, setBrowserSessions] = useState<BrowserSession[]>([]);
  const [loginAccounts, setLoginAccounts] = useState<AuthAccount[]>([]);
  const [accountRole, setAccountRole] = useState("responder");
  const [refreshing, setRefreshing] = useState(false);
  const [lastUpdated, setLastUpdated] = useState("");
  const refreshLock = useRef(false);
  const [rows, setRows] = useState<Incident[]>([]);
  const [totalIncidents, setTotalIncidents] = useState(0);
  const [matchingIncidents, setMatchingIncidents] = useState(0);
  const [selected, setSelected] = useState<Incident | null>(null);
  const [events, setEvents] = useState<EventRow[]>([]);
  const [policies, setPolicies] = useState<Policy[]>([]);
  const [navPosition, setNavPosition] = useState<
    "left" | "right" | "top" | "bottom"
  >("left");
  const [navActive, setNavActive] = useState("incidents");
  const [navCollapsed, setNavCollapsed] = useState(false);
  const [pageSize, setPageSize] = useState(20);
  const [pageIndex, setPageIndex] = useState(0);
  const [analytics, setAnalytics] = useState<AnalyticsCounts | null>(null);
  const [chartPoints, setChartPoints] = useState<ChartPoint[]>([]);
  const [performance, setPerformance] = useState<Performance | null>(null);
  const [perfDays, setPerfDays] = useState(30);
  const [perfSort, setPerfSort] = useState<{ key: PerfKey; dir: 1 | -1 }>({
    key: "resolved",
    dir: -1,
  });
  const [leaderScope, setLeaderScope] = useState<"people" | "teams">("people");
  const [leaderMetric, setLeaderMetric] = useState<
    "resolved" | "mttr" | "mtat"
  >("resolved");
  const [leaderAll, setLeaderAll] = useState(false);
  const [livePaused, setLivePaused] = useState(false);
  const [connectorSearch, setConnectorSearch] = useState("");
  const [connectorCategory, setConnectorCategory] = useState("All");
  const [configValues, setConfigValues] = useState<Record<string, string>>({});
  const [formatOpen, setFormatOpen] = useState(false);
  const [previewText, setPreviewText] = useState("");
  const [intelTab, setIntelTab] = useState<IntelTab>("duplicates");
  const [intelHours, setIntelHours] = useState(24);
  const [intelSens, setIntelSens] = useState<"strict" | "balanced" | "loose">(
    "balanced",
  );
  const [groupMode, setGroupMode] = useState<"nlp" | "rules">("nlp");
  const [dupes, setDupes] = useState<DupResult | null>(null);
  const [mergedList, setMergedList] = useState<MergedRow[]>([]);
  const [groupsRes, setGroupsRes] = useState<GroupsResult | null>(null);
  const [anomalyRes, setAnomalyRes] = useState<AnomalyResult | null>(null);
  const [groupRules, setGroupRules] = useState<GroupRule[]>([]);
  const [rulesModal, setRulesModal] = useState(false);
  const [ruleDraft, setRuleDraft] = useState<RuleDraft | null>(null);
  const [dismissed, setDismissed] = useState<string[]>([]);
  const [intelBusy, setIntelBusy] = useState(false);
  const [routingRules, setRoutingRules] = useState<RoutingRule[]>([]);
  const [routingDecisions, setRoutingDecisions] = useState<RoutingDecision[]>(
    [],
  );
  const [notices, setNotices] = useState<SystemNotice[]>([]);
  const [ruleEditor, setRuleEditor] = useState<RuleEditor | null>(null);
  const [replay, setReplay] = useState<ReplayResult | null>(null);
  const [replayDays, setReplayDays] = useState(7);
  const [decisionFilter, setDecisionFilter] = useState({
    rule: "",
    outcome: "",
  });
  const [routingBusy, setRoutingBusy] = useState(false);
  const [whyRelay, setWhyRelay] = useState<Incident | null>(null);
  const [relayRouting, setRelayRouting] = useState<RelayRouting | null>(null);
  const [rerouteChoice, setRerouteChoice] = useState("");
  const [rerouteReason, setRerouteReason] = useState("");
  const [stormRules, setStormRules] = useState<StormRule[]>([]);
  const [storms, setStorms] = useState<StormRow[]>([]);
  const [stormEditor, setStormEditor] = useState<StormEditor | null>(null);
  const [stormReplay, setStormReplay] = useState<StormReplay | null>(null);
  const [stormReplayDays, setStormReplayDays] = useState(7);
  const [stormInfo, setStormInfo] = useState<StormInfo | null>(null);
  const [perms, setPerms] = useState<{
    role: string;
    capabilities: string[];
  } | null>(null);
  const [permsFailed, setPermsFailed] = useState(false);
  const [permMatrix, setPermMatrix] = useState<PermMatrix | null>(null);
  const [permDraft, setPermDraft] = useState<Record<string, boolean>>({});
  const [permBusy, setPermBusy] = useState(false);
  const [permViewAs, setPermViewAs] = useState("responder");
  const [planSchedule, setPlanSchedule] = useState<OnCallSchedule | null>(null);
  const [planForm, setPlanForm] = useState<{
    starts: string;
    weeks: number;
    shiftHours: number;
    method: "balanced" | "rotation";
    minRest: number;
    members: string[];
  }>({
    starts: "",
    weeks: 4,
    shiftHours: 24,
    method: "balanced",
    minRest: 24,
    members: [],
  });
  const [planResult, setPlanResult] = useState<PlanResult | null>(null);
  const [planSlots, setPlanSlots] = useState<ShiftSlot[]>([]);
  const [planBusy, setPlanBusy] = useState(false);
  const [shiftsSchedule, setShiftsSchedule] = useState<OnCallSchedule | null>(
    null,
  );
  const [shiftRows, setShiftRows] = useState<ShiftRow[]>([]);
  const [awayModal, setAwayModal] = useState(false);
  const [awayRows, setAwayRows] = useState<AwayRow[]>([]);
  const [awayForm, setAwayForm] = useState({
    handle: "",
    from: "",
    to: "",
    reason: "",
  });
  const [onCallNow, setOnCallNow] = useState<Record<string, OnCallNow>>({});
  const [unassignedOnly, setUnassignedOnly] = useState(false);
  const [payloadFields, setPayloadFields] = useState<PayloadField[]>([]);
  const [connectorPicker, setConnectorPicker] = useState(false);
  const [connectors, setConnectors] = useState<ConnectorDefinition[]>([]);
  const [integrations, setIntegrations] = useState<TenantIntegration[]>([]);
  const [integrationModal, setIntegrationModal] = useState(false);
  const [editingConnector, setEditingConnector] =
    useState<ConnectorDefinition | null>(null);
  const [editingIntegration, setEditingIntegration] =
    useState<TenantIntegration | null>(null);
  const [page, setPage] = useState<
    | "incidents"
    | "users"
    | "policies"
    | "schedules"
    | "deliveries"
    | "integrations"
    | "tenants"
    | "analysis"
    | "intelligence"
    | "permissions"
    | "routingrules"
    | "account"
  >("incidents");
  const [users, setUsers] = useState<NotifyUser[]>([]);
  const [deliveries, setDeliveries] = useState<Delivery[]>([]);
  const [schedules, setSchedules] = useState<OnCallSchedule[]>([]);
  const [scheduleName, setScheduleName] = useState("");
  const [scheduleTimezone, setScheduleTimezone] = useState("UTC");
  const [scheduleInterval, setScheduleInterval] = useState(480);
  const [scheduleStartsAt, setScheduleStartsAt] = useState(
    localDateTime(new Date().toISOString()),
  );
  const [scheduleMembers, setScheduleMembers] = useState<string[]>([]);
  const [editingScheduleId, setEditingScheduleId] = useState<string | null>(
    null,
  );
  const [tenants, setTenants] = useState<TenantRecord[]>([]);
  const [tenantSecret, setTenantSecret] = useState("");
  const [tenantMenu, setTenantMenu] = useState<TenantMenu | null>(null);
  const [managedTenant, setManagedTenant] = useState<TenantRecord | null>(null);
  const [managedTenantKeys, setManagedTenantKeys] = useState<ApiKey[]>([]);
  const [managedTenantSecret, setManagedTenantSecret] = useState("");
  const [managedExpiryDrafts, setManagedExpiryDrafts] = useState<
    Record<string, string>
  >({});
  const [incidentMenu, setIncidentMenu] = useState<IncidentMenu | null>(null);
  const [userModal, setUserModal] = useState(false);
  const [editingUser, setEditingUser] = useState<NotifyUser | null>(null);
  const [navGroupsClosed, setNavGroupsClosed] = useState<string[]>([]);
  const [scheduleTeam, setScheduleTeam] = useState("");
  const [myResp, setMyResp] = useState<MyResponder | null>(null);
  const [responders, setResponders] = useState<Responder[]>([]);
  const [leads, setLeads] = useState<TeamLead[]>([]);
  const [assignRequests, setAssignRequests] = useState<AssignRequest[]>([]);
  const [spikes, setSpikes] = useState<SpikeRow[]>([]);
  const [assignTarget, setAssignTarget] = useState<Incident | null>(null);
  const [assignChoice, setAssignChoice] = useState("");
  const [resolveTarget, setResolveTarget] = useState<Incident | null>(null);
  const [spikeTarget, setSpikeTarget] = useState<Incident | null>(null);
  const [spikeAnswer, setSpikeAnswer] = useState<SpikeRow | null>(null);
  const [selectedGroups, setSelectedGroups] = useState<string[]>([]);
  const [groupDraftName, setGroupDraftName] = useState("");
  const [policyModal, setPolicyModal] = useState(false);
  const [draftSteps, setDraftSteps] = useState([
    { delay_minutes: 0, target_type: "team", target: "" },
  ]);
  const [keys, setKeys] = useState<ApiKey[]>([]);
  const [newKeyExpiry, setNewKeyExpiry] = useState("");
  const [keyExpiryDrafts, setKeyExpiryDrafts] = useState<
    Record<string, string>
  >({});
  const [query, setQuery] = useState("");
  const [queryInput, setQueryInput] = useState("");
  const [status, setStatus] = useState("open");
  const [severity, setSeverity] = useState("all");
  const [modal, setModal] = useState<"incident" | "test" | null>(null);
  const [settings, setSettings] = useState(false);
  const [access, setAccess] = useState(false);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState("");
  const [secret, setSecret] = useState("");
  const [newKeyName, setNewKeyName] = useState("");
  const [newKeyRole, setNewKeyRole] = useState("integration");
  const request = useCallback(
    async (path: string, opts: RequestInit = {}, credential = key) => {
      const headers = new Headers(opts.headers);
      if (credential) headers.set("Authorization", `Bearer ${credential}`);
      else headers.delete("Authorization");
      headers.set("Content-Type", "application/json");
      const res = await fetch(`/backend${path}`, {
        ...opts,
        headers,
        credentials: "same-origin",
      });
      if (!res.ok) {
        if (res.status === 401) {
          setCurrentUser(null);
          setLoginRequired(true);
        }
        let message = `Request failed (${res.status})`;
        try {
          message = (await res.json()).error || message;
        } catch {}
        throw new Error(message);
      }
      return res.status === 204 ? null : res.json();
    },
    [key],
  );
  const ping = (s: string) => {
    setToast(s);
    window.setTimeout(() => setToast(""), 3000);
  };
  const refresh = useCallback(async () => {
    if (refreshLock.current) return;
    refreshLock.current = true;
    setRefreshing(true);
    try {
      if (!key) {
        const me = await request("/v1/auth/me", { cache: "no-store" });
        setCurrentUser(me.user);
        setRole(me.user.role);
        setTenant(`${me.tenant.name} · ${me.tenant.slug}`);
        setLoginRequired(false);
      }
      let granted: string[] | null = null;
      try {
        const pm = await request("/v1/permissions/me", { cache: "no-store" });
        setPerms(pm);
        granted = pm.capabilities;
        setPermsFailed(false);
      } catch {
        setPermsFailed(true);
      }
      if (!granted || granted.includes("relays.view")) {
        const incidentPath = query.trim()
          ? `/v1/incidents?search=${encodeURIComponent(query.trim())}`
          : "/v1/incidents";
        const inc = await request(incidentPath, { cache: "no-store" });
        setRows(inc.incidents || []);
        setTotalIncidents(inc.total_incidents ?? (inc.incidents || []).length);
        setMatchingIncidents(
          inc.matching_incidents ?? (inc.incidents || []).length,
        );
        setLastUpdated(
          new Date().toLocaleTimeString([], {
            hour: "2-digit",
            minute: "2-digit",
            second: "2-digit",
          }),
        );
      } else {
        setRows([]);
        setTotalIncidents(0);
        setMatchingIncidents(0);
      }
      const [who, pol] = await Promise.allSettled([
        request("/v1/tenant", { cache: "no-store" }),
        request("/v1/escalation-policies", { cache: "no-store" }),
      ]);
      if (who.status === "fulfilled") {
        setRole(who.value.role);
        setProductOwner(!!who.value.is_product_owner);
        setTenant(`${who.value.tenant.name} · ${who.value.tenant.slug}`);
      }
      if (pol.status === "fulfilled") setPolicies(pol.value.policies || []);
      const wfRole = who.status === "fulfilled" ? who.value.role : "";
      if (["owner", "admin", "responder"].includes(wfRole)) {
        const [m, r, q, sp] = await Promise.allSettled([
          request("/v1/me/responder", { cache: "no-store" }),
          request("/v1/responders", { cache: "no-store" }),
          request("/v1/assignment-requests", { cache: "no-store" }),
          request("/v1/spikes", { cache: "no-store" }),
        ]);
        if (m.status === "fulfilled") setMyResp(m.value);
        if (r.status === "fulfilled") {
          setResponders(r.value.responders || []);
          setLeads(r.value.leads || []);
        }
        if (q.status === "fulfilled") setAssignRequests(q.value.requests || []);
        if (sp.status === "fulfilled") setSpikes(sp.value.spikes || []);
      }
    } catch (e) {
      if (!key) {
        setLoginRequired(true);
      } else ping(`Could not refresh relays: ${(e as Error).message}`);
    } finally {
      refreshLock.current = false;
      setRefreshing(false);
    }
  }, [key, query, request]);
  useEffect(() => {
    const stored = localStorage.getItem("relayops.key") || "";
    if (stored) {
      setKey(stored);
      setLoginRequired(false);
    } else {
      refresh().finally(() => setAuthReady(true));
    }
    const saved = localStorage.getItem("relayops.navPosition");
    if (
      saved === "left" ||
      saved === "right" ||
      saved === "top" ||
      saved === "bottom"
    )
      setNavPosition(saved);
    setNavCollapsed(localStorage.getItem("relayops.navCollapsed") === "true");
    {
      const ps = Number(localStorage.getItem("relayops.pageSize"));
      if ([10, 20, 50, 100, 500].includes(ps)) setPageSize(ps);
    }
    try {
      const g = JSON.parse(
        localStorage.getItem("relayops.navGroupsClosed") || "[]",
      );
      if (Array.isArray(g))
        setNavGroupsClosed(g.filter((x: unknown) => typeof x === "string"));
    } catch {}
    try {
      const d = JSON.parse(
        localStorage.getItem("relayops.dismissedDupes") || "[]",
      );
      if (Array.isArray(d))
        setDismissed(d.filter((x: unknown) => typeof x === "string"));
    } catch {}
    if (stored) setAuthReady(true);
  }, [refresh]);
  useEffect(() => {
    if (!loginRequired) {
      refresh();
      const t = window.setInterval(refresh, 45000);
      return () => window.clearInterval(t);
    }
  }, [loginRequired, refresh]);
  const can = (id: string) => !!perms && perms.capabilities.includes(id);
  const isAdmin = ["owner", "admin"].includes(role);
  const canCreate = can("relays.create"),
    canRespond = can("relays.respond");
  const toggleNavGroup = (g: string) => {
    setNavGroupsClosed((cur) => {
      const next = cur.includes(g) ? cur.filter((x) => x !== g) : [...cur, g];
      try {
        localStorage.setItem("relayops.navGroupsClosed", JSON.stringify(next));
      } catch {}
      return next;
    });
  };
  const teamsOfResponder = (handle: string) => {
    const r = responders.find((x) => x.handle === handle);
    return r
      ? Array.from(
          new Set(
            [r.team, ...(r.groups || [])]
              .map((t) => (t || "").trim())
              .filter(Boolean),
          ),
        )
      : [];
  };
  const assignsDirectly = (handle: string) =>
    !!myResp?.handle &&
    (myResp.handle === handle ||
      leads.some(
        (l) =>
          l.handle === myResp.handle &&
          teamsOfResponder(handle).includes(l.team),
      ));
  const viewRelay = async (id: string) => {
    try {
      const g = await request(`/v1/incidents/${id}`);
      setPage("incidents");
      setNavActive("incidents");
      await choose(g.incident);
    } catch (err) {
      ping((err as Error).message);
    }
  };
  const scheduleBlockReason = (u: NotifyUser) => {
    if (!hasDeliverableChannel(u))
      return "No active deliverable channel (e-mail, Slack, Discord, or signed webhook)";
    const teams = userTeams(u);
    if (scheduleTeam && teams.length && !teams.includes(scheduleTeam))
      return `Belongs to another team: ${teams.join(", ")}`;
    return "";
  };
  const [summaryFilter, setSummaryFilter] = useState<
    "open" | "critical" | "acknowledged" | "resolvedToday" | "total" | null
  >(null);
  useEffect(() => {
    const timer = window.setTimeout(() => setQuery(queryInput), 160);
    return () => window.clearTimeout(timer);
  }, [queryInput]);
  const groupChoices = useMemo(
    () =>
      Array.from(
        new Set(
          users.flatMap((u) =>
            [u.team, ...(u.groups || [])].map((g) => g.trim()).filter(Boolean),
          ),
        ),
      ).sort((a, b) => a.localeCompare(b)),
    [users],
  );
  const applySummaryFilter = (
    filter: "open" | "critical" | "acknowledged" | "resolvedToday" | "total",
  ) => {
    setUnassignedOnly(false);
    setSummaryFilter(filter);
    setPage("incidents");
    setNavActive("incidents");
    setQuery("");
    setQueryInput("");
    setStatus(
      filter === "total"
        ? "all"
        : filter === "acknowledged"
          ? "acknowledged"
          : filter === "resolvedToday"
            ? "resolved"
            : "open",
    );
    setSeverity(filter === "critical" ? "critical" : "all");
  };
  const visible = useMemo(
    () =>
      rows.filter((x) => {
        const terms = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
        const searchable = [
          x.id,
          x.incident_number,
          x.title,
          x.description,
          x.severity,
          x.status,
          x.source,
          x.service,
          x.dedup_key,
          x.assignee || "",
        ]
          .join(" ")
          .toLowerCase();
        return (
          (status === "all" ||
            (status === "open"
              ? x.status !== "resolved"
              : x.status === status)) &&
          (severity === "all" || x.severity === severity) &&
          (summaryFilter !== "resolvedToday" ||
            (x.status === "resolved" &&
              new Date(x.updated_at).toDateString() ===
                new Date().toDateString())) &&
          terms.every((term) => searchable.includes(term)) &&
          (!unassignedOnly || !x.assignee)
        );
      }),
    [rows, status, severity, query, summaryFilter, unassignedOnly],
  );
  const pageCount = Math.max(1, Math.ceil(visible.length / pageSize)),
    safePage = Math.min(pageIndex, pageCount - 1),
    pageRows = visible.slice(safePage * pageSize, (safePage + 1) * pageSize);
  useEffect(() => {
    setPageIndex(0);
  }, [status, severity, query, summaryFilter, pageSize]);
  const choose = async (x: Incident) => {
    setSelected(x);
    try {
      const r = await request(`/v1/incidents/${x.id}/events`);
      setEvents(r.events || []);
    } catch {
      setEvents([]);
    }
  };
  const saveSettings = () => {
    localStorage.setItem("relayops.key", key);
    setSettings(false);
    ping("API key saved on this device");
    refresh();
  };
  const submitLogin = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setAuthBusy(true);
    setAuthError("");
    try {
      const r = await request(
        "/v1/auth/login",
        {
          method: "POST",
          body: JSON.stringify({
            tenant_slug: loginTenant,
            email: loginEmail,
            password: loginPassword,
          }),
        },
        "",
      );
      localStorage.removeItem("relayops.key");
      setKey("");
      setCurrentUser(r.user);
      setRole(r.user.role);
      setProductOwner(!!r.user.is_product_owner);
      setTenant(`${r.tenant.name} · ${r.tenant.slug}`);
      setLoginPassword("");
      setLoginRequired(false);
      setAuthReady(true);
    } catch (err) {
      setAuthError((err as Error).message);
    } finally {
      setAuthBusy(false);
    }
  };
  const submitSetup = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setAuthBusy(true);
    setAuthError("");
    try {
      const r = await request(
        "/v1/auth/setup",
        {
          method: "POST",
          body: JSON.stringify({
            email: loginEmail,
            display_name: loginName,
            password: loginPassword,
            role: "owner",
          }),
        },
        bootstrapKey,
      );
      localStorage.removeItem("relayops.key");
      setKey("");
      setCurrentUser(r.user);
      setRole(r.user.role);
      setProductOwner(!!r.user.is_product_owner);
      setBootstrapKey("");
      setLoginPassword("");
      setLoginRequired(false);
      setAuthReady(true);
    } catch (err) {
      setAuthError((err as Error).message);
    } finally {
      setAuthBusy(false);
    }
  };
  const submitRecovery = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setAuthBusy(true);
    setAuthError("");
    try {
      await request(
        "/v1/auth/recover",
        {
          method: "POST",
          body: JSON.stringify({ email: loginEmail, password: loginPassword }),
        },
        bootstrapKey,
      );
      setBootstrapKey("");
      setLoginPassword("");
      setLoginMode("login");
      setAuthError(
        "If the account exists in this tenant, its password was reset and active sessions were revoked. Sign in with the new password.",
      );
    } catch (err) {
      const message = (err as Error).message;
      setAuthError(
        message.includes("authentication required")
          ? "Recovery needs the active tenant owner API key, not your account password. For the default tenant, use API_KEY from your .env file. Other tenants need their current owner key."
          : message.includes("cannot perform")
            ? "This API key does not have the owner role. Use the active tenant owner API key."
            : message,
      );
    } finally {
      setAuthBusy(false);
    }
  };
  const openAccountPage = async () => {
    setNavActive("account");
    setPage("account");
    try {
      const [me, sessions] = await Promise.all([
        request("/v1/auth/me"),
        request("/v1/auth/sessions"),
      ]);
      setCurrentUser(me.user);
      setBrowserSessions(sessions.sessions || []);
      if (["owner", "admin"].includes(me.user.role)) {
        const accounts = await request("/v1/auth/accounts");
        setLoginAccounts(accounts.accounts || []);
      }
    } catch (e) {
      ping((e as Error).message);
    }
  };
  const setAccountActive = async (a: AuthAccount, active: boolean) => {
    if (
      !active &&
      !window.confirm(
        `Disable ${a.display_name}? They are signed out everywhere and cannot sign in until re-enabled.`,
      )
    )
      return;
    try {
      await request(`/v1/auth/accounts/${a.id}/active`, {
        method: "PUT",
        body: JSON.stringify({ active }),
      });
      const r = await request("/v1/auth/accounts");
      setLoginAccounts(r.accounts || []);
      ping(active ? `${a.display_name} enabled` : `${a.display_name} disabled`);
    } catch (err) {
      ping((err as Error).message);
    }
  };
  const createLoginAccount = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    const f = new FormData(form);
    try {
      await request("/v1/auth/accounts", {
        method: "POST",
        body: JSON.stringify({
          display_name: String(f.get("display_name")),
          email: String(f.get("email")),
          password: String(f.get("password")),
          role: accountRole,
        }),
      });
      const r = await request("/v1/auth/accounts");
      setLoginAccounts(r.accounts || []);
      form.reset();
      ping("Login account created");
    } catch (err) {
      ping((err as Error).message);
    }
  };
  const revokeBrowserSession = async (id: string) => {
    try {
      await request(`/v1/auth/sessions/${id}`, { method: "DELETE" });
      if (browserSessions.find((s) => s.id === id)?.current) {
        setLoginRequired(true);
        setCurrentUser(null);
      } else setBrowserSessions(browserSessions.filter((s) => s.id !== id));
      ping("Session revoked");
    } catch (e) {
      ping((e as Error).message);
    }
  };
  const signOut = async () => {
    setPerms(null);
    try {
      await request("/v1/auth/logout", { method: "POST" }, "");
    } catch {}
    localStorage.removeItem("relayops.key");
    setKey("");
    setCurrentUser(null);
    setRole("");
    setProductOwner(false);
    setTenant("");
    setLoginRequired(true);
    setLoginMode("login");
    setPage("incidents");
    setNavActive("incidents");
  };
  const submitIncident = async (
    e: FormEvent<HTMLFormElement>,
    isTest: boolean,
  ) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const title = String(f.get("title") || "").trim(),
      policy = String(f.get("policy") || "");
    if (isTest && !policy) {
      ping("Select a relay route first");
      return;
    }
    if (
      isTest &&
      !window.confirm(
        "Create a real test relay? Active targets in this relay route can receive email or webhook notifications.",
      )
    )
      return;
    const dedup = isTest
      ? `relayops-test-${crypto.randomUUID()}`
      : String(f.get("dedup_key") || "").trim();
    setBusy(true);
    try {
      const result = await request("/v1/alerts", {
        method: "POST",
        body: JSON.stringify({
          dedup_key: dedup,
          title,
          description: String(f.get("description") || ""),
          severity: String(f.get("severity") || "warning"),
          source: isTest
            ? "relayops-test-flow"
            : String(f.get("source") || "manual"),
          service: String(f.get("service") || ""),
          labels: isTest ? { relayops_test: true } : {},
          metadata: isTest
            ? { test: true, created_from: "nextjs-dashboard" }
            : {},
          escalation_policy_id: policy || null,
        }),
      });
      setModal(null);
      ping(`Created ${result.incident.incident_number}; escalation is queued`);
      await refresh();
      await choose(result.incident);
    } catch (err) {
      ping((err as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const actOnIncident = async (
    incident: Incident,
    action: "acknowledge" | "resolve",
  ) => {
    if (action === "resolve") {
      setIncidentMenu(null);
      setResolveTarget(incident);
      return;
    }
    const note = window.prompt("Acknowledgement note (optional):", "");
    if (note === null) return;
    setIncidentMenu(null);
    try {
      await request(`/v1/incidents/${incident.id}/${action}`, {
        method: "POST",
        body: JSON.stringify({ actor: myResp?.label || "operator", note }),
      });
      ping("Relay acknowledged");
      await refresh();
      await choose({
        ...incident,
        status: "acknowledged",
        updated_at: new Date().toISOString(),
      });
    } catch (e) {
      ping((e as Error).message);
    }
  };
  const act = async (action: "acknowledge" | "resolve") => {
    if (selected) await actOnIncident(selected, action);
  };
  const openAccess = async () => {
    setAccess(true);
    setSecret("");
    if (!can("access.keys")) return;
    try {
      const r = await request("/v1/api-keys");
      setKeys(r.api_keys || []);
    } catch (e) {
      ping((e as Error).message);
    }
  };
  const openUsers = async () => {
    setNavActive("users");
    setPage("users");
    if (!can("users.manage")) {
      ping("User and channel configuration is not permitted for your role");
      return;
    }
    try {
      const [r, l] = await Promise.all([
        request("/v1/notification-users"),
        request("/v1/team-leads"),
      ]);
      setUsers(r.users || []);
      setLeads(l.leads || []);
    } catch (e) {
      ping((e as Error).message);
    }
  };
  const openPolicies = async () => {
    setNavActive("policies");
    setPage("policies");
    if (!can("routes.manage")) return;
    try {
      const [u, s] = await Promise.all([
        request("/v1/notification-users"),
        request("/v1/schedules"),
      ]);
      setUsers(u.users || []);
      setSchedules(s.schedules || []);
    } catch (e) {
      ping((e as Error).message);
    }
  };
  const openSchedules = async () => {
    if (!can("schedules.manage")) {
      ping("On-call schedules require owner or admin access");
      return;
    }
    setNavActive("schedules");
    setPage("schedules");
    try {
      const [r, u] = await Promise.allSettled([
        request("/v1/schedules"),
        request("/v1/notification-users"),
      ]);
      if (r.status === "rejected") throw r.reason;
      setSchedules(r.value.schedules || []);
      if (u.status === "fulfilled") setUsers(u.value.users || []);
      void loadOnCallNow(r.value.schedules || []);
    } catch (e) {
      ping((e as Error).message);
    }
  };
  const clearScheduleDraft = () => {
    setEditingScheduleId(null);
    setScheduleName("");
    setScheduleTimezone("UTC");
    setScheduleInterval(480);
    setScheduleStartsAt(localDateTime(new Date().toISOString()));
    setScheduleMembers([]);
    setScheduleTeam("");
  };
  const editSchedule = (s: OnCallSchedule) => {
    setEditingScheduleId(s.id);
    setScheduleName(s.name);
    setScheduleTimezone(s.timezone);
    setScheduleInterval(s.rotation_interval_minutes);
    setScheduleStartsAt(localDateTime(s.rotation_starts_at));
    setScheduleMembers([...s.members]);
    setScheduleTeam(s.team || "");
  };
  const saveSchedule = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    try {
      const starts = new Date(scheduleStartsAt);
      if (Number.isNaN(starts.getTime()))
        throw new Error("Choose a valid rotation start time");
      if (!scheduleMembers.length)
        throw new Error("Choose at least one responder for the rotation");
      const body = {
        name: scheduleName,
        timezone: scheduleTimezone,
        rotation_interval_minutes: Number(scheduleInterval),
        rotation_starts_at: starts.toISOString(),
        members: scheduleMembers,
        team: scheduleTeam,
      };
      const result = await request(
        editingScheduleId
          ? `/v1/schedules/${editingScheduleId}`
          : "/v1/schedules",
        {
          method: editingScheduleId ? "PUT" : "POST",
          body: JSON.stringify(body),
        },
      );
      setSchedules((current) =>
        editingScheduleId
          ? current.map((s) =>
              s.id === editingScheduleId ? result.schedule : s,
            )
          : [...current, result.schedule].sort((a, b) =>
              a.name.localeCompare(b.name),
            ),
      );
      clearScheduleDraft();
      ping("On-call schedule saved");
    } catch (e) {
      ping((e as Error).message);
    }
  };
  const removeSchedule = async (id: string) => {
    if (
      !window.confirm(
        "Delete this on-call schedule? Escalation steps using it will retry until updated.",
      )
    )
      return;
    try {
      await request(`/v1/schedules/${id}`, { method: "DELETE" });
      setSchedules(schedules.filter((s) => s.id !== id));
      if (editingScheduleId === id) clearScheduleDraft();
      ping("Schedule deleted");
    } catch (e) {
      ping((e as Error).message);
    }
  };
  const openDeliveries = async () => {
    setNavActive("deliveries");
    setPage("deliveries");
    if (!can("deliveries.view")) {
      ping("Delivery queue is not permitted for your role");
      return;
    }
    try {
      const r = await request("/v1/notification-deliveries");
      setDeliveries(r.deliveries || []);
    } catch (e) {
      ping((e as Error).message);
    }
  };
  const openTenants = async () => {
    setNavActive("tenants");
    setPage("tenants");
    setTenantSecret("");
    try {
      const who = await request("/v1/tenant");
      setProductOwner(!!who.is_product_owner);
      const r = await request("/v1/tenants");
      setTenants(r.tenants || []);
    } catch {
      ping("Tenant view requires owner access");
    }
  };
  const loadAnalytics = useCallback(async () => {
    if (!key && !role) return;
    if (perms && !perms.capabilities.includes("analytics.counts")) return;
    try {
      const r: AnalyticsCounts = await request("/v1/analytics/incidents", {
        cache: "no-store",
      });
      setAnalytics(r);
      setChartPoints((points) =>
        [...points, { at: Date.now(), total: r.total }].slice(-60),
      );
    } catch (e) {
      ping(`Could not load analysis: ${(e as Error).message}`);
    }
  }, [key, role, perms, query, request]);
  useEffect(() => {
    if (
      (page !== "analysis" && page !== "incidents") ||
      (!key && !role) ||
      livePaused
    )
      return;
    loadAnalytics();
    const timer = window.setInterval(loadAnalytics, 10000);
    return () => window.clearInterval(timer);
  }, [page, key, role, livePaused, loadAnalytics]);
  const loadPerformance = useCallback(async () => {
    if (!key && !role) return;
    if (perms && !perms.capabilities.includes("analytics.performance")) return;
    try {
      const r: Performance = await request(
        `/v1/analytics/performance${perfDays ? `?days=${perfDays}` : ""}`,
        { cache: "no-store" },
      );
      setPerformance(r);
    } catch (e) {
      ping(`Could not load performance: ${(e as Error).message}`);
    }
  }, [key, role, perms, perfDays, request]);
  useEffect(() => {
    if (page !== "analysis") return;
    loadPerformance();
    const timer = window.setInterval(loadPerformance, 30000);
    return () => window.clearInterval(timer);
  }, [page, loadPerformance]);
  const liveChart = () => (
    <article className="chart-card landing-chart">
      <div className="chart-heading">
        <div>
          <strong>Total relays</strong>
          <small>
            {analytics?.total ?? totalIncidents} relays in this tenant ·{" "}
            {chartPoints.length
              ? `last sample ${new Date(chartPoints[chartPoints.length - 1].at).toLocaleTimeString()}`
              : "waiting for first sample…"}
          </small>
        </div>
        <div className="chart-actions">
          <button
            type="button"
            className={`live-mark live-toggle ${livePaused ? "paused" : ""}`}
            aria-pressed={livePaused}
            title={
              livePaused
                ? "Live updates are paused. Click to resume."
                : "Click to pause live updates"
            }
            onClick={() => setLivePaused((v) => !v)}
          >
            <i /> {livePaused ? "PAUSED" : "LIVE · 10s"}
          </button>
          <button
            type="button"
            className="btn"
            aria-pressed={summaryFilter === "total"}
            onClick={() => applySummaryFilter("total")}
          >
            View all relays
          </button>
        </div>
      </div>
      <div className="chart-scroll">
        <svg
          className="incident-chart"
          viewBox={`0 0 ${chartGeometry.width} ${chartGeometry.height}`}
          role="img"
          aria-label="Total relays sampled every ten seconds"
        >
          <line
            x1={chartGeometry.pad}
            y1={chartGeometry.height - chartGeometry.pad}
            x2={chartGeometry.width - chartGeometry.pad}
            y2={chartGeometry.height - chartGeometry.pad}
            className="chart-axis"
          />
          <line
            x1={chartGeometry.pad}
            y1={chartGeometry.pad}
            x2={chartGeometry.pad}
            y2={chartGeometry.height - chartGeometry.pad}
            className="chart-axis"
          />
          <text x="4" y={chartGeometry.pad + 4} className="chart-label">
            {chartGeometry.max}
          </text>
          <text
            x="13"
            y={chartGeometry.height - chartGeometry.pad}
            className="chart-label"
          >
            0
          </text>
          {chartGeometry.coords.length > 1 && (
            <path d={chartGeometry.path} className="chart-line" />
          )}
          {chartGeometry.coords.map((pt, i) => (
            <circle
              key={`${chartPoints[i].at}-${i}`}
              cx={pt.x}
              cy={pt.y}
              r="3.5"
              className="chart-dot"
            >
              <title>
                {new Date(chartPoints[i].at).toLocaleTimeString()}:{" "}
                {chartPoints[i].total} relays
              </title>
            </circle>
          ))}
        </svg>
      </div>
      <div className="chart-foot">
        <span>Older</span>
        <span>
          Each point is a 10-second total snapshot · showing up to 10 minutes
        </span>
        <span>Now</span>
      </div>
    </article>
  );
  const goDeskSearch = (term: string) => {
    setSummaryFilter(null);
    setStatus("all");
    setSeverity("all");
    setUnassignedOnly(false);
    setQuery(term);
    setQueryInput(term);
    setNavActive("incidents");
    setPage("incidents");
  };
  const goDeskUnassigned = () => {
    setSummaryFilter(null);
    setStatus("all");
    setSeverity("all");
    setQuery("");
    setQueryInput("");
    setUnassignedOnly(true);
    setNavActive("incidents");
    setPage("incidents");
  };
  const goDesk = (st: string) => {
    setUnassignedOnly(false);
    setSummaryFilter(null);
    setStatus(st);
    setSeverity("all");
    setQuery("");
    setQueryInput("");
    setNavActive("incidents");
    setPage("incidents");
  };
  const sortBy = (k: PerfKey) =>
    setPerfSort((cur) => ({
      key: k,
      dir:
        cur.key === k
          ? cur.dir === 1
            ? -1
            : 1
          : k === "handled" || k === "resolved"
            ? -1
            : 1,
    }));
  const sortedPerf = (list: PerfRow[]) => {
    const k = perfSort.key,
      d = perfSort.dir;
    return [...list].sort((a, b) => {
      const av = a[k],
        bv = b[k];
      if (av === null && bv === null) return a.name.localeCompare(b.name);
      if (av === null) return 1;
      if (bv === null) return -1;
      const cmp =
        typeof av === "string"
          ? av.localeCompare(String(bv))
          : Number(av) - Number(bv);
      return cmp ? cmp * d : a.name.localeCompare(b.name);
    });
  };
  const leaderRows = (() => {
    const list =
      (leaderScope === "people"
        ? performance?.by_user
        : performance?.by_team) || [];
    const ranked = list.filter((r) =>
      leaderMetric === "resolved"
        ? r.resolved > 0
        : leaderMetric === "mttr"
          ? r.mttr_seconds !== null
          : r.mtat_seconds !== null,
    );
    return [...ranked].sort((a, b) =>
      leaderMetric === "resolved"
        ? b.resolved - a.resolved || a.name.localeCompare(b.name)
        : leaderMetric === "mttr"
          ? Number(a.mttr_seconds) - Number(b.mttr_seconds) ||
            a.name.localeCompare(b.name)
          : Number(a.mtat_seconds) - Number(b.mtat_seconds) ||
            a.name.localeCompare(b.name),
    );
  })();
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
                  <button
                    type="button"
                    className="th-sort"
                    title={`Sort by ${t}`}
                    onClick={() => sortBy(k)}
                  >
                    {t}
                    {perfSort.key === k
                      ? perfSort.dir === 1
                        ? " ▲"
                        : " ▼"
                      : ""}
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
      <div className="empty">
        {performance ? "No assigned relays in this period." : "Loading…"}
      </div>
    );
  const openIntegrations = async () => {
    setNavActive("integrations");
    setPage("integrations");
    if (!can("connections.manage")) {
      ping("Connection configuration is not permitted for your role");
      return;
    }
    try {
      const [catalog, saved] = await Promise.all([
        request("/v1/integration-catalog"),
        request("/v1/integrations"),
      ]);
      setConnectors(catalog.connectors || []);
      setIntegrations(saved.integrations || []);
    } catch (e) {
      ping((e as Error).message);
    }
  };
  const refreshRoutes = async () => {
    try {
      const r = await request("/v1/escalation-policies", { cache: "no-store" });
      setPolicies(r.policies || []);
    } catch {}
  };
  const reloadUsers = async () => {
    const r = await request("/v1/notification-users");
    setUsers(r.users || []);
  };
  const openUserModal = (u: NotifyUser | null) => {
    setEditingUser(u);
    setSelectedGroups(u ? [...(u.groups || [])] : []);
    setGroupDraftName("");
    setUserModal(true);
  };
  const closeUserModal = () => {
    setUserModal(false);
    setEditingUser(null);
    setSelectedGroups([]);
    setGroupDraftName("");
  };
  const saveUser = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    try {
      const team = String(f.get("team") || "").trim();
      const body: Record<string, unknown> = {
        team,
        groups: Array.from(
          new Set([
            ...selectedGroups,
            ...team
              .split(",")
              .map((g) => g.trim())
              .filter(Boolean),
          ]),
        ),
      };
      let configured = false;
      for (const c of CHANNELS) {
        const v = String(f.get(`ch_${c.key}`) || "").trim();
        body[c.key] = v;
        body[`${c.key}_active`] = f.get(`ch_${c.key}_active`) !== null;
        if (v) configured = true;
      }
      if (!configured) throw new Error("Configure at least one channel");
      if (editingUser) {
        await request(
          `/v1/notification-users/${encodeURIComponent(editingUser.handle)}`,
          { method: "PUT", body: JSON.stringify(body) },
        );
      } else {
        await request("/v1/notification-users", {
          method: "POST",
          body: JSON.stringify({
            handle: String(f.get("handle") || "").trim(),
            ...body,
          }),
        });
      }
      await reloadUsers();
      await refreshRoutes();
      const wasEdit = !!editingUser;
      closeUserModal();
      ping(
        wasEdit
          ? "Responder updated"
          : "Responder added; a default relay route was created",
      );
    } catch (err) {
      ping((err as Error).message);
    }
  };
  const pauseUser = async (u: NotifyUser) => {
    try {
      await request(`/v1/notification-users/${encodeURIComponent(u.handle)}`, {
        method: "DELETE",
      });
      await reloadUsers();
      ping(`${u.handle} paused`);
    } catch (err) {
      ping((err as Error).message);
    }
  };
  const resumeUser = async (u: NotifyUser) => {
    try {
      const body: Record<string, unknown> = {
        team: u.team,
        groups: u.groups || [],
        active: true,
      };
      for (const [k, c] of Object.entries(u.channels || {})) {
        body[k] = c.destination;
        body[`${k}_active`] = true;
      }
      await request(`/v1/notification-users/${encodeURIComponent(u.handle)}`, {
        method: "PUT",
        body: JSON.stringify(body),
      });
      await reloadUsers();
      ping(`${u.handle} resumed`);
    } catch (err) {
      ping((err as Error).message);
    }
  };
  const removeUser = async (u: NotifyUser) => {
    if (
      !window.confirm(
        `Permanently remove ${u.handle}? Their channels are deleted and queued notifications are cancelled. This cannot be undone.`,
      )
    )
      return;
    try {
      await request(
        `/v1/notification-users/${encodeURIComponent(u.handle)}?permanent=true`,
        { method: "DELETE" },
      );
      await reloadUsers();
      await refreshRoutes();
      ping(`${u.handle} removed`);
    } catch (err) {
      ping((err as Error).message);
    }
  };
  const removePolicy = async (p: Policy) => {
    if (
      !window.confirm(
        `Delete relay route "${p.name}"? Relays that use it stop escalating.`,
      )
    )
      return;
    try {
      await request(`/v1/escalation-policies/${p.id}`, { method: "DELETE" });
      setPolicies((cur) => cur.filter((x) => x.id !== p.id));
      ping("Relay route deleted");
    } catch (err) {
      ping((err as Error).message);
    }
  };
  const submitAssign = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!assignTarget) return;
    const f = new FormData(e.currentTarget);
    const target = assignTarget;
    setBusy(true);
    try {
      const r = await request(`/v1/incidents/${target.id}/assign`, {
        method: "POST",
        body: JSON.stringify({
          assignee: assignChoice,
          note: String(f.get("note") || ""),
        }),
      });
      setAssignTarget(null);
      ping(
        r.mode === "assigned"
          ? `Assigned to ${r.assignee}`
          : `Request sent to ${r.assignee}; they must accept it first`,
      );
      await refresh();
      await viewRelay(target.id);
    } catch (err) {
      ping((err as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const submitResolve = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!resolveTarget) return;
    const note = String(new FormData(e.currentTarget).get("note") || "").trim();
    if (note.length < 3) {
      ping("Describe how the relay was resolved");
      return;
    }
    const target = resolveTarget;
    setBusy(true);
    try {
      await request(`/v1/incidents/${target.id}/resolve`, {
        method: "POST",
        body: JSON.stringify({ actor: myResp?.label || "operator", note }),
      });
      setResolveTarget(null);
      ping("Relay resolved");
      await refresh();
      await viewRelay(target.id);
    } catch (err) {
      ping((err as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const submitSpike = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!spikeTarget) return;
    const reason = String(
      new FormData(e.currentTarget).get("reason") || "",
    ).trim();
    const target = spikeTarget;
    setBusy(true);
    try {
      const r = await request(`/v1/incidents/${target.id}/spike`, {
        method: "POST",
        body: JSON.stringify({ reason }),
      });
      setSpikeTarget(null);
      ping(`Spike raised to ${r.team_lead}`);
      await refresh();
      await viewRelay(target.id);
    } catch (err) {
      ping((err as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const answerRequest = async (q: AssignRequest, accept: boolean) => {
    try {
      await request(
        `/v1/assignment-requests/${q.id}/${accept ? "accept" : "decline"}`,
        { method: "POST" },
      );
      ping(
        accept
          ? `You now own ${q.incident_number}`
          : `Declined ${q.incident_number}`,
      );
      await refresh();
      if (accept) await viewRelay(q.incident_id);
    } catch (err) {
      ping((err as Error).message);
    }
  };
  const answerSpike = async (
    sp: SpikeRow,
    action: "reassign" | "dismiss",
    assignee: string,
    note: string,
  ) => {
    if (action === "reassign" && !assignee) {
      ping("Choose who should take the relay");
      return;
    }
    setBusy(true);
    try {
      await request(`/v1/spikes/${sp.id}/resolve`, {
        method: "POST",
        body: JSON.stringify({ action, assignee, note }),
      });
      setSpikeAnswer(null);
      ping(
        action === "reassign"
          ? `${sp.incident_number} reassigned to ${assignee}`
          : "Spike dismissed; the relay stays with its assignee",
      );
      await refresh();
    } catch (err) {
      ping((err as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const submitDemo = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setBusy(true);
    try {
      const r = await request("/v1/demo/relay", {
        method: "POST",
        body: JSON.stringify({
          severity: String(f.get("severity") || "warning"),
          escalation_policy_id: String(f.get("policy") || "") || null,
        }),
      });
      setModal(null);
      ping(`Demo relay ${r.incident_number} created. Nothing was sent.`);
      await refresh();
      await viewRelay(r.incident_id);
    } catch (err) {
      ping((err as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const setLead = async (team: string, handle: string) => {
    try {
      await request(`/v1/team-leads/${encodeURIComponent(team)}`, {
        method: "PUT",
        body: JSON.stringify({ handle }),
      });
      const r = await request("/v1/team-leads");
      setLeads(r.leads || []);
      ping(`${handle} now leads ${team}`);
    } catch (err) {
      ping((err as Error).message);
    }
  };
  const clearLead = async (team: string) => {
    try {
      await request(`/v1/team-leads/${encodeURIComponent(team)}`, {
        method: "DELETE",
      });
      const r = await request("/v1/team-leads");
      setLeads(r.leads || []);
      ping(`Team lead cleared for ${team}`);
    } catch (err) {
      ping((err as Error).message);
    }
  };
  const savePolicy = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    try {
      const result = await request("/v1/escalation-policies", {
        method: "POST",
        body: JSON.stringify({
          name: String(f.get("name")),
          description: String(f.get("description") || ""),
          timezone: String(f.get("timezone")),
          repeat_count: Number(f.get("repeat_count") || 0),
          repeat_every_minutes: Number(f.get("repeat_every_minutes") || 30),
          steps: draftSteps,
        }),
      });
      setPolicies([...policies, result.policy]);
      setPolicyModal(false);
      setDraftSteps([{ delay_minutes: 0, target_type: "team", target: "" }]);
      ping("Relay route saved");
    } catch (err) {
      ping((err as Error).message);
    }
  };
  const retryDelivery = async (id: string) => {
    try {
      await request(`/v1/notification-deliveries/${id}/retry`, {
        method: "POST",
      });
      const r = await request("/v1/notification-deliveries");
      setDeliveries(r.deliveries || []);
      ping("Delivery queued for retry");
    } catch (e) {
      ping((e as Error).message);
    }
  };
  const createTenant = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    try {
      const r = await request("/v1/tenants", {
        method: "POST",
        body: JSON.stringify({
          name: String(f.get("name")),
          slug: String(f.get("slug")),
        }),
      });
      setTenantSecret(r.api_key);
      const list = await request("/v1/tenants");
      setTenants(list.tenants || []);
      ping("Tenant created; save its key now");
    } catch (e) {
      ping((e as Error).message);
    }
  };
  const beginIntegration = (
    connector: ConnectorDefinition,
    record: TenantIntegration | null = null,
  ) => {
    setEditingConnector(connector);
    setEditingIntegration(record);
    const values: Record<string, string> = {};
    for (const f of connector.config_fields) {
      const saved = record?.configuration?.[f.key];
      values[f.key] =
        typeof saved === "string" && saved ? saved : f.default || "";
    }
    setConfigValues(values);
    const saved = record?.configuration?.payload_fields;
    setPayloadFields(
      Array.isArray(saved)
        ? withMandatory(connector, saved as PayloadField[])
        : defaultPayloadFields(connector),
    );
    setPreviewText(JSON.stringify(connector.sample_payload, null, 2));
    setFormatOpen(false);
    setIntegrationModal(true);
  };
  const chooseConnector = (connector: ConnectorDefinition) => {
    setConnectorPicker(false);
    beginIntegration(connector);
  };
  const saveIntegration = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!editingConnector) return;
    const f = new FormData(e.currentTarget);
    const configuration: Record<string, unknown> = {};
    for (const field of editingConnector.config_fields) {
      const value = (configValues[field.key] || "").trim();
      if (value) configuration[field.key] = value;
    }
    configuration.payload_fields = payloadFields.map((p) => ({
      path: p.path.trim(),
      type: p.type,
      required: p.required,
      maps_to: p.maps_to || "",
      description: p.description || "",
    }));
    const body = {
      connector_key: editingConnector.key,
      name: String(f.get("name") || ""),
      enabled: f.get("enabled") === "on",
      configuration,
      credential_reference:
        String(f.get("credential_reference") || "").trim() || null,
    };
    try {
      const path = editingIntegration
        ? `/v1/integrations/${editingIntegration.id}`
        : "/v1/integrations";
      await request(path, {
        method: editingIntegration ? "PUT" : "POST",
        body: JSON.stringify(body),
      });
      const result = await request("/v1/integrations");
      setIntegrations(result.integrations || []);
      setIntegrationModal(false);
      setEditingIntegration(null);
      ping("Connection configuration saved");
    } catch (e) {
      ping((e as Error).message);
    }
  };
  const validateIntegration = async (id: string) => {
    try {
      const r = await request(`/v1/integrations/${id}/validate`, {
        method: "POST",
      });
      const list = await request("/v1/integrations");
      setIntegrations(list.integrations || []);
      ping(
        r.provider_adapter_available
          ? "Configuration validated"
          : "Fields valid; provider adapter is not installed",
      );
    } catch (e) {
      ping((e as Error).message);
    }
  };
  const removeIntegration = async (id: string) => {
    if (!window.confirm("Remove this connection configuration?")) return;
    try {
      await request(`/v1/integrations/${id}`, { method: "DELETE" });
      setIntegrations(integrations.filter((x) => x.id !== id));
      ping("Connection removed");
    } catch (e) {
      ping((e as Error).message);
    }
  };
  const loadIntelligence = useCallback(
    async (tab?: IntelTab) => {
      if (!key && !role) return;
      const which = tab || intelTab;
      setIntelBusy(true);
      try {
        const q = `hours=${intelHours}&sensitivity=${intelSens}`;
        if (which === "duplicates") {
          const [d, m] = await Promise.all([
            request(`/v1/intelligence/duplicates?${q}`, { cache: "no-store" }),
            request("/v1/intelligence/merged?days=7", { cache: "no-store" }),
          ]);
          setDupes(d);
          setMergedList(m.merged || []);
        } else if (which === "groups") {
          setGroupsRes(
            await request(`/v1/intelligence/groups?${q}&mode=${groupMode}`, {
              cache: "no-store",
            }),
          );
        } else {
          setAnomalyRes(
            await request(`/v1/intelligence/anomalies?hours=${intelHours}`, {
              cache: "no-store",
            }),
          );
        }
      } catch (e) {
        ping(`Could not scan relays: ${(e as Error).message}`);
      } finally {
        setIntelBusy(false);
      }
    },
    [key, role, intelTab, intelHours, intelSens, groupMode, request],
  );
  useEffect(() => {
    if (page !== "intelligence") return;
    loadIntelligence();
  }, [page, intelTab, intelHours, intelSens, groupMode, loadIntelligence]);
  const mergeCluster = async (c: DupCluster) => {
    const n = c.duplicates.length;
    if (
      !window.confirm(
        `Merge ${n} duplicate relay${n > 1 ? "s" : ""} into ${c.primary.incident_number}? The duplicates are hidden and resolved, not deleted, and you can unmerge them later.`,
      )
    )
      return;
    setIntelBusy(true);
    try {
      await request(`/v1/incidents/${c.primary.id}/merge`, {
        method: "POST",
        body: JSON.stringify({
          duplicate_ids: c.duplicates.map((d) => d.relay.id),
        }),
      });
      ping(`Merged ${n} into ${c.primary.incident_number}`);
      await refresh();
      await loadIntelligence("duplicates");
    } catch (err) {
      ping((err as Error).message);
    } finally {
      setIntelBusy(false);
    }
  };
  const unmergeRelay = async (m: MergedRow) => {
    setIntelBusy(true);
    try {
      await request(`/v1/incidents/${m.id}/unmerge`, { method: "POST" });
      ping(`${m.incident_number} unmerged and reopened`);
      await refresh();
      await loadIntelligence("duplicates");
    } catch (err) {
      ping((err as Error).message);
    } finally {
      setIntelBusy(false);
    }
  };
  const dismissCluster = (c: DupCluster) =>
    setDismissed((cur) => {
      const next = [...cur, clusterKey(c)].slice(-200);
      try {
        localStorage.setItem("relayops.dismissedDupes", JSON.stringify(next));
      } catch {}
      return next;
    });
  const restoreDismissed = () => {
    setDismissed([]);
    try {
      localStorage.removeItem("relayops.dismissedDupes");
    } catch {}
  };
  const loadRules = async () => {
    try {
      const r = await request("/v1/relay-group-rules", { cache: "no-store" });
      setGroupRules(r.rules || []);
    } catch (e) {
      ping((e as Error).message);
    }
  };
  const openRules = async () => {
    setRuleDraft(null);
    setRulesModal(true);
    await loadRules();
  };
  const afterRuleChange = async () => {
    await loadRules();
    if (
      page === "intelligence" &&
      intelTab === "groups" &&
      groupMode === "rules"
    )
      await loadIntelligence("groups");
  };
  const saveRule = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!ruleDraft) return;
    const body = {
      name: ruleDraft.name.trim(),
      enabled: ruleDraft.enabled,
      group_label: ruleDraft.group_label.trim(),
      conditions: ruleDraft.conditions.map((c) => ({
        field: c.field.trim(),
        op: c.op,
        value: c.value.trim(),
      })),
    };
    try {
      if (ruleDraft.id)
        await request(`/v1/relay-group-rules/${ruleDraft.id}`, {
          method: "PUT",
          body: JSON.stringify(body),
        });
      else
        await request("/v1/relay-group-rules", {
          method: "POST",
          body: JSON.stringify(body),
        });
      setRuleDraft(null);
      ping("Rule saved");
      await afterRuleChange();
    } catch (err) {
      ping((err as Error).message);
    }
  };
  const toggleRule = async (r: GroupRule) => {
    try {
      await request(`/v1/relay-group-rules/${r.id}`, {
        method: "PUT",
        body: JSON.stringify({
          name: r.name,
          enabled: !r.enabled,
          group_label: r.group_label,
          conditions: r.conditions,
        }),
      });
      await afterRuleChange();
    } catch (err) {
      ping((err as Error).message);
    }
  };
  const deleteRule = async (r: GroupRule) => {
    if (!window.confirm(`Delete the rule "${r.name}"?`)) return;
    try {
      await request(`/v1/relay-group-rules/${r.id}`, { method: "DELETE" });
      ping("Rule deleted");
      await afterRuleChange();
    } catch (err) {
      ping((err as Error).message);
    }
  };
  const moveRule = async (r: GroupRule, delta: number) => {
    const ids = groupRules.map((x) => x.id);
    const i = ids.indexOf(r.id),
      j = i + delta;
    if (j < 0 || j >= ids.length) return;
    [ids[i], ids[j]] = [ids[j], ids[i]];
    try {
      await request("/v1/relay-group-rules/reorder", {
        method: "POST",
        body: JSON.stringify({ ids }),
      });
      await afterRuleChange();
    } catch (err) {
      ping((err as Error).message);
    }
  };
  const setDraftCondition = (index: number, patch: Partial<RuleCondition>) =>
    setRuleDraft((d) =>
      d
        ? {
            ...d,
            conditions: d.conditions.map((c, i) =>
              i === index ? { ...c, ...patch } : c,
            ),
          }
        : d,
    );
  const loadOnCallNow = async (list: OnCallSchedule[]) => {
    const next: Record<string, OnCallNow> = {};
    await Promise.all(
      list.map(async (sc) => {
        try {
          next[sc.id] = await request(`/v1/schedules/${sc.id}/on-call`, {
            cache: "no-store",
          });
        } catch {}
      }),
    );
    setOnCallNow(next);
  };
  const openPlanner = (sc: OnCallSchedule) => {
    const d = new Date();
    d.setDate(d.getDate() + 1);
    d.setHours(9, 0, 0, 0);
    setPlanSchedule(sc);
    setPlanResult(null);
    setPlanSlots([]);
    setPlanForm({
      starts: toLocalInput(d),
      weeks: 4,
      shiftHours: 24,
      method: "balanced",
      minRest: 24,
      members: [...sc.members],
    });
  };
  const closePlanner = () => {
    setPlanSchedule(null);
    setPlanResult(null);
    setPlanSlots([]);
  };
  const generatePlan = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!planSchedule) return;
    setPlanBusy(true);
    try {
      const r: PlanResult = await request(
        `/v1/schedules/${planSchedule.id}/plan`,
        {
          method: "POST",
          body: JSON.stringify({
            starts_at: new Date(planForm.starts).toISOString(),
            weeks: planForm.weeks,
            shift_hours: planForm.shiftHours,
            method: planForm.method,
            members: planForm.members,
            min_rest_hours: planForm.minRest,
          }),
        },
      );
      setPlanResult(r);
      setPlanSlots(r.slots);
    } catch (err) {
      ping((err as Error).message);
    } finally {
      setPlanBusy(false);
    }
  };
  const changePlanSlot = (index: number, handle: string) =>
    setPlanSlots((cur) =>
      cur.map((x) =>
        x.index === index ? { ...x, handle: handle || null } : x,
      ),
    );
  const planTotals = () =>
    planResult
      ? planResult.members.map((m) => {
          const mine = planSlots.filter((x) => x.handle === m.handle);
          const hours = mine.reduce(
            (t, x) => t + hoursBetween(x.starts_at, x.ends_at),
            0,
          );
          return {
            ...m,
            shifts: mine.length,
            planned_hours: hours,
            final_hours: m.initial_hours + hours,
          };
        })
      : [];
  const applyPlan = async (allowConflicts = false) => {
    if (!planSchedule || !planResult) return;
    const chosen = planSlots.filter((x) => x.handle);
    const empty = planSlots.length - chosen.length;
    if (
      !allowConflicts &&
      !window.confirm(
        `Apply ${chosen.length} shifts to ${planSchedule.name}?${planResult.replaces ? ` This replaces ${planResult.replaces} existing shift${planResult.replaces === 1 ? "" : "s"} in the same period.` : ""}${empty ? ` ${empty} unassigned shift${empty === 1 ? "" : "s"} will keep using the rotation.` : ""} Nothing outside ${fmtWhen(planResult.starts_at)} to ${fmtWhen(planResult.ends_at)} changes.`,
      )
    )
      return;
    setPlanBusy(true);
    try {
      const r = await request(`/v1/schedules/${planSchedule.id}/plan/apply`, {
        method: "POST",
        body: JSON.stringify({
          shifts: chosen.map((x) => ({
            handle: x.handle,
            starts_at: x.starts_at,
            ends_at: x.ends_at,
          })),
          replace_from: planResult.starts_at,
          replace_to: planResult.ends_at,
          allow_conflicts: allowConflicts,
        }),
      });
      ping(
        `Applied ${r.applied} shifts${r.replaced ? ` (replaced ${r.replaced})` : ""}`,
      );
      const sc = planSchedule;
      closePlanner();
      await loadOnCallNow(schedules.length ? schedules : [sc]);
    } catch (err) {
      const msg = (err as Error).message;
      if (!allowConflicts && /time off/.test(msg)) {
        setPlanBusy(false);
        if (window.confirm(`${msg}\n\nApply anyway?`)) await applyPlan(true);
        return;
      }
      ping(msg);
    } finally {
      setPlanBusy(false);
    }
  };
  const openShifts = async (sc: OnCallSchedule) => {
    setShiftsSchedule(sc);
    setShiftRows([]);
    try {
      const r = await request(`/v1/schedules/${sc.id}/shifts`, {
        cache: "no-store",
      });
      setShiftRows(r.shifts || []);
    } catch (e) {
      ping((e as Error).message);
    }
  };
  const reloadShifts = async () => {
    if (!shiftsSchedule) return;
    const r = await request(`/v1/schedules/${shiftsSchedule.id}/shifts`, {
      cache: "no-store",
    });
    setShiftRows(r.shifts || []);
    await loadOnCallNow(schedules);
  };
  const changeShift = async (
    row: ShiftRow,
    handle: string,
    allowConflicts = false,
  ) => {
    if (!shiftsSchedule || handle === row.handle) return;
    try {
      await request(`/v1/schedules/${shiftsSchedule.id}/shifts/${row.id}`, {
        method: "PUT",
        body: JSON.stringify({ handle, allow_conflicts: allowConflicts }),
      });
      ping(`${handle} now works that shift`);
      await reloadShifts();
    } catch (err) {
      const msg = (err as Error).message;
      if (
        !allowConflicts &&
        /time off|away/.test(msg) &&
        window.confirm(`${msg}\n\nAssign anyway?`)
      ) {
        await changeShift(row, handle, true);
        return;
      }
      ping(msg);
    }
  };
  const removeShift = async (row: ShiftRow) => {
    if (
      !shiftsSchedule ||
      !window.confirm(
        `Remove ${row.handle}'s shift? The rotation decides who is on call for that period.`,
      )
    )
      return;
    try {
      await request(`/v1/schedules/${shiftsSchedule.id}/shifts/${row.id}`, {
        method: "DELETE",
      });
      ping("Shift removed");
      await reloadShifts();
    } catch (err) {
      ping((err as Error).message);
    }
  };
  const loadAway = async () => {
    try {
      const r = await request("/v1/unavailability?days=180", {
        cache: "no-store",
      });
      setAwayRows(r.unavailability || []);
    } catch (e) {
      ping((e as Error).message);
    }
  };
  const openAway = async () => {
    const from = new Date();
    from.setMinutes(0, 0, 0);
    from.setHours(from.getHours() + 1);
    setAwayForm({
      handle: isAdmin ? "" : myResp?.handle || "",
      from: toLocalInput(from),
      to: "",
      reason: "",
    });
    setAwayModal(true);
    await loadAway();
  };
  const addAway = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    try {
      await request("/v1/unavailability", {
        method: "POST",
        body: JSON.stringify({
          handle: awayForm.handle,
          starts_at: new Date(awayForm.from).toISOString(),
          ends_at: new Date(awayForm.to).toISOString(),
          reason: awayForm.reason,
        }),
      });
      ping("Time off recorded");
      setAwayForm({ ...awayForm, to: "", reason: "" });
      await loadAway();
    } catch (err) {
      ping((err as Error).message);
    }
  };
  const removeAway = async (a: AwayRow) => {
    try {
      await request(`/v1/unavailability/${a.id}`, { method: "DELETE" });
      ping("Time off removed");
      await loadAway();
    } catch (err) {
      ping((err as Error).message);
    }
  };
  const loadPermissions = async () => {
    try {
      const m: PermMatrix = await request("/v1/permissions", {
        cache: "no-store",
      });
      setPermMatrix(m);
      setPermDraft({});
    } catch (e) {
      ping((e as Error).message);
    }
  };
  const openPermissions = async () => {
    setNavActive("permissions");
    setPage("permissions");
    await loadPermissions();
  };
  const cellValue = (c: PermCapability, r: string) => {
    const k = `${r}|${c.id}`;
    return k in permDraft ? permDraft[k] : c.effective[r];
  };
  const toggleCell = (c: PermCapability, r: string) => {
    const k = `${r}|${c.id}`;
    const next = !cellValue(c, r);
    setPermDraft((cur) => {
      const copy = { ...cur };
      if (next === c.effective[r]) delete copy[k];
      else copy[k] = next;
      return copy;
    });
  };
  const missingNeeds = (c: PermCapability, r: string) =>
    permMatrix
      ? c.requires
          .map((q) => permMatrix.capabilities.find((x) => x.id === q))
          .filter((x): x is PermCapability => !!x && !cellValue(x, r))
          .map((x) => x.label)
      : [];
  const savePermissions = async () => {
    const changes = Object.entries(permDraft).map(([k, allowed]) => {
      const [r, capability] = k.split("|");
      return { role: r, capability, allowed };
    });
    if (!changes.length) return;
    setPermBusy(true);
    try {
      const m: PermMatrix = await request("/v1/permissions", {
        method: "PUT",
        body: JSON.stringify({ changes }),
      });
      setPermMatrix(m);
      setPermDraft({});
      ping(`Saved ${changes.length} change${changes.length === 1 ? "" : "s"}`);
      await refresh();
    } catch (err) {
      ping((err as Error).message);
    } finally {
      setPermBusy(false);
    }
  };
  const resetPermissions = async () => {
    if (
      !window.confirm(
        "Reset every role to the default permissions? All custom changes are removed.",
      )
    )
      return;
    setPermBusy(true);
    try {
      await request("/v1/permissions/reset", { method: "POST" });
      ping("Permissions reset to the defaults");
      await loadPermissions();
      await refresh();
    } catch (err) {
      ping((err as Error).message);
    } finally {
      setPermBusy(false);
    }
  };
  const loadRouting = useCallback(async () => {
    if (!perms || !perms.capabilities.includes("routing.view")) return;
    setRoutingBusy(true);
    try {
      const q = new URLSearchParams({ days: "7" });
      if (decisionFilter.rule) q.set("rule_id", decisionFilter.rule);
      if (decisionFilter.outcome) q.set("outcome", decisionFilter.outcome);
      const [r, d, n, sr, st] = await Promise.all([
        request("/v1/routing-rules", { cache: "no-store" }),
        request(`/v1/routing-decisions?${q}`, { cache: "no-store" }),
        request("/v1/system-notices", { cache: "no-store" }),
        request("/v1/storm-rules", { cache: "no-store" }),
        request("/v1/storms?days=7", { cache: "no-store" }),
      ]);
      setRoutingRules(r.rules || []);
      setRoutingDecisions(d.decisions || []);
      setNotices(n.notices || []);
      setStormRules(sr.rules || []);
      setStorms(st.storms || []);
    } catch (e) {
      ping((e as Error).message);
    } finally {
      setRoutingBusy(false);
    }
  }, [perms, decisionFilter, request]);
  useEffect(() => {
    if (page === "routingrules") void loadRouting();
  }, [page, loadRouting]);
  const newRuleEditor = (): RuleEditor => ({
    name: "",
    mode: "dry_run",
    conditions: [{ field: "service", op: "equals", value: "" }],
    route_id: "",
    hourly_limit: 60,
  });
  const editRule = (r: RoutingRule) => {
    setReplay(null);
    setRuleEditor({
      id: r.id,
      name: r.name,
      mode: r.mode,
      conditions: r.conditions.map((c) => ({ ...c })),
      route_id: r.route_id || "",
      hourly_limit: r.hourly_limit,
    });
  };
  const setEditorCondition = (index: number, patch: Partial<RuleCondition>) =>
    setRuleEditor((d) =>
      d
        ? {
            ...d,
            conditions: d.conditions.map((c, i) =>
              i === index ? { ...c, ...patch } : c,
            ),
          }
        : d,
    );
  const ruleBody = (r: {
    name: string;
    mode: string;
    conditions: RuleCondition[];
    route_id: string | null;
    hourly_limit: number;
  }) => ({
    name: r.name.trim(),
    mode: r.mode,
    conditions: r.conditions.map((c) => ({
      field: c.field.trim(),
      op: c.op,
      value: c.value.trim(),
    })),
    route_id: r.route_id || null,
    hourly_limit: r.hourly_limit,
  });
  const saveRoutingRule = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!ruleEditor) return;
    if (
      ruleEditor.mode === "active" &&
      !window.confirm(
        `Save this rule as Active? New relays that match and have no route will be given the chosen route, and the people on it will be paged. It switches itself to dry run if it routes ${ruleEditor.hourly_limit} relays in an hour.`,
      )
    )
      return;
    setRoutingBusy(true);
    try {
      if (ruleEditor.id)
        await request(`/v1/routing-rules/${ruleEditor.id}`, {
          method: "PUT",
          body: JSON.stringify(ruleBody(ruleEditor)),
        });
      else
        await request("/v1/routing-rules", {
          method: "POST",
          body: JSON.stringify(ruleBody(ruleEditor)),
        });
      setRuleEditor(null);
      setReplay(null);
      ping("Routing rule saved");
      await loadRouting();
    } catch (err) {
      ping((err as Error).message);
    } finally {
      setRoutingBusy(false);
    }
  };
  const setRuleMode = async (
    r: RoutingRule,
    mode: "off" | "dry_run" | "active",
  ) => {
    if (mode === r.mode) return;
    if (
      mode === "active" &&
      !window.confirm(
        `Make "${r.name}" Active? From now on, new relays that match and arrive without a route are given "${r.route_name || "its route"}" and its people are paged.${r.stats.would_apply_24h ? ` In dry run it would have routed ${r.stats.would_apply_24h} relay${r.stats.would_apply_24h === 1 ? "" : "s"} in the last 24 hours.` : " It has not matched anything in dry run in the last 24 hours."} It switches itself to dry run if it routes ${r.hourly_limit} relays in an hour.`,
      )
    )
      return;
    try {
      await request(`/v1/routing-rules/${r.id}`, {
        method: "PUT",
        body: JSON.stringify(ruleBody({ ...r, mode })),
      });
      ping(`"${r.name}" is now ${MODE_LABEL[mode]}`);
      await loadRouting();
    } catch (err) {
      ping((err as Error).message);
    }
  };
  const moveRoutingRule = async (r: RoutingRule, delta: number) => {
    const ids = routingRules.map((x) => x.id);
    const i = ids.indexOf(r.id),
      j = i + delta;
    if (j < 0 || j >= ids.length) return;
    [ids[i], ids[j]] = [ids[j], ids[i]];
    try {
      await request("/v1/routing-rules/reorder", {
        method: "POST",
        body: JSON.stringify({ ids }),
      });
      await loadRouting();
    } catch (err) {
      ping((err as Error).message);
    }
  };
  const deleteRoutingRule = async (r: RoutingRule) => {
    if (
      !window.confirm(
        `Delete the rule "${r.name}"? Relays it already routed keep their routes.`,
      )
    )
      return;
    try {
      await request(`/v1/routing-rules/${r.id}`, { method: "DELETE" });
      ping("Routing rule deleted");
      await loadRouting();
    } catch (err) {
      ping((err as Error).message);
    }
  };
  const runReplay = async () => {
    if (!ruleEditor) return;
    setRoutingBusy(true);
    try {
      setReplay(
        await request("/v1/routing-rules/replay", {
          method: "POST",
          body: JSON.stringify({
            conditions: ruleBody(ruleEditor).conditions,
            days: replayDays,
          }),
        }),
      );
    } catch (err) {
      ping((err as Error).message);
    } finally {
      setRoutingBusy(false);
    }
  };
  const openWhy = async (rel: Incident) => {
    setWhyRelay(rel);
    setRelayRouting(null);
    setRerouteChoice("");
    setRerouteReason("");
    try {
      setRelayRouting(
        await request(`/v1/incidents/${rel.id}/routing`, { cache: "no-store" }),
      );
    } catch (err) {
      ping((err as Error).message);
    }
  };
  const afterRouteChange = async (rel: Incident) => {
    await refresh();
    await openWhy(rel);
    await viewRelay(rel.id);
  };
  const submitReroute = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!whyRelay || !rerouteChoice) return;
    const name =
      policies.find((p) => p.id === rerouteChoice)?.name || "the chosen route";
    if (
      !window.confirm(
        `Change the route of ${whyRelay.incident_number} to "${name}"? ${whyRelay.status === "triggered" ? "Paging restarts from the first step of the new route." : "The relay is already acknowledged, so nobody is paged now."}`,
      )
    )
      return;
    setRoutingBusy(true);
    try {
      await request(`/v1/incidents/${whyRelay.id}/route`, {
        method: "POST",
        body: JSON.stringify({
          route_id: rerouteChoice,
          reason: rerouteReason,
        }),
      });
      ping(`Route changed to "${name}"`);
      await afterRouteChange(whyRelay);
    } catch (err) {
      ping((err as Error).message);
    } finally {
      setRoutingBusy(false);
    }
  };
  const revertRoute = async () => {
    if (
      !whyRelay ||
      !window.confirm(
        "Undo the last routing change? The relay goes back to the route it had before, which may be none, and paging restarts or stops accordingly.",
      )
    )
      return;
    setRoutingBusy(true);
    try {
      await request(`/v1/incidents/${whyRelay.id}/route/revert`, {
        method: "POST",
      });
      ping("Routing change reverted");
      await afterRouteChange(whyRelay);
    } catch (err) {
      ping((err as Error).message);
    } finally {
      setRoutingBusy(false);
    }
  };
  useEffect(() => {
    if (!selected || !perms || !perms.capabilities.includes("relays.view")) {
      setStormInfo(null);
      return;
    }
    let live = true;
    request(`/v1/incidents/${selected.id}/storm`, { cache: "no-store" })
      .then((r: StormInfo) => {
        if (live) setStormInfo(r);
      })
      .catch(() => {
        if (live) setStormInfo(null);
      });
    return () => {
      live = false;
    };
  }, [selected?.id, perms, request]);
  const newStormEditor = (): StormEditor => ({
    name: "",
    mode: "dry_run",
    conditions: [{ field: "severity", op: "equals", value: "critical" }],
    group_by: "service",
    window_minutes: 10,
    threshold: 10,
    cooldown_minutes: 60,
    route_id: "",
    max_storms_per_hour: 3,
    severity: "auto",
  });
  const editStormRule = (r: StormRule) => {
    setStormReplay(null);
    setStormEditor({
      id: r.id,
      name: r.name,
      mode: r.mode,
      conditions: r.conditions.map((c) => ({ ...c })),
      group_by: r.group_by,
      window_minutes: r.window_minutes,
      threshold: r.threshold,
      cooldown_minutes: r.cooldown_minutes,
      route_id: r.route_id || "",
      max_storms_per_hour: r.max_storms_per_hour,
      severity: r.severity,
    });
  };
  const setStormCondition = (index: number, patch: Partial<RuleCondition>) =>
    setStormEditor((d) =>
      d
        ? {
            ...d,
            conditions: d.conditions.map((c, i) =>
              i === index ? { ...c, ...patch } : c,
            ),
          }
        : d,
    );
  const stormBody = (r: {
    name: string;
    mode: string;
    conditions: RuleCondition[];
    group_by: string;
    window_minutes: number;
    threshold: number;
    cooldown_minutes: number;
    route_id: string | null;
    max_storms_per_hour: number;
    severity: string;
  }) => ({
    name: r.name.trim(),
    mode: r.mode,
    conditions: r.conditions.map((c) => ({
      field: c.field.trim(),
      op: c.op,
      value: c.value.trim(),
    })),
    group_by: r.group_by,
    window_minutes: r.window_minutes,
    threshold: r.threshold,
    cooldown_minutes: r.cooldown_minutes,
    route_id: r.route_id || null,
    max_storms_per_hour: r.max_storms_per_hour,
    severity: r.severity,
  });
  const saveStormRule = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!stormEditor) return;
    if (
      stormEditor.mode === "active" &&
      !window.confirm(
        `Save this storm rule as Active? When ${stormEditor.threshold} matching relays arrive within ${stormEditor.window_minutes} minutes, one storm relay is opened that pages the chosen route. The related relays are not rerouted. It switches itself to dry run if it opens ${stormEditor.max_storms_per_hour} storms in an hour.`,
      )
    )
      return;
    setRoutingBusy(true);
    try {
      if (stormEditor.id)
        await request(`/v1/storm-rules/${stormEditor.id}`, {
          method: "PUT",
          body: JSON.stringify(stormBody(stormEditor)),
        });
      else
        await request("/v1/storm-rules", {
          method: "POST",
          body: JSON.stringify(stormBody(stormEditor)),
        });
      setStormEditor(null);
      setStormReplay(null);
      ping("Storm rule saved");
      await loadRouting();
    } catch (err) {
      ping((err as Error).message);
    } finally {
      setRoutingBusy(false);
    }
  };
  const setStormMode = async (
    r: StormRule,
    mode: "off" | "dry_run" | "active",
  ) => {
    if (mode === r.mode) return;
    if (
      mode === "active" &&
      !window.confirm(
        `Make "${r.name}" Active? From now on ${r.threshold} matching relays within ${r.window_minutes} minutes open one storm relay that pages "${r.route_name || "its route"}". The related relays keep their own routes.${r.stats.would_open_24h ? ` In dry run it would have opened ${r.stats.would_open_24h} storm${r.stats.would_open_24h === 1 ? "" : "s"} in the last 24 hours.` : " It has not opened any storm in dry run in the last 24 hours."}`,
      )
    )
      return;
    try {
      await request(`/v1/storm-rules/${r.id}`, {
        method: "PUT",
        body: JSON.stringify(stormBody({ ...r, mode })),
      });
      ping(`"${r.name}" is now ${MODE_LABEL[mode]}`);
      await loadRouting();
    } catch (err) {
      ping((err as Error).message);
    }
  };
  const deleteStormRule = async (r: StormRule) => {
    if (
      !window.confirm(
        `Delete the storm rule "${r.name}"? Storm relays it already opened stay as they are.`,
      )
    )
      return;
    try {
      await request(`/v1/storm-rules/${r.id}`, { method: "DELETE" });
      ping("Storm rule deleted");
      await loadRouting();
    } catch (err) {
      ping((err as Error).message);
    }
  };
  const runStormReplay = async () => {
    if (!stormEditor) return;
    setRoutingBusy(true);
    try {
      const b = stormBody(stormEditor);
      setStormReplay(
        await request("/v1/storm-rules/replay", {
          method: "POST",
          body: JSON.stringify({
            conditions: b.conditions,
            group_by: b.group_by,
            window_minutes: b.window_minutes,
            threshold: b.threshold,
            cooldown_minutes: b.cooldown_minutes,
            days: stormReplayDays,
          }),
        }),
      );
    } catch (err) {
      ping((err as Error).message);
    } finally {
      setRoutingBusy(false);
    }
  };
  const renderPreview = () => {
    if (!editingConnector) return null;
    let parsed: unknown;
    try {
      parsed = JSON.parse(previewText);
    } catch {
      return <div className="preview-error">This is not valid JSON yet.</div>;
    }
    const r = previewMapping(
      payloadFields,
      editingConnector.severity_map,
      parsed,
      configValues,
      editingConnector.key,
    );
    return (
      <div className="preview-result">
        <table className="preview-table">
          <tbody>
            {(
              [
                "dedup_key",
                "title",
                "description",
                "severity",
                "source",
                "service",
                "status",
                "url",
              ] as const
            ).map((k) => (
              <tr key={k}>
                <th>{k.replace("_", " ")}</th>
                <td>{r.relay[k] || <em>empty</em>}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {r.missing.length > 0 && (
          <div className="preview-error">
            Required fields not found in this payload:{" "}
            {r.missing.map((m) => m.path).join(", ")}
          </div>
        )}
        {r.notes.map((n, i) => (
          <div className="preview-note" key={i}>
            {n}
          </div>
        ))}
        {!r.missing.length && (
          <div className="preview-ok">
            All required fields were found in this payload.
          </div>
        )}
      </div>
    );
  };
  const createKey = async (e: FormEvent) => {
    e.preventDefault();
    try {
      const r = await request("/v1/api-keys", {
        method: "POST",
        body: JSON.stringify({
          name: newKeyName,
          role: newKeyRole,
          expires_at: newKeyExpiry
            ? new Date(newKeyExpiry).toISOString()
            : null,
        }),
      });
      setSecret(r.secret);
      setNewKeyName("");
      setNewKeyExpiry("");
      const list = await request("/v1/api-keys");
      setKeys(list.api_keys || []);
    } catch (err) {
      ping((err as Error).message);
    }
  };
  const revoke = async (id: string) => {
    if (
      !window.confirm("Revoke this key? Any system using it will lose access.")
    )
      return;
    try {
      await request(`/v1/api-keys/${id}`, { method: "DELETE" });
      setKeys(keys.filter((k) => k.id !== id));
      ping("API key revoked");
    } catch (e) {
      ping((e as Error).message);
    }
  };
  const saveKeyExpiry = async (id: string) => {
    try {
      const draft = keyExpiryDrafts[id] ?? "";
      const r = await request(`/v1/api-keys/${id}`, {
        method: "PUT",
        body: JSON.stringify({
          expires_at: draft ? new Date(draft).toISOString() : null,
        }),
      });
      setKeys(keys.map((k) => (k.id === id ? r.api_key : k)));
      ping(draft ? "API key expiration updated" : "API key expiration removed");
    } catch (e) {
      ping((e as Error).message);
    }
  };
  const rotateKey = async (id: string) => {
    if (
      !window.confirm(
        "Replace this API key now? The old key will stop working immediately.",
      )
    )
      return;
    try {
      const r = await request(`/v1/api-keys/${id}/rotate`, { method: "POST" });
      setSecret(r.secret);
      setKeys(keys.map((k) => (k.id === id ? r.api_key : k)));
      if (r.rotated_current_key) {
        setKey(r.secret);
        localStorage.setItem("relayops.key", r.secret);
      }
      ping("API key replaced; copy the new secret now");
    } catch (e) {
      ping((e as Error).message);
    }
  };
  const loadManagedTenantKeys = async (target: TenantRecord) => {
    setManagedTenant(target);
    setTenantMenu(null);
    setManagedTenantSecret("");
    setManagedExpiryDrafts({});
    try {
      const r = await request(`/v1/tenants/${target.id}/api-keys`);
      setManagedTenantKeys(r.api_keys || []);
    } catch (e) {
      ping((e as Error).message);
    }
  };
  const refreshManagedTenantKeys = async () => {
    if (!managedTenant) return;
    const r = await request(`/v1/tenants/${managedTenant.id}/api-keys`);
    setManagedTenantKeys(r.api_keys || []);
  };
  const saveManagedExpiration = async (id: string) => {
    if (!managedTenant) return;
    try {
      const draft = managedExpiryDrafts[id] ?? "";
      const r = await request(
        `/v1/tenants/${managedTenant.id}/api-keys/${id}`,
        {
          method: "PUT",
          body: JSON.stringify({
            expires_at: draft ? new Date(draft).toISOString() : null,
          }),
        },
      );
      setManagedTenantKeys(
        managedTenantKeys.map((k) => (k.id === id ? r.api_key : k)),
      );
      ping(
        draft
          ? "Tenant API key expiration updated"
          : "Tenant API key expiration removed",
      );
    } catch (e) {
      ping((e as Error).message);
    }
  };
  const rotateManagedKey = async (id: string) => {
    if (
      !managedTenant ||
      !window.confirm(
        "Replace this tenant API key? Its old value will stop working immediately.",
      )
    )
      return;
    try {
      const r = await request(
        `/v1/tenants/${managedTenant.id}/api-keys/${id}/rotate`,
        { method: "POST" },
      );
      setManagedTenantSecret(r.secret);
      await refreshManagedTenantKeys();
      ping("Tenant key replaced; copy the new secret now");
    } catch (e) {
      ping((e as Error).message);
    }
  };
  const revokeManagedKey = async (id: string) => {
    if (
      !managedTenant ||
      !window.confirm(
        "Revoke this tenant API key now? Services using it will lose access.",
      )
    )
      return;
    try {
      await request(`/v1/tenants/${managedTenant.id}/api-keys/${id}`, {
        method: "DELETE",
      });
      await refreshManagedTenantKeys();
      ping("Tenant API key revoked");
    } catch (e) {
      ping((e as Error).message);
    }
  };
  const chartGeometry = useMemo(() => {
    const width = 720,
      height = 190,
      pad = 34,
      max = Math.max(1, ...chartPoints.map((p) => p.total));
    const coords = chartPoints.map((p, i) => ({
      x:
        chartPoints.length < 2
          ? pad + (width - pad * 2) / 2
          : pad + (i * (width - pad * 2)) / (chartPoints.length - 1),
      y: height - pad - (p.total / max) * (height - pad * 2),
    }));
    return {
      width,
      height,
      pad,
      coords,
      path: coords.map((p, i) => `${i ? "L" : "M"}${p.x},${p.y}`).join(" "),
      max,
    };
  }, [chartPoints]);
  const authModeForm =
    loginMode === "recover" ? (
      <form className="auth-form" onSubmit={submitRecovery}>
        <p>
          Reset an existing tenant login with its owner API key. Active sessions
          for that account will be revoked.
        </p>
        <label className="field">
          Tenant owner API key
          <input
            required
            type="password"
            value={bootstrapKey}
            onChange={(e) => setBootstrapKey(e.target.value)}
            autoComplete="off"
          />
        </label>
        <label className="field">
          Account email
          <input
            required
            type="email"
            value={loginEmail}
            onChange={(e) => setLoginEmail(e.target.value)}
            autoComplete="username"
          />
        </label>
        <label className="field">
          New password (12 characters minimum)
          <input
            required
            type="password"
            minLength={12}
            maxLength={1024}
            value={loginPassword}
            onChange={(e) => setLoginPassword(e.target.value)}
            autoComplete="new-password"
          />
        </label>
        {authError && <div className="warning">{authError}</div>}
        <button className="btn primary" disabled={authBusy}>
          {authBusy ? "Resetting…" : "Reset password"}
        </button>
      </form>
    ) : loginMode === "login" ? (
      <form className="auth-form" onSubmit={submitLogin}>
        <label className="field">
          Tenant slug
          <input
            required
            value={loginTenant}
            onChange={(e) => setLoginTenant(e.target.value)}
            placeholder="acme"
            autoComplete="organization"
          />
        </label>
        <label className="field">
          Email
          <input
            required
            type="email"
            value={loginEmail}
            onChange={(e) => setLoginEmail(e.target.value)}
            autoComplete="username"
          />
        </label>
        <label className="field">
          Password
          <input
            required
            type="password"
            value={loginPassword}
            onChange={(e) => setLoginPassword(e.target.value)}
            autoComplete="current-password"
          />
        </label>
        {authError && <div className="warning">{authError}</div>}
        <button className="btn primary" disabled={authBusy}>
          {authBusy ? "Signing in…" : "Sign in"}
        </button>
      </form>
    ) : (
      <form className="auth-form" onSubmit={submitSetup}>
        <p>
          Create the tenant’s first owner login. The tenant API key is used once
          to authorize setup and is not saved.
        </p>
        <label className="field">
          Tenant API key
          <input
            required
            type="password"
            value={bootstrapKey}
            onChange={(e) => setBootstrapKey(e.target.value)}
            autoComplete="off"
          />
        </label>
        <label className="field">
          Display name
          <input
            required
            maxLength={120}
            value={loginName}
            onChange={(e) => setLoginName(e.target.value)}
          />
        </label>
        <label className="field">
          Email
          <input
            required
            type="email"
            value={loginEmail}
            onChange={(e) => setLoginEmail(e.target.value)}
            autoComplete="username"
          />
        </label>
        <label className="field">
          Password (12 characters minimum)
          <input
            required
            type="password"
            minLength={12}
            maxLength={1024}
            value={loginPassword}
            onChange={(e) => setLoginPassword(e.target.value)}
            autoComplete="new-password"
          />
        </label>
        {authError && <div className="warning">{authError}</div>}
        <button className="btn primary" disabled={authBusy}>
          {authBusy ? "Creating account…" : "Create owner login"}
        </button>
      </form>
    );
  if (!authReady)
    return (
      <div className="auth-screen">
        <section className="auth-card">
          <div className="logo">R</div>
          <h1>RelayOps</h1>
          <p>Checking your sign-in session…</p>
        </section>
      </div>
    );
  if (loginRequired)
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
              First-time setup
            </button>
            <button
              type="button"
              className={loginMode === "recover" ? "selected" : ""}
              onClick={() => {
                setLoginMode("recover");
                setAuthError("");
              }}
            >
              Recover access
            </button>
          </div>
          {authModeForm}
        </section>
      </div>
    );
  const active = rows.filter((x) => x.status !== "resolved"),
    critical = active.filter((x) => x.severity === "critical").length,
    acked = active.filter((x) => x.status === "acknowledged").length,
    resolved = rows.filter(
      (x) =>
        x.status === "resolved" &&
        new Date(x.updated_at).toDateString() === new Date().toDateString(),
    ).length;
  return (
    <div
      className={`appframe nav-${navPosition} ${navCollapsed ? "nav-collapsed" : ""}`}
    >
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
            aria-label={
              navCollapsed ? "Expand navigation" : "Collapse navigation"
            }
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
              title={
                navGroupsClosed.includes("Operations")
                  ? "Show Operations"
                  : "Hide Operations"
              }
              onClick={() => toggleNavGroup("Operations")}
            >
              <span>Operations</span>
              <i aria-hidden="true">
                {navGroupsClosed.includes("Operations") ? "▸" : "▾"}
              </i>
            </button>
            <div
              className="navgroup-items"
              hidden={navGroupsClosed.includes("Operations")}
            >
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
              title={
                navGroupsClosed.includes("Insights")
                  ? "Show Insights"
                  : "Hide Insights"
              }
              onClick={() => toggleNavGroup("Insights")}
            >
              <span>Insights</span>
              <i aria-hidden="true">
                {navGroupsClosed.includes("Insights") ? "▸" : "▾"}
              </i>
            </button>
            <div
              className="navgroup-items"
              hidden={navGroupsClosed.includes("Insights")}
            >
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
              title={
                navGroupsClosed.includes("People")
                  ? "Show People"
                  : "Hide People"
              }
              onClick={() => toggleNavGroup("People")}
            >
              <span>People</span>
              <i aria-hidden="true">
                {navGroupsClosed.includes("People") ? "▸" : "▾"}
              </i>
            </button>
            <div
              className="navgroup-items"
              hidden={navGroupsClosed.includes("People")}
            >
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
        {(can("routes.manage") ||
          can("routing.view") ||
          can("deliveries.view") ||
          can("connections.manage")) && (
          <>
            <button
              type="button"
              className="navgroup"
              aria-expanded={!navGroupsClosed.includes("Routing")}
              title={
                navGroupsClosed.includes("Routing")
                  ? "Show Routing"
                  : "Hide Routing"
              }
              onClick={() => toggleNavGroup("Routing")}
            >
              <span>Routing</span>
              <i aria-hidden="true">
                {navGroupsClosed.includes("Routing") ? "▸" : "▾"}
              </i>
            </button>
            <div
              className="navgroup-items"
              hidden={navGroupsClosed.includes("Routing")}
            >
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
          title={
            navGroupsClosed.includes("Administration")
              ? "Show Administration"
              : "Hide Administration"
          }
          onClick={() => toggleNavGroup("Administration")}
        >
          <span>Administration</span>
          <i aria-hidden="true">
            {navGroupsClosed.includes("Administration") ? "▸" : "▾"}
          </i>
        </button>
        <div
          className="navgroup-items"
          hidden={navGroupsClosed.includes("Administration")}
        >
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
              title="Account & sessions"
              onClick={openAccountPage}
            >
              ♙ <span>Account & sessions</span>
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
      <main className="shell">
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
        {role && !perms && permsFailed && (
          <div className="notice">
            Could not load your permissions, so the menu is hidden.{" "}
            <button
              type="button"
              className="linklike"
              onClick={() => refresh()}
            >
              Retry
            </button>
          </div>
        )}
        {page === "incidents" && perms && !can("relays.view") && (
          <section className="panel">
            <div className="empty">
              Your role does not have permission to see relays. An owner can
              change this under Roles & permissions.
            </div>
          </section>
        )}
        {page === "incidents" && can("relays.view") && (
          <>
            <section className="heading">
              <div>
                <h2>Relay desk</h2>
                <p>
                  Review relays, respond, and confirm your notification flow.
                </p>
              </div>
              <div className="refresh-control">
                <span className="refresh-time">
                  {refreshing
                    ? "Refreshing…"
                    : lastUpdated
                      ? `Updated ${lastUpdated}`
                      : "Not refreshed yet"}
                </span>
                <button className="btn" disabled={refreshing} onClick={refresh}>
                  {refreshing ? "↻ Refreshing" : "↻ Refresh"}
                </button>
              </div>
            </section>
            {(() => {
              const mine = assignRequests.filter(
                (q) => !!myResp?.handle && q.assignee === myResp.handle,
              );
              const waiting = assignRequests.filter((q) => !mine.includes(q));
              const toMe = spikes.filter((sp) =>
                myResp?.handle
                  ? sp.team_lead === myResp.handle
                  : role === "owner",
              );
              const sent = spikes.filter((sp) => !toMe.includes(sp));
              if (
                !mine.length &&
                !waiting.length &&
                !toMe.length &&
                !sent.length
              )
                return null;
              return (
                <section
                  className="attention"
                  aria-label="Needs your attention"
                >
                  <h3>Needs your attention</h3>
                  {mine.map((q) => (
                    <div className="attention-row" key={q.id}>
                      <span>
                        <strong>{q.requested_by}</strong> asked you to take{" "}
                        <button
                          className="linklike"
                          onClick={() => viewRelay(q.incident_id)}
                        >
                          {q.incident_number}
                        </button>{" "}
                        — {q.title}
                        {q.note ? ` (“${q.note}”)` : ""}
                      </span>
                      <button
                        className="btn primary"
                        onClick={() => answerRequest(q, true)}
                      >
                        Accept
                      </button>
                      <button
                        className="btn"
                        onClick={() => answerRequest(q, false)}
                      >
                        Decline
                      </button>
                    </div>
                  ))}
                  {toMe.map((sp) => (
                    <div className="attention-row" key={sp.id}>
                      <span>
                        <strong>{sp.raised_by}</strong> says{" "}
                        <button
                          className="linklike"
                          onClick={() => viewRelay(sp.incident_id)}
                        >
                          {sp.incident_number}
                        </button>{" "}
                        was assigned by mistake: “{sp.reason}”
                      </span>
                      <button
                        className="btn primary"
                        onClick={() => setSpikeAnswer(sp)}
                      >
                        Answer spike
                      </button>
                    </div>
                  ))}
                  {waiting.map((q) => (
                    <div className="attention-row" key={q.id}>
                      <span>
                        Waiting for <strong>{q.assignee}</strong> to accept{" "}
                        <button
                          className="linklike"
                          onClick={() => viewRelay(q.incident_id)}
                        >
                          {q.incident_number}
                        </button>{" "}
                        — {q.title}
                      </span>
                      <button
                        className="btn"
                        onClick={() => viewRelay(q.incident_id)}
                      >
                        View
                      </button>
                    </div>
                  ))}
                  {sent.map((sp) => (
                    <div className="attention-row" key={sp.id}>
                      <span>
                        Spike on{" "}
                        <button
                          className="linklike"
                          onClick={() => viewRelay(sp.incident_id)}
                        >
                          {sp.incident_number}
                        </button>{" "}
                        is waiting for team lead <strong>{sp.team_lead}</strong>
                      </span>
                      <button
                        className="btn"
                        onClick={() => viewRelay(sp.incident_id)}
                      >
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
                          setIncidentMenu({
                            incident: x,
                            x: e.clientX,
                            y: e.clientY,
                          });
                        }}
                      >
                        <div>
                          <div className="title">{x.title}</div>
                          <div className="sub">
                            {x.incident_number} ·{" "}
                            {x.service || x.source || x.dedup_key} ·{" "}
                            {x.assignee
                              ? `assigned to ${x.assignee}`
                              : "unassigned"}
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
                        <span
                          data-audit-ok
                          className={`time status ${x.status}`}
                        >
                          {pretty(x.updated_at)}
                        </span>
                      </div>
                    ))
                  ) : (
                    <div className="empty">No relays match these filters.</div>
                  )}
                  <div className="pager">
                    <span>
                      {queryInput.trim()
                        ? `${matchingIncidents} matching relays · `
                        : ""}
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
                            localStorage.setItem(
                              "relayops.pageSize",
                              String(n),
                            );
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
                        {canRespond &&
                          selected.status !== "acknowledged" &&
                          selected.status !== "resolved" && (
                            <button
                              className="btn primary"
                              onClick={() => act("acknowledge")}
                            >
                              Acknowledge
                            </button>
                          )}
                        {canRespond && selected.status !== "resolved" && (
                          <button
                            className="btn"
                            onClick={() => act("resolve")}
                          >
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
                            <button
                              className="btn"
                              onClick={() => setSpikeTarget(selected)}
                            >
                              Raise spike
                            </button>
                          )}
                      </div>
                      <p className="description">
                        {selected.description || "No description provided."}
                      </p>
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
                          {stormInfo.role === "member" &&
                            stormInfo.storm.incident_id && (
                              <button
                                type="button"
                                className="btn"
                                onClick={() =>
                                  viewRelay(stormInfo.storm!.incident_id!)
                                }
                              >
                                Open the storm relay
                              </button>
                            )}
                          <details className="intel-card group-card">
                            <summary>
                              {stormInfo.role === "parent"
                                ? "Related relays"
                                : "Other relays in this storm"}{" "}
                              (
                              {
                                stormInfo.members.filter(
                                  (m) => m.id !== selected.id,
                                ).length
                              }
                              )
                            </summary>
                            <ul className="intel-members">
                              {stormInfo.members
                                .filter((m) => m.id !== selected.id)
                                .map((m) => (
                                  <li key={m.id}>
                                    <button
                                      type="button"
                                      className="linklike"
                                      onClick={() => viewRelay(m.id)}
                                    >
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
                            ? policies.find(
                                (p) => p.id === selected.escalation_policy_id,
                              )?.name || "A relay route"
                            : "No route"}{" "}
                          <button
                            type="button"
                            className="linklike"
                            onClick={() => openWhy(selected)}
                          >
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
                          <strong>{a.kind.replace(/_/g, " ")}</strong> ·{" "}
                          {a.actor}
                          {a.note ? ` — ${a.note}` : ""}
                          <time>{pretty(a.created_at)}</time>
                        </div>
                      ))}
                    </>
                  ) : (
                    <div className="empty">
                      Select a relay to view details and its response timeline.
                    </div>
                  )}
                </aside>
              </div>
            </section>
          </>
        )}
        {page === "intelligence" && (
          <section className="panel settings-page intelligence-page">
            <div className="heading">
              <div>
                <h2>Relay intelligence</h2>
                <p>
                  Finds duplicate relays, groups related ones, and flags unusual
                  activity. Everything here is a suggestion: nothing changes
                  until you act on it. Matching compares wording, not meaning,
                  so it will miss relays that describe the same problem in
                  different words.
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
                      onChange={(e) =>
                        setIntelSens(
                          e.target.value as "strict" | "balanced" | "loose",
                        )
                      }
                    >
                      <option value="strict">Strict</option>
                      <option value="balanced">Balanced</option>
                      <option value="loose">Loose</option>
                    </select>
                  </label>
                )}
                <button
                  className="btn"
                  disabled={intelBusy}
                  onClick={() => loadIntelligence()}
                >
                  {intelBusy ? "Scanning…" : "↻ Rescan"}
                </button>
              </div>
            </div>
            <div
              className="seg tabs"
              role="tablist"
              aria-label="Intelligence views"
            >
              {(
                [
                  [
                    "duplicates",
                    "Duplicates",
                    dupes
                      ? dupes.clusters.filter(
                          (c) => !dismissed.includes(clusterKey(c)),
                        ).length
                      : null,
                  ],
                  [
                    "groups",
                    "Groups",
                    groupsRes ? groupsRes.groups.length : null,
                  ],
                  [
                    "anomalies",
                    "Anomalies",
                    anomalyRes ? anomalyRes.anomalies.length : null,
                  ],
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
                  Relays with the same service and near-identical titles,
                  created close together, with identical numbers. Different
                  hosts or values are never suggested as duplicates. Merging
                  hides the duplicates and stops their escalation; nothing is
                  deleted and you can unmerge.
                </p>
                {!dupes ? (
                  <div className="empty">Scanning…</div>
                ) : (
                  (() => {
                    const visibleClusters = dupes.clusters.filter(
                      (c) => !dismissed.includes(clusterKey(c)),
                    );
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
                                    <button
                                      type="button"
                                      className="linklike"
                                      onClick={() => viewRelay(c.primary.id)}
                                    >
                                      {c.primary.incident_number}
                                    </button>{" "}
                                    · {c.primary.service || "no service"} ·{" "}
                                    {c.primary.severity} · the earliest of{" "}
                                    {c.duplicates.length + 1}
                                  </small>
                                </div>
                                <div className="intel-actions">
                                  <button
                                    className="btn primary"
                                    disabled={!canRespond || intelBusy}
                                    title={
                                      !canRespond
                                        ? "Your role does not have this permission"
                                        : undefined
                                    }
                                    onClick={() => mergeCluster(c)}
                                  >
                                    Merge {c.duplicates.length} into{" "}
                                    {c.primary.incident_number}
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
                                    <button
                                      type="button"
                                      className="linklike"
                                      onClick={() => viewRelay(d.relay.id)}
                                    >
                                      {d.relay.incident_number}
                                    </button>
                                    <span>{d.relay.title}</span>
                                    <small>
                                      {d.relay.source || "no source"} ·{" "}
                                      {Math.round(d.similarity * 100)}% alike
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
                                <button
                                  type="button"
                                  className="linklike"
                                  onClick={restoreDismissed}
                                >
                                  Show {dismissed.length} dismissed
                                </button>
                              </>
                            )}
                          </div>
                        )}
                        {visibleClusters.length > 0 && dismissed.length > 0 && (
                          <button
                            type="button"
                            className="btn"
                            onClick={restoreDismissed}
                          >
                            Show {dismissed.length} dismissed suggestion
                            {dismissed.length > 1 ? "s" : ""}
                          </button>
                        )}
                        <h3 className="intel-sub">Recently merged</h3>
                        {mergedList.length ? (
                          <ul className="intel-members merged">
                            {mergedList.map((m) => (
                              <li key={m.id}>
                                <button
                                  type="button"
                                  className="linklike"
                                  onClick={() => viewRelay(m.id)}
                                >
                                  {m.incident_number}
                                </button>
                                <span>
                                  {m.title}
                                  <small>
                                    {" "}
                                    merged into{" "}
                                    <button
                                      type="button"
                                      className="linklike"
                                      onClick={() => viewRelay(m.merged_into)}
                                    >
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
                          <div className="empty">
                            Nothing merged in the last 7 days.
                          </div>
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
                  <div
                    className="seg"
                    role="group"
                    aria-label="Grouping method"
                  >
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
                      {groupsRes.scanned} open relays scanned ·{" "}
                      {groupsRes.groups.length} group
                      {groupsRes.groups.length === 1 ? "" : "s"} ·{" "}
                      {groupsRes.ungrouped} not in any group
                    </div>
                    {groupsRes.groups.length ? (
                      groupsRes.groups.map((g, gi) => (
                        <details
                          className="intel-card group-card"
                          key={`${g.kind}-${gi}-${g.label}`}
                        >
                          <summary>
                            <strong>{g.label}</strong>
                            <small>
                              {g.size} relays · {severityMix(g.relays)}
                              {g.kind === "rules" && g.rule_name
                                ? ` · rule: ${g.rule_name}`
                                : ""}
                            </small>
                          </summary>
                          <ul className="intel-members">
                            {g.relays.map((r) => (
                              <li key={r.id}>
                                <button
                                  type="button"
                                  className="linklike"
                                  onClick={() => viewRelay(r.id)}
                                >
                                  {r.incident_number}
                                </button>
                                <span>{r.title}</span>
                                <small>
                                  {r.severity} · {r.status} ·{" "}
                                  {r.assignee || "unassigned"}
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
                            <button
                              type="button"
                              className="linklike"
                              onClick={openRules}
                            >
                              {can("intelligence.rules")
                                ? "Add a rule"
                                : "View rules"}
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
                  Looks for sudden spikes in relay volume by source or service
                  (compared with the previous 7 days), relays left
                  unacknowledged far longer than usual, and relays unlike
                  anything seen in the last 30 days.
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
                        <article
                          className={`intel-card anomaly ${a.severity}`}
                          key={`${a.kind}-${i}-${a.subject}`}
                        >
                          <div className="intel-card-head">
                            <div>
                              <strong>{a.title}</strong>
                              <small>
                                {a.kind === "volume"
                                  ? "Volume spike"
                                  : a.kind === "slow_ack"
                                    ? "Slow acknowledgement"
                                    : "Unfamiliar relay"}{" "}
                                ·{" "}
                                {a.severity === "high"
                                  ? "needs attention"
                                  : "worth a look"}
                              </small>
                              <p>{a.detail}</p>
                              {a.kind !== "volume" && (
                                <small className="intel-subject">
                                  {a.subject}
                                </small>
                              )}
                            </div>
                            <div className="intel-actions">
                              {a.kind === "volume" ? (
                                <button
                                  className="btn primary"
                                  onClick={() => goDeskSearch(a.subject)}
                                >
                                  Show relays from {a.subject}
                                </button>
                              ) : (
                                a.relay && (
                                  <button
                                    className="btn primary"
                                    onClick={() => viewRelay(a.relay!.id)}
                                  >
                                    View {a.relay.incident_number}
                                  </button>
                                )
                              )}
                            </div>
                          </div>
                        </article>
                      ))
                    ) : (
                      <div className="empty">
                        No anomalies found. Activity looks normal for this
                        period.
                      </div>
                    )}
                  </>
                )}
              </div>
            )}
          </section>
        )}
        {page === "permissions" && (
          <section className="panel settings-page permissions-page">
            <div className="heading">
              <div>
                <h2>Roles & permissions</h2>
                <p>
                  Choose what each role can do. The API enforces these
                  permissions, and the interface shows only what a role is
                  allowed to use. Owners always have every permission.{" "}
                  {can("permissions.manage")
                    ? "Changes take effect within a few seconds."
                    : "Only owners can change them."}
                </p>
              </div>
              <div className="refresh-control">
                <button
                  className="btn primary"
                  disabled={permBusy || !Object.keys(permDraft).length}
                  title={
                    !Object.keys(permDraft).length
                      ? "No changes to save"
                      : undefined
                  }
                  onClick={savePermissions}
                >
                  Save changes
                  {Object.keys(permDraft).length
                    ? ` (${Object.keys(permDraft).length})`
                    : ""}
                </button>
                <button
                  className="btn"
                  disabled={!Object.keys(permDraft).length}
                  title={
                    !Object.keys(permDraft).length
                      ? "No unsaved changes"
                      : undefined
                  }
                  onClick={() => setPermDraft({})}
                >
                  Discard
                </button>
                <button
                  className="btn danger"
                  disabled={permBusy || !can("permissions.manage")}
                  title={
                    !can("permissions.manage")
                      ? "Your role does not have this permission"
                      : "Remove every custom change"
                  }
                  onClick={resetPermissions}
                >
                  Reset to defaults
                </button>
              </div>
            </div>
            {!permMatrix ? (
              <div className="empty">Loading…</div>
            ) : (
              <>
                {(() => {
                  const previewRole = permViewAs;
                  const held = permMatrix.capabilities.filter((c) =>
                    cellValue(c, previewRole),
                  );
                  const menu = held.flatMap((c) =>
                    c.ui
                      .filter((u) => u.startsWith("nav:"))
                      .map((u) => u.slice(4)),
                  );
                  const features = held.flatMap((c) =>
                    c.ui.filter((u) => !u.startsWith("nav:")),
                  );
                  return (
                    <div className="perm-preview">
                      <label className="rows-per-page">
                        Preview as{" "}
                        <select
                          className="control"
                          aria-label="Preview as role"
                          value={previewRole}
                          onChange={(e) => setPermViewAs(e.target.value)}
                        >
                          {permMatrix.roles.map((r) => (
                            <option key={r} value={r}>
                              {r}
                            </option>
                          ))}
                        </select>
                      </label>
                      <div>
                        <strong>Menu items</strong>
                        <p>{menu.length ? menu.join(" · ") : "None"}</p>
                        <strong>Other features</strong>
                        <p>{features.length ? features.join(" · ") : "None"}</p>
                      </div>
                    </div>
                  );
                })()}
                <div className="chart-scroll">
                  <table className="perf-table perm-table">
                    <thead>
                      <tr>
                        <th>Capability</th>
                        {permMatrix.roles.map((r) => (
                          <th key={r}>{r}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {Array.from(
                        new Set(permMatrix.capabilities.map((c) => c.group)),
                      ).map((group) => (
                        <Fragment key={group}>
                          <tr className="perm-group">
                            <th colSpan={permMatrix.roles.length + 1}>
                              {group}
                            </th>
                          </tr>
                          {permMatrix.capabilities
                            .filter((c) => c.group === group)
                            .map((c) => (
                              <tr key={c.id}>
                                <td>
                                  <details className="perm-detail">
                                    <summary>
                                      <strong>{c.label}</strong>
                                      {c.sensitive && (
                                        <span className="meta-label">
                                          sensitive
                                        </span>
                                      )}
                                      <small>{c.description}</small>
                                    </summary>
                                    <div className="perm-mapping">
                                      <div>
                                        <strong>API calls it allows</strong>
                                        <ul>
                                          {c.api.map((a) => (
                                            <li key={a}>
                                              <code>{a}</code>
                                            </li>
                                          ))}
                                        </ul>
                                      </div>
                                      <div>
                                        <strong>Interface it controls</strong>
                                        <ul>
                                          {c.ui.map((u) => (
                                            <li key={u}>
                                              {u.startsWith("nav:")
                                                ? `Menu item: ${u.slice(4)}`
                                                : u}
                                            </li>
                                          ))}
                                        </ul>
                                      </div>
                                      {c.requires.length > 0 && (
                                        <div>
                                          <strong>Works fully only with</strong>
                                          <ul>
                                            {c.requires.map((q) => (
                                              <li key={q}>
                                                {permMatrix.capabilities.find(
                                                  (x) => x.id === q,
                                                )?.label || q}
                                              </li>
                                            ))}
                                          </ul>
                                        </div>
                                      )}
                                    </div>
                                  </details>
                                  {permMatrix.roles
                                    .filter(
                                      (r) =>
                                        r !== "owner" &&
                                        cellValue(c, r) &&
                                        missingNeeds(c, r).length > 0,
                                    )
                                    .map((r) => (
                                      <small className="perm-warning" key={r}>
                                        {r} also needs:{" "}
                                        {missingNeeds(c, r).join(", ")}
                                      </small>
                                    ))}
                                </td>
                                {permMatrix.roles.map((r) => {
                                  const k = `${r}|${c.id}`;
                                  const editable =
                                    r !== "owner" &&
                                    c.editable_roles.includes(r) &&
                                    can("permissions.manage");
                                  const why =
                                    r === "owner"
                                      ? "Owners always have every permission"
                                      : !c.editable_roles.includes(r)
                                        ? "This cannot be changed for this role"
                                        : !can("permissions.manage")
                                          ? "Only owners can change permissions"
                                          : undefined;
                                  return (
                                    <td
                                      key={r}
                                      className={`perm-cell ${k in permDraft ? "pending" : cellValue(c, r) !== c.defaults[r] ? "changed" : ""}`}
                                    >
                                      <input
                                        type="checkbox"
                                        checked={cellValue(c, r)}
                                        disabled={!editable}
                                        title={
                                          why ||
                                          (cellValue(c, r)
                                            ? "Allowed. Click to remove."
                                            : "Not allowed. Click to allow.")
                                        }
                                        aria-label={`${r}: ${c.label}`}
                                        onChange={() => toggleCell(c, r)}
                                      />
                                    </td>
                                  );
                                })}
                              </tr>
                            ))}
                        </Fragment>
                      ))}
                    </tbody>
                  </table>
                </div>
                <p className="intel-help">
                  Highlighted cells differ from the defaults.{" "}
                  {permMatrix.overrides.length} custom change
                  {permMatrix.overrides.length === 1 ? "" : "s"} saved.
                </p>
              </>
            )}
          </section>
        )}
        {page === "routingrules" && can("routing.view") && (
          <section className="panel settings-page routing-page">
            <div className="heading">
              <div>
                <h2>Routing rules</h2>
                <p>
                  A rule gives a route to new relays that arrive without one, so
                  nothing that matches goes unpaged. A rule never replaces a
                  route the sender chose. Start in <strong>Dry run</strong>: it
                  records what it would have done and changes nothing. A rule
                  that routes too many relays in an hour switches itself back to
                  dry run and notifies the owners.
                </p>
              </div>
              <div className="refresh-control">
                <button
                  className="btn"
                  disabled={routingBusy}
                  onClick={() => loadRouting()}
                >
                  {routingBusy ? "Loading…" : "↻ Refresh"}
                </button>
                <button
                  className="btn primary"
                  disabled={!can("routing.manage")}
                  title={
                    !can("routing.manage")
                      ? "Your role does not have this permission"
                      : undefined
                  }
                  onClick={() => {
                    setReplay(null);
                    setRuleEditor(newRuleEditor());
                  }}
                >
                  ＋ New rule
                </button>
              </div>
            </div>
            {notices.length > 0 && (
              <div className="notice-list">
                <h3>Notices for owners</h3>
                {notices.slice(0, 5).map((n) => (
                  <div className={`owner-notice ${n.kind}`} key={n.id}>
                    <strong>{n.subject.replace("[RelayOps] ", "")}</strong>
                    <small>
                      {fmtWhen(n.created_at)} ·{" "}
                      {n.status === "sent"
                        ? "e-mailed to the owners"
                        : n.status === "pending"
                          ? "e-mail pending"
                          : `not e-mailed${n.last_error ? `: ${n.last_error}` : ""}`}
                    </small>
                    <p>{n.body}</p>
                  </div>
                ))}
              </div>
            )}
            {routingRules.length ? (
              <ol className="rule-list routing-list">
                {routingRules.map((r, i) => (
                  <li key={r.id} className={`rule-card ${r.mode}`}>
                    <div className="rule-main">
                      <strong>{r.name}</strong>
                      <small>When {describeConditions(r.conditions)}</small>
                      <small>
                        {r.route_id ? (
                          <>
                            Gives the relay:{" "}
                            <strong>{r.route_name || "a relay route"}</strong>
                          </>
                        ) : (
                          <span className="perm-warning">
                            Its route was deleted, so it cannot apply. Edit it
                            to choose another.
                          </span>
                        )}
                      </small>
                      <small>
                        Last 24 hours: {r.stats.applied_24h} applied ·{" "}
                        {r.stats.would_apply_24h} would apply ·{" "}
                        {r.stats.failed_24h} failed · this hour{" "}
                        {r.stats.applied_1h} of {r.hourly_limit} allowed
                      </small>
                      {r.tripped_at && r.mode !== "active" && (
                        <small className="perm-warning">
                          Switched to dry run by the circuit breaker on{" "}
                          {fmtWhen(r.tripped_at)}.
                        </small>
                      )}
                    </div>
                    <div className="rule-actions">
                      <label className="rows-per-page">
                        Mode{" "}
                        <select
                          className="control"
                          aria-label={`Mode of ${r.name}`}
                          value={r.mode}
                          disabled={!can("routing.manage")}
                          title={
                            !can("routing.manage")
                              ? "Your role does not have this permission"
                              : undefined
                          }
                          onChange={(e) =>
                            setRuleMode(
                              r,
                              e.target.value as "off" | "dry_run" | "active",
                            )
                          }
                        >
                          <option value="off">Off</option>
                          <option value="dry_run">Dry run</option>
                          <option value="active">Active</option>
                        </select>
                      </label>
                      <button
                        type="button"
                        className="btn"
                        disabled={!can("routing.manage") || i === 0}
                        title={
                          !can("routing.manage")
                            ? "Your role does not have this permission"
                            : i === 0
                              ? "Already first"
                              : "Check this rule earlier"
                        }
                        onClick={() => moveRoutingRule(r, -1)}
                        aria-label={`Move ${r.name} earlier`}
                      >
                        ↑
                      </button>
                      <button
                        type="button"
                        className="btn"
                        disabled={
                          !can("routing.manage") ||
                          i === routingRules.length - 1
                        }
                        title={
                          !can("routing.manage")
                            ? "Your role does not have this permission"
                            : i === routingRules.length - 1
                              ? "Already last"
                              : "Check this rule later"
                        }
                        onClick={() => moveRoutingRule(r, 1)}
                        aria-label={`Move ${r.name} later`}
                      >
                        ↓
                      </button>
                      <button
                        type="button"
                        className="btn"
                        disabled={!can("routing.manage")}
                        title={
                          !can("routing.manage")
                            ? "Your role does not have this permission"
                            : undefined
                        }
                        onClick={() => editRule(r)}
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        className="btn danger"
                        disabled={!can("routing.manage")}
                        title={
                          !can("routing.manage")
                            ? "Your role does not have this permission"
                            : undefined
                        }
                        onClick={() => deleteRoutingRule(r)}
                      >
                        Delete
                      </button>
                    </div>
                  </li>
                ))}
              </ol>
            ) : (
              <div className="empty">
                No routing rules yet. Relays without a route are not paged until
                someone assigns one.
              </div>
            )}
            <div className="heading">
              <div>
                <h3>Storm rules</h3>
                <p>
                  When many matching relays arrive together, open{" "}
                  <strong>one storm relay</strong> that pages a broader route
                  once. The related relays are <strong>not</strong> rerouted:
                  they keep their own routes and keep paging, and are grouped
                  under the storm relay. A storm stays open while matching
                  relays keep arriving, and closes when it goes quiet or its
                  relay is resolved.
                </p>
              </div>
              <div className="refresh-control">
                <button
                  className="btn primary"
                  disabled={!can("routing.manage")}
                  title={
                    !can("routing.manage")
                      ? "Your role does not have this permission"
                      : undefined
                  }
                  onClick={() => {
                    setStormReplay(null);
                    setStormEditor(newStormEditor());
                  }}
                >
                  ＋ New storm rule
                </button>
              </div>
            </div>
            {stormRules.length ? (
              <ol className="rule-list routing-list">
                {stormRules.map((r) => (
                  <li key={r.id} className={`rule-card ${r.mode}`}>
                    <div className="rule-main">
                      <strong>{r.name}</strong>
                      <small>When {describeConditions(r.conditions)}</small>
                      <small>
                        {r.threshold} or more within {r.window_minutes} minutes
                        {r.group_by !== "none"
                          ? `, counted separately for each ${r.group_by}`
                          : ""}{" "}
                        opens a storm relay that pages{" "}
                        {r.route_id ? (
                          <strong>{r.route_name || "a relay route"}</strong>
                        ) : (
                          <span className="perm-warning">
                            no route (its route was deleted)
                          </span>
                        )}
                      </small>
                      <small>
                        Last 24 hours: {r.stats.storms_24h} opened ·{" "}
                        {r.stats.would_open_24h} would open (dry run) ·{" "}
                        {r.stats.relays_24h} relays grouped · at most{" "}
                        {r.max_storms_per_hour} per hour
                      </small>
                      {r.tripped_at && r.mode !== "active" && (
                        <small className="perm-warning">
                          Switched to dry run by the circuit breaker on{" "}
                          {fmtWhen(r.tripped_at)}.
                        </small>
                      )}
                    </div>
                    <div className="rule-actions">
                      <label className="rows-per-page">
                        Mode{" "}
                        <select
                          className="control"
                          aria-label={`Mode of ${r.name}`}
                          value={r.mode}
                          disabled={!can("routing.manage")}
                          title={
                            !can("routing.manage")
                              ? "Your role does not have this permission"
                              : undefined
                          }
                          onChange={(e) =>
                            setStormMode(
                              r,
                              e.target.value as "off" | "dry_run" | "active",
                            )
                          }
                        >
                          <option value="off">Off</option>
                          <option value="dry_run">Dry run</option>
                          <option value="active">Active</option>
                        </select>
                      </label>
                      <button
                        type="button"
                        className="btn"
                        disabled={!can("routing.manage")}
                        title={
                          !can("routing.manage")
                            ? "Your role does not have this permission"
                            : undefined
                        }
                        onClick={() => editStormRule(r)}
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        className="btn danger"
                        disabled={!can("routing.manage")}
                        title={
                          !can("routing.manage")
                            ? "Your role does not have this permission"
                            : undefined
                        }
                        onClick={() => deleteStormRule(r)}
                      >
                        Delete
                      </button>
                    </div>
                  </li>
                ))}
              </ol>
            ) : (
              <div className="empty">
                No storm rules yet. Without one, a flood of related relays pages
                each route separately and nobody is told it is a flood.
              </div>
            )}
            {storms.length > 0 && (
              <>
                <h4 className="intel-sub">Recent storms</h4>
                <div className="chart-scroll">
                  <table className="perf-table plan-table">
                    <thead>
                      <tr>
                        <th>Opened</th>
                        <th>Rule</th>
                        <th>Group</th>
                        <th>Relays</th>
                        <th>Storm relay</th>
                        <th>State</th>
                      </tr>
                    </thead>
                    <tbody>
                      {storms.map((st) => (
                        <tr key={st.id}>
                          <td>{fmtWhen(st.opened_at)}</td>
                          <td>{st.rule_name}</td>
                          <td>{st.group_key || "all"}</td>
                          <td>{st.member_count}</td>
                          <td>
                            {st.incident_id ? (
                              <button
                                type="button"
                                className="linklike"
                                onClick={() => viewRelay(st.incident_id!)}
                              >
                                {st.parent_number}
                              </button>
                            ) : (
                              "none (dry run)"
                            )}
                          </td>
                          <td>
                            {st.mode === "dry_run" ? "dry run" : st.status}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
            <div className="heading">
              <div>
                <h3>Decision log</h3>
                <p>
                  Every routing decision from the last 7 days, including dry
                  runs, so you can see what a rule would have done before you
                  switch it on.
                </p>
              </div>
              <div className="refresh-control">
                <label className="rows-per-page">
                  Rule{" "}
                  <select
                    className="control"
                    aria-label="Filter by rule"
                    value={decisionFilter.rule}
                    onChange={(e) =>
                      setDecisionFilter({
                        ...decisionFilter,
                        rule: e.target.value,
                      })
                    }
                  >
                    <option value="">All rules</option>
                    {routingRules.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="rows-per-page">
                  Outcome{" "}
                  <select
                    className="control"
                    aria-label="Filter by outcome"
                    value={decisionFilter.outcome}
                    onChange={(e) =>
                      setDecisionFilter({
                        ...decisionFilter,
                        outcome: e.target.value,
                      })
                    }
                  >
                    <option value="">All</option>
                    {Object.entries(OUTCOME_LABEL).map(([k, l]) => (
                      <option key={k} value={k}>
                        {l}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            </div>
            {routingDecisions.length ? (
              <div className="chart-scroll">
                <table className="perf-table plan-table">
                  <thead>
                    <tr>
                      <th>When</th>
                      <th>Relay</th>
                      <th>Decision</th>
                      <th>Route change</th>
                      <th>Why</th>
                    </tr>
                  </thead>
                  <tbody>
                    {routingDecisions.map((d) => (
                      <tr key={d.id}>
                        <td>{fmtWhen(d.created_at)}</td>
                        <td>
                          <button
                            type="button"
                            className="linklike"
                            onClick={() => viewRelay(d.incident_id)}
                          >
                            {d.incident_number}
                          </button>
                          <small className="cell-sub">{d.incident_title}</small>
                        </td>
                        <td>
                          {OUTCOME_LABEL[d.outcome] || d.outcome}
                          <small className="cell-sub">
                            {d.kind === "rule"
                              ? `rule: ${d.rule_name || "deleted rule"}`
                              : d.kind === "storm"
                                ? "storm rule"
                                : d.kind === "manual"
                                  ? `by ${d.actor}`
                                  : `reverted by ${d.actor}`}
                          </small>
                        </td>
                        <td>
                          {d.from_route || "no route"} →{" "}
                          {d.to_route || "no route"}
                        </td>
                        <td>{d.reason || "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="empty">
                No routing decisions in the last 7 days.
              </div>
            )}
          </section>
        )}
        {page === "analysis" && (
          <section className="panel settings-page analysis-page">
            <div className="heading">
              <div>
                <h2>Relay analysis</h2>
                <p>
                  How quickly relays are acknowledged and completed, by person
                  and by team. Demo relays are excluded. The live relay graph is
                  on the Relay desk.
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
                <strong>
                  {performance ? performance.overall.handled : "…"}
                </strong>
                <span>open the Relay desk</span>
              </button>
              <button
                type="button"
                className="count-tile kpi"
                title="Relays resolved. Click to list resolved relays."
                onClick={() => goDesk("resolved")}
              >
                <small>Resolved</small>
                <strong>
                  {performance ? performance.overall.resolved : "…"}
                </strong>
                <span>list resolved relays</span>
              </button>
              <button
                type="button"
                className="count-tile kpi"
                title="Mean turnaround time (MTAT): from a relay being created to its first acknowledgement. Click to sort the tables by it."
                onClick={() => sortBy("mtat_seconds")}
              >
                <small>Mean turnaround (MTAT)</small>
                <strong>
                  {performance
                    ? fmtDuration(performance.overall.mtat_seconds)
                    : "…"}
                </strong>
                <span>created → acknowledged</span>
              </button>
              <button
                type="button"
                className="count-tile kpi"
                title="Mean time to complete (MTTR): from a relay being created to its resolution. Click to sort the tables by it."
                onClick={() => sortBy("mttr_seconds")}
              >
                <small>Mean time to complete (MTTR)</small>
                <strong>
                  {performance
                    ? fmtDuration(performance.overall.mttr_seconds)
                    : "…"}
                </strong>
                <span>created → resolved</span>
              </button>
            </div>
            <div className="perf-grid">
              <section>
                <h3>By person</h3>
                <p>
                  Relays are credited to their current assignee. Click a column
                  to sort.
                </p>
                {perfTable(performance?.by_user || [], "Person")}
              </section>
              <section>
                <h3>By team</h3>
                <p>
                  A person counts towards every team or group they belong to.
                </p>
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
                  <div
                    className="seg"
                    role="group"
                    aria-label="Leaderboard scope"
                  >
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
                      onChange={(e) =>
                        setLeaderMetric(
                          e.target.value as "resolved" | "mttr" | "mtat",
                        )
                      }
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
                  {(leaderAll ? leaderRows : leaderRows.slice(0, 10)).map(
                    (r, i) => (
                      <li
                        key={r.name}
                        className={i < 3 ? `podium p${i + 1}` : ""}
                      >
                        <span className="rank">{i + 1}</span>
                        <strong>{r.name}</strong>
                        <span className="lb-main">
                          {leaderMetric === "resolved"
                            ? `${r.resolved} resolved`
                            : fmtDuration(
                                leaderMetric === "mttr"
                                  ? r.mttr_seconds
                                  : r.mtat_seconds,
                              )}
                        </span>
                        <small>
                          {r.resolved} resolved · MTTR{" "}
                          {fmtDuration(r.mttr_seconds)} · MTAT{" "}
                          {fmtDuration(r.mtat_seconds)}
                        </small>
                      </li>
                    ),
                  )}
                </ol>
              ) : (
                <div className="empty">
                  {performance
                    ? "Nothing to rank yet. Acknowledge or resolve a relay first."
                    : "Loading…"}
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
                <p>
                  Grouped by the source value submitted when the relay was
                  created.
                </p>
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
                <p>
                  Grouped by current assignee; unassigned incidents are shown
                  separately.
                </p>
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
                          onClick={() =>
                            label === "Unassigned"
                              ? goDeskUnassigned()
                              : goDeskSearch(label)
                          }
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
        )}{" "}
        {page === "account" && (
          <section className="panel settings-page">
            <div className="heading">
              <div>
                <h2>Account & sessions</h2>
                <p>
                  {currentUser?.display_name} · {currentUser?.email} ·{" "}
                  {currentUser?.role}
                </p>
              </div>
            </div>
            {can("timeoff.manage") && (
              <div className="account-extra">
                <div>
                  <strong>On-call time off</strong>
                  <small>
                    Record when you are away so shift plans do not schedule you.
                  </small>
                </div>
                <button className="btn" onClick={openAway}>
                  Manage time off
                </button>
              </div>
            )}
            <h3>Active sessions</h3>
            {browserSessions.length ? (
              browserSessions.map((x) => (
                <article className="accessrow" key={x.id}>
                  <div>
                    <strong>
                      {x.current ? "This session" : "Other session"}
                    </strong>
                    <small>
                      Last active {pretty(x.last_seen_at)} · Expires{" "}
                      {pretty(x.expires_at)} · {x.user_agent || "Browser"}
                    </small>
                  </div>
                  <button
                    className="btn danger"
                    onClick={() => revokeBrowserSession(x.id)}
                  >
                    Revoke
                  </button>
                </article>
              ))
            ) : (
              <div className="empty">No active browser sessions.</div>
            )}
            {can("access.accounts") && (
              <>
                <h3>Login accounts</h3>
                <form onSubmit={createLoginAccount}>
                  <div className="form">
                    <label className="field">
                      Display name
                      <input name="display_name" required maxLength={120} />
                    </label>
                    <label className="field">
                      Email
                      <input
                        name="email"
                        type="email"
                        required
                        maxLength={320}
                      />
                    </label>
                    <label className="field">
                      Temporary password
                      <input
                        name="password"
                        type="password"
                        required
                        minLength={12}
                        maxLength={1024}
                      />
                    </label>
                    <label className="field">
                      Role
                      <select
                        value={accountRole}
                        onChange={(e) => setAccountRole(e.target.value)}
                      >
                        {(role === "owner"
                          ? ["owner", "admin", "responder", "viewer"]
                          : ["responder", "viewer"]
                        ).map((r) => (
                          <option key={r}>{r}</option>
                        ))}
                      </select>
                    </label>
                  </div>
                  <div className="modalactions">
                    <button className="btn primary">
                      Create login account
                    </button>
                  </div>
                </form>
                {loginAccounts.map((a) => (
                  <article className="accessrow" key={a.id}>
                    <div>
                      <strong>
                        {a.display_name}
                        {a.id === currentUser?.id && (
                          <span className="meta-label">you</span>
                        )}
                      </strong>
                      <small>
                        {a.email} · {a.role} ·{" "}
                        {a.active ? "Active" : "Disabled"}
                      </small>
                    </div>
                    <div className="row-actions">
                      <button
                        className={`btn ${a.active ? "danger" : ""}`}
                        disabled={
                          a.id === currentUser?.id ||
                          !!a.is_product_owner ||
                          (role !== "owner" &&
                            ["owner", "admin"].includes(a.role))
                        }
                        title={
                          a.id === currentUser?.id
                            ? "You cannot change your own account"
                            : a.is_product_owner
                              ? "Product owner accounts cannot be changed here"
                              : role !== "owner" &&
                                  ["owner", "admin"].includes(a.role)
                                ? "Only an owner can change owner or admin accounts"
                                : a.active
                                  ? "Disable this login and sign it out everywhere"
                                  : "Allow this login to sign in again"
                        }
                        onClick={() => setAccountActive(a, !a.active)}
                      >
                        {a.active ? "Disable" : "Enable"}
                      </button>
                    </div>
                  </article>
                ))}
              </>
            )}
          </section>
        )}
        {" "}
        {page === "users" && (
          <section className="panel settings-page">
            <div className="heading">
              <div>
                <h2>Users & channels</h2>
                <p>
                  Add, edit, pause, or remove responders and choose how each one
                  is reached. E-mail, Slack, Discord, and signed webhooks are
                  delivered; mobile, phone, and WhatsApp are stored as contact
                  details.
                </p>
              </div>
              <button
                title={
                  !can("users.manage")
                    ? "Your role does not have this permission"
                    : undefined
                }
                className="btn primary"
                disabled={!can("users.manage")}
                onClick={() => openUserModal(null)}
              >
                ＋ Add user
              </button>
            </div>
            {!can("users.manage") ? (
              <div className="empty">
                Your role does not have permission to use this.
              </div>
            ) : users.length ? (
              users.map((u) => {
                const paused = Object.values(u.channels || {}).every(
                  (c) => !c.active,
                );
                return (
                  <article className="accessrow" key={u.handle}>
                    <div>
                      <strong>
                        {u.handle}
                        {paused && (
                          <button
                            type="button"
                            className="integration-tag paused-tag"
                            title="Paused. Click to resume this responder."
                            onClick={() => resumeUser(u)}
                          >
                            Paused
                          </button>
                        )}
                      </strong>
                      <small>
                        Team: {u.team || "—"} · Groups:{" "}
                        {(u.groups || []).join(", ") || "—"}
                      </small>
                      <div className="channel-tags">
                        {Object.entries(u.channels || {}).map(([c, v]) => (
                          <button
                            type="button"
                            key={c}
                            className={`integration-tag ${v.active ? "" : "paused-tag"}`}
                            onClick={() => openUserModal(u)}
                            title={`${channelLabel(c)}: ${v.destination}${v.active ? "" : " (paused)"}${isDeliverable(c) ? "" : " · stored contact only"}. Click to edit.`}
                          >
                            {channelLabel(c)}
                            {isDeliverable(c) ? "" : " · contact"}:{" "}
                            {v.destination}
                          </button>
                        ))}
                      </div>
                    </div>
                    <div className="row-actions">
                      <button className="btn" onClick={() => openUserModal(u)}>
                        Edit
                      </button>
                      {paused ? (
                        <button className="btn" onClick={() => resumeUser(u)}>
                          Resume
                        </button>
                      ) : (
                        <button className="btn" onClick={() => pauseUser(u)}>
                          Pause
                        </button>
                      )}
                      <button
                        className="btn danger"
                        onClick={() => removeUser(u)}
                      >
                        Remove
                      </button>
                    </div>
                  </article>
                );
              })
            ) : (
              <div className="empty">No responders configured yet.</div>
            )}
            {can("teamleads.manage") && groupChoices.length > 0 && (
              <div className="team-leads">
                <h3>Team leads</h3>
                <p>
                  A team lead can assign relays to members of their team without
                  asking, and receives spikes from members who were assigned a
                  relay by mistake. Logins are matched to responders by e-mail
                  address.
                </p>
                {groupChoices.map((g) => {
                  const lead = leads.find((l) => l.team === g)?.handle || "";
                  const members = users.filter((u) => userTeams(u).includes(g));
                  return (
                    <div className="lead-row" key={g}>
                      <strong>{g}</strong>
                      <select
                        aria-label={`Team lead for ${g}`}
                        value={lead}
                        onChange={(e) => {
                          if (e.target.value) setLead(g, e.target.value);
                        }}
                      >
                        <option value="" disabled>
                          No lead set
                        </option>
                        {members.map((u) => (
                          <option key={u.handle} value={u.handle}>
                            {u.handle}
                          </option>
                        ))}
                      </select>
                      <button
                        title={
                          !lead
                            ? "No team lead is set for this team"
                            : "Clear the team lead"
                        }
                        className="btn"
                        disabled={!lead}
                        onClick={() => clearLead(g)}
                      >
                        Clear
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        )}
        {page === "policies" && (
          <section className="panel settings-page">
            <div className="heading">
              <div>
                <h2>Relay routes</h2>
                <p>
                  Configure ordered notification steps stored in PostgreSQL.
                </p>
              </div>
              <button
                title={
                  !can("routes.manage")
                    ? "Your role does not have this permission"
                    : undefined
                }
                className="btn primary"
                disabled={!can("routes.manage")}
                onClick={() => setPolicyModal(true)}
              >
                ＋ New relay route
              </button>
            </div>
            {policies.length ? (
              policies.map((p) => (
                <article className="accessrow" key={p.id}>
                  <div>
                    <strong>
                      {p.name}
                      {p.name.startsWith("Default · ") && (
                        <span className="meta-label">default route</span>
                      )}
                    </strong>
                    <small>
                      {p.timezone} · {p.steps?.length || 0} step(s)
                      {p.repeat_count
                        ? ` · repeats ${p.repeat_count}× every ${p.repeat_every_minutes} min`
                        : ""}
                    </small>
                    <small>
                      {(p.steps || [])
                        .map(
                          (st, i) =>
                            `${i + 1}. ${st.delay_minutes ? `after ${st.delay_minutes} min` : "immediately"} → ${st.target_type}: ${st.target}`,
                        )
                        .join("  ·  ")}
                    </small>
                  </div>
                  <div className="row-actions">
                    <button
                      title={
                        !can("routes.manage")
                          ? "Your role does not have this permission"
                          : undefined
                      }
                      className="btn danger"
                      disabled={!can("routes.manage")}
                      onClick={() => removePolicy(p)}
                    >
                      Delete
                    </button>
                  </div>
                </article>
              ))
            ) : (
              <div className="empty">No relay routes configured yet.</div>
            )}
          </section>
        )}
        {page === "schedules" && (
          <section className="panel settings-page">
            <div className="heading">
              <div>
                <h2>On-call schedules</h2>
                <p>
                  Create rotating responder schedules, then use the schedule
                  name as the target in an escalation step set to “schedule”.
                  The rotation anchor is entered in your browser’s local time
                  and stored as UTC; the IANA timezone controls schedule
                  display. Use Plan shifts to propose a fair rota, and Time off
                  to record when people are away.
                </p>
              </div>
              {can("timeoff.view") && (
                <div className="refresh-control">
                  <button className="btn" onClick={openAway}>
                    Time off
                  </button>
                </div>
              )}
            </div>
            {!can("schedules.manage") ? (
              <div className="empty">
                Your role does not have permission to use this.
              </div>
            ) : (
              <>
                <form className="form schedule-form" onSubmit={saveSchedule}>
                  <label className="field">
                    Schedule name
                    <input
                      required
                      maxLength={120}
                      value={scheduleName}
                      onChange={(e) => setScheduleName(e.target.value)}
                      placeholder="Primary on-call"
                    />
                  </label>
                  <label className="field">
                    IANA timezone
                    <input
                      required
                      value={scheduleTimezone}
                      onChange={(e) => setScheduleTimezone(e.target.value)}
                      placeholder="America/New_York"
                    />
                  </label>
                  <label className="field">
                    Rotation interval (minutes)
                    <input
                      required
                      type="number"
                      min={15}
                      max={43200}
                      value={scheduleInterval}
                      onChange={(e) =>
                        setScheduleInterval(Number(e.target.value))
                      }
                    />
                  </label>
                  <label className="field">
                    First rotation starts
                    <input
                      required
                      type="datetime-local"
                      value={scheduleStartsAt}
                      onChange={(e) => setScheduleStartsAt(e.target.value)}
                    />
                  </label>
                  <label className="field">
                    Team (optional)
                    <select
                      value={scheduleTeam}
                      onChange={(e) => setScheduleTeam(e.target.value)}
                    >
                      <option value="">Any registered responder</option>
                      {groupChoices.map((g) => (
                        <option key={g} value={g}>
                          {g}
                        </option>
                      ))}
                    </select>
                    <small>
                      With a team chosen, responders who belong only to other
                      teams cannot join the rotation.
                    </small>
                  </label>
                  <div className="field schedule-members">
                    <span>Responders in rotation (order = rotation order)</span>
                    {scheduleMembers.length ? (
                      <ol className="member-order">
                        {scheduleMembers.map((h, i) => (
                          <li key={h}>
                            <span className="member-handle">
                              {i + 1}. {h}
                            </span>
                            <button
                              type="button"
                              className="btn"
                              disabled={i === 0}
                              aria-label={`Move ${h} earlier`}
                              onClick={() =>
                                setScheduleMembers(
                                  moveItem(scheduleMembers, i, i - 1),
                                )
                              }
                            >
                              ↑
                            </button>
                            <button
                              type="button"
                              className="btn"
                              disabled={i === scheduleMembers.length - 1}
                              aria-label={`Move ${h} later`}
                              onClick={() =>
                                setScheduleMembers(
                                  moveItem(scheduleMembers, i, i + 1),
                                )
                              }
                            >
                              ↓
                            </button>
                            <button
                              type="button"
                              className="btn"
                              aria-label={`Remove ${h} from the rotation`}
                              onClick={() =>
                                setScheduleMembers(
                                  scheduleMembers.filter((x) => x !== h),
                                )
                              }
                            >
                              Remove
                            </button>
                          </li>
                        ))}
                      </ol>
                    ) : (
                      <small>
                        No responders chosen yet. Pick from the registered
                        responders below.
                      </small>
                    )}
                    <div className="member-picker">
                      {users
                        .filter((u) => !scheduleMembers.includes(u.handle))
                        .map((u) => {
                          const reason = scheduleBlockReason(u);
                          return (
                            <button
                              type="button"
                              key={u.handle}
                              className="btn member-choice"
                              disabled={!!reason}
                              title={
                                reason || `Add ${u.handle} to the rotation`
                              }
                              onClick={() =>
                                setScheduleMembers([
                                  ...scheduleMembers,
                                  u.handle,
                                ])
                              }
                            >
                              ＋ {u.handle}
                              {userTeams(u).length
                                ? ` · ${userTeams(u).join(", ")}`
                                : ""}
                            </button>
                          );
                        })}
                      {!users.length && (
                        <small>
                          No registered responders yet. Add them under Users &
                          channels first.
                        </small>
                      )}
                    </div>
                  </div>
                  <div className="schedule-actions">
                    <button className="btn primary">
                      {editingScheduleId ? "Save schedule" : "Create schedule"}
                    </button>
                    {editingScheduleId && (
                      <button
                        type="button"
                        className="btn"
                        onClick={clearScheduleDraft}
                      >
                        Cancel edit
                      </button>
                    )}
                  </div>
                </form>
                {schedules.length ? (
                  schedules.map((s) => {
                    const elapsed =
                      Date.now() - new Date(s.rotation_starts_at).getTime();
                    const slot =
                      elapsed < 0
                        ? null
                        : Math.floor(
                            elapsed / (s.rotation_interval_minutes * 60000),
                          ) % s.members.length;
                    const nextAt =
                      elapsed < 0
                        ? new Date(s.rotation_starts_at)
                        : new Date(
                            new Date(s.rotation_starts_at).getTime() +
                              (Math.floor(
                                elapsed / (s.rotation_interval_minutes * 60000),
                              ) +
                                1) *
                                s.rotation_interval_minutes *
                                60000,
                          );
                    return (
                      <article className="accessrow" key={s.id}>
                        <div>
                          <strong>
                            {s.name}
                            {s.team && (
                              <button
                                type="button"
                                className="integration-tag"
                                title={`Manage the ${s.team} team`}
                                onClick={openUsers}
                              >
                                {s.team}
                              </button>
                            )}
                          </strong>
                          <small>
                            {s.timezone} · every {s.rotation_interval_minutes}{" "}
                            minutes ·{" "}
                            {slot === null
                              ? `Starts ${new Intl.DateTimeFormat([], { timeZone: s.timezone, dateStyle: "medium", timeStyle: "short" }).format(new Date(s.rotation_starts_at))}`
                              : `On call: ${s.members[slot]}`}{" "}
                            · Next rotation{" "}
                            {new Intl.DateTimeFormat([], {
                              timeZone: s.timezone,
                              dateStyle: "medium",
                              timeStyle: "short",
                            }).format(nextAt)}
                          </small>
                          <small>
                            {onCallNow[s.id]?.handle
                              ? `On call now: ${onCallNow[s.id]!.handle} (${onCallNow[s.id]!.source === "shift" ? "planned shift" : "rotation"}${onCallNow[s.id]!.ends_at ? ` until ${fmtWhen(onCallNow[s.id]!.ends_at!)}` : ""})`
                              : "Nobody is on call right now"}
                          </small>
                          <small>Rotation order: {s.members.join(" → ")}</small>
                        </div>
                        <div className="row-actions">
                          {can("shifts.manage") && (
                            <button
                              className="btn primary"
                              onClick={() => openPlanner(s)}
                            >
                              Plan shifts
                            </button>
                          )}
                          {can("shifts.view") && (
                            <button
                              className="btn"
                              onClick={() => openShifts(s)}
                            >
                              Shifts
                            </button>
                          )}
                          <button
                            className="btn"
                            onClick={() => editSchedule(s)}
                          >
                            Edit
                          </button>
                          <button
                            className="btn danger"
                            onClick={() => removeSchedule(s.id)}
                          >
                            Delete
                          </button>
                        </div>
                      </article>
                    );
                  })
                ) : (
                  <div className="empty">
                    No schedules configured. Add responder channels first, then
                    create a schedule.
                  </div>
                )}
              </>
            )}
          </section>
        )}
        {page === "deliveries" && (
          <section className="panel settings-page">
            <div className="heading">
              <div>
                <h2>Notification deliveries</h2>
                <p>Queued messages, retries, and dead-letter notifications.</p>
              </div>
              <button
                title={
                  !can("deliveries.view")
                    ? "Your role does not have this permission"
                    : undefined
                }
                className="btn"
                disabled={!can("deliveries.view")}
                onClick={openDeliveries}
              >
                ↻ Refresh
              </button>
            </div>
            {!can("deliveries.view") ? (
              <div className="empty">
                Your role does not have permission to use this.
              </div>
            ) : deliveries.length ? (
              deliveries.map((d) => (
                <article className="accessrow" key={d.id}>
                  <div>
                    <strong>
                      {d.channel} · {d.status}
                    </strong>
                    <small>
                      {d.attempts} attempt(s) ·{" "}
                      {d.last_error || d.next_attempt_at || d.id}
                    </small>
                  </div>
                  {d.status === "dead" && (
                    <button className="btn" onClick={() => retryDelivery(d.id)}>
                      Retry
                    </button>
                  )}
                </article>
              ))
            ) : (
              <div className="empty">No notification deliveries yet.</div>
            )}
          </section>
        )}
        {page === "integrations" && (
          <section className="panel settings-page">
            <div className="heading">
              <div>
                <h2>Connections</h2>
                <p>
                  Connections bring alerts into RelayOps from another system.
                  Only inbound connections are supported for now; outbound
                  notification channels are set up per responder under Users &
                  channels.
                </p>
              </div>
              <div className="integration-page-actions">
                <button
                  title={
                    !can("connections.manage")
                      ? "Your role does not have this permission"
                      : undefined
                  }
                  className="btn"
                  disabled={!can("connections.manage")}
                  onClick={openIntegrations}
                >
                  ↻ Refresh
                </button>
                <button
                  title={
                    !can("connections.manage")
                      ? "Your role does not have this permission"
                      : undefined
                  }
                  className="btn primary"
                  disabled={!can("connections.manage")}
                  onClick={() => setConnectorPicker(true)}
                >
                  ＋ Add connection
                </button>
              </div>
            </div>
            {!can("connections.manage") ? (
              <div className="empty">
                Your role does not have permission to use this.
              </div>
            ) : (
              <>
                <h3>Configured connections</h3>
                {integrations.length ? (
                  <div className="integration-list">
                    {integrations.map((i) => {
                      const c = connectors.find(
                        (x) => x.key === i.connector_key,
                      );
                      const legacy = LEGACY_OUTBOUND.includes(i.connector_key);
                      const saved = Array.isArray(
                        i.configuration.payload_fields,
                      )
                        ? (i.configuration.payload_fields as PayloadField[])
                        : [];
                      const lockedCount = c
                        ? c.payload_fields.filter((f) => f.mandatory).length
                        : 0;
                      return (
                        <article className="integration-row" key={i.id}>
                          <div className="integration-main">
                            <strong>{i.name}</strong>
                            <span className="meta-label">
                              {legacy
                                ? "outbound · not supported"
                                : `${c?.category || i.connector_key} · inbound`}
                            </span>
                            <small>
                              {c?.name || i.connector_key}
                              {c ? ` · ${c.format}` : ""} ·{" "}
                              {i.enabled ? "Enabled" : "Disabled"} ·{" "}
                              {i.validation_status.replace("_", " ")}
                              {i.credential_reference
                                ? ` · Credential: ${i.credential_reference}`
                                : ""}
                            </small>
                            <small>
                              {Object.entries(i.configuration || {})
                                .filter(([k]) => k !== "payload_fields")
                                .map(([k, v]) => `${k}: ${String(v)}`)
                                .join(" · ") || "No connector fields set"}
                            </small>
                            <small>
                              {legacy
                                ? "This outbound connection predates inbound-only connections. It can only be removed."
                                : `${saved.length} payload field(s), ${lockedCount} mandatory`}
                            </small>
                          </div>
                          <div className="integration-actions">
                            <button
                              className="btn"
                              disabled={!c || legacy}
                              title={
                                legacy
                                  ? "Outbound connections are not supported. Remove it and add an inbound connection."
                                  : !c
                                    ? "This connector is no longer available"
                                    : undefined
                              }
                              onClick={() => c && beginIntegration(c, i)}
                            >
                              Edit
                            </button>
                            <button
                              className="btn"
                              disabled={legacy}
                              title={
                                legacy
                                  ? "Outbound connections are not supported"
                                  : undefined
                              }
                              onClick={() => validateIntegration(i.id)}
                            >
                              Validate fields
                            </button>
                            <button
                              className="btn danger"
                              onClick={() => removeIntegration(i.id)}
                            >
                              Remove
                            </button>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                ) : (
                  <div className="empty">
                    No connections configured for this tenant.
                  </div>
                )}
                <div className="notice">
                  Add a connection to choose a source system. Each connector
                  defines the payload format it sends, which fields are
                  mandatory, and sensible defaults. Mandatory fields cannot be
                  removed. Formats are defined for every connector; a receiver
                  that accepts a provider's native payload directly is only
                  installed for the RelayOps Alert API so far.
                </div>
              </>
            )}
          </section>
        )}
        {page === "tenants" && (
          <section className="panel settings-page">
            <div className="heading">
              <div>
                <h2>Tenants</h2>
                <p>
                  {productOwner
                    ? "Product owner tenant administration."
                    : "Your tenant workspace."}
                </p>
              </div>
            </div>
            {productOwner && (
              <form onSubmit={createTenant}>
                <div className="form">
                  <label className="field">
                    Tenant name
                    <input name="name" required maxLength={120} />
                  </label>
                  <label className="field">
                    Slug
                    <input
                      name="slug"
                      required
                      minLength={2}
                      maxLength={60}
                      pattern="[a-z0-9-]+"
                    />
                  </label>
                </div>
                <div className="modalactions">
                  <button className="btn primary">Create tenant</button>
                </div>
              </form>
            )}
            {tenantSecret && (
              <div className="warning">
                Copy this tenant key now. It is shown only once.
                <div className="key">{tenantSecret}</div>
                <button
                  className="btn"
                  onClick={() =>
                    navigator.clipboard
                      .writeText(tenantSecret)
                      .then(() => ping("Tenant key copied"))
                  }
                >
                  Copy key
                </button>
              </div>
            )}
            {tenants.map((t) => (
              <article
                className="accessrow tenant-row"
                key={t.id}
                onContextMenu={(e) => {
                  if (!productOwner) return;
                  e.preventDefault();
                  setTenantMenu({ tenant: t, x: e.clientX, y: e.clientY });
                }}
              >
                <div>
                  <strong>{t.name}</strong>
                  <small>
                    {t.slug} · {t.id}
                    {productOwner ? " · Right-click to manage API keys" : ""}
                  </small>
                </div>
              </article>
            ))}
          </section>
        )}
        {connectorPicker && (
          <div
            className="veil"
            onMouseDown={(e) => {
              if (e.target === e.currentTarget) setConnectorPicker(false);
            }}
          >
            <section className="modal connector-picker">
              <div className="heading">
                <div>
                  <h3>Choose a connector</h3>
                  <p>
                    {connectors.length} inbound connectors. Each one defines the
                    payload format the source system sends.
                  </p>
                </div>
                <button
                  type="button"
                  className="btn"
                  onClick={() => setConnectorPicker(false)}
                >
                  Close
                </button>
              </div>
              <div className="connector-filters">
                <input
                  type="search"
                  className="connector-search"
                  aria-label="Search connectors"
                  placeholder="Search connectors"
                  value={connectorSearch}
                  onChange={(e) => setConnectorSearch(e.target.value)}
                />
                <div
                  className="chip-row"
                  role="group"
                  aria-label="Connector category"
                >
                  {[
                    "All",
                    ...Array.from(new Set(connectors.map((c) => c.category))),
                  ].map((cat) => (
                    <button
                      type="button"
                      key={cat}
                      className={`btn ${connectorCategory === cat ? "primary" : ""}`}
                      aria-pressed={connectorCategory === cat}
                      onClick={() => setConnectorCategory(cat)}
                    >
                      {cat} (
                      {cat === "All"
                        ? connectors.length
                        : connectors.filter((c) => c.category === cat).length}
                      )
                    </button>
                  ))}
                </div>
              </div>
              {(() => {
                const term = connectorSearch.trim().toLowerCase();
                const shown = connectors.filter(
                  (c) =>
                    (connectorCategory === "All" ||
                      c.category === connectorCategory) &&
                    (!term ||
                      `${c.name} ${c.key} ${c.category} ${c.format} ${c.summary}`
                        .toLowerCase()
                        .includes(term)),
                );
                return shown.length ? (
                  <div className="catalog-grid">
                    {shown.map((c) => (
                      <article className="connector-card" key={c.key}>
                        <div className="connector-icon">
                          {connectorIcon(c.category)}
                        </div>
                        <div className="connector-info">
                          <strong>{c.name}</strong>
                          <span className="meta-label">
                            {c.category} · inbound
                          </span>
                          <small>{c.summary}</small>
                          <small>Format: {c.format}</small>
                          <div
                            data-audit-ok
                            className={
                              c.supported
                                ? "connector-status"
                                : "connector-status pending"
                            }
                          >
                            {c.supported
                              ? "● Receiver available"
                              : "◌ Format defined · receiver not installed"}
                          </div>
                          <button
                            type="button"
                            className="btn primary"
                            onClick={() => chooseConnector(c)}
                          >
                            Choose connector
                          </button>
                        </div>
                      </article>
                    ))}
                  </div>
                ) : (
                  <div className="empty">
                    No connector matches.{" "}
                    <button
                      type="button"
                      className="linklike"
                      onClick={() => {
                        setConnectorSearch("");
                        setConnectorCategory("All");
                      }}
                    >
                      Clear filters
                    </button>
                  </div>
                );
              })()}
            </section>
          </div>
        )}{" "}
        {integrationModal && editingConnector && (
          <div
            className="veil"
            onMouseDown={(e) => {
              if (e.target === e.currentTarget) setIntegrationModal(false);
            }}
          >
            <section className="modal connection-modal">
              <h3>
                {editingIntegration ? "Edit" : "Configure"}{" "}
                {editingConnector.name}
              </h3>
              <p>{editingConnector.summary}</p>
              <form
                key={editingConnector.key + (editingIntegration?.id || "new")}
                onSubmit={saveIntegration}
              >
                <div className="form">
                  <label className="field full">
                    Connection name
                    <input
                      name="name"
                      required
                      maxLength={120}
                      defaultValue={
                        editingIntegration?.name || editingConnector.name
                      }
                    />
                  </label>
                  {editingConnector.config_fields.map((field) => (
                    <label className="field" key={field.key}>
                      {field.label}
                      {field.required ? " *" : ""}
                      {field.kind === "select" ? (
                        <select
                          required={field.required}
                          value={configValues[field.key] ?? ""}
                          onChange={(e) =>
                            setConfigValues({
                              ...configValues,
                              [field.key]: e.target.value,
                            })
                          }
                        >
                          {!field.required && <option value="">Not set</option>}
                          {(field.options || []).map((o) => (
                            <option key={o} value={o}>
                              {o}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <input
                          required={field.required}
                          maxLength={200}
                          value={configValues[field.key] ?? ""}
                          placeholder={field.placeholder || field.default || ""}
                          onChange={(e) =>
                            setConfigValues({
                              ...configValues,
                              [field.key]: e.target.value,
                            })
                          }
                        />
                      )}
                      {field.help && (
                        <small className="field-help">{field.help}</small>
                      )}
                    </label>
                  ))}
                  <div className="payload-config field full">
                    <div className="payload-head">
                      <div>
                        <strong>Payload fields</strong>
                        <small>
                          How this source's payload maps onto a relay. Paths are
                          dot-separated; use a number for an array position.
                          Mandatory fields cannot be removed or made optional,
                          but their path can be changed to match your sender.
                        </small>
                      </div>
                      <div className="payload-head-actions">
                        <button
                          type="button"
                          className="btn"
                          onClick={() => {
                            if (
                              window.confirm(
                                "Reset the payload fields to this connector's defaults?",
                              )
                            )
                              setPayloadFields(
                                defaultPayloadFields(editingConnector),
                              );
                          }}
                        >
                          Reset to defaults
                        </button>
                        <button
                          type="button"
                          className="btn"
                          onClick={() =>
                            setPayloadFields([
                              ...payloadFields,
                              {
                                path: "",
                                type: "string",
                                required: false,
                                description: "",
                                maps_to: "",
                              },
                            ])
                          }
                        >
                          ＋ Add field
                        </button>
                      </div>
                    </div>
                    {payloadFields.map((field, index) => (
                      <div className="payload-row" key={index}>
                        <label className="field">
                          Payload path
                          {field.mandatory && (
                            <span className="meta-label">mandatory</span>
                          )}
                          <input
                            required
                            maxLength={200}
                            value={field.path}
                            placeholder="data.region"
                            onChange={(e) =>
                              setPayloadFields(
                                payloadFields.map((x, i) =>
                                  i === index
                                    ? { ...x, path: e.target.value }
                                    : x,
                                ),
                              )
                            }
                          />
                        </label>
                        <label className="field">
                          Feeds
                          <select
                            value={field.maps_to || ""}
                            disabled={!!field.mandatory}
                            title={
                              field.mandatory
                                ? "Mandatory fields always feed this relay field"
                                : undefined
                            }
                            onChange={(e) =>
                              setPayloadFields(
                                payloadFields.map((x, i) =>
                                  i === index
                                    ? { ...x, maps_to: e.target.value }
                                    : x,
                                ),
                              )
                            }
                          >
                            <option value="">Not used</option>
                            {MAPS_TO_TARGETS.map((t) => (
                              <option key={t} value={t}>
                                {t.replace("_", " ")}
                              </option>
                            ))}
                          </select>
                        </label>
                        <label className="field">
                          Type
                          <select
                            value={field.type}
                            disabled={!!field.mandatory}
                            title={
                              field.mandatory
                                ? "The type of a mandatory field is fixed"
                                : undefined
                            }
                            onChange={(e) =>
                              setPayloadFields(
                                payloadFields.map((x, i) =>
                                  i === index
                                    ? {
                                        ...x,
                                        type: e.target
                                          .value as PayloadField["type"],
                                      }
                                    : x,
                                ),
                              )
                            }
                          >
                            {[
                              "string",
                              "number",
                              "boolean",
                              "object",
                              "array",
                            ].map((t) => (
                              <option key={t}>{t}</option>
                            ))}
                          </select>
                        </label>
                        <label className="field">
                          Description
                          <input
                            maxLength={300}
                            value={field.description}
                            placeholder="Region where relay originated"
                            onChange={(e) =>
                              setPayloadFields(
                                payloadFields.map((x, i) =>
                                  i === index
                                    ? { ...x, description: e.target.value }
                                    : x,
                                ),
                              )
                            }
                          />
                        </label>
                        <label
                          className="field payload-required"
                          title={
                            field.mandatory
                              ? "Mandatory fields are always required"
                              : undefined
                          }
                        >
                          <input
                            type="checkbox"
                            checked={field.required}
                            disabled={!!field.mandatory}
                            onChange={(e) =>
                              setPayloadFields(
                                payloadFields.map((x, i) =>
                                  i === index
                                    ? { ...x, required: e.target.checked }
                                    : x,
                                ),
                              )
                            }
                          />{" "}
                          Required
                        </label>
                        <button
                          type="button"
                          className="btn danger"
                          disabled={!!field.mandatory}
                          title={
                            field.mandatory
                              ? `Mandatory: this field feeds the relay's ${(field.maps_to || "").replace("_", " ")}`
                              : undefined
                          }
                          onClick={() =>
                            setPayloadFields(
                              payloadFields.filter((_, i) => i !== index),
                            )
                          }
                        >
                          Remove
                        </button>
                      </div>
                    ))}
                  </div>
                  <div className="field full format-block">
                    <button
                      type="button"
                      className="btn"
                      aria-expanded={formatOpen}
                      onClick={() => setFormatOpen((v) => !v)}
                    >
                      {formatOpen ? "Hide" : "Show"} payload format and test
                      mapping
                    </button>
                    {formatOpen && (
                      <div className="format-panel">
                        <p>
                          <strong>{editingConnector.format}.</strong> Severity
                          values are translated as shown; anything else uses the
                          default severity.
                        </p>
                        {editingConnector.severity_map.length > 0 && (
                          <table className="sev-table">
                            <thead>
                              <tr>
                                <th>Source severity</th>
                                <th>Relay severity</th>
                              </tr>
                            </thead>
                            <tbody>
                              {editingConnector.severity_map.map((m) => (
                                <tr key={m.from}>
                                  <td>{m.from}</td>
                                  <td>{m.to}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        )}
                        {editingConnector.sender_template && (
                          <div className="sample-block">
                            <div className="sample-head">
                              <strong>
                                Template to paste into {editingConnector.name}
                              </strong>
                              <button
                                type="button"
                                className="btn"
                                onClick={() =>
                                  navigator.clipboard
                                    .writeText(
                                      editingConnector.sender_template || "",
                                    )
                                    .then(() => ping("Template copied"))
                                }
                              >
                                Copy template
                              </button>
                            </div>
                            <pre className="sample">
                              {editingConnector.sender_template}
                            </pre>
                          </div>
                        )}
                        <div className="sample-block">
                          <div className="sample-head">
                            <strong>Test mapping</strong>
                            <div className="sample-actions">
                              <button
                                type="button"
                                className="btn"
                                onClick={() =>
                                  setPreviewText(
                                    JSON.stringify(
                                      editingConnector.sample_payload,
                                      null,
                                      2,
                                    ),
                                  )
                                }
                              >
                                Reset to sample
                              </button>
                              <button
                                type="button"
                                className="btn"
                                onClick={() =>
                                  navigator.clipboard
                                    .writeText(
                                      JSON.stringify(
                                        editingConnector.sample_payload,
                                        null,
                                        2,
                                      ),
                                    )
                                    .then(() => ping("Sample payload copied"))
                                }
                              >
                                Copy sample
                              </button>
                            </div>
                          </div>
                          <textarea
                            className="sample-input"
                            rows={9}
                            spellCheck={false}
                            aria-label="Payload to test"
                            value={previewText}
                            onChange={(e) => setPreviewText(e.target.value)}
                          />
                          {renderPreview()}
                        </div>
                      </div>
                    )}
                  </div>
                  <label className="field full">
                    Credential reference (optional)
                    <input
                      name="credential_reference"
                      defaultValue={
                        editingIntegration?.credential_reference || ""
                      }
                      placeholder="alertmanager-integration-key"
                    />
                    <small className="field-help">
                      A name or vault path that identifies the credential this
                      source uses, such as the name of its integration-role API
                      key. Never paste the secret itself.
                    </small>
                  </label>
                  <label className="field full checkbox-field">
                    <input
                      name="enabled"
                      type="checkbox"
                      defaultChecked={editingIntegration?.enabled ?? true}
                    />{" "}
                    Enable this connection
                  </label>
                </div>
                <div className="notice">
                  Raw tokens and passwords are rejected by the API. Fields
                  marked * are required; missing optional values use the
                  defaults shown.
                </div>
                <div className="modalactions">
                  <button
                    type="button"
                    className="btn"
                    onClick={() => setIntegrationModal(false)}
                  >
                    Cancel
                  </button>
                  <button className="btn primary">Save connection</button>
                </div>
              </form>
            </section>
          </div>
        )}{" "}
        {userModal && (
          <div className="veil">
            <section className="modal user-modal">
              <h3>
                {editingUser ? `Edit ${editingUser.handle}` : "Add responder"}
              </h3>
              <p>
                Configure at least one channel. Leave a channel blank to disable
                it. A default relay route is created for new responders and new
                groups.
              </p>
              <form key={editingUser?.handle || "new"} onSubmit={saveUser}>
                <div className="form">
                  <label className="field">
                    Handle
                    <input
                      name="handle"
                      required
                      maxLength={120}
                      placeholder="alex-oncall"
                      defaultValue={editingUser?.handle || ""}
                      readOnly={!!editingUser}
                      title={
                        editingUser
                          ? "The handle cannot be changed after creation"
                          : undefined
                      }
                    />
                  </label>
                  <label className="field">
                    Primary team / schedule group
                    <input
                      name="team"
                      maxLength={120}
                      placeholder="platform-oncall"
                      defaultValue={editingUser?.team || ""}
                    />
                  </label>
                  <label className="field full">
                    Team and group memberships
                    <div className="group-membership">
                      {groupChoices.length ? (
                        groupChoices.map((g) => (
                          <label className="group-check" key={g}>
                            <input
                              type="checkbox"
                              checked={selectedGroups.includes(g)}
                              onChange={(e) =>
                                setSelectedGroups(
                                  e.target.checked
                                    ? [...selectedGroups, g]
                                    : selectedGroups.filter((x) => x !== g),
                                )
                              }
                            />
                            {g}
                          </label>
                        ))
                      ) : (
                        <small>No existing groups yet. Add one below.</small>
                      )}
                      <div className="group-add">
                        <input
                          value={groupDraftName}
                          maxLength={120}
                          placeholder="Add a group, e.g. database-oncall"
                          onChange={(e) => setGroupDraftName(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") {
                              e.preventDefault();
                              const name = groupDraftName.trim();
                              if (name && !selectedGroups.includes(name))
                                setSelectedGroups([...selectedGroups, name]);
                              setGroupDraftName("");
                            }
                          }}
                        />
                        <button
                          type="button"
                          className="btn"
                          onClick={() => {
                            const name = groupDraftName.trim();
                            if (name && !selectedGroups.includes(name))
                              setSelectedGroups([...selectedGroups, name]);
                            setGroupDraftName("");
                          }}
                        >
                          Add group
                        </button>
                      </div>
                      {selectedGroups.map((g) => (
                        <button
                          type="button"
                          className="integration-tag"
                          key={g}
                          title={`Remove ${g}`}
                          onClick={() =>
                            setSelectedGroups((cur) =>
                              cur.filter((x) => x !== g),
                            )
                          }
                        >
                          {g} ✕
                        </button>
                      ))}
                    </div>
                  </label>
                  <div className="field full channel-grid">
                    <span>Channels</span>
                    {CHANNELS.map((c) => {
                      const cur = editingUser?.channels?.[c.key];
                      return (
                        <div className="channel-row" key={c.key}>
                          <label className="channel-input">
                            <span>
                              {c.label}
                              <em
                                className={
                                  c.deliverable ? "deliver" : "contact"
                                }
                              >
                                {c.deliverable ? "Delivered" : "Contact only"}
                              </em>
                            </span>
                            <input
                              name={`ch_${c.key}`}
                              type={c.type}
                              placeholder={c.placeholder}
                              defaultValue={cur?.destination || ""}
                              title={c.hint}
                            />
                          </label>
                          <label className="channel-active">
                            <input
                              type="checkbox"
                              name={`ch_${c.key}_active`}
                              defaultChecked={cur ? cur.active : true}
                            />{" "}
                            Active
                          </label>
                        </div>
                      );
                    })}
                  </div>
                </div>
                <div className="modalactions">
                  <button
                    type="button"
                    className="btn"
                    onClick={closeUserModal}
                  >
                    Cancel
                  </button>
                  <button className="btn primary">
                    {editingUser ? "Save changes" : "Save user"}
                  </button>
                </div>
              </form>
            </section>
          </div>
        )}
        {policyModal && (
          <div className="veil">
            <section className="modal policy-modal">
              <h3>New relay route</h3>
              <p>The first target step starts immediately.</p>
              <form onSubmit={savePolicy}>
                <div className="form">
                  <label className="field">
                    Name
                    <input name="name" required maxLength={120} />
                  </label>
                  <label className="field">
                    IANA time zone
                    <input
                      name="timezone"
                      required
                      defaultValue="Asia/Kolkata"
                    />
                  </label>
                  <label className="field full">
                    Description
                    <input name="description" maxLength={1000} />
                  </label>
                  <label className="field">
                    Repeat count
                    <input
                      name="repeat_count"
                      type="number"
                      min="0"
                      max="20"
                      defaultValue="0"
                    />
                  </label>
                  <label className="field">
                    Repeat interval (minutes)
                    <input
                      name="repeat_every_minutes"
                      type="number"
                      min="1"
                      max="10080"
                      defaultValue="30"
                    />
                  </label>
                </div>
                <h4>Escalation steps</h4>
                {draftSteps.map((step, i) => (
                  <div className="form stepform" key={i}>
                    <label className="field">
                      Wait minutes
                      <input
                        type="number"
                        min="0"
                        max="10080"
                        value={step.delay_minutes}
                        onChange={(e) =>
                          setDraftSteps(
                            draftSteps.map((s, j) =>
                              j === i
                                ? {
                                    ...s,
                                    delay_minutes: Number(e.target.value),
                                  }
                                : s,
                            ),
                          )
                        }
                      />
                    </label>
                    <label className="field">
                      Target type
                      <select
                        value={step.target_type}
                        onChange={(e) =>
                          setDraftSteps(
                            draftSteps.map((s, j) =>
                              j === i
                                ? {
                                    ...s,
                                    target_type: e.target.value,
                                    target: "",
                                  }
                                : s,
                            ),
                          )
                        }
                      >
                        {["user", "team", "schedule", "channel"].map((x) => (
                          <option key={x}>{x}</option>
                        ))}
                      </select>
                    </label>
                    <label className="field">
                      Who should be notified?
                      <select
                        required
                        value={step.target}
                        onChange={(e) =>
                          setDraftSteps(
                            draftSteps.map((s, j) =>
                              j === i ? { ...s, target: e.target.value } : s,
                            ),
                          )
                        }
                      >
                        <option value="" disabled>
                          Select a recipient or group
                        </option>
                        {step.target_type === "user"
                          ? users.map((u) => (
                              <option key={u.handle} value={u.handle}>
                                {u.handle}
                              </option>
                            ))
                          : step.target_type === "team"
                            ? groupChoices.map((g) => (
                                <option key={g} value={g}>
                                  {g}
                                </option>
                              ))
                            : step.target_type === "schedule"
                              ? schedules.map((s) => (
                                  <option key={s.id} value={s.name}>
                                    {s.name} · {s.timezone}
                                  </option>
                                ))
                              : users.flatMap((u) =>
                                  Object.entries(u.channels || {})
                                    .filter(
                                      ([k, c]) => c.active && isDeliverable(k),
                                    )
                                    .map(([channel, c]) => (
                                      <option
                                        key={`${u.handle}-${channel}`}
                                        value={c.destination}
                                      >
                                        {u.handle} · {channel} ({c.destination})
                                      </option>
                                    )),
                                )}
                      </select>
                    </label>
                    <button
                      title={
                        draftSteps.length === 1
                          ? "A relay route needs at least one step"
                          : undefined
                      }
                      className="btn"
                      type="button"
                      disabled={draftSteps.length === 1}
                      onClick={() =>
                        setDraftSteps(draftSteps.filter((_, j) => j !== i))
                      }
                    >
                      Remove
                    </button>
                  </div>
                ))}
                <button
                  title={
                    draftSteps.length >= 10
                      ? "A relay route can have at most 10 steps"
                      : undefined
                  }
                  className="btn"
                  type="button"
                  disabled={draftSteps.length >= 10}
                  onClick={() =>
                    setDraftSteps([
                      ...draftSteps,
                      { delay_minutes: 10, target_type: "user", target: "" },
                    ])
                  }
                >
                  ＋ Add step
                </button>
                <div className="modalactions">
                  <button
                    type="button"
                    className="btn"
                    onClick={() => setPolicyModal(false)}
                  >
                    Cancel
                  </button>
                  <button className="btn primary">Save relay route</button>
                </div>
              </form>
            </section>
          </div>
        )}
        {modal === "test" && (
          <div
            className="veil"
            onMouseDown={(e) => {
              if (e.target === e.currentTarget) setModal(null);
            }}
          >
            <section className="modal">
              <h3>Demo flow</h3>
              <p>
                Rehearse the whole relay lifecycle without notifying anyone.
                Acknowledge, assign, raise a spike, and resolve the demo relay
                just like a real one.
              </p>
              <form onSubmit={submitDemo}>
                <div className="form">
                  <label className="field">
                    Severity
                    <select name="severity" defaultValue="warning">
                      {["critical", "error", "warning", "info"].map((x) => (
                        <option key={x} value={x}>
                          {x[0].toUpperCase() + x.slice(1)}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="field full">
                    Preview a relay route (optional)
                    <select name="policy" defaultValue="">
                      <option value="">No route</option>
                      {policies.map((p) => (
                        <option value={p.id} key={p.id}>
                          {p.name} · {p.timezone}
                        </option>
                      ))}
                    </select>
                    <small className="field-help">
                      The timeline lists who the route would have notified.
                      Nothing is sent.
                    </small>
                  </label>
                </div>
                <div className="demo-note">
                  Demo relays are marked DEMO, are never queued for delivery,
                  and use no real channels.
                </div>
                <div className="modalactions">
                  <button
                    type="button"
                    className="btn"
                    onClick={() => setModal(null)}
                  >
                    Cancel
                  </button>
                  <button className="btn primary" disabled={busy}>
                    {busy ? "Creating…" : "Start demo"}
                  </button>
                </div>
              </form>
            </section>
          </div>
        )}
        {modal === "incident" && (
          <div
            className="veil"
            onMouseDown={(e) => {
              if (e.target === e.currentTarget) setModal(null);
            }}
          >
            <section className="modal">
              <h3>Create a relay</h3>
              <p>Submit a manual relay into the relay workflow.</p>
              <form onSubmit={(e) => submitIncident(e, false)}>
                <div className="form">
                  <label className="field full">
                    Title
                    <input
                      name="title"
                      required
                      maxLength={200}
                      defaultValue=""
                      placeholder="Describe the relay"
                    />
                  </label>
                  {modal === "incident" && (
                    <label className="field">
                      Deduplication key
                      <input
                        name="dedup_key"
                        required
                        placeholder="service/condition"
                      />
                    </label>
                  )}
                  <label className="field">
                    Service
                    <input name="service" required placeholder="payments-api" />
                  </label>
                  {modal === "incident" && (
                    <label className="field">
                      Source
                      <input name="source" defaultValue="manual" />
                      <small className="field-help">
                        Source identifies the system or workflow that raised
                        this relay (for example, Prometheus, a deployment
                        monitor, or manual). It is a label for filtering and
                        reporting; it does not select a notification channel.
                      </small>
                    </label>
                  )}
                  <label className="field">
                    Severity
                    <select name="severity" defaultValue="warning">
                      {["critical", "error", "warning", "info"].map((x) => (
                        <option key={x} value={x}>
                          {x[0].toUpperCase() + x.slice(1)}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="field full">
                    Relay route
                    <select name="policy" defaultValue="">
                      <option value="">No relay route</option>
                      {policies.map((p) => (
                        <option value={p.id} key={p.id}>
                          {p.name} · {p.timezone}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="field full">
                    Description
                    <textarea
                      name="description"
                      defaultValue=""
                      maxLength={1000}
                    />
                  </label>
                </div>
                <div className="modalactions">
                  <button
                    className="btn"
                    type="button"
                    onClick={() => setModal(null)}
                  >
                    Cancel
                  </button>
                  <button className="btn primary" disabled={busy}>
                    {busy ? "Creating…" : "Create relay"}
                  </button>
                </div>
              </form>
            </section>
          </div>
        )}
        {planSchedule && (
          <div
            className="veil"
            onMouseDown={(e) => {
              if (e.target === e.currentTarget) closePlanner();
            }}
          >
            <section className="modal planner-modal">
              <div className="heading">
                <div>
                  <h3>Plan shifts for {planSchedule.name}</h3>
                  <p>
                    Proposes who is on call, shift by shift. Nothing is saved
                    until you apply it. Applied shifts override the rotation for
                    the planned period; everywhere else the rotation still
                    decides.
                  </p>
                </div>
                <button type="button" className="btn" onClick={closePlanner}>
                  Close
                </button>
              </div>
              <form className="form planner-form" onSubmit={generatePlan}>
                <label className="field">
                  Start
                  <input
                    type="datetime-local"
                    required
                    value={planForm.starts}
                    onChange={(e) =>
                      setPlanForm({ ...planForm, starts: e.target.value })
                    }
                  />
                </label>
                <label className="field">
                  Period
                  <select
                    value={planForm.weeks}
                    onChange={(e) =>
                      setPlanForm({
                        ...planForm,
                        weeks: Number(e.target.value),
                      })
                    }
                  >
                    {[1, 2, 4, 8, 12].map((w) => (
                      <option key={w} value={w}>
                        {w} week{w > 1 ? "s" : ""}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="field">
                  Shift length
                  <select
                    value={planForm.shiftHours}
                    onChange={(e) => {
                      const h = Number(e.target.value);
                      setPlanForm({ ...planForm, shiftHours: h, minRest: h });
                    }}
                  >
                    {(
                      [
                        [8, "8 hours"],
                        [12, "12 hours"],
                        [24, "1 day"],
                        [48, "2 days"],
                        [168, "1 week"],
                      ] as [number, string][]
                    ).map(([h, l]) => (
                      <option key={h} value={h}>
                        {l}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="field">
                  Method
                  <select
                    value={planForm.method}
                    onChange={(e) =>
                      setPlanForm({
                        ...planForm,
                        method: e.target.value as "balanced" | "rotation",
                      })
                    }
                  >
                    <option value="balanced">
                      Balanced: fair, uses recent workload
                    </option>
                    <option value="rotation">
                      Rotation: simple round robin
                    </option>
                  </select>
                  <small className="field-help">
                    {planForm.method === "balanced"
                      ? "Gives fewer shifts to people who carried more recently, avoids breaking the rest rule where possible, and spaces each person's shifts evenly."
                      : "Continues the current rotation order and skips anyone who is away."}
                  </small>
                </label>
                <label className="field">
                  Minimum rest between a person's shifts (hours)
                  <input
                    type="number"
                    min={0}
                    max={168}
                    required
                    value={planForm.minRest}
                    onChange={(e) =>
                      setPlanForm({
                        ...planForm,
                        minRest: Number(e.target.value),
                      })
                    }
                  />
                </label>
                <div className="field full">
                  <span>Who to include</span>
                  <div
                    className="chip-row"
                    role="group"
                    aria-label="Members to include"
                  >
                    {planSchedule.members.map((h) => (
                      <button
                        type="button"
                        key={h}
                        className={`btn ${planForm.members.includes(h) ? "primary" : ""}`}
                        aria-pressed={planForm.members.includes(h)}
                        onClick={() =>
                          setPlanForm({
                            ...planForm,
                            members: planForm.members.includes(h)
                              ? planForm.members.filter((x) => x !== h)
                              : [...planForm.members, h],
                          })
                        }
                      >
                        {h}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="modalactions">
                  <button type="button" className="btn" onClick={openAway}>
                    Time off
                  </button>
                  <button
                    className="btn primary"
                    disabled={planBusy || !planForm.members.length}
                    title={
                      !planForm.members.length
                        ? "Choose at least one member"
                        : undefined
                    }
                  >
                    {planBusy
                      ? "Planning…"
                      : planResult
                        ? "Regenerate"
                        : "Generate plan"}
                  </button>
                </div>
              </form>
              {planResult && (
                <div className="plan-result">
                  {planResult.warnings.map((w, i) => (
                    <div className="notice" key={i}>
                      {w}
                    </div>
                  ))}
                  <h4>Workload</h4>
                  <div className="load-list">
                    {(() => {
                      const totals = planTotals();
                      const peak = Math.max(
                        1,
                        ...totals.map((t) => t.final_hours),
                      );
                      return totals.map((t) => (
                        <div className="load-row" key={t.handle}>
                          <strong>{t.handle}</strong>
                          <div
                            className="load-bar"
                            title={`${t.initial_hours.toFixed(0)} h recent + ${t.planned_hours.toFixed(0)} h planned`}
                          >
                            <span
                              className="before"
                              style={{
                                width: `${(t.initial_hours / peak) * 100}%`,
                              }}
                            />
                            <span
                              className="added"
                              style={{
                                width: `${(t.planned_hours / peak) * 100}%`,
                              }}
                            />
                          </div>
                          <small>
                            {t.shifts} shift{t.shifts === 1 ? "" : "s"} ·{" "}
                            {t.planned_hours.toFixed(0)} h planned ·{" "}
                            {t.final_hours.toFixed(0)} h total with recent work
                          </small>
                        </div>
                      ));
                    })()}
                  </div>
                  <h4>Shifts</h4>
                  <div className="chart-scroll">
                    <table className="perf-table plan-table">
                      <thead>
                        <tr>
                          <th>Shift</th>
                          <th>On call</th>
                          <th>Notes</th>
                        </tr>
                      </thead>
                      <tbody>
                        {planSlots.map((x) => (
                          <tr
                            key={x.index}
                            className={
                              x.warnings.length ||
                              (x.handle && x.unavailable.includes(x.handle))
                                ? "warn"
                                : ""
                            }
                          >
                            <td>
                              {fmtWhen(x.starts_at)} → {fmtWhen(x.ends_at)}
                            </td>
                            <td>
                              <select
                                aria-label={`Who is on call for shift ${x.index + 1}`}
                                value={x.handle || ""}
                                onChange={(e) =>
                                  changePlanSlot(x.index, e.target.value)
                                }
                              >
                                <option value="">
                                  Nobody (use the rotation)
                                </option>
                                {planForm.members.map((h) => (
                                  <option key={h} value={h}>
                                    {h}
                                    {x.unavailable.includes(h) ? " (away)" : ""}
                                  </option>
                                ))}
                              </select>
                            </td>
                            <td>
                              {[
                                ...x.warnings,
                                ...(x.handle && x.unavailable.includes(x.handle)
                                  ? ["marked away"]
                                  : []),
                              ].join(" · ") || "—"}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <div className="modalactions">
                    <small className="plan-note">
                      {planResult.replaces
                        ? `Applying replaces ${planResult.replaces} existing shift${planResult.replaces === 1 ? "" : "s"} in this period.`
                        : "No existing shifts in this period."}
                    </small>
                    <button
                      type="button"
                      className="btn"
                      onClick={() => {
                        setPlanResult(null);
                        setPlanSlots([]);
                      }}
                    >
                      Discard plan
                    </button>
                    <button
                      type="button"
                      className="btn primary"
                      disabled={planBusy || !planSlots.some((x) => x.handle)}
                      title={
                        !planSlots.some((x) => x.handle)
                          ? "Assign at least one shift"
                          : undefined
                      }
                      onClick={() => applyPlan()}
                    >
                      Apply {planSlots.filter((x) => x.handle).length} shifts
                    </button>
                  </div>
                </div>
              )}
            </section>
          </div>
        )}
        {shiftsSchedule && (
          <div
            className="veil"
            onMouseDown={(e) => {
              if (e.target === e.currentTarget) setShiftsSchedule(null);
            }}
          >
            <section className="modal planner-modal">
              <div className="heading">
                <div>
                  <h3>Shifts for {shiftsSchedule.name}</h3>
                  <p>
                    Planned shifts override the rotation. Change who works one,
                    or remove it to let the rotation decide again.
                  </p>
                </div>
                <button
                  type="button"
                  className="btn"
                  onClick={() => setShiftsSchedule(null)}
                >
                  Close
                </button>
              </div>
              {shiftRows.length ? (
                <div className="chart-scroll">
                  <table className="perf-table plan-table">
                    <thead>
                      <tr>
                        <th>When</th>
                        <th>On call</th>
                        <th>Source</th>
                        <th></th>
                      </tr>
                    </thead>
                    <tbody>
                      {shiftRows.map((r) => (
                        <tr key={r.id}>
                          <td>
                            {fmtWhen(r.starts_at)} → {fmtWhen(r.ends_at)}
                          </td>
                          <td>
                            <select
                              aria-label={`Who works the shift starting ${fmtWhen(r.starts_at)}`}
                              value={r.handle}
                              onChange={(e) => changeShift(r, e.target.value)}
                            >
                              {shiftsSchedule.members.map((h) => (
                                <option key={h} value={h}>
                                  {h}
                                </option>
                              ))}
                              {!shiftsSchedule.members.includes(r.handle) && (
                                <option value={r.handle}>
                                  {r.handle} (no longer a member)
                                </option>
                              )}
                            </select>
                          </td>
                          <td>
                            {r.source === "plan" ? "planned" : "edited by hand"}
                            {r.created_by ? ` · ${r.created_by}` : ""}
                          </td>
                          <td>
                            <button
                              type="button"
                              className="btn danger"
                              onClick={() => removeShift(r)}
                            >
                              Remove
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="empty">
                  No shifts from yesterday to the next 60 days. Use Plan shifts
                  to create some; until then the rotation decides.
                </div>
              )}
              <div className="modalactions">
                <button
                  type="button"
                  className="btn primary"
                  onClick={() => {
                    const sc = shiftsSchedule;
                    setShiftsSchedule(null);
                    openPlanner(sc);
                  }}
                >
                  Plan shifts
                </button>
              </div>
            </section>
          </div>
        )}
        {awayModal && (
          <div
            className="veil"
            onMouseDown={(e) => {
              if (e.target === e.currentTarget) setAwayModal(false);
            }}
          >
            <section className="modal planner-modal">
              <div className="heading">
                <div>
                  <h3>On-call time off</h3>
                  <p>
                    People marked away are not scheduled by the planner.
                    Existing shifts are not changed automatically; they are
                    flagged when you plan or edit.
                  </p>
                </div>
                <button
                  type="button"
                  className="btn"
                  onClick={() => setAwayModal(false)}
                >
                  Close
                </button>
              </div>
              {!isAdmin && !myResp?.handle ? (
                <div className="notice">
                  Your login is not linked to a responder, so you cannot record
                  time off. Add your login e-mail as an e-mail channel under
                  Users & channels.
                </div>
              ) : (
                <form className="form planner-form" onSubmit={addAway}>
                  <label className="field">
                    Who
                    <select
                      required
                      value={awayForm.handle}
                      disabled={!isAdmin}
                      title={
                        !isAdmin
                          ? "You can only record your own time off"
                          : undefined
                      }
                      onChange={(e) =>
                        setAwayForm({ ...awayForm, handle: e.target.value })
                      }
                    >
                      <option value="" disabled>
                        Choose a responder
                      </option>
                      {(isAdmin
                        ? responders.map((r) => r.handle)
                        : [myResp?.handle || ""]
                      ).map((h) => (
                        <option key={h} value={h}>
                          {h}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="field">
                    From
                    <input
                      type="datetime-local"
                      required
                      value={awayForm.from}
                      onChange={(e) =>
                        setAwayForm({ ...awayForm, from: e.target.value })
                      }
                    />
                  </label>
                  <label className="field">
                    Until
                    <input
                      type="datetime-local"
                      required
                      value={awayForm.to}
                      onChange={(e) =>
                        setAwayForm({ ...awayForm, to: e.target.value })
                      }
                    />
                  </label>
                  <label className="field">
                    Reason (optional)
                    <input
                      maxLength={200}
                      value={awayForm.reason}
                      placeholder="Holiday"
                      onChange={(e) =>
                        setAwayForm({ ...awayForm, reason: e.target.value })
                      }
                    />
                  </label>
                  <div className="modalactions">
                    <button className="btn primary">Add time off</button>
                  </div>
                </form>
              )}
              {awayRows.length ? (
                <div className="chart-scroll">
                  <table className="perf-table plan-table">
                    <thead>
                      <tr>
                        <th>Who</th>
                        <th>When</th>
                        <th>Reason</th>
                        <th></th>
                      </tr>
                    </thead>
                    <tbody>
                      {awayRows.map((a) => (
                        <tr key={a.id}>
                          <td>{a.handle}</td>
                          <td>
                            {fmtWhen(a.starts_at)} → {fmtWhen(a.ends_at)}
                          </td>
                          <td>{a.reason || "—"}</td>
                          <td>
                            <button
                              type="button"
                              className="btn danger"
                              disabled={!isAdmin && a.handle !== myResp?.handle}
                              title={
                                !isAdmin && a.handle !== myResp?.handle
                                  ? "You can only remove your own time off"
                                  : undefined
                              }
                              onClick={() => removeAway(a)}
                            >
                              Remove
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="empty">No upcoming time off recorded.</div>
              )}
            </section>
          </div>
        )}
        {ruleEditor && (
          <div
            className="veil"
            onMouseDown={(e) => {
              if (e.target === e.currentTarget) {
                setRuleEditor(null);
                setReplay(null);
              }
            }}
          >
            <section className="modal rules-modal">
              <h3>
                {ruleEditor.id ? "Edit routing rule" : "New routing rule"}
              </h3>
              <p>
                Matches new relays that have no route and gives them one.
                Matching is case-insensitive and all conditions must hold.
              </p>
              <form onSubmit={saveRoutingRule}>
                <div className="form">
                  <label className="field">
                    Rule name
                    <input
                      required
                      maxLength={120}
                      value={ruleEditor.name}
                      placeholder="Checkout database alerts"
                      onChange={(e) =>
                        setRuleEditor({ ...ruleEditor, name: e.target.value })
                      }
                    />
                  </label>
                  <label className="field">
                    Give matching relays this route
                    <select
                      required
                      value={ruleEditor.route_id}
                      onChange={(e) =>
                        setRuleEditor({
                          ...ruleEditor,
                          route_id: e.target.value,
                        })
                      }
                    >
                      <option value="" disabled>
                        Choose a relay route
                      </option>
                      {policies.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                          {(p.steps || []).length ? "" : " (no steps)"}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="field">
                    Mode
                    <select
                      value={ruleEditor.mode}
                      onChange={(e) =>
                        setRuleEditor({
                          ...ruleEditor,
                          mode: e.target.value as "off" | "dry_run" | "active",
                        })
                      }
                    >
                      <option value="off">Off: ignored</option>
                      <option value="dry_run">Dry run: only recorded</option>
                      <option value="active">
                        Active: routes relays and pages people
                      </option>
                    </select>
                  </label>
                  <label className="field">
                    Circuit breaker: most relays per hour
                    <input
                      type="number"
                      min={1}
                      max={10000}
                      required
                      value={ruleEditor.hourly_limit}
                      onChange={(e) =>
                        setRuleEditor({
                          ...ruleEditor,
                          hourly_limit: Number(e.target.value),
                        })
                      }
                    />
                    <small className="field-help">
                      If an active rule routes this many relays within an hour
                      it switches itself to dry run and tells the owners.
                    </small>
                  </label>
                  <div className="field full">
                    <span>When all of these are true</span>
                    {ruleEditor.conditions.map((c, i) => (
                      <div className="condition-row" key={i}>
                        <select
                          aria-label="Field"
                          value={
                            c.field.startsWith("labels.") ? "labels." : c.field
                          }
                          onChange={(e) =>
                            setEditorCondition(i, {
                              field:
                                e.target.value === "labels."
                                  ? `labels.${c.field.startsWith("labels.") ? c.field.slice(7) : ""}`
                                  : e.target.value,
                            })
                          }
                        >
                          {RULE_FIELDS.filter(
                            (f) => f !== "status" && f !== "assignee",
                          ).map((f) => (
                            <option key={f} value={f}>
                              {f === "labels." ? "label…" : f}
                            </option>
                          ))}
                        </select>
                        {c.field.startsWith("labels.") && (
                          <input
                            aria-label="Label name"
                            required
                            maxLength={64}
                            placeholder="label name"
                            value={c.field.slice(7)}
                            onChange={(e) =>
                              setEditorCondition(i, {
                                field: `labels.${e.target.value}`,
                              })
                            }
                          />
                        )}
                        <select
                          aria-label="Condition"
                          value={c.op}
                          onChange={(e) =>
                            setEditorCondition(i, { op: e.target.value })
                          }
                        >
                          {Object.entries(RULE_OPS).map(([k, l]) => (
                            <option key={k} value={k}>
                              {l}
                            </option>
                          ))}
                        </select>
                        <input
                          aria-label="Value"
                          required
                          maxLength={200}
                          placeholder="value"
                          value={c.value}
                          onChange={(e) =>
                            setEditorCondition(i, { value: e.target.value })
                          }
                        />
                        <button
                          type="button"
                          className="btn danger"
                          disabled={ruleEditor.conditions.length === 1}
                          title={
                            ruleEditor.conditions.length === 1
                              ? "A rule needs at least one condition"
                              : undefined
                          }
                          onClick={() =>
                            setRuleEditor({
                              ...ruleEditor,
                              conditions: ruleEditor.conditions.filter(
                                (_, k) => k !== i,
                              ),
                            })
                          }
                        >
                          Remove
                        </button>
                      </div>
                    ))}
                    <button
                      type="button"
                      className="btn"
                      disabled={ruleEditor.conditions.length >= 10}
                      title={
                        ruleEditor.conditions.length >= 10
                          ? "A rule can have at most 10 conditions"
                          : undefined
                      }
                      onClick={() =>
                        setRuleEditor({
                          ...ruleEditor,
                          conditions: [
                            ...ruleEditor.conditions,
                            { field: "service", op: "equals", value: "" },
                          ],
                        })
                      }
                    >
                      ＋ Add condition
                    </button>
                  </div>
                  <div className="field full replay-box">
                    <div className="replay-head">
                      <strong>Try it on recent relays first</strong>
                      <div className="sample-actions">
                        <label className="rows-per-page">
                          Look back{" "}
                          <select
                            className="control"
                            aria-label="Replay period"
                            value={replayDays}
                            onChange={(e) =>
                              setReplayDays(Number(e.target.value))
                            }
                          >
                            {[1, 3, 7, 14, 30].map((d) => (
                              <option key={d} value={d}>
                                {d} day{d > 1 ? "s" : ""}
                              </option>
                            ))}
                          </select>
                        </label>
                        <button
                          type="button"
                          className="btn"
                          disabled={
                            routingBusy ||
                            ruleEditor.conditions.some((c) => !c.value.trim())
                          }
                          title={
                            ruleEditor.conditions.some((c) => !c.value.trim())
                              ? "Fill in every condition first"
                              : undefined
                          }
                          onClick={runReplay}
                        >
                          {routingBusy ? "Running…" : "Replay"}
                        </button>
                      </div>
                    </div>
                    {replay && (
                      <div className="replay-result">
                        <p>
                          <strong>{replay.matched}</strong> of the{" "}
                          {replay.unrouted_scanned} relays without a route in
                          the last {replay.days} day{replay.days > 1 ? "s" : ""}{" "}
                          would have matched ({replay.relays_in_window} relays
                          in total). At its busiest, {replay.peak_per_hour}{" "}
                          matched within a single hour.
                        </p>
                        {replay.peak_per_hour >= ruleEditor.hourly_limit && (
                          <p className="perm-warning">
                            That peak reaches the circuit breaker limit of{" "}
                            {ruleEditor.hourly_limit}, so the rule would have
                            switched itself off.{" "}
                            <button
                              type="button"
                              className="linklike"
                              onClick={() =>
                                setRuleEditor({
                                  ...ruleEditor,
                                  hourly_limit: replay.suggested_hourly_limit,
                                })
                              }
                            >
                              Use {replay.suggested_hourly_limit}
                            </button>
                          </p>
                        )}
                        {replay.matched > 0 && (
                          <>
                            <p>
                              By severity:{" "}
                              {Object.entries(replay.by_severity)
                                .map(([k, v]) => `${v} ${k}`)
                                .join(" · ")}
                              . Handled by:{" "}
                              {replay.top_assignees
                                .map((a) => `${a.handle} (${a.relays})`)
                                .join(", ") || "nobody yet"}
                              . Check that these are the people on the route you
                              chose.
                            </p>
                            <ul className="intel-members">
                              {replay.samples.map((x) => (
                                <li key={x.id}>
                                  <button
                                    type="button"
                                    className="linklike"
                                    onClick={() => viewRelay(x.id)}
                                  >
                                    {x.incident_number}
                                  </button>
                                  <span>{x.title}</span>
                                  <small>
                                    {x.severity} · {x.service || "no service"}
                                  </small>
                                </li>
                              ))}
                            </ul>
                          </>
                        )}
                        <small className="field-help">{replay.note}</small>
                      </div>
                    )}
                  </div>
                </div>
                <div className="modalactions">
                  <button
                    type="button"
                    className="btn"
                    onClick={() => {
                      setRuleEditor(null);
                      setReplay(null);
                    }}
                  >
                    Cancel
                  </button>
                  <button className="btn primary" disabled={routingBusy}>
                    Save rule
                  </button>
                </div>
              </form>
            </section>
          </div>
        )}
        {stormEditor && (
          <div
            className="veil"
            onMouseDown={(e) => {
              if (e.target === e.currentTarget) {
                setStormEditor(null);
                setStormReplay(null);
              }
            }}
          >
            <section className="modal rules-modal">
              <h3>{stormEditor.id ? "Edit storm rule" : "New storm rule"}</h3>
              <p>
                Opens one storm relay when many matching relays arrive together.
                It never changes the route of any related relay.
              </p>
              <form onSubmit={saveStormRule}>
                <div className="form">
                  <label className="field">
                    Rule name
                    <input
                      required
                      maxLength={120}
                      value={stormEditor.name}
                      placeholder="Checkout storm"
                      onChange={(e) =>
                        setStormEditor({ ...stormEditor, name: e.target.value })
                      }
                    />
                  </label>
                  <label className="field">
                    Page this broader route, once
                    <select
                      required
                      value={stormEditor.route_id}
                      onChange={(e) =>
                        setStormEditor({
                          ...stormEditor,
                          route_id: e.target.value,
                        })
                      }
                    >
                      <option value="" disabled>
                        Choose a relay route
                      </option>
                      {policies.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                          {(p.steps || []).length ? "" : " (no steps)"}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="field">
                    Mode
                    <select
                      value={stormEditor.mode}
                      onChange={(e) =>
                        setStormEditor({
                          ...stormEditor,
                          mode: e.target.value as "off" | "dry_run" | "active",
                        })
                      }
                    >
                      <option value="off">Off: ignored</option>
                      <option value="dry_run">Dry run: only recorded</option>
                      <option value="active">
                        Active: opens storm relays and pages people
                      </option>
                    </select>
                  </label>
                  <label className="field">
                    Count relays
                    <select
                      value={stormEditor.group_by}
                      onChange={(e) =>
                        setStormEditor({
                          ...stormEditor,
                          group_by: e.target.value as
                            | "none"
                            | "service"
                            | "source",
                        })
                      }
                    >
                      <option value="none">All together</option>
                      <option value="service">
                        Separately for each service
                      </option>
                      <option value="source">Separately for each source</option>
                    </select>
                  </label>
                  <label className="field">
                    How many relays
                    <input
                      type="number"
                      min={2}
                      max={10000}
                      required
                      value={stormEditor.threshold}
                      onChange={(e) =>
                        setStormEditor({
                          ...stormEditor,
                          threshold: Number(e.target.value),
                        })
                      }
                    />
                  </label>
                  <label className="field">
                    Within (minutes)
                    <input
                      type="number"
                      min={1}
                      max={120}
                      required
                      value={stormEditor.window_minutes}
                      onChange={(e) =>
                        setStormEditor({
                          ...stormEditor,
                          window_minutes: Number(e.target.value),
                        })
                      }
                    />
                  </label>
                  <label className="field">
                    Keep the storm open while relays keep arriving, until quiet
                    for (minutes)
                    <input
                      type="number"
                      min={5}
                      max={1440}
                      required
                      value={stormEditor.cooldown_minutes}
                      onChange={(e) =>
                        setStormEditor({
                          ...stormEditor,
                          cooldown_minutes: Number(e.target.value),
                        })
                      }
                    />
                  </label>
                  <label className="field">
                    Storm relay severity
                    <select
                      value={stormEditor.severity}
                      onChange={(e) =>
                        setStormEditor({
                          ...stormEditor,
                          severity: e.target.value,
                        })
                      }
                    >
                      <option value="auto">
                        Automatic: the most severe related relay
                      </option>
                      <option value="critical">Critical</option>
                      <option value="error">Error</option>
                      <option value="warning">Warning</option>
                      <option value="info">Info</option>
                    </select>
                  </label>
                  <label className="field">
                    Circuit breaker: most storms per hour
                    <input
                      type="number"
                      min={1}
                      max={100}
                      required
                      value={stormEditor.max_storms_per_hour}
                      onChange={(e) =>
                        setStormEditor({
                          ...stormEditor,
                          max_storms_per_hour: Number(e.target.value),
                        })
                      }
                    />
                    <small className="field-help">
                      If an active rule opens this many storms within an hour it
                      switches itself to dry run and tells the owners.
                    </small>
                  </label>
                  <div className="field full">
                    <span>Count relays that match all of these</span>
                    {stormEditor.conditions.map((c, i) => (
                      <div className="condition-row" key={i}>
                        <select
                          aria-label="Field"
                          value={
                            c.field.startsWith("labels.") ? "labels." : c.field
                          }
                          onChange={(e) =>
                            setStormCondition(i, {
                              field:
                                e.target.value === "labels."
                                  ? `labels.${c.field.startsWith("labels.") ? c.field.slice(7) : ""}`
                                  : e.target.value,
                            })
                          }
                        >
                          {RULE_FIELDS.filter(
                            (f) => f !== "status" && f !== "assignee",
                          ).map((f) => (
                            <option key={f} value={f}>
                              {f === "labels." ? "label…" : f}
                            </option>
                          ))}
                        </select>
                        {c.field.startsWith("labels.") && (
                          <input
                            aria-label="Label name"
                            required
                            maxLength={64}
                            placeholder="label name"
                            value={c.field.slice(7)}
                            onChange={(e) =>
                              setStormCondition(i, {
                                field: `labels.${e.target.value}`,
                              })
                            }
                          />
                        )}
                        <select
                          aria-label="Condition"
                          value={c.op}
                          onChange={(e) =>
                            setStormCondition(i, { op: e.target.value })
                          }
                        >
                          {Object.entries(RULE_OPS).map(([k, l]) => (
                            <option key={k} value={k}>
                              {l}
                            </option>
                          ))}
                        </select>
                        <input
                          aria-label="Value"
                          required
                          maxLength={200}
                          placeholder="value"
                          value={c.value}
                          onChange={(e) =>
                            setStormCondition(i, { value: e.target.value })
                          }
                        />
                        <button
                          type="button"
                          className="btn danger"
                          disabled={stormEditor.conditions.length === 1}
                          title={
                            stormEditor.conditions.length === 1
                              ? "A rule needs at least one condition"
                              : undefined
                          }
                          onClick={() =>
                            setStormEditor({
                              ...stormEditor,
                              conditions: stormEditor.conditions.filter(
                                (_, k) => k !== i,
                              ),
                            })
                          }
                        >
                          Remove
                        </button>
                      </div>
                    ))}
                    <button
                      type="button"
                      className="btn"
                      disabled={stormEditor.conditions.length >= 10}
                      title={
                        stormEditor.conditions.length >= 10
                          ? "A rule can have at most 10 conditions"
                          : undefined
                      }
                      onClick={() =>
                        setStormEditor({
                          ...stormEditor,
                          conditions: [
                            ...stormEditor.conditions,
                            { field: "service", op: "equals", value: "" },
                          ],
                        })
                      }
                    >
                      ＋ Add condition
                    </button>
                  </div>
                  <div className="field full replay-box">
                    <div className="replay-head">
                      <strong>Try it on recent history first</strong>
                      <div className="sample-actions">
                        <label className="rows-per-page">
                          Look back{" "}
                          <select
                            className="control"
                            aria-label="Replay period"
                            value={stormReplayDays}
                            onChange={(e) =>
                              setStormReplayDays(Number(e.target.value))
                            }
                          >
                            {[1, 3, 7, 14, 30].map((d) => (
                              <option key={d} value={d}>
                                {d} day{d > 1 ? "s" : ""}
                              </option>
                            ))}
                          </select>
                        </label>
                        <button
                          type="button"
                          className="btn"
                          disabled={
                            routingBusy ||
                            stormEditor.conditions.some((c) => !c.value.trim())
                          }
                          title={
                            stormEditor.conditions.some((c) => !c.value.trim())
                              ? "Fill in every condition first"
                              : undefined
                          }
                          onClick={runStormReplay}
                        >
                          {routingBusy ? "Running…" : "Replay"}
                        </button>
                      </div>
                    </div>
                    {stormReplay && (
                      <div className="replay-result">
                        <p>
                          Of {stormReplay.relays_scanned} relays in the last{" "}
                          {stormReplay.days} day
                          {stormReplay.days > 1 ? "s" : ""},{" "}
                          <strong>{stormReplay.matched}</strong> matched. This
                          rule would have opened{" "}
                          <strong>{stormReplay.storms}</strong> storm
                          {stormReplay.storms === 1 ? "" : "s"}.
                        </p>
                        {stormReplay.storms > 0 && (
                          <>
                            <p>
                              If that is more than you expect, raise the number
                              of relays or shorten the time window. If it is
                              zero and you expected storms, lower the number.
                            </p>
                            <ul className="intel-members">
                              {stormReplay.list.map((x, i) => (
                                <li key={i}>
                                  <span>
                                    {fmtWhen(x.opened_at)}
                                    {x.group ? ` · ${x.group}` : ""}
                                  </span>
                                  <span>
                                    {x.total_relays} relays ({x.relays_at_open}{" "}
                                    at the start, {x.absorbed_after} joined
                                    later)
                                  </span>
                                  <small>
                                    until {fmtWhen(x.last_relay_at)}
                                  </small>
                                </li>
                              ))}
                            </ul>
                          </>
                        )}
                        <small className="field-help">{stormReplay.note}</small>
                      </div>
                    )}
                  </div>
                </div>
                <div className="modalactions">
                  <button
                    type="button"
                    className="btn"
                    onClick={() => {
                      setStormEditor(null);
                      setStormReplay(null);
                    }}
                  >
                    Cancel
                  </button>
                  <button className="btn primary" disabled={routingBusy}>
                    Save storm rule
                  </button>
                </div>
              </form>
            </section>
          </div>
        )}
        {whyRelay && (
          <div
            className="veil"
            onMouseDown={(e) => {
              if (e.target === e.currentTarget) setWhyRelay(null);
            }}
          >
            <section className="modal rules-modal">
              <div className="heading">
                <div>
                  <h3>Why {whyRelay.incident_number} has this route</h3>
                  <p>
                    {relayRouting ? (
                      relayRouting.route_id ? (
                        <>
                          Current route:{" "}
                          <strong>
                            {relayRouting.route_name || "a relay route"}
                          </strong>
                        </>
                      ) : (
                        "This relay has no route, so nobody is paged automatically."
                      )
                    ) : (
                      "Loading…"
                    )}
                  </p>
                </div>
                <button
                  type="button"
                  className="btn"
                  onClick={() => setWhyRelay(null)}
                >
                  Close
                </button>
              </div>
              {relayRouting && (
                <>
                  {relayRouting.decisions.length ? (
                    <ol className="rule-list">
                      {relayRouting.decisions.map((d) => (
                        <li key={d.id}>
                          <div className="rule-main">
                            <strong>
                              {OUTCOME_LABEL[d.outcome] || d.outcome}:{" "}
                              {d.from_route || "no route"} →{" "}
                              {d.to_route || "no route"}
                            </strong>
                            <small>
                              {fmtWhen(d.created_at)} ·{" "}
                              {d.kind === "rule"
                                ? `rule "${d.rule_name || "deleted rule"}"`
                                : d.actor}
                            </small>
                            <small>{d.reason || "No reason recorded."}</small>
                          </div>
                        </li>
                      ))}
                    </ol>
                  ) : (
                    <div className="empty">
                      Nobody and no rule has changed this relay's route. It has
                      the route it arrived with.
                    </div>
                  )}
                  {can("relays.reroute") &&
                    relayRouting.status !== "resolved" && (
                      <>
                        <form className="form" onSubmit={submitReroute}>
                          <label className="field">
                            Change the route to
                            <select
                              required
                              value={rerouteChoice}
                              onChange={(e) => setRerouteChoice(e.target.value)}
                            >
                              <option value="" disabled>
                                Choose a relay route
                              </option>
                              {policies
                                .filter((p) => p.id !== relayRouting.route_id)
                                .map((p) => (
                                  <option key={p.id} value={p.id}>
                                    {p.name}
                                  </option>
                                ))}
                            </select>
                          </label>
                          <label className="field">
                            Reason (optional)
                            <input
                              maxLength={500}
                              value={rerouteReason}
                              onChange={(e) => setRerouteReason(e.target.value)}
                            />
                          </label>
                          <div className="modalactions">
                            <button
                              type="button"
                              className="btn"
                              disabled={routingBusy || !relayRouting.can_revert}
                              title={
                                !relayRouting.can_revert
                                  ? "There is no routing change to undo"
                                  : "Go back to the route this relay had before the last change"
                              }
                              onClick={revertRoute}
                            >
                              Revert last change
                            </button>
                            <button
                              className="btn primary"
                              disabled={routingBusy || !rerouteChoice}
                              title={
                                !rerouteChoice
                                  ? "Choose a route first"
                                  : undefined
                              }
                            >
                              Change route
                            </button>
                          </div>
                        </form>
                      </>
                    )}
                </>
              )}
            </section>
          </div>
        )}
        {rulesModal && (
          <div
            className="veil"
            onMouseDown={(e) => {
              if (e.target === e.currentTarget) {
                setRulesModal(false);
                setRuleDraft(null);
              }
            }}
          >
            <section className="modal rules-modal">
              <div className="heading">
                <div>
                  <h3>Group rules</h3>
                  <p>
                    The first enabled rule that matches a relay decides its
                    group. Use {"{service}"}, {"{source}"}, or {"{severity}"} in
                    a group name to split a rule into several groups.
                  </p>
                </div>
                <button
                  type="button"
                  className="btn"
                  onClick={() => {
                    setRulesModal(false);
                    setRuleDraft(null);
                  }}
                >
                  Close
                </button>
              </div>
              {!ruleDraft ? (
                <>
                  {groupRules.length ? (
                    <ol className="rule-list">
                      {groupRules.map((r, i) => (
                        <li key={r.id} className={r.enabled ? "" : "disabled"}>
                          <div className="rule-main">
                            <strong>{r.name}</strong>
                            <small>{describeRule(r)}</small>
                            <small>Group: {r.group_label}</small>
                          </div>
                          <div className="rule-actions">
                            <button
                              type="button"
                              className="btn"
                              disabled={!can("intelligence.rules")}
                              title={
                                !can("intelligence.rules")
                                  ? "Your role does not have this permission"
                                  : r.enabled
                                    ? "Disable this rule"
                                    : "Enable this rule"
                              }
                              onClick={() => toggleRule(r)}
                            >
                              {r.enabled ? "Disable" : "Enable"}
                            </button>
                            <button
                              type="button"
                              className="btn"
                              disabled={!can("intelligence.rules") || i === 0}
                              title={
                                !can("intelligence.rules")
                                  ? "Your role does not have this permission"
                                  : i === 0
                                    ? "Already first"
                                    : "Check this rule earlier"
                              }
                              onClick={() => moveRule(r, -1)}
                              aria-label={`Move ${r.name} earlier`}
                            >
                              ↑
                            </button>
                            <button
                              type="button"
                              className="btn"
                              disabled={
                                !can("intelligence.rules") ||
                                i === groupRules.length - 1
                              }
                              title={
                                !can("intelligence.rules")
                                  ? "Your role does not have this permission"
                                  : i === groupRules.length - 1
                                    ? "Already last"
                                    : "Check this rule later"
                              }
                              onClick={() => moveRule(r, 1)}
                              aria-label={`Move ${r.name} later`}
                            >
                              ↓
                            </button>
                            <button
                              type="button"
                              className="btn"
                              disabled={!can("intelligence.rules")}
                              title={
                                !can("intelligence.rules")
                                  ? "Your role does not have this permission"
                                  : undefined
                              }
                              onClick={() =>
                                setRuleDraft({
                                  id: r.id,
                                  name: r.name,
                                  enabled: r.enabled,
                                  group_label: r.group_label,
                                  conditions: r.conditions.map((c) => ({
                                    ...c,
                                  })),
                                })
                              }
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              className="btn danger"
                              disabled={!can("intelligence.rules")}
                              title={
                                !can("intelligence.rules")
                                  ? "Your role does not have this permission"
                                  : undefined
                              }
                              onClick={() => deleteRule(r)}
                            >
                              Delete
                            </button>
                          </div>
                        </li>
                      ))}
                    </ol>
                  ) : (
                    <div className="empty">No rules yet.</div>
                  )}
                  <div className="modalactions">
                    <button
                      type="button"
                      className="btn primary"
                      disabled={!can("intelligence.rules")}
                      title={
                        !can("intelligence.rules")
                          ? "Your role does not have this permission"
                          : undefined
                      }
                      onClick={() =>
                        setRuleDraft({
                          name: "",
                          enabled: true,
                          group_label: "",
                          conditions: [
                            { field: "service", op: "equals", value: "" },
                          ],
                        })
                      }
                    >
                      ＋ New rule
                    </button>
                  </div>
                </>
              ) : (
                <form onSubmit={saveRule}>
                  <div className="form">
                    <label className="field">
                      Rule name
                      <input
                        required
                        maxLength={120}
                        value={ruleDraft.name}
                        placeholder="Checkout problems"
                        onChange={(e) =>
                          setRuleDraft({ ...ruleDraft, name: e.target.value })
                        }
                      />
                    </label>
                    <label className="field">
                      Group name
                      <input
                        required
                        maxLength={120}
                        value={ruleDraft.group_label}
                        placeholder="Checkout ({severity})"
                        onChange={(e) =>
                          setRuleDraft({
                            ...ruleDraft,
                            group_label: e.target.value,
                          })
                        }
                      />
                    </label>
                    <div className="field full">
                      <span>When all of these are true</span>
                      {ruleDraft.conditions.map((c, i) => (
                        <div className="condition-row" key={i}>
                          <select
                            aria-label="Field"
                            value={
                              c.field.startsWith("labels.")
                                ? "labels."
                                : c.field
                            }
                            onChange={(e) =>
                              setDraftCondition(i, {
                                field:
                                  e.target.value === "labels."
                                    ? `labels.${c.field.startsWith("labels.") ? c.field.slice(7) : ""}`
                                    : e.target.value,
                              })
                            }
                          >
                            {RULE_FIELDS.map((f) => (
                              <option key={f} value={f}>
                                {f === "labels." ? "label…" : f}
                              </option>
                            ))}
                          </select>
                          {c.field.startsWith("labels.") && (
                            <input
                              aria-label="Label name"
                              required
                              maxLength={64}
                              placeholder="label name"
                              value={c.field.slice(7)}
                              onChange={(e) =>
                                setDraftCondition(i, {
                                  field: `labels.${e.target.value}`,
                                })
                              }
                            />
                          )}
                          <select
                            aria-label="Condition"
                            value={c.op}
                            onChange={(e) =>
                              setDraftCondition(i, { op: e.target.value })
                            }
                          >
                            {Object.entries(RULE_OPS).map(([k, l]) => (
                              <option key={k} value={k}>
                                {l}
                              </option>
                            ))}
                          </select>
                          <input
                            aria-label="Value"
                            required
                            maxLength={200}
                            placeholder="value"
                            value={c.value}
                            onChange={(e) =>
                              setDraftCondition(i, { value: e.target.value })
                            }
                          />
                          <button
                            type="button"
                            className="btn danger"
                            disabled={ruleDraft.conditions.length === 1}
                            title={
                              ruleDraft.conditions.length === 1
                                ? "A rule needs at least one condition"
                                : undefined
                            }
                            onClick={() =>
                              setRuleDraft({
                                ...ruleDraft,
                                conditions: ruleDraft.conditions.filter(
                                  (_, k) => k !== i,
                                ),
                              })
                            }
                          >
                            Remove
                          </button>
                        </div>
                      ))}
                      <button
                        type="button"
                        className="btn"
                        disabled={ruleDraft.conditions.length >= 10}
                        title={
                          ruleDraft.conditions.length >= 10
                            ? "A rule can have at most 10 conditions"
                            : undefined
                        }
                        onClick={() =>
                          setRuleDraft({
                            ...ruleDraft,
                            conditions: [
                              ...ruleDraft.conditions,
                              { field: "service", op: "equals", value: "" },
                            ],
                          })
                        }
                      >
                        ＋ Add condition
                      </button>
                    </div>
                    <label className="field full checkbox-field">
                      <input
                        type="checkbox"
                        checked={ruleDraft.enabled}
                        onChange={(e) =>
                          setRuleDraft({
                            ...ruleDraft,
                            enabled: e.target.checked,
                          })
                        }
                      />{" "}
                      Enabled
                    </label>
                  </div>
                  <div className="modalactions">
                    <button
                      type="button"
                      className="btn"
                      onClick={() => setRuleDraft(null)}
                    >
                      Cancel
                    </button>
                    <button className="btn primary">Save rule</button>
                  </div>
                </form>
              )}
            </section>
          </div>
        )}
        {assignTarget && (
          <div
            className="veil"
            onMouseDown={(e) => {
              if (e.target === e.currentTarget) setAssignTarget(null);
            }}
          >
            <section className="modal">
              <h3>Assign {assignTarget.incident_number}</h3>
              <p>{assignTarget.title}</p>
              <form onSubmit={submitAssign}>
                <div className="form">
                  <label className="field full">
                    Assign to
                    <select
                      required
                      value={assignChoice}
                      onChange={(e) => setAssignChoice(e.target.value)}
                    >
                      <option value="" disabled>
                        Choose a responder
                      </option>
                      {responders.map((r) => (
                        <option key={r.handle} value={r.handle}>
                          {r.handle}
                          {r.team ? ` · ${r.team}` : ""}
                          {myResp?.handle === r.handle ? " (you)" : ""}
                        </option>
                      ))}
                    </select>
                  </label>
                  {assignChoice && (
                    <div
                      className={`hint ${assignsDirectly(assignChoice) ? "ok" : ""}`}
                    >
                      {myResp?.handle === assignChoice
                        ? "You are taking this relay yourself."
                        : assignsDirectly(assignChoice)
                          ? "You lead this team, so the assignment takes effect immediately."
                          : `${assignChoice} will be asked to accept first. Only a team lead can assign a relay without the assignee's permission.${myResp?.handle ? "" : " Your login is not linked to a responder; add your login e-mail as an e-mail channel under Users & channels."}`}
                    </div>
                  )}
                  <label className="field full">
                    Note (optional)
                    <textarea name="note" maxLength={500} />
                  </label>
                </div>
                <div className="modalactions">
                  <button
                    type="button"
                    className="btn"
                    onClick={() => setAssignTarget(null)}
                  >
                    Cancel
                  </button>
                  <button
                    title={
                      !assignChoice ? "Choose a responder first" : undefined
                    }
                    className="btn primary"
                    disabled={busy || !assignChoice}
                  >
                    {assignChoice && assignsDirectly(assignChoice)
                      ? "Assign"
                      : "Send request"}
                  </button>
                </div>
              </form>
            </section>
          </div>
        )}
        {resolveTarget && (
          <div
            className="veil"
            onMouseDown={(e) => {
              if (e.target === e.currentTarget) setResolveTarget(null);
            }}
          >
            <section className="modal">
              <h3>Resolve {resolveTarget.incident_number}</h3>
              <p>A resolution note is required to complete a relay.</p>
              <form onSubmit={submitResolve}>
                <label className="field full">
                  Resolution
                  <textarea
                    name="note"
                    required
                    minLength={3}
                    maxLength={2000}
                    rows={4}
                    autoFocus
                    placeholder="What was wrong, and what fixed it?"
                  />
                </label>
                <div className="modalactions">
                  <button
                    type="button"
                    className="btn"
                    onClick={() => setResolveTarget(null)}
                  >
                    Cancel
                  </button>
                  <button className="btn primary" disabled={busy}>
                    {busy ? "Resolving…" : "Resolve relay"}
                  </button>
                </div>
              </form>
            </section>
          </div>
        )}
        {spikeTarget && (
          <div
            className="veil"
            onMouseDown={(e) => {
              if (e.target === e.currentTarget) setSpikeTarget(null);
            }}
          >
            <section className="modal">
              <h3>Raise a spike on {spikeTarget.incident_number}</h3>
              <p>
                Tell your team lead this relay was assigned to you by mistake.
                They can reassign it or keep it with you.
              </p>
              <form onSubmit={submitSpike}>
                <label className="field full">
                  Why is this not yours?
                  <textarea
                    name="reason"
                    required
                    minLength={3}
                    maxLength={1000}
                    rows={3}
                    autoFocus
                    placeholder="For example: this is a database alert and I am on the web team."
                  />
                </label>
                <div className="modalactions">
                  <button
                    type="button"
                    className="btn"
                    onClick={() => setSpikeTarget(null)}
                  >
                    Cancel
                  </button>
                  <button className="btn primary" disabled={busy}>
                    {busy ? "Sending…" : "Raise spike"}
                  </button>
                </div>
              </form>
            </section>
          </div>
        )}
        {spikeAnswer && (
          <div
            className="veil"
            onMouseDown={(e) => {
              if (e.target === e.currentTarget) setSpikeAnswer(null);
            }}
          >
            <section className="modal">
              <h3>Spike on {spikeAnswer.incident_number}</h3>
              <p>
                {spikeAnswer.raised_by}: “{spikeAnswer.reason}”
              </p>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const f = new FormData(e.currentTarget);
                  answerSpike(
                    spikeAnswer,
                    "reassign",
                    String(f.get("assignee") || ""),
                    String(f.get("note") || ""),
                  );
                }}
              >
                <div className="form">
                  <label className="field full">
                    Reassign to
                    <select name="assignee" defaultValue="">
                      <option value="" disabled>
                        Choose a responder
                      </option>
                      {responders
                        .filter((r) => r.handle !== spikeAnswer.raised_by)
                        .map((r) => (
                          <option key={r.handle} value={r.handle}>
                            {r.handle}
                            {r.team ? ` · ${r.team}` : ""}
                          </option>
                        ))}
                    </select>
                  </label>
                  <label className="field full">
                    Note (optional)
                    <textarea name="note" maxLength={1000} />
                  </label>
                </div>
                <div className="modalactions">
                  <button
                    type="button"
                    className="btn"
                    onClick={() => setSpikeAnswer(null)}
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    className="btn"
                    disabled={busy}
                    onClick={(e) => {
                      const f = new FormData(
                        e.currentTarget.form as HTMLFormElement,
                      );
                      answerSpike(
                        spikeAnswer,
                        "dismiss",
                        "",
                        String(f.get("note") || ""),
                      );
                    }}
                  >
                    Keep with {spikeAnswer.raised_by}
                  </button>
                  <button className="btn primary" disabled={busy}>
                    Reassign
                  </button>
                </div>
              </form>
            </section>
          </div>
        )}
        {settings && (
          <div
            className="veil"
            onMouseDown={(e) => {
              if (e.target === e.currentTarget) setSettings(false);
            }}
          >
            <section className="modal">
              <h3>Connect to the Rust API</h3>
              <p>
                Enter the tenant API key. Access and role checks are performed
                by the backend.
              </p>
              <label className="field">
                Tenant API key
                <input
                  type="password"
                  value={key}
                  onChange={(e) => setKey(e.target.value)}
                  placeholder="Paste a tenant API key"
                />
              </label>
              <label className="field" style={{ marginTop: 14 }}>
                Navigation location
                <select
                  value={navPosition}
                  onChange={(e) => {
                    const p = e.target.value as
                      | "left"
                      | "right"
                      | "top"
                      | "bottom";
                    setNavPosition(p);
                    localStorage.setItem("relayops.navPosition", p);
                  }}
                >
                  <option value="left">Left</option>
                  <option value="right">Right</option>
                  <option value="top">Top</option>
                  <option value="bottom">Bottom</option>
                </select>
              </label>
              <div className="warning">
                The key is stored in this browser's local storage. Use an
                individual key and avoid shared computers. The Next.js service
                forwards API requests to Rust.
              </div>
              <div className="modalactions">
                <button className="btn" onClick={() => setSettings(false)}>
                  Cancel
                </button>
                <button className="btn primary" onClick={saveSettings}>
                  Connect
                </button>
              </div>
            </section>
          </div>
        )}
        {access && (
          <div
            className="veil"
            onMouseDown={(e) => {
              if (e.target === e.currentTarget) setAccess(false);
            }}
          >
            <section className="modal">
              <h3>Access & roles</h3>
              <p>
                Your access role: <strong>{role || "unknown"}</strong>. Role
                checks are enforced by Rust middleware.
              </p>
              {can("access.keys") ? (
                <>
                  <form onSubmit={createKey}>
                    <div className="form">
                      <label className="field">
                        Key name
                        <input
                          required
                          maxLength={120}
                          value={newKeyName}
                          onChange={(e) => setNewKeyName(e.target.value)}
                          placeholder="Monitoring connection"
                        />
                      </label>
                      <label className="field">
                        Role
                        <select
                          value={newKeyRole}
                          onChange={(e) => setNewKeyRole(e.target.value)}
                        >
                          {(role === "owner" ? roles : roles.slice(2)).map(
                            (r) => (
                              <option key={r}>{r}</option>
                            ),
                          )}
                        </select>
                      </label>
                      <label className="field">
                        Expires (optional)
                        <input
                          type="datetime-local"
                          value={newKeyExpiry}
                          onChange={(e) => setNewKeyExpiry(e.target.value)}
                        />
                      </label>
                    </div>
                    <div className="modalactions">
                      <button className="btn primary">Create API key</button>
                    </div>
                  </form>
                  {secret && (
                    <div className="warning">
                      Copy this key now. It is shown only once.
                      <div className="key">{secret}</div>
                      <button
                        className="btn"
                        style={{ marginTop: 8 }}
                        onClick={() =>
                          navigator.clipboard
                            .writeText(secret)
                            .then(() => ping("Key copied"))
                        }
                      >
                        Copy key
                      </button>
                    </div>
                  )}
                  {keys.map((k) => (
                    <div className="accessrow" key={k.id}>
                      <div>
                        <strong>{k.name}</strong>
                        <small>
                          {k.role} ·{" "}
                          {k.active
                            ? "Active"
                            : k.expires_at &&
                                new Date(k.expires_at) <= new Date()
                              ? "Expired"
                              : "Revoked"}
                          {k.last_used_at
                            ? ` · Used ${pretty(k.last_used_at)}`
                            : ""}
                          {k.expires_at
                            ? ` · Expires ${pretty(k.expires_at)}`
                            : " · No expiry"}
                        </small>
                        <label className="field" style={{ marginTop: 8 }}>
                          Expiration (your local time)
                          <input
                            type="datetime-local"
                            value={
                              keyExpiryDrafts[k.id] ??
                              (k.expires_at ? localDateTime(k.expires_at) : "")
                            }
                            onChange={(e) =>
                              setKeyExpiryDrafts({
                                ...keyExpiryDrafts,
                                [k.id]: e.target.value,
                              })
                            }
                          />
                        </label>
                        <button
                          className="btn"
                          style={{ marginTop: 7 }}
                          onClick={() => saveKeyExpiry(k.id)}
                        >
                          Save expiration
                        </button>
                      </div>
                      <div className="row-actions">
                        <button
                          title={
                            !k.active
                              ? "This key is already revoked"
                              : undefined
                          }
                          className="btn"
                          disabled={!k.active}
                          onClick={() => rotateKey(k.id)}
                        >
                          Change key
                        </button>
                        <button className="btn" onClick={() => revoke(k.id)}>
                          Revoke
                        </button>
                      </div>
                    </div>
                  ))}
                </>
              ) : (
                <div className="notice">
                  Key management requires an owner or admin role. Relay access
                  available to this key is controlled by its role.
                </div>
              )}
              <div className="modalactions">
                <button className="btn" onClick={() => setAccess(false)}>
                  Done
                </button>
              </div>
            </section>
          </div>
        )}
        {tenantMenu && (
          <div className="context-backdrop" onClick={() => setTenantMenu(null)}>
            <div
              className="context-menu"
              style={{
                left: Math.min(tenantMenu.x, window.innerWidth - 230),
                top: Math.min(tenantMenu.y, window.innerHeight - 110),
              }}
              onClick={(e) => e.stopPropagation()}
            >
              <strong>{tenantMenu.tenant.name}</strong>
              <button onClick={() => loadManagedTenantKeys(tenantMenu.tenant)}>
                Manage API keys
              </button>
              <button
                onClick={() =>
                  navigator.clipboard
                    .writeText(tenantMenu.tenant.id)
                    .then(() => {
                      ping("Tenant ID copied");
                      setTenantMenu(null);
                    })
                }
              >
                Copy tenant ID
              </button>
            </div>
          </div>
        )}
        {incidentMenu && (
          <div
            className="context-backdrop"
            onClick={() => setIncidentMenu(null)}
          >
            <div
              className="context-menu"
              style={{
                left: Math.min(incidentMenu.x, window.innerWidth - 220),
                top: Math.min(incidentMenu.y, window.innerHeight - 190),
              }}
              onClick={(e) => e.stopPropagation()}
            >
              <strong>{incidentMenu.incident.incident_number}</strong>
              <button
                onClick={() => {
                  choose(incidentMenu.incident);
                  setIncidentMenu(null);
                }}
              >
                View details
              </button>
              {canRespond &&
                incidentMenu.incident.status !== "acknowledged" &&
                incidentMenu.incident.status !== "resolved" && (
                  <button
                    onClick={() =>
                      actOnIncident(incidentMenu.incident, "acknowledge")
                    }
                  >
                    Acknowledge
                  </button>
                )}
              {canRespond && incidentMenu.incident.status !== "resolved" && (
                <button
                  onClick={() =>
                    actOnIncident(incidentMenu.incident, "resolve")
                  }
                >
                  Resolve
                </button>
              )}
              {canRespond && incidentMenu.incident.status !== "resolved" && (
                <button
                  onClick={() => {
                    setAssignChoice("");
                    setAssignTarget(incidentMenu.incident);
                    setIncidentMenu(null);
                  }}
                >
                  Assign…
                </button>
              )}
              <button
                onClick={() =>
                  navigator.clipboard
                    .writeText(incidentMenu.incident.incident_number)
                    .then(() => {
                      ping("Relay ID copied");
                      setIncidentMenu(null);
                    })
                }
              >
                Copy relay ID
              </button>
            </div>
          </div>
        )}
        {managedTenant && (
          <div
            className="veil"
            onMouseDown={(e) => {
              if (e.target === e.currentTarget) setManagedTenant(null);
            }}
          >
            <section className="modal tenant-keys-modal">
              <div className="heading">
                <div>
                  <h3>{managedTenant.name} API keys</h3>
                  <p>Rotate, revoke, or update expiration for this tenant.</p>
                </div>
                <button className="btn" onClick={() => setManagedTenant(null)}>
                  Close
                </button>
              </div>
              {managedTenantSecret && (
                <div className="warning">
                  Copy this replacement secret now. It is shown only once.
                  <div className="key">{managedTenantSecret}</div>
                  <button
                    className="btn"
                    style={{ marginTop: 8 }}
                    onClick={() =>
                      navigator.clipboard
                        .writeText(managedTenantSecret)
                        .then(() => ping("Replacement key copied"))
                    }
                  >
                    Copy key
                  </button>
                </div>
              )}
              {managedTenantKeys.length ? (
                managedTenantKeys.map((k) => (
                  <article className="accessrow tenant-key-row" key={k.id}>
                    <div>
                      <strong>{k.name}</strong>
                      <small>
                        {k.role} ·{" "}
                        {k.active
                          ? "Active"
                          : k.expires_at && new Date(k.expires_at) <= new Date()
                            ? "Expired"
                            : "Revoked"}
                        {k.last_used_at
                          ? ` · Used ${pretty(k.last_used_at)}`
                          : ""}
                        {k.expires_at
                          ? ` · Expires ${pretty(k.expires_at)}`
                          : " · No expiry"}
                      </small>
                      <label className="field" style={{ marginTop: 8 }}>
                        Expiration (your local time)
                        <input
                          type="datetime-local"
                          value={
                            managedExpiryDrafts[k.id] ??
                            (k.expires_at ? localDateTime(k.expires_at) : "")
                          }
                          onChange={(e) =>
                            setManagedExpiryDrafts({
                              ...managedExpiryDrafts,
                              [k.id]: e.target.value,
                            })
                          }
                        />
                      </label>
                      <button
                        className="btn"
                        style={{ marginTop: 7 }}
                        onClick={() => saveManagedExpiration(k.id)}
                      >
                        Save expiration
                      </button>
                    </div>
                    <div className="row-actions">
                      <button
                        title={
                          !k.active ? "This key is already revoked" : undefined
                        }
                        className="btn"
                        disabled={!k.active}
                        onClick={() => rotateManagedKey(k.id)}
                      >
                        Change key
                      </button>
                      <button
                        className="btn danger"
                        onClick={() => revokeManagedKey(k.id)}
                      >
                        Revoke
                      </button>
                    </div>
                  </article>
                ))
              ) : (
                <div className="empty">
                  No API keys are configured for this tenant.
                </div>
              )}
            </section>
          </div>
        )}
        {toast && (
          <div
            className="toast"
            role="status"
            title="Click to dismiss"
            onClick={() => setToast("")}
          >
            {toast}
          </div>
        )}
      </main>
    </div>
  );
}

// Shared types for the RelayOps console. Generated from the former single-file page; one alias per concept.

export type Incident = {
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

export type Policy = {
  id: string;
  name: string;
  description: string;
  timezone: string;
  repeat_count: number;
  repeat_every_minutes: number;
  steps: { delay_minutes: number; target_type: string; target: string }[];
};

export type NotifyUser = {
  handle: string;
  team: string;
  groups: string[];
  channels: Record<string, { destination: string; active: boolean }>;
};

export type EventRow = { id: number; kind: string; actor: string; note: string; created_at: string };

export type ApiKey = {
  id: string;
  name: string;
  role: string;
  active: boolean;
  last_used_at?: string | null;
  expires_at?: string | null;
};

export type Delivery = {
  id: string;
  channel: string;
  status: string;
  attempts: number;
  next_attempt_at: string;
  last_error: string;
};

export type TenantRecord = { id: string; name: string; slug: string; created_at: string };

export type TenantMenu = { tenant: TenantRecord; x: number; y: number };

export type IncidentMenu = { incident: Incident; x: number; y: number };

export type ConfigFieldDef = {
  key: string;
  label: string;
  kind: "text" | "select";
  required: boolean;
  default?: string;
  options?: string[];
  help?: string;
  placeholder?: string;
};

export type ConnectorDefinition = {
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

export type PayloadField = {
  path: string;
  type: "string" | "number" | "boolean" | "object" | "array";
  required: boolean;
  description: string;
  maps_to?: string;
  mandatory?: boolean;
};

export type TenantIntegration = {
  id: string;
  connector_key: string;
  name: string;
  enabled: boolean;
  configuration: Record<string, unknown>;
  credential_reference?: string | null;
  validation_status: string;
  last_validated_at?: string | null;
};

export type AnalyticsCounts = { total: number; by_integration: [string, number][]; by_user: [string, number][] };

export type ChartPoint = { at: number; total: number };

export type PerfKey = "name" | "handled" | "resolved" | "mtat_seconds" | "mttr_seconds";

export type PerfRow = {
  name: string;
  handled: number;
  acknowledged: number;
  resolved: number;
  mtat_seconds: number | null;
  mttr_seconds: number | null;
};

export type Performance = { days: number | null; overall: PerfRow; by_user: PerfRow[]; by_team: PerfRow[] };

export type IntelTab = "duplicates" | "groups" | "anomalies";

export type IntelRelay = {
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

export type DupCluster = { primary: IntelRelay; duplicates: { relay: IntelRelay; similarity: number }[] };

export type DupResult = {
  hours: number;
  sensitivity: string;
  threshold: number;
  window_minutes: number;
  scanned: number;
  clusters: DupCluster[];
};

export type MergedRow = {
  id: string;
  incident_number: string;
  title: string;
  severity: string;
  merged_into: string;
  primary_number: string;
  primary_title: string;
  updated_at: string;
};

export type RelayGroup = {
  label: string;
  kind: "nlp" | "rules";
  rule_id?: string;
  rule_name?: string;
  top_terms?: string[];
  size: number;
  relays: IntelRelay[];
};

export type GroupsResult = {
  mode: string;
  hours: number;
  sensitivity: string;
  status: string;
  scanned: number;
  ungrouped: number;
  groups: RelayGroup[];
};

export type Anomaly = {
  kind: "volume" | "slow_ack" | "unfamiliar";
  dimension?: string;
  severity: "high" | "medium";
  title: string;
  detail: string;
  subject: string;
  score: number;
  relay?: { id: string; incident_number: string; title: string; assignee?: string | null };
};

export type AnomalyResult = { hours: number; anomalies: Anomaly[]; notes: string[] };

export type RuleCondition = { field: string; op: string; value: string };

export type GroupRule = {
  id: string;
  name: string;
  enabled: boolean;
  position: number;
  conditions: RuleCondition[];
  group_label: string;
};

export type RuleDraft = {
  id?: string;
  name: string;
  enabled: boolean;
  conditions: RuleCondition[];
  group_label: string;
};

export type AuthAccount = {
  id: string;
  email: string;
  display_name: string;
  role: string;
  active: boolean;
  is_product_owner?: boolean;
  created_at: string;
  must_change_password?: boolean;
  temp_password_expires_at?: string | null;
  last_login_at?: string | null;
  created_by?: string;
};

export type BrowserSession = {
  id: string;
  created_at: string;
  last_seen_at: string;
  expires_at: string;
  user_agent: string;
  current: boolean;
};

export type OnCallSchedule = {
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

export type ShiftSlot = {
  index: number;
  starts_at: string;
  ends_at: string;
  handle: string | null;
  unavailable: string[];
  warnings: string[];
};

export type PlanMember = {
  handle: string;
  shifts: number;
  planned_hours: number;
  initial_hours: number;
  final_hours: number;
};

export type PlanResult = {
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

export type ShiftRow = {
  id: string;
  handle: string;
  starts_at: string;
  ends_at: string;
  source: "plan" | "manual";
  created_by: string;
};

export type AwayRow = {
  id: string;
  handle: string;
  starts_at: string;
  ends_at: string;
  reason: string;
  created_by: string;
};

export type OnCallNow = { handle: string | null; source: "shift" | "rotation" | null; ends_at: string | null };

export type RoutingRule = {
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
  stats: { applied_24h: number; would_apply_24h: number; failed_24h: number; applied_1h: number };
};

export type RoutingDecision = {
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

export type SystemNotice = {
  id: string;
  kind: string;
  subject: string;
  body: string;
  status: "pending" | "sent" | "failed";
  last_error: string;
  created_at: string;
  sent_at: string | null;
};

export type ReplayResult = {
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

export type RuleEditor = {
  id?: string;
  name: string;
  mode: "off" | "dry_run" | "active";
  conditions: RuleCondition[];
  route_id: string;
  hourly_limit: number;
};

export type RelayRouting = {
  route_id: string | null;
  route_name: string | null;
  status: string;
  can_revert: boolean;
  decisions: RoutingDecision[];
};

export type StormRule = {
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

export type StormRow = {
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

export type StormEditor = {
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

export type StormReplay = {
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

export type StormInfo = {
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

export type Profile = {
  id: string;
  email: string;
  display_name: string;
  role: string;
  phone: string;
  job_title: string;
  timezone: string;
  created_at: string;
  last_login_at: string | null;
  password_changed_at: string | null;
};

export type ProfileResponder = {
  handle: string;
  team: string;
  groups: string[];
  channels: { channel: string; active: boolean }[];
} | null;

export type IssuedPasscode = {
  kind: "created" | "reset";
  name: string;
  email: string;
  organization: string;
  passcode: string;
  expires_at: string;
  emailed: boolean;
  email_error: string | null;
};

export type PermCapability = {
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

export type PermMatrix = {
  roles: string[];
  capabilities: PermCapability[];
  overrides: { role: string; capability: string; allowed: boolean; updated_by: string; updated_at: string }[];
};

export type MyResponder = { handle: string | null; label: string; led_teams: string[] };

export type Responder = { handle: string; team: string; groups: string[] };

export type TeamLead = { team: string; handle: string };

export type AssignRequest = {
  id: string;
  incident_id: string;
  incident_number: string;
  title: string;
  requested_by: string;
  assignee: string;
  note: string;
  created_at: string;
};

export type SpikeRow = {
  id: string;
  incident_id: string;
  incident_number: string;
  title: string;
  raised_by: string;
  team_lead: string;
  reason: string;
  created_at: string;
};

export type ChannelDef = {
  key: string;
  label: string;
  type: string;
  placeholder: string;
  deliverable: boolean;
  hint: string;
};

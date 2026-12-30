// The application model: all state, effects, and actions for the console, in one place. Views read what they need from it.
import { type FormEvent, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { fmtWhen, hoursBetween, localDateTime, toLocalInput } from "../lib/format";
import { hasDeliverableChannel, userTeams } from "../lib/people";
import { CHANNELS, MODE_LABEL } from "../lib/labels";
import { defaultPayloadFields, withMandatory } from "../lib/connectors";
import { clusterKey } from "../lib/relays";
import type {
  AnalyticsCounts,
  AnomalyResult,
  ApiKey,
  AssignRequest,
  AuthAccount,
  AwayRow,
  BrowserSession,
  ChartPoint,
  ConnectorDefinition,
  Delivery,
  DupCluster,
  DupResult,
  EventRow,
  GroupRule,
  GroupsResult,
  Incident,
  IncidentMenu,
  IntelTab,
  IssuedPasscode,
  MergedRow,
  MyResponder,
  NotifyUser,
  OnCallNow,
  OnCallSchedule,
  PayloadField,
  PerfKey,
  Performance,
  PerfRow,
  PermCapability,
  PermMatrix,
  PlanResult,
  Policy,
  Profile,
  ProfileResponder,
  RelayRouting,
  ReplayResult,
  Responder,
  RoutingDecision,
  RoutingRule,
  RuleCondition,
  RuleDraft,
  RuleEditor,
  ShiftRow,
  ShiftSlot,
  SpikeRow,
  StormEditor,
  StormInfo,
  StormReplay,
  StormRow,
  StormRule,
  SystemNotice,
  TeamLead,
  TenantIntegration,
  TenantMenu,
  TenantRecord,
} from "../types";

export function useRelayOps() {
  const [key, setKey] = useState("");
  const [role, setRole] = useState("");
  const [tenant, setTenant] = useState("");

  const [productOwner, setProductOwner] = useState(false);

  const [authReady, setAuthReady] = useState(false);
  const [loginRequired, setLoginRequired] = useState(true);
  const [loginMode, setLoginMode] = useState<"login" | "setup" | "recover">("login");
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

  const [navPosition, setNavPosition] = useState<"left" | "right" | "top" | "bottom">("left");
  const [navActive, setNavActive] = useState("incidents");

  const [navCollapsed, setNavCollapsed] = useState(false);
  const [pageSize, setPageSize] = useState(20);
  const [pageIndex, setPageIndex] = useState(0);

  const [analytics, setAnalytics] = useState<AnalyticsCounts | null>(null);
  const [chartPoints, setChartPoints] = useState<ChartPoint[]>([]);
  const [performance, setPerformance] = useState<Performance | null>(null);
  const [perfDays, setPerfDays] = useState(30);
  const [perfSort, setPerfSort] = useState<{ key: PerfKey; dir: 1 | -1 }>({ key: "resolved", dir: -1 });
  const [leaderScope, setLeaderScope] = useState<"people" | "teams">("people");
  const [leaderMetric, setLeaderMetric] = useState<"resolved" | "mttr" | "mtat">("resolved");
  const [leaderAll, setLeaderAll] = useState(false);
  const [livePaused, setLivePaused] = useState(false);
  const [connectorSearch, setConnectorSearch] = useState("");
  const [connectorCategory, setConnectorCategory] = useState("All");
  const [configValues, setConfigValues] = useState<Record<string, string>>({});
  const [formatOpen, setFormatOpen] = useState(false);
  const [previewText, setPreviewText] = useState("");
  const [intelTab, setIntelTab] = useState<IntelTab>("duplicates");
  const [intelHours, setIntelHours] = useState(24);
  const [intelSens, setIntelSens] = useState<"strict" | "balanced" | "loose">("balanced");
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
  const [routingDecisions, setRoutingDecisions] = useState<RoutingDecision[]>([]);
  const [notices, setNotices] = useState<SystemNotice[]>([]);
  const [ruleEditor, setRuleEditor] = useState<RuleEditor | null>(null);
  const [replay, setReplay] = useState<ReplayResult | null>(null);
  const [replayDays, setReplayDays] = useState(7);
  const [decisionFilter, setDecisionFilter] = useState({ rule: "", outcome: "" });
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

  const [mustChange, setMustChange] = useState(false);
  const [pendingPasscode, setPendingPasscode] = useState("");
  const [profile, setProfile] = useState<Profile | null>(null);
  const [profileResponder, setProfileResponder] = useState<ProfileResponder>(null);
  const [profileForm, setProfileForm] = useState({ display_name: "", phone: "", job_title: "", timezone: "UTC" });
  const [pwForm, setPwForm] = useState({ current: "", next: "", confirm: "" });
  const [pwBusy, setPwBusy] = useState(false);
  const [issued, setIssued] = useState<IssuedPasscode | null>(null);
  const [welcomeDismissed, setWelcomeDismissed] = useState(false);
  const [emailOnReset, setEmailOnReset] = useState(false);

  const [perms, setPerms] = useState<{ role: string; capabilities: string[] } | null>(null);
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
  }>({ starts: "", weeks: 4, shiftHours: 24, method: "balanced", minRest: 24, members: [] });
  const [planResult, setPlanResult] = useState<PlanResult | null>(null);
  const [planSlots, setPlanSlots] = useState<ShiftSlot[]>([]);
  const [planBusy, setPlanBusy] = useState(false);
  const [shiftsSchedule, setShiftsSchedule] = useState<OnCallSchedule | null>(null);
  const [shiftRows, setShiftRows] = useState<ShiftRow[]>([]);
  const [awayModal, setAwayModal] = useState(false);
  const [awayRows, setAwayRows] = useState<AwayRow[]>([]);
  const [awayForm, setAwayForm] = useState({ handle: "", from: "", to: "", reason: "" });
  const [onCallNow, setOnCallNow] = useState<Record<string, OnCallNow>>({});
  const [unassignedOnly, setUnassignedOnly] = useState(false);
  const [payloadFields, setPayloadFields] = useState<PayloadField[]>([]);
  const [connectorPicker, setConnectorPicker] = useState(false);
  const [connectors, setConnectors] = useState<ConnectorDefinition[]>([]);
  const [integrations, setIntegrations] = useState<TenantIntegration[]>([]);
  const [integrationModal, setIntegrationModal] = useState(false);
  const [editingConnector, setEditingConnector] = useState<ConnectorDefinition | null>(null);
  const [editingIntegration, setEditingIntegration] = useState<TenantIntegration | null>(null);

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
  const [scheduleStartsAt, setScheduleStartsAt] = useState(localDateTime(new Date().toISOString()));
  const [scheduleMembers, setScheduleMembers] = useState<string[]>([]);
  const [editingScheduleId, setEditingScheduleId] = useState<string | null>(null);
  const [tenants, setTenants] = useState<TenantRecord[]>([]);
  const [tenantSecret, setTenantSecret] = useState("");
  const [tenantMenu, setTenantMenu] = useState<TenantMenu | null>(null);
  const [managedTenant, setManagedTenant] = useState<TenantRecord | null>(null);
  const [managedTenantKeys, setManagedTenantKeys] = useState<ApiKey[]>([]);
  const [managedTenantSecret, setManagedTenantSecret] = useState("");
  const [managedExpiryDrafts, setManagedExpiryDrafts] = useState<Record<string, string>>({});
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
  const [draftSteps, setDraftSteps] = useState([{ delay_minutes: 0, target_type: "team", target: "" }]);

  const [keys, setKeys] = useState<ApiKey[]>([]);
  const [newKeyExpiry, setNewKeyExpiry] = useState("");
  const [keyExpiryDrafts, setKeyExpiryDrafts] = useState<Record<string, string>>({});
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
      const res = await fetch(`/backend${path}`, { ...opts, headers, credentials: "same-origin" });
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
        if (me.must_change_password) {
          setMustChange(true);
          return;
        }
        setMustChange(false);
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
        setMatchingIncidents(inc.matching_incidents ?? (inc.incidents || []).length);
        setLastUpdated(new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" }));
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
      if (granted && granted.includes("access.accounts")) {
        try {
          const a = await request("/v1/auth/accounts", { cache: "no-store" });
          setLoginAccounts(a.accounts || []);
        } catch {}
      }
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
    if (saved === "left" || saved === "right" || saved === "top" || saved === "bottom") setNavPosition(saved);
    setNavCollapsed(localStorage.getItem("relayops.navCollapsed") === "true");
    {
      const ps = Number(localStorage.getItem("relayops.pageSize"));
      if ([10, 20, 50, 100, 500].includes(ps)) setPageSize(ps);
    }
    try {
      const g = JSON.parse(localStorage.getItem("relayops.navGroupsClosed") || "[]");
      if (Array.isArray(g)) setNavGroupsClosed(g.filter((x: unknown) => typeof x === "string"));
    } catch {}
    try {
      setWelcomeDismissed(localStorage.getItem("relayops.welcomeDismissed") === "true");
    } catch {}
    try {
      const d = JSON.parse(localStorage.getItem("relayops.dismissedDupes") || "[]");
      if (Array.isArray(d)) setDismissed(d.filter((x: unknown) => typeof x === "string"));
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
    return r ? Array.from(new Set([r.team, ...(r.groups || [])].map((t) => (t || "").trim()).filter(Boolean))) : [];
  };

  const assignsDirectly = (handle: string) =>
    !!myResp?.handle &&
    (myResp.handle === handle ||
      leads.some((l) => l.handle === myResp.handle && teamsOfResponder(handle).includes(l.team)));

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
    if (!hasDeliverableChannel(u)) return "No active deliverable channel (e-mail, Slack, Discord, or signed webhook)";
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
        new Set(users.flatMap((u) => [u.team, ...(u.groups || [])].map((g) => g.trim()).filter(Boolean))),
      ).sort((a, b) => a.localeCompare(b)),
    [users],
  );

  const applySummaryFilter = (filter: "open" | "critical" | "acknowledged" | "resolvedToday" | "total") => {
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
          (status === "all" || (status === "open" ? x.status !== "resolved" : x.status === status)) &&
          (severity === "all" || x.severity === severity) &&
          (summaryFilter !== "resolvedToday" ||
            (x.status === "resolved" && new Date(x.updated_at).toDateString() === new Date().toDateString())) &&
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
          body: JSON.stringify({ tenant_slug: loginTenant, email: loginEmail, password: loginPassword }),
        },
        "",
      );
      localStorage.removeItem("relayops.key");
      setKey("");
      setCurrentUser(r.user);
      setRole(r.user.role);
      setProductOwner(!!r.user.is_product_owner);
      setTenant(`${r.tenant.name} · ${r.tenant.slug}`);
      if (r.user.must_change_password) {
        setPendingPasscode(loginPassword);
        setPwForm({ current: loginPassword, next: "", confirm: "" });
        setMustChange(true);
      }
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
          body: JSON.stringify({ email: loginEmail, display_name: loginName, password: loginPassword, role: "owner" }),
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
        { method: "POST", body: JSON.stringify({ email: loginEmail, password: loginPassword }) },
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
      const [me, sessions] = await Promise.all([request("/v1/auth/me"), request("/v1/auth/sessions")]);
      setCurrentUser(me.user);
      setBrowserSessions(sessions.sessions || []);
      void loadProfile();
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
      !window.confirm(`Disable ${a.display_name}? They are signed out everywhere and cannot sign in until re-enabled.`)
    )
      return;
    try {
      await request(`/v1/auth/accounts/${a.id}/active`, { method: "PUT", body: JSON.stringify({ active }) });
      const r = await request("/v1/auth/accounts");
      setLoginAccounts(r.accounts || []);
      ping(active ? `${a.display_name} enabled` : `${a.display_name} disabled`);
    } catch (err) {
      ping((err as Error).message);
    }
  };

  const loadProfile = async () => {
    try {
      const r = await request("/v1/profile", { cache: "no-store" });
      setProfile(r.profile);
      setProfileResponder(r.responder);
      setProfileForm({
        display_name: r.profile.display_name,
        phone: r.profile.phone,
        job_title: r.profile.job_title,
        timezone: r.profile.timezone,
      });
    } catch (e) {
      ping((e as Error).message);
    }
  };

  const saveProfile = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    try {
      const r = await request("/v1/profile", { method: "PUT", body: JSON.stringify(profileForm) });
      setProfile(r.profile);
      if (currentUser) setCurrentUser({ ...currentUser, display_name: r.profile.display_name });
      ping("Profile saved");
    } catch (err) {
      ping((err as Error).message);
    }
  };

  const submitPasswordChange = async (e: FormEvent<HTMLFormElement>, forced: boolean) => {
    e.preventDefault();
    if (pwForm.next !== pwForm.confirm) {
      ping("The two new passwords do not match");
      return;
    }
    setPwBusy(true);
    try {
      await request("/v1/auth/change-password", {
        method: "POST",
        body: JSON.stringify({ current_password: pwForm.current, new_password: pwForm.next }),
      });
      setPwForm({ current: "", next: "", confirm: "" });
      setPendingPasscode("");
      if (forced) {
        setMustChange(false);
        ping("Your password is set. Welcome to RelayOps.");
        await refresh();
      } else {
        ping("Password changed. Your other browsers were signed out.");
      }
    } catch (err) {
      ping((err as Error).message);
    } finally {
      setPwBusy(false);
    }
  };

  const reloadAccounts = async () => {
    const a = await request("/v1/auth/accounts", { cache: "no-store" });
    setLoginAccounts(a.accounts || []);
  };

  const createLoginAccount = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    const f = new FormData(form);
    try {
      const r = await request("/v1/auth/accounts", {
        method: "POST",
        body: JSON.stringify({
          display_name: String(f.get("display_name") || "").trim(),
          email: String(f.get("email") || "").trim(),
          role: String(f.get("role") || "responder"),
          send_email: f.get("send_email") !== null,
        }),
      });
      setIssued({
        kind: "created",
        name: r.account.display_name,
        email: r.account.email,
        organization: r.sign_in.organization,
        passcode: r.temporary_passcode,
        expires_at: r.expires_at,
        emailed: r.emailed,
        email_error: r.email_error,
      });
      form.reset();
      await reloadAccounts();
    } catch (err) {
      ping((err as Error).message);
    }
  };

  const resetAccountPasscode = async (a: AuthAccount) => {
    if (
      !window.confirm(
        `Issue a new temporary passcode for ${a.display_name}? Their current password stops working and they are signed out everywhere. They choose a new password when they next sign in.`,
      )
    )
      return;
    try {
      const r = await request(`/v1/auth/accounts/${a.id}/reset-passcode`, {
        method: "POST",
        body: JSON.stringify({ send_email: emailOnReset }),
      });
      setIssued({
        kind: "reset",
        name: r.account.display_name,
        email: r.account.email,
        organization: r.sign_in.organization,
        passcode: r.temporary_passcode,
        expires_at: r.expires_at,
        emailed: r.emailed,
        email_error: r.email_error,
      });
      await reloadAccounts();
    } catch (err) {
      ping((err as Error).message);
    }
  };

  const dismissWelcome = () => {
    setWelcomeDismissed(true);
    try {
      localStorage.setItem("relayops.welcomeDismissed", "true");
    } catch {}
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
    setMustChange(false);
    setPendingPasscode("");
    setProfile(null);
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

  const submitIncident = async (e: FormEvent<HTMLFormElement>, isTest: boolean) => {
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
    const dedup = isTest ? `relayops-test-${crypto.randomUUID()}` : String(f.get("dedup_key") || "").trim();
    setBusy(true);
    try {
      const result = await request("/v1/alerts", {
        method: "POST",
        body: JSON.stringify({
          dedup_key: dedup,
          title,
          description: String(f.get("description") || ""),
          severity: String(f.get("severity") || "warning"),
          source: isTest ? "relayops-test-flow" : String(f.get("source") || "manual"),
          service: String(f.get("service") || ""),
          labels: isTest ? { relayops_test: true } : {},
          metadata: isTest ? { test: true, created_from: "nextjs-dashboard" } : {},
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

  const actOnIncident = async (incident: Incident, action: "acknowledge" | "resolve") => {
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
      await choose({ ...incident, status: "acknowledged", updated_at: new Date().toISOString() });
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
      const [r, l] = await Promise.all([request("/v1/notification-users"), request("/v1/team-leads")]);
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
      const [u, s] = await Promise.all([request("/v1/notification-users"), request("/v1/schedules")]);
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
      const [r, u] = await Promise.allSettled([request("/v1/schedules"), request("/v1/notification-users")]);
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
      if (Number.isNaN(starts.getTime())) throw new Error("Choose a valid rotation start time");
      if (!scheduleMembers.length) throw new Error("Choose at least one responder for the rotation");
      const body = {
        name: scheduleName,
        timezone: scheduleTimezone,
        rotation_interval_minutes: Number(scheduleInterval),
        rotation_starts_at: starts.toISOString(),
        members: scheduleMembers,
        team: scheduleTeam,
      };
      const result = await request(editingScheduleId ? `/v1/schedules/${editingScheduleId}` : "/v1/schedules", {
        method: editingScheduleId ? "PUT" : "POST",
        body: JSON.stringify(body),
      });
      setSchedules((current) =>
        editingScheduleId
          ? current.map((s) => (s.id === editingScheduleId ? result.schedule : s))
          : [...current, result.schedule].sort((a, b) => a.name.localeCompare(b.name)),
      );
      clearScheduleDraft();
      ping("On-call schedule saved");
    } catch (e) {
      ping((e as Error).message);
    }
  };

  const removeSchedule = async (id: string) => {
    if (!window.confirm("Delete this on-call schedule? Escalation steps using it will retry until updated.")) return;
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
      const r: AnalyticsCounts = await request("/v1/analytics/incidents", { cache: "no-store" });
      setAnalytics(r);
      setChartPoints((points) => [...points, { at: Date.now(), total: r.total }].slice(-60));
    } catch (e) {
      ping(`Could not load analysis: ${(e as Error).message}`);
    }
  }, [key, role, perms, query, request]);

  useEffect(() => {
    if ((page !== "analysis" && page !== "incidents") || (!key && !role) || livePaused) return;
    loadAnalytics();
    const timer = window.setInterval(loadAnalytics, 10000);
    return () => window.clearInterval(timer);
  }, [page, key, role, livePaused, loadAnalytics]);

  const loadPerformance = useCallback(async () => {
    if (!key && !role) return;
    if (perms && !perms.capabilities.includes("analytics.performance")) return;
    try {
      const r: Performance = await request(`/v1/analytics/performance${perfDays ? `?days=${perfDays}` : ""}`, {
        cache: "no-store",
      });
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
      dir: cur.key === k ? (cur.dir === 1 ? -1 : 1) : k === "handled" || k === "resolved" ? -1 : 1,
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
      const cmp = typeof av === "string" ? av.localeCompare(String(bv)) : Number(av) - Number(bv);
      return cmp ? cmp * d : a.name.localeCompare(b.name);
    });
  };

  const leaderRows = (() => {
    const list = (leaderScope === "people" ? performance?.by_user : performance?.by_team) || [];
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
          ? Number(a.mttr_seconds) - Number(b.mttr_seconds) || a.name.localeCompare(b.name)
          : Number(a.mtat_seconds) - Number(b.mtat_seconds) || a.name.localeCompare(b.name),
    );
  })();

  const openIntegrations = async () => {
    setNavActive("integrations");
    setPage("integrations");
    if (!can("connections.manage")) {
      ping("Connection configuration is not permitted for your role");
      return;
    }
    try {
      const [catalog, saved] = await Promise.all([request("/v1/integration-catalog"), request("/v1/integrations")]);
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
        await request(`/v1/notification-users/${encodeURIComponent(editingUser.handle)}`, {
          method: "PUT",
          body: JSON.stringify(body),
        });
      } else {
        await request("/v1/notification-users", {
          method: "POST",
          body: JSON.stringify({ handle: String(f.get("handle") || "").trim(), ...body }),
        });
      }
      await reloadUsers();
      await refreshRoutes();
      const wasEdit = !!editingUser;
      closeUserModal();
      ping(wasEdit ? "Responder updated" : "Responder added; a default relay route was created");
    } catch (err) {
      ping((err as Error).message);
    }
  };

  const pauseUser = async (u: NotifyUser) => {
    try {
      await request(`/v1/notification-users/${encodeURIComponent(u.handle)}`, { method: "DELETE" });
      await reloadUsers();
      ping(`${u.handle} paused`);
    } catch (err) {
      ping((err as Error).message);
    }
  };

  const resumeUser = async (u: NotifyUser) => {
    try {
      const body: Record<string, unknown> = { team: u.team, groups: u.groups || [], active: true };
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
      await request(`/v1/notification-users/${encodeURIComponent(u.handle)}?permanent=true`, { method: "DELETE" });
      await reloadUsers();
      await refreshRoutes();
      ping(`${u.handle} removed`);
    } catch (err) {
      ping((err as Error).message);
    }
  };

  const removePolicy = async (p: Policy) => {
    if (!window.confirm(`Delete relay route "${p.name}"? Relays that use it stop escalating.`)) return;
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
        body: JSON.stringify({ assignee: assignChoice, note: String(f.get("note") || "") }),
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
    const reason = String(new FormData(e.currentTarget).get("reason") || "").trim();
    const target = spikeTarget;
    setBusy(true);
    try {
      const r = await request(`/v1/incidents/${target.id}/spike`, { method: "POST", body: JSON.stringify({ reason }) });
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
      await request(`/v1/assignment-requests/${q.id}/${accept ? "accept" : "decline"}`, { method: "POST" });
      ping(accept ? `You now own ${q.incident_number}` : `Declined ${q.incident_number}`);
      await refresh();
      if (accept) await viewRelay(q.incident_id);
    } catch (err) {
      ping((err as Error).message);
    }
  };

  const answerSpike = async (sp: SpikeRow, action: "reassign" | "dismiss", assignee: string, note: string) => {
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
      await request(`/v1/team-leads/${encodeURIComponent(team)}`, { method: "PUT", body: JSON.stringify({ handle }) });
      const r = await request("/v1/team-leads");
      setLeads(r.leads || []);
      ping(`${handle} now leads ${team}`);
    } catch (err) {
      ping((err as Error).message);
    }
  };

  const clearLead = async (team: string) => {
    try {
      await request(`/v1/team-leads/${encodeURIComponent(team)}`, { method: "DELETE" });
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
      await request(`/v1/notification-deliveries/${id}/retry`, { method: "POST" });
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
        body: JSON.stringify({ name: String(f.get("name")), slug: String(f.get("slug")) }),
      });
      setTenantSecret(r.api_key);
      const list = await request("/v1/tenants");
      setTenants(list.tenants || []);
      ping("Tenant created; save its key now");
    } catch (e) {
      ping((e as Error).message);
    }
  };

  const beginIntegration = (connector: ConnectorDefinition, record: TenantIntegration | null = null) => {
    setEditingConnector(connector);
    setEditingIntegration(record);
    const values: Record<string, string> = {};
    for (const f of connector.config_fields) {
      const saved = record?.configuration?.[f.key];
      values[f.key] = typeof saved === "string" && saved ? saved : f.default || "";
    }
    setConfigValues(values);
    const saved = record?.configuration?.payload_fields;
    setPayloadFields(
      Array.isArray(saved) ? withMandatory(connector, saved as PayloadField[]) : defaultPayloadFields(connector),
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
      credential_reference: String(f.get("credential_reference") || "").trim() || null,
    };
    try {
      const path = editingIntegration ? `/v1/integrations/${editingIntegration.id}` : "/v1/integrations";
      await request(path, { method: editingIntegration ? "PUT" : "POST", body: JSON.stringify(body) });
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
      const r = await request(`/v1/integrations/${id}/validate`, { method: "POST" });
      const list = await request("/v1/integrations");
      setIntegrations(list.integrations || []);
      ping(
        r.provider_adapter_available ? "Configuration validated" : "Fields valid; provider adapter is not installed",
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
          setGroupsRes(await request(`/v1/intelligence/groups?${q}&mode=${groupMode}`, { cache: "no-store" }));
        } else {
          setAnomalyRes(await request(`/v1/intelligence/anomalies?hours=${intelHours}`, { cache: "no-store" }));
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
        body: JSON.stringify({ duplicate_ids: c.duplicates.map((d) => d.relay.id) }),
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
    if (page === "intelligence" && intelTab === "groups" && groupMode === "rules") await loadIntelligence("groups");
  };

  const saveRule = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!ruleDraft) return;
    const body = {
      name: ruleDraft.name.trim(),
      enabled: ruleDraft.enabled,
      group_label: ruleDraft.group_label.trim(),
      conditions: ruleDraft.conditions.map((c) => ({ field: c.field.trim(), op: c.op, value: c.value.trim() })),
    };
    try {
      if (ruleDraft.id)
        await request(`/v1/relay-group-rules/${ruleDraft.id}`, { method: "PUT", body: JSON.stringify(body) });
      else await request("/v1/relay-group-rules", { method: "POST", body: JSON.stringify(body) });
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
      await request("/v1/relay-group-rules/reorder", { method: "POST", body: JSON.stringify({ ids }) });
      await afterRuleChange();
    } catch (err) {
      ping((err as Error).message);
    }
  };

  const setDraftCondition = (index: number, patch: Partial<RuleCondition>) =>
    setRuleDraft((d) =>
      d ? { ...d, conditions: d.conditions.map((c, i) => (i === index ? { ...c, ...patch } : c)) } : d,
    );

  const loadOnCallNow = async (list: OnCallSchedule[]) => {
    const next: Record<string, OnCallNow> = {};
    await Promise.all(
      list.map(async (sc) => {
        try {
          next[sc.id] = await request(`/v1/schedules/${sc.id}/on-call`, { cache: "no-store" });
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
      const r: PlanResult = await request(`/v1/schedules/${planSchedule.id}/plan`, {
        method: "POST",
        body: JSON.stringify({
          starts_at: new Date(planForm.starts).toISOString(),
          weeks: planForm.weeks,
          shift_hours: planForm.shiftHours,
          method: planForm.method,
          members: planForm.members,
          min_rest_hours: planForm.minRest,
        }),
      });
      setPlanResult(r);
      setPlanSlots(r.slots);
    } catch (err) {
      ping((err as Error).message);
    } finally {
      setPlanBusy(false);
    }
  };

  const changePlanSlot = (index: number, handle: string) =>
    setPlanSlots((cur) => cur.map((x) => (x.index === index ? { ...x, handle: handle || null } : x)));

  const planTotals = () =>
    planResult
      ? planResult.members.map((m) => {
          const mine = planSlots.filter((x) => x.handle === m.handle);
          const hours = mine.reduce((t, x) => t + hoursBetween(x.starts_at, x.ends_at), 0);
          return { ...m, shifts: mine.length, planned_hours: hours, final_hours: m.initial_hours + hours };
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
          shifts: chosen.map((x) => ({ handle: x.handle, starts_at: x.starts_at, ends_at: x.ends_at })),
          replace_from: planResult.starts_at,
          replace_to: planResult.ends_at,
          allow_conflicts: allowConflicts,
        }),
      });
      ping(`Applied ${r.applied} shifts${r.replaced ? ` (replaced ${r.replaced})` : ""}`);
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
      const r = await request(`/v1/schedules/${sc.id}/shifts`, { cache: "no-store" });
      setShiftRows(r.shifts || []);
    } catch (e) {
      ping((e as Error).message);
    }
  };

  const reloadShifts = async () => {
    if (!shiftsSchedule) return;
    const r = await request(`/v1/schedules/${shiftsSchedule.id}/shifts`, { cache: "no-store" });
    setShiftRows(r.shifts || []);
    await loadOnCallNow(schedules);
  };

  const changeShift = async (row: ShiftRow, handle: string, allowConflicts = false) => {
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
      if (!allowConflicts && /time off|away/.test(msg) && window.confirm(`${msg}\n\nAssign anyway?`)) {
        await changeShift(row, handle, true);
        return;
      }
      ping(msg);
    }
  };

  const removeShift = async (row: ShiftRow) => {
    if (
      !shiftsSchedule ||
      !window.confirm(`Remove ${row.handle}'s shift? The rotation decides who is on call for that period.`)
    )
      return;
    try {
      await request(`/v1/schedules/${shiftsSchedule.id}/shifts/${row.id}`, { method: "DELETE" });
      ping("Shift removed");
      await reloadShifts();
    } catch (err) {
      ping((err as Error).message);
    }
  };

  const loadAway = async () => {
    try {
      const r = await request("/v1/unavailability?days=180", { cache: "no-store" });
      setAwayRows(r.unavailability || []);
    } catch (e) {
      ping((e as Error).message);
    }
  };

  const openAway = async () => {
    const from = new Date();
    from.setMinutes(0, 0, 0);
    from.setHours(from.getHours() + 1);
    setAwayForm({ handle: isAdmin ? "" : myResp?.handle || "", from: toLocalInput(from), to: "", reason: "" });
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
      const m: PermMatrix = await request("/v1/permissions", { cache: "no-store" });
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
      const m: PermMatrix = await request("/v1/permissions", { method: "PUT", body: JSON.stringify({ changes }) });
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
    if (!window.confirm("Reset every role to the default permissions? All custom changes are removed.")) return;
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
      d ? { ...d, conditions: d.conditions.map((c, i) => (i === index ? { ...c, ...patch } : c)) } : d,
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
    conditions: r.conditions.map((c) => ({ field: c.field.trim(), op: c.op, value: c.value.trim() })),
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
      else await request("/v1/routing-rules", { method: "POST", body: JSON.stringify(ruleBody(ruleEditor)) });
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

  const setRuleMode = async (r: RoutingRule, mode: "off" | "dry_run" | "active") => {
    if (mode === r.mode) return;
    if (
      mode === "active" &&
      !window.confirm(
        `Make "${r.name}" Active? From now on, new relays that match and arrive without a route are given "${r.route_name || "its route"}" and its people are paged.${r.stats.would_apply_24h ? ` In dry run it would have routed ${r.stats.would_apply_24h} relay${r.stats.would_apply_24h === 1 ? "" : "s"} in the last 24 hours.` : " It has not matched anything in dry run in the last 24 hours."} It switches itself to dry run if it routes ${r.hourly_limit} relays in an hour.`,
      )
    )
      return;
    try {
      await request(`/v1/routing-rules/${r.id}`, { method: "PUT", body: JSON.stringify(ruleBody({ ...r, mode })) });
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
      await request("/v1/routing-rules/reorder", { method: "POST", body: JSON.stringify({ ids }) });
      await loadRouting();
    } catch (err) {
      ping((err as Error).message);
    }
  };

  const deleteRoutingRule = async (r: RoutingRule) => {
    if (!window.confirm(`Delete the rule "${r.name}"? Relays it already routed keep their routes.`)) return;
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
          body: JSON.stringify({ conditions: ruleBody(ruleEditor).conditions, days: replayDays }),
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
      setRelayRouting(await request(`/v1/incidents/${rel.id}/routing`, { cache: "no-store" }));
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
    const name = policies.find((p) => p.id === rerouteChoice)?.name || "the chosen route";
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
        body: JSON.stringify({ route_id: rerouteChoice, reason: rerouteReason }),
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
      await request(`/v1/incidents/${whyRelay.id}/route/revert`, { method: "POST" });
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
      d ? { ...d, conditions: d.conditions.map((c, i) => (i === index ? { ...c, ...patch } : c)) } : d,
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
    conditions: r.conditions.map((c) => ({ field: c.field.trim(), op: c.op, value: c.value.trim() })),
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
      else await request("/v1/storm-rules", { method: "POST", body: JSON.stringify(stormBody(stormEditor)) });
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

  const setStormMode = async (r: StormRule, mode: "off" | "dry_run" | "active") => {
    if (mode === r.mode) return;
    if (
      mode === "active" &&
      !window.confirm(
        `Make "${r.name}" Active? From now on ${r.threshold} matching relays within ${r.window_minutes} minutes open one storm relay that pages "${r.route_name || "its route"}". The related relays keep their own routes.${r.stats.would_open_24h ? ` In dry run it would have opened ${r.stats.would_open_24h} storm${r.stats.would_open_24h === 1 ? "" : "s"} in the last 24 hours.` : " It has not opened any storm in dry run in the last 24 hours."}`,
      )
    )
      return;
    try {
      await request(`/v1/storm-rules/${r.id}`, { method: "PUT", body: JSON.stringify(stormBody({ ...r, mode })) });
      ping(`"${r.name}" is now ${MODE_LABEL[mode]}`);
      await loadRouting();
    } catch (err) {
      ping((err as Error).message);
    }
  };

  const deleteStormRule = async (r: StormRule) => {
    if (!window.confirm(`Delete the storm rule "${r.name}"? Storm relays it already opened stay as they are.`)) return;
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

  const createKey = async (e: FormEvent) => {
    e.preventDefault();
    try {
      const r = await request("/v1/api-keys", {
        method: "POST",
        body: JSON.stringify({
          name: newKeyName,
          role: newKeyRole,
          expires_at: newKeyExpiry ? new Date(newKeyExpiry).toISOString() : null,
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
    if (!window.confirm("Revoke this key? Any system using it will lose access.")) return;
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
        body: JSON.stringify({ expires_at: draft ? new Date(draft).toISOString() : null }),
      });
      setKeys(keys.map((k) => (k.id === id ? r.api_key : k)));
      ping(draft ? "API key expiration updated" : "API key expiration removed");
    } catch (e) {
      ping((e as Error).message);
    }
  };

  const rotateKey = async (id: string) => {
    if (!window.confirm("Replace this API key now? The old key will stop working immediately.")) return;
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
      const r = await request(`/v1/tenants/${managedTenant.id}/api-keys/${id}`, {
        method: "PUT",
        body: JSON.stringify({ expires_at: draft ? new Date(draft).toISOString() : null }),
      });
      setManagedTenantKeys(managedTenantKeys.map((k) => (k.id === id ? r.api_key : k)));
      ping(draft ? "Tenant API key expiration updated" : "Tenant API key expiration removed");
    } catch (e) {
      ping((e as Error).message);
    }
  };

  const rotateManagedKey = async (id: string) => {
    if (!managedTenant || !window.confirm("Replace this tenant API key? Its old value will stop working immediately."))
      return;
    try {
      const r = await request(`/v1/tenants/${managedTenant.id}/api-keys/${id}/rotate`, { method: "POST" });
      setManagedTenantSecret(r.secret);
      await refreshManagedTenantKeys();
      ping("Tenant key replaced; copy the new secret now");
    } catch (e) {
      ping((e as Error).message);
    }
  };

  const revokeManagedKey = async (id: string) => {
    if (!managedTenant || !window.confirm("Revoke this tenant API key now? Services using it will lose access."))
      return;
    try {
      await request(`/v1/tenants/${managedTenant.id}/api-keys/${id}`, { method: "DELETE" });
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
        chartPoints.length < 2 ? pad + (width - pad * 2) / 2 : pad + (i * (width - pad * 2)) / (chartPoints.length - 1),
      y: height - pad - (p.total / max) * (height - pad * 2),
    }));
    return { width, height, pad, coords, path: coords.map((p, i) => `${i ? "L" : "M"}${p.x},${p.y}`).join(" "), max };
  }, [chartPoints]);
  const active = rows.filter((x) => x.status !== "resolved"),
    critical = active.filter((x) => x.severity === "critical").length,
    acked = active.filter((x) => x.status === "acknowledged").length,
    resolved = rows.filter(
      (x) => x.status === "resolved" && new Date(x.updated_at).toDateString() === new Date().toDateString(),
    ).length;

  return {
    access,
    acked,
    act,
    actOnIncident,
    active,
    addAway,
    analytics,
    anomalyRes,
    answerRequest,
    answerSpike,
    applyPlan,
    applySummaryFilter,
    assignChoice,
    assignRequests,
    assignTarget,
    assignsDirectly,
    authBusy,
    authError,
    authReady,
    awayForm,
    awayModal,
    awayRows,
    beginIntegration,
    bootstrapKey,
    browserSessions,
    busy,
    can,
    canRespond,
    cellValue,
    changePlanSlot,
    changeShift,
    chartGeometry,
    chartPoints,
    choose,
    chooseConnector,
    clearLead,
    clearScheduleDraft,
    closePlanner,
    closeUserModal,
    configValues,
    connectorCategory,
    connectorPicker,
    connectorSearch,
    connectors,
    createKey,
    createLoginAccount,
    createTenant,
    critical,
    currentUser,
    decisionFilter,
    deleteRoutingRule,
    deleteRule,
    deleteStormRule,
    deliveries,
    dismissCluster,
    dismissWelcome,
    dismissed,
    draftSteps,
    dupes,
    editRule,
    editSchedule,
    editStormRule,
    editingConnector,
    editingIntegration,
    editingScheduleId,
    editingUser,
    emailOnReset,
    events,
    formatOpen,
    generatePlan,
    goDesk,
    goDeskSearch,
    goDeskUnassigned,
    groupChoices,
    groupDraftName,
    groupMode,
    groupRules,
    groupsRes,
    incidentMenu,
    integrationModal,
    integrations,
    intelBusy,
    intelHours,
    intelSens,
    intelTab,
    isAdmin,
    issued,
    key,
    keyExpiryDrafts,
    keys,
    lastUpdated,
    leaderAll,
    leaderMetric,
    leaderRows,
    leaderScope,
    leads,
    livePaused,
    loadIntelligence,
    loadManagedTenantKeys,
    loadPerformance,
    loadRouting,
    loginAccounts,
    loginEmail,
    loginMode,
    loginName,
    loginPassword,
    loginRequired,
    loginTenant,
    managedExpiryDrafts,
    managedTenant,
    managedTenantKeys,
    managedTenantSecret,
    matchingIncidents,
    mergeCluster,
    mergedList,
    missingNeeds,
    modal,
    moveRoutingRule,
    moveRule,
    mustChange,
    myResp,
    navActive,
    navCollapsed,
    navGroupsClosed,
    navPosition,
    newKeyExpiry,
    newKeyName,
    newKeyRole,
    newRuleEditor,
    newStormEditor,
    notices,
    onCallNow,
    openAccess,
    openAccountPage,
    openAway,
    openDeliveries,
    openIntegrations,
    openPermissions,
    openPlanner,
    openPolicies,
    openRules,
    openSchedules,
    openShifts,
    openTenants,
    openUserModal,
    openUsers,
    openWhy,
    page,
    pageCount,
    pageRows,
    pageSize,
    pauseUser,
    payloadFields,
    perfDays,
    perfSort,
    performance,
    permBusy,
    permDraft,
    permMatrix,
    permViewAs,
    perms,
    permsFailed,
    ping,
    planBusy,
    planForm,
    planResult,
    planSchedule,
    planSlots,
    planTotals,
    policies,
    policyModal,
    previewText,
    productOwner,
    profile,
    profileForm,
    profileResponder,
    pwBusy,
    pwForm,
    queryInput,
    refresh,
    refreshing,
    relayRouting,
    removeAway,
    removeIntegration,
    removePolicy,
    removeSchedule,
    removeShift,
    removeUser,
    replay,
    replayDays,
    rerouteChoice,
    rerouteReason,
    resetAccountPasscode,
    resetPermissions,
    resolveTarget,
    resolved,
    responders,
    restoreDismissed,
    resumeUser,
    retryDelivery,
    revertRoute,
    revoke,
    revokeBrowserSession,
    revokeManagedKey,
    role,
    rotateKey,
    rotateManagedKey,
    routingBusy,
    routingDecisions,
    routingRules,
    ruleDraft,
    ruleEditor,
    rulesModal,
    runReplay,
    runStormReplay,
    safePage,
    saveIntegration,
    saveKeyExpiry,
    saveManagedExpiration,
    savePermissions,
    savePolicy,
    saveProfile,
    saveRoutingRule,
    saveRule,
    saveSchedule,
    saveSettings,
    saveStormRule,
    saveUser,
    scheduleBlockReason,
    scheduleInterval,
    scheduleMembers,
    scheduleName,
    scheduleStartsAt,
    scheduleTeam,
    scheduleTimezone,
    schedules,
    secret,
    selected,
    selectedGroups,
    setAccess,
    setAccountActive,
    setAssignChoice,
    setAssignTarget,
    setAuthError,
    setAwayForm,
    setAwayModal,
    setBootstrapKey,
    setConfigValues,
    setConnectorCategory,
    setConnectorPicker,
    setConnectorSearch,
    setDecisionFilter,
    setDraftCondition,
    setDraftSteps,
    setEditorCondition,
    setEmailOnReset,
    setFormatOpen,
    setGroupDraftName,
    setGroupMode,
    setIncidentMenu,
    setIntegrationModal,
    setIntelHours,
    setIntelSens,
    setIntelTab,
    setIssued,
    setKey,
    setKeyExpiryDrafts,
    setLead,
    setLeaderAll,
    setLeaderMetric,
    setLeaderScope,
    setLivePaused,
    setLoginEmail,
    setLoginMode,
    setLoginName,
    setLoginPassword,
    setLoginTenant,
    setManagedExpiryDrafts,
    setManagedTenant,
    setModal,
    setNavActive,
    setNavCollapsed,
    setNavPosition,
    setNewKeyExpiry,
    setNewKeyName,
    setNewKeyRole,
    setPage,
    setPageIndex,
    setPageSize,
    setPayloadFields,
    setPerfDays,
    setPermDraft,
    setPermViewAs,
    setPlanForm,
    setPlanResult,
    setPlanSlots,
    setPolicyModal,
    setPreviewText,
    setProfileForm,
    setPwForm,
    setQuery,
    setQueryInput,
    setReplay,
    setReplayDays,
    setRerouteChoice,
    setRerouteReason,
    setResolveTarget,
    setRuleDraft,
    setRuleEditor,
    setRuleMode,
    setRulesModal,
    setScheduleInterval,
    setScheduleMembers,
    setScheduleName,
    setScheduleStartsAt,
    setScheduleTeam,
    setScheduleTimezone,
    setSelectedGroups,
    setSettings,
    setSeverity,
    setShiftsSchedule,
    setSpikeAnswer,
    setSpikeTarget,
    setStatus,
    setStormCondition,
    setStormEditor,
    setStormMode,
    setStormReplay,
    setStormReplayDays,
    setSummaryFilter,
    setTenantMenu,
    setToast,
    setUnassignedOnly,
    setWhyRelay,
    settings,
    severity,
    shiftRows,
    shiftsSchedule,
    signOut,
    sortBy,
    sortedPerf,
    spikeAnswer,
    spikeTarget,
    spikes,
    status,
    stormEditor,
    stormInfo,
    stormReplay,
    stormReplayDays,
    stormRules,
    storms,
    submitAssign,
    submitDemo,
    submitIncident,
    submitLogin,
    submitPasswordChange,
    submitRecovery,
    submitReroute,
    submitResolve,
    submitSetup,
    submitSpike,
    summaryFilter,
    tenant,
    tenantMenu,
    tenantSecret,
    tenants,
    toast,
    toggleCell,
    toggleNavGroup,
    toggleRule,
    totalIncidents,
    unassignedOnly,
    unmergeRelay,
    userModal,
    users,
    validateIntegration,
    viewRelay,
    visible,
    welcomeDismissed,
    whyRelay,
  };
}

export type AppModel = ReturnType<typeof useRelayOps>;

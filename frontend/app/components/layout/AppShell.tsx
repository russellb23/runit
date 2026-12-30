import type { AppModel } from "../../hooks/useRelayOps";
import { Sidebar } from "./Sidebar";
import { Header } from "./Header";
import { PermissionsFailedBanner, WelcomeBanner } from "./Banners";
import { RelayDesk } from "../../features/relays/RelayDesk";
import { IntelligencePage } from "../../features/intelligence/IntelligencePage";
import { PermissionsPage } from "../../features/permissions/PermissionsPage";
import { RoutingRulesPage } from "../../features/routing/RoutingRulesPage";
import { AnalysisPage } from "../../features/analysis/AnalysisPage";
import { ProfilePage } from "../../features/account/ProfilePage";
import { UsersPage } from "../../features/people/UsersPage";
import { RoutesPage } from "../../features/routes/RoutesPage";
import { SchedulesPage } from "../../features/schedules/SchedulesPage";
import { DeliveriesPage } from "../../features/deliveries/DeliveriesPage";
import { ConnectionsPage } from "../../features/connections/ConnectionsPage";
import { TenantsPage } from "../../features/tenants/TenantsPage";
import { ConnectionDialog, ConnectorPickerDialog } from "../../features/connections/ConnectionDialogs";
import { UserDialog } from "../../features/people/UserDialog";
import { RouteDialog } from "../../features/routes/RouteDialog";
import {
  AssignDialog,
  DemoFlowDialog,
  NewRelayDialog,
  RelayContextMenu,
  ResolveDialog,
  RouteHistoryDialog,
  SpikeAnswerDialog,
  SpikeDialog,
} from "../../features/relays/RelayDialogs";
import { PlanShiftsDialog, ShiftsDialog, TimeOffDialog } from "../../features/schedules/ScheduleDialogs";
import { RoutingRuleDialog, StormRuleDialog } from "../../features/routing/RoutingDialogs";
import { PasscodeDialog } from "../../features/account/PasscodeDialog";
import { GroupRulesDialog } from "../../features/intelligence/GroupRulesDialog";
import { AccessDialog, ApiConnectionDialog } from "../../features/access/AccessDialogs";
import { ManagedTenantDialog, TenantMenu } from "../../features/tenants/TenantDialogs";
import { Toast } from "./Toast";

/** The console frame: sidebar navigation, the top bar, the page that is open, and every dialog layer (in stacking order). */
export function AppShell({ m }: { m: AppModel }) {
  const { navCollapsed, navPosition, page } = m;
  return (
    <div className={`appframe nav-${navPosition} ${navCollapsed ? "nav-collapsed" : ""}`}>
      <Sidebar m={m} />
      <main className="shell">
        <Header m={m} />
        <WelcomeBanner m={m} />
        <PermissionsFailedBanner m={m} />
        {page === "incidents" && <RelayDesk m={m} />}
        {page === "intelligence" && <IntelligencePage m={m} />}
        {page === "permissions" && <PermissionsPage m={m} />}
        {page === "routingrules" && <RoutingRulesPage m={m} />}
        {page === "analysis" && <AnalysisPage m={m} />}
        {page === "account" && <ProfilePage m={m} />}
        {page === "users" && <UsersPage m={m} />}
        {page === "policies" && <RoutesPage m={m} />}
        {page === "schedules" && <SchedulesPage m={m} />}
        {page === "deliveries" && <DeliveriesPage m={m} />}
        {page === "integrations" && <ConnectionsPage m={m} />}
        {page === "tenants" && <TenantsPage m={m} />}
        <ConnectorPickerDialog m={m} />
        <ConnectionDialog m={m} />
        <UserDialog m={m} />
        <RouteDialog m={m} />
        <DemoFlowDialog m={m} />
        <NewRelayDialog m={m} />
        <PlanShiftsDialog m={m} />
        <ShiftsDialog m={m} />
        <TimeOffDialog m={m} />
        <RoutingRuleDialog m={m} />
        <PasscodeDialog m={m} />
        <StormRuleDialog m={m} />
        <RouteHistoryDialog m={m} />
        <GroupRulesDialog m={m} />
        <AssignDialog m={m} />
        <ResolveDialog m={m} />
        <SpikeDialog m={m} />
        <SpikeAnswerDialog m={m} />
        <ApiConnectionDialog m={m} />
        <AccessDialog m={m} />
        <TenantMenu m={m} />
        <RelayContextMenu m={m} />
        <ManagedTenantDialog m={m} />
        <Toast m={m} />
      </main>
    </div>
  );
}

import { redirect } from "next/navigation";
import { WorkspaceShell } from "@/features/weddings/workspace-shell";
import { privateStorageAvailable } from "@/server/integrations/r2/private-storage";
import { RestoreSession } from "@/features/auth/session-controls";
import {
  OnboardingFrame,
  WorkspaceUnavailable,
} from "@/features/weddings/onboarding-frame";
import { pageAccount } from "@/server/auth/page-account";
import { weddingAccess } from "@/server/modules/weddings/wedding-access";
import { weddingDto } from "@/server/modules/weddings/wedding-service";
import { listOrganizers } from "@/server/modules/organizers/organizer-members";
import {
  expenseSummary,
  listPlanning,
  readCalendar,
} from "@/server/modules/planning/planning-read";
import type { PlanningKind } from "@/shared/contracts/planning";
import { localCalendarDate } from "@/shared/contracts/wedding-date";
import { PlanningWorkspace } from "./planning-workspace";
import { WeddingCalendar } from "./wedding-calendar";
import { monthRange } from "./planning-display";

export async function PlanningPage({
  kind,
}: {
  kind: PlanningKind | "calendar";
}) {
  const account = await pageAccount();
  if (!account)
    return (
      <OnboardingFrame signedIn={false}>
        <RestoreSession destination={"/" + kind} />
      </OnboardingFrame>
    );
  const access = await weddingAccess(account.user.id);
  if (access.kind === "unavailable")
    return (
      <OnboardingFrame>
        <WorkspaceUnavailable />
      </OnboardingFrame>
    );
  if (access.kind !== "ready") redirect("/welcome");
  const wedding = weddingDto(access.wedding);
  const userId = account.user.id;
  const localToday = localCalendarDate(new Date(), wedding.timezone);
  let content;
  if (kind === "calendar") {
    const month = localToday.slice(0, 7);
    const { from, to } = monthRange(month);
    const { items } = await readCalendar(userId, from, to);
    content = (
      <WeddingCalendar
        initial={items}
        today={localToday}
        timezone={wedding.timezone}
      />
    );
  } else {
    const [rows, events, vendors, members, summary] = await Promise.all([
      listPlanning(kind, userId, { limit: kind === "tasks" ? 100 : 20 }),
      kind === "events" ? null : listPlanning("events", userId, { limit: 30 }),
      kind === "expenses"
        ? listPlanning("vendors", userId, { limit: 100 })
        : null,
      kind === "vendors"
        ? null
        : listOrganizers(userId, { status: "ACTIVE", page: 1, limit: 100 }),
      kind === "expenses" ? expenseSummary(userId, {}) : null,
    ]);
    const options = {
      events:
        events?.data.map((row) => ({ id: row.id, label: row.name })) ?? [],
      vendors:
        vendors?.data.map((row) => ({ id: row.id, label: row.businessName })) ??
        [],
      members:
        members?.data.map((row) => ({ id: row.id, label: row.name })) ?? [],
    };
    const categories =
      kind === "vendors"
        ? wedding.settings.customVendorCategories
        : wedding.settings.customExpenseCategories;
    content = (
      <PlanningWorkspace
        kind={kind}
        initial={rows}
        options={options}
        initialSummary={summary}
        timezone={wedding.timezone}
        today={localToday}
        customCategories={categories}
        receiptEnabled={kind === "expenses" && privateStorageAvailable()}
      />
    );
  }
  return (
    <WorkspaceShell
      account={{ ...account, membership: access.membership }}
      wedding={wedding}
    >
      {content}
    </WorkspaceShell>
  );
}

import { redirect } from "next/navigation";
import Link from "next/link";
import { Printer } from "lucide-react";
import { RestoreSession } from "@/features/auth/session-controls";
import { secondary } from "@/features/organizers/organizer-client";
import { ReportExport } from "@/features/settings/report-export";
import {
  OnboardingFrame,
  WorkspaceUnavailable,
} from "@/features/weddings/onboarding-frame";
import { WorkspacePageHeader } from "@/features/weddings/workspace-page-header";
import { WorkspaceShell } from "@/features/weddings/workspace-shell";
import { pageAccount } from "@/server/auth/page-account";
import { planningReport } from "@/server/modules/planning/planning-read";
import { weddingAccess } from "@/server/modules/weddings/wedding-access";
import { weddingDto } from "@/server/modules/weddings/wedding-service";

export const metadata = {
  title: "Reports | Make My Marriage",
};

const sections = [
  {
    title: "Guests and RSVP",
    reports: [
      [
        "Guest roster",
        "Invitation groups, contact details and assigned ceremonies.",
        "guests",
      ],
      [
        "Confirmed guests",
        "Issued groups with accepted RSVPs and their confirmed headcount.",
        "confirmed-guests",
      ],
      [
        "RSVP summary",
        "Attendance and response totals without contact details.",
        "rsvp-summary",
      ],
    ],
  },
  {
    title: "Expenses and vendors",
    reports: [
      [
        "Expenses",
        "Recorded amounts, category, payer and event or vendor labels.",
        "expenses",
      ],
      [
        "Vendor contacts",
        "Managed businesses, contact details and agreed costs.",
        "vendors",
      ],
    ],
  },
] as const;

export default async function ReportsPage() {
  const account = await pageAccount();
  if (!account)
    return (
      <OnboardingFrame signedIn={false}>
        <RestoreSession destination="/reports" />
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
  const [events, vendors] = await Promise.all([
    planningReport("events", account.user.id, {}),
    planningReport("vendors", account.user.id, {}),
  ]);
  return (
    <WorkspaceShell
      account={{ ...account, membership: access.membership }}
      wedding={weddingDto(access.wedding)}
    >
      <div className="workspace-page workspace-focused">
        <WorkspacePageHeader
          title="Reports"
          description="Download private planning reports or print your wedding schedule."
        />
        {sections.map(({ title, reports }) => (
          <section key={title} className="workspace-panel">
            <header className="workspace-panel-header border-b">
              <h2 className="card-title">{title}</h2>
            </header>
            <div className="divide-y">
              {reports.map(([name, description, key]) => (
                <article
                  key={key}
                  className="grid items-start gap-2 px-(--workspace-inset) py-3 @min-[44rem]:grid-cols-[minmax(0,1fr)_minmax(12rem,1fr)]"
                >
                  <div className="min-w-0">
                    <h3 className="text-base font-semibold">{name}</h3>
                    <p className="text-sm text-muted-foreground">
                      {description}
                    </p>
                  </div>
                  <ReportExport
                    report={key}
                    label={name}
                    events={events.data.map((event) => ({
                      id: event.id,
                      name: event.name,
                    }))}
                    vendors={vendors.data.map((vendor) => ({
                      id: vendor.id,
                      name: vendor.businessName,
                    }))}
                  />
                </article>
              ))}
            </div>
          </section>
        ))}
        <section className="workspace-card space-y-3">
          <h2 className="card-title">Event schedule</h2>
          <p className="text-sm text-muted-foreground">
            Print your ceremonies and event times in the wedding time zone.
          </p>
          <Link className={secondary} href="/reports/schedule">
            <Printer size={18} aria-hidden="true" /> View printable schedule
          </Link>
        </section>
      </div>
    </WorkspaceShell>
  );
}

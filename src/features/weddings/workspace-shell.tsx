"use client";

import type { ReactNode } from "react";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  CalendarDays,
  Camera,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  CircleHelp,
  FileChartColumn,
  Globe2,
  LayoutDashboard,
  Mail,
  MapPin,
  Menu,
  Radio,
  Settings2,
  Store,
  UsersRound,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import { BrandMark } from "@/components/brand-mark";
import { SkipLink } from "@/components/skip-link";
import {
  ProtectedSession,
  SignOutButton,
} from "@/features/auth/session-controls";
import type { MeDTO } from "@/shared/contracts/account-dto";
import { displayWeddingDate, initials } from "@/shared/contracts/wedding-date";
import type { WeddingDTO } from "@/shared/contracts/wedding";

type Item = { label: string; icon: LucideIcon; href?: string };
type Hint = { label: string; top: number };

const groups: { label: string; items: Item[] }[] = [
  {
    label: "Workspace",
    items: [
      { label: "Overview", icon: LayoutDashboard, href: "/dashboard" },
      { label: "Calendar", icon: CalendarDays, href: "/calendar" },
    ],
  },
  {
    label: "Wedding planning",
    items: [
      { label: "Events", icon: CalendarDays, href: "/events" },
      { label: "Tasks & checklists", icon: CheckSquare, href: "/tasks" },
      { label: "Expenses", icon: Wallet, href: "/expenses" },
      { label: "My vendors", icon: Store, href: "/vendors" },
      { label: "Discover vendors", icon: MapPin, href: "/vendors/discover" },
    ],
  },
  {
    label: "Guest management",
    items: [
      { label: "Guests", icon: UsersRound, href: "/guests" },
      { label: "Invitations & RSVP", icon: Mail, href: "/invitations" },
    ],
  },
  {
    label: "Wedding experience",
    items: [
      { label: "Wedding website", icon: Globe2, href: "/website" },
      { label: "Photo gallery", icon: Camera, href: "/gallery" },
      { label: "Livestream", icon: Radio, href: "/livestream" },
    ],
  },
  {
    label: "Management",
    items: [
      { label: "Organizers", icon: UsersRound, href: "/organizers" },
      { label: "Reports", icon: FileChartColumn, href: "/reports" },
      { label: "Settings", icon: Settings2, href: "/settings" },
      { label: "Help & Support", icon: CircleHelp, href: "/#faqs" },
    ],
  },
];
const mobile = [
  groups[0].items[0],
  groups[1].items[0],
  { ...groups[1].items[1], label: "Tasks" },
  groups[2].items[0],
];
const compactOverflowPaths = new Set(mobile.slice(1).map((item) => item.href));

function NavItem({
  item,
  collapsed = false,
  bottom = false,
  display = "flex",
  onHint,
  onNavigate,
}: {
  item: Item;
  collapsed?: boolean;
  bottom?: boolean;
  display?: string;
  onHint?: (hint: Hint | null) => void;
  onNavigate?: () => void;
}) {
  const pathname = usePathname();
  const active = item.href === pathname;
  const withinSection =
    active || (pathname === "/account" && item.href === "/settings");
  const classes = [
    "min-h-11 items-center rounded-md text-sm font-medium",
    display,
    bottom
      ? "min-w-0 flex-col justify-center gap-1 py-1 text-center text-xs wrap-anywhere"
      : collapsed
        ? "justify-center px-2"
        : "gap-3 px-3",
    withinSection
      ? "bg-primary-tint text-primary"
      : item.href
        ? "text-muted-foreground hover:bg-primary-tint hover:text-primary"
        : "text-muted-foreground",
  ].join(" ");
  const content = (
    <>
      <item.icon
        aria-hidden="true"
        size={bottom ? 20 : 19}
        className="shrink-0"
      />
      <span className={collapsed ? "sr-only" : "min-w-0"}>{item.label}</span>
    </>
  );
  const showHint = ({ currentTarget }: { currentTarget: HTMLElement }) => {
    onHint?.({
      label: item.label,
      top: Math.min(
        currentTarget.getBoundingClientRect().top + 7,
        window.innerHeight - 34,
      ),
    });
  };
  const hintEvents = onHint
    ? {
        onFocus: showHint,
        onMouseEnter: showHint,
        onBlur: () => onHint(null),
        onMouseLeave: () => onHint(null),
      }
    : {};
  return item.href ? (
    <Link
      href={item.href}
      className={classes}
      aria-current={active ? "page" : undefined}
      onNavigate={onNavigate}
      {...hintEvents}
    >
      {content}
    </Link>
  ) : (
    <span
      className={classes}
      role="link"
      aria-disabled="true"
      tabIndex={collapsed ? 0 : undefined}
      title={collapsed ? undefined : item.label + " · coming later"}
      {...hintEvents}
    >
      {content}
    </span>
  );
}

export function WorkspaceShell({
  account,
  wedding,
  children,
}: {
  account: MeDTO;
  wedding: WeddingDTO;
  children: ReactNode;
}) {
  const [collapsed, setCollapsed] = useState(false);
  const [hint, setHint] = useState<Hint | null>(null);
  const [more, setMore] = useState(false);
  const morePanel = useRef<HTMLDivElement>(null);
  const moreToggle = useRef<HTMLButtonElement>(null);
  const pathname = usePathname();
  const sectionPath = pathname === "/account" ? "/settings" : pathname;
  const currentGroup = groups.find((group) =>
    group.items.some((item) => item.href === sectionPath),
  );
  const currentPage = currentGroup?.items.find(
    (item) => item.href === pathname,
  );
  const role = account.membership?.role === "ADMIN" ? "Admin" : "Manager";
  const monogram =
    initials(wedding.couple.partnerOneName).slice(0, 1) +
    initials(wedding.couple.partnerTwoName).slice(0, 1);
  const dateLabel =
    wedding.status === "COMPLETED"
      ? "Wedding completed"
      : wedding.weddingDate
        ? displayWeddingDate(wedding.weddingDate)
        : "Wedding date not set";
  const badge =
    "grid size-9 shrink-0 place-items-center rounded-full bg-primary-tint text-xs font-semibold text-primary";

  useEffect(() => {
    if (more) morePanel.current?.querySelector("a")?.focus();
  }, [more]);

  return (
    <ProtectedSession
      userId={account.user.id}
      weddingId={wedding.id}
      weddingRole={account.membership?.role}
    >
      <div className="min-h-dvh lg:flex">
        <SkipLink />
        <aside
          className={`sticky top-0 hidden h-dvh shrink-0 flex-col border-r bg-card lg:flex ${collapsed ? "w-18" : "w-(--workspace-sidebar)"}`}
        >
          <div className="space-y-2 border-b px-3 pt-3 pb-2">
            <Link
              href="/dashboard"
              className={`flex min-h-11 items-center gap-2 font-semibold ${collapsed ? "justify-center" : "px-2"}`}
            >
              <BrandMark className="size-8 shrink-0 text-primary" />
              <span className={collapsed ? "sr-only" : "text-sm"}>
                Make My Marriage
              </span>
            </Link>
            <div
              className={`flex min-w-0 items-center gap-2 rounded-lg border border-primary/10 bg-primary-tint/40 p-2 ${collapsed ? "justify-center" : ""}`}
            >
              <span className={badge} aria-hidden="true">
                {monogram}
              </span>
              {!collapsed && (
                <div className="min-w-0">
                  <p
                    className="truncate text-sm font-semibold"
                    title={wedding.title}
                  >
                    {wedding.title}
                  </p>
                  <p className="truncate text-xs text-muted-foreground">
                    {dateLabel}
                  </p>
                </div>
              )}
            </div>
          </div>
          <nav
            aria-label="Workspace navigation"
            className="grow space-y-3 overflow-y-auto overscroll-contain px-3 py-3 [scrollbar-color:var(--border)_transparent] [scrollbar-width:thin]"
            onScroll={() => setHint(null)}
          >
            {groups.map((group) => (
              <div key={group.label} className="space-y-0.5">
                <p
                  className={
                    collapsed
                      ? "sr-only"
                      : "px-3 text-xs font-semibold tracking-wide text-muted-foreground"
                  }
                >
                  {group.label}
                </p>
                {group.items.map((item) => (
                  <NavItem
                    key={item.label}
                    item={item}
                    collapsed={collapsed}
                    onHint={collapsed ? setHint : undefined}
                  />
                ))}
              </div>
            ))}
          </nav>
          {collapsed && hint && (
            <span
              aria-hidden="true"
              role="tooltip"
              style={{ top: hint.top }}
              className="pointer-events-none fixed left-20 z-40 whitespace-nowrap rounded-md border bg-card px-2 py-1 text-sm shadow-sm"
            >
              {hint.label}
            </span>
          )}
        </aside>
        <div className="min-w-0 flex-1">
          <header className="workspace-topbar">
            <div className="workspace-gutter flex min-h-16 items-center gap-3 lg:min-h-17">
              <button
                type="button"
                onClick={() => {
                  setHint(null);
                  setCollapsed(!collapsed);
                }}
                aria-expanded={!collapsed}
                aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
                className="hidden size-11 shrink-0 items-center justify-center rounded-md border text-primary transition-colors hover:bg-primary-tint lg:inline-flex"
              >
                {collapsed ? (
                  <ChevronRight aria-hidden="true" size={18} />
                ) : (
                  <ChevronLeft aria-hidden="true" size={18} />
                )}
              </button>
              <div className="min-w-0 grow">
                <p className="hidden text-sm text-muted-foreground lg:block">
                  {currentGroup?.label ?? "Workspace"}{" "}
                  <span aria-hidden="true">/</span>{" "}
                  <span className="font-semibold text-foreground">
                    {pathname === "/account"
                      ? "My profile"
                      : (currentPage?.label ?? "Overview")}
                  </span>
                </p>
                <div className="lg:hidden">
                  <p className="truncate text-sm font-semibold">
                    {wedding.title}
                  </p>
                  <p className="truncate text-xs text-muted-foreground">
                    {dateLabel}
                  </p>
                </div>
              </div>
              <details className="relative">
                <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 rounded-md px-1.5 transition-colors hover:bg-primary-tint">
                  <span aria-hidden="true" className={badge}>
                    {initials(account.user.name)}
                  </span>
                  <span className="sr-only sm:hidden">
                    Organizer account for {account.user.name}
                  </span>
                  <span className="hidden min-w-0 text-left sm:block">
                    <span className="block max-w-40 truncate text-sm font-semibold">
                      {account.user.name}
                    </span>
                    <span className="block text-xs text-muted-foreground">
                      {role}
                    </span>
                  </span>
                </summary>
                <div className="absolute inset-e-0 top-full mt-2 w-55 max-w-[calc(100vw-2*var(--workspace-gutter))] space-y-3 rounded-xl border bg-card p-4 shadow-sm">
                  <p className="wrap-anywhere text-sm font-semibold">
                    {account.user.name}
                    <span className="block text-xs font-normal text-muted-foreground">
                      {role}
                    </span>
                  </p>
                  <SignOutButton compact />
                </div>
              </details>
            </div>
          </header>
          <main
            id="main-content"
            tabIndex={-1}
            className="workspace-gutter min-w-0 pt-5 pb-[calc(6rem+env(safe-area-inset-bottom))] lg:pt-7 lg:pb-10"
          >
            {children}
          </main>
        </div>
        <nav
          aria-label="Mobile workspace navigation"
          onBlur={(event) => {
            if (
              more &&
              event.relatedTarget &&
              !event.currentTarget.contains(event.relatedTarget)
            ) {
              setMore(false);
            }
          }}
          onKeyDown={(event) => {
            if (event.key === "Escape" && more) {
              setMore(false);
              moreToggle.current?.focus();
            }
          }}
          className="@container fixed inset-x-0 bottom-0 z-30 border-t bg-card pb-[env(safe-area-inset-bottom)] lg:hidden"
        >
          {more && (
            <div
              id="workspace-more"
              ref={morePanel}
              className="max-h-[min(65dvh,32rem)] overflow-y-auto overscroll-contain border-b px-4 py-3"
            >
              {groups.map((group) => (
                <div key={group.label} className="mb-3">
                  <p className="px-3 text-xs font-semibold tracking-wide text-muted-foreground">
                    {group.label}
                  </p>
                  {group.items
                    .filter((item) => item.href !== mobile[0].href)
                    .map((item) => (
                      <NavItem
                        key={item.label}
                        item={item}
                        display={
                          compactOverflowPaths.has(item.href)
                            ? "flex @min-[20rem]:hidden"
                            : undefined
                        }
                        onNavigate={() => setMore(false)}
                      />
                    ))}
                </div>
              ))}
              <SignOutButton compact />
            </div>
          )}
          <div className="grid min-h-16 grid-cols-2 gap-1 px-2 py-1 @min-[20rem]:grid-cols-5">
            {mobile.map((item, index) => (
              <NavItem
                key={item.label}
                item={item}
                bottom
                display={index ? "hidden @min-[20rem]:flex" : undefined}
                onNavigate={() => setMore(false)}
              />
            ))}
            <button
              ref={moreToggle}
              type="button"
              aria-expanded={more}
              aria-controls={more ? "workspace-more" : undefined}
              onClick={() => setMore(!more)}
              className="flex min-h-11 flex-col items-center justify-center gap-1 rounded-md p-1 text-xs font-medium text-primary"
            >
              <Menu aria-hidden="true" size={20} /> More
            </button>
          </div>
        </nav>
      </div>
    </ProtectedSession>
  );
}

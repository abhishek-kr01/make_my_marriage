"use client";

import { WorkspacePageHeader } from "@/features/weddings/workspace-page-header";

import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import { useRouter } from "next/navigation";
import { Mail, ShieldCheck, UserPlus, UsersRound, X } from "lucide-react";
import { accountInputClass } from "@/features/auth/auth-fields";
import type { MeDTO } from "@/shared/contracts/account-dto";
import { emailFailureMessage } from "@/shared/contracts/email-delivery";
import type {
  OrganizerDTO,
  OrganizerEmailStatus,
  OrganizerInvitationDTO,
  OrganizerRole,
  Page,
} from "@/shared/contracts/organizers";
import { initials } from "@/shared/contracts/wedding-date";
import {
  organizerApi,
  organizerDate,
  organizerRequest,
  primary,
  roleDetail,
  roleLabel,
  secondary,
} from "./organizer-client";

type Action =
  | { kind: "invite" | "leave" }
  | { kind: "edit" | "role" | "remove"; member: OrganizerDTO }
  | { kind: "resend" | "cancel"; invitation: OrganizerInvitationDTO };
const titles = {
  invite: "Invite organizer",
  leave: "Leave wedding",
  edit: "Edit relationship",
  role: "Change role",
  remove: "Remove organizer",
  resend: "Resend invitation",
  cancel: "Cancel invitation",
};
const emailLabels: Record<OrganizerEmailStatus, string> = {
  PENDING: "Queued",
  SENDING: "Sending",
  ACCEPTED: "Accepted by email provider",
  DELIVERED: "Delivered",
  BOUNCED: "Bounced",
  FAILED: "Delivery failed",
  SKIPPED: "Delivery skipped",
  UNKNOWN: "Delivery unconfirmed",
};
const tabClass =
  "min-h-11 cursor-pointer border-b-2 px-3 py-2 text-left text-sm font-semibold";
const rosterColumns =
  "xl:grid-cols-[minmax(0,1.8fr)_minmax(0,1fr)_minmax(0,0.85fr)_minmax(4rem,0.5fr)_minmax(9rem,1.15fr)]";

function RoleBadge({ role }: { role: OrganizerRole }) {
  return (
    <span
      className={
        role === "ADMIN"
          ? "rounded-full bg-primary-tint px-2.5 py-1 text-xs font-semibold text-primary"
          : "rounded-full bg-secondary px-2.5 py-1 text-xs font-semibold text-foreground"
      }
    >
      {roleLabel(role)}
    </span>
  );
}

function OrganizerDialog({
  title,
  children,
  onClose,
  pending,
}: {
  title: string;
  children: ReactNode;
  onClose: () => void;
  pending: boolean;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const node = dialog.current;
    node?.showModal();
    return () => {
      node?.close();
    };
  }, []);
  return (
    <dialog
      ref={dialog}
      aria-labelledby="organizer-dialog-title"
      onCancel={(event) => {
        event.preventDefault();
        if (!pending) onClose();
      }}
      className="dialog-panel rounded-xl border bg-card text-foreground shadow-xl backdrop:bg-foreground/45"
    >
      <div className="mb-4 flex items-start justify-between gap-3">
        <h2 id="organizer-dialog-title" className="dialog-title">
          {title}
        </h2>
        <button
          type="button"
          aria-label="Close dialog"
          className="grid size-11 shrink-0 cursor-pointer place-items-center rounded-md text-muted-foreground hover:bg-secondary disabled:opacity-50"
          onClick={onClose}
          disabled={pending}
        >
          <X size={18} aria-hidden="true" />
        </button>
      </div>
      {children}
    </dialog>
  );
}

export function OrganizerRoster({
  initial,
  membership,
  lastAdmin,
}: {
  initial: OrganizerDTO[];
  membership: NonNullable<MeDTO["membership"]>;
  lastAdmin: boolean;
}) {
  const router = useRouter();
  const admin = membership.role === "ADMIN";
  const [tab, setTab] = useState<"active" | "invitations">("active");
  const [page, setPage] = useState(1);
  const [invites, setInvites] = useState<Page<OrganizerInvitationDTO>>();
  const [loadError, setLoadError] = useState("");
  const [version, setVersion] = useState(0);
  const [action, setAction] = useState<Action | null>(null);
  const [role, setRole] = useState<OrganizerRole>("MANAGER");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    if (tab !== "invitations" || !admin) return;
    let active = true;
    function getInvites() {
      if (document.visibilityState === "hidden") return;
      void organizerRequest<Page<OrganizerInvitationDTO>>(
        organizerApi + "/invitations?page=" + page,
      )
        .then((result) => {
          if (active) {
            setInvites(result);
            setLoadError("");
          }
        })
        .catch(() => {
          if (active)
            setLoadError("We couldn’t load invitations. Please try again.");
        });
    }
    getInvites();
    const poll = window.setInterval(getInvites, 8000);
    return () => {
      active = false;
      window.clearInterval(poll);
    };
  }, [tab, page, admin, version]);

  function show(next: Action) {
    setError("");
    setNotice("");
    setRole("member" in next ? next.member.role : "MANAGER");
    setAction(next);
  }

  function invitationPage(next: number) {
    setInvites(undefined);
    setLoadError("");
    setPage(next);
  }
  function showInvitations() {
    invitationPage(1);
    setTab("invitations");
    setVersion((value) => value + 1);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!action || pending) return;
    const form = new FormData(event.currentTarget);
    setPending(true);
    setError("");
    try {
      switch (action.kind) {
        case "invite":
          await organizerRequest(organizerApi + "/invitations", "POST", {
            email: form.get("email"),
            role,
          });
          setNotice("Invitation queued for delivery.");
          showInvitations();
          break;
        case "edit":
        case "role":
          await organizerRequest(
            organizerApi + "/" + action.member.id,
            "PATCH",
            action.kind === "role"
              ? { role }
              : {
                  relationshipLabel:
                    String(form.get("relationshipLabel")).trim() || null,
                },
          );
          setNotice("Organizer updated.");
          router.refresh();
          break;
        case "remove":
          await organizerRequest(
            organizerApi + "/" + action.member.id,
            "DELETE",
          );
          setNotice("Organizer removed. Their access has ended.");
          router.refresh();
          break;
        case "leave":
          await organizerRequest(organizerApi + "/leave", "POST", {
            confirmation: "LEAVE_WEDDING",
          });
          window.location.replace("/welcome");
          return;
        case "resend":
        case "cancel":
          await organizerRequest(
            organizerApi +
              "/invitations/" +
              action.invitation.id +
              "/" +
              action.kind,
            "POST",
          );
          setNotice(
            action.kind === "resend"
              ? "New invitation queued. The previous link is invalid."
              : "Invitation cancelled.",
          );
          setVersion((value) => value + 1);
          break;
      }
      setAction(null);
    } catch (failure) {
      setError(
        failure instanceof Error
          ? failure.message
          : "We couldn’t save the change. Please try again.",
      );
    } finally {
      setPending(false);
    }
  }

  const description =
    action?.kind === "leave"
      ? "You’ll lose access to this wedding and your unfinished tasks will be unassigned. You can still use your account."
      : action?.kind === "remove"
        ? "Remove " +
          action.member.name +
          " from the wedding? Their access ends immediately. Unfinished tasks are unassigned and past contributions are kept."
        : action?.kind === "resend"
          ? "Send a new link to " +
            action.invitation.recipientEmail +
            "? The previous link will stop working."
          : action?.kind === "cancel"
            ? "Cancel the invitation for " +
              action.invitation.recipientEmail +
              "? Its link will stop working."
            : action?.kind === "role"
              ? action.member.name +
                " currently has the " +
                roleLabel(action.member.role) +
                " role."
              : action?.kind === "edit"
                ? "Update " +
                  action.member.name +
                  "’s relationship to the couple."
                : "Send a secure invitation to join this wedding workspace.";

  return (
    <div className="workspace-page">
      <WorkspacePageHeader
        title="Organizers"
        description={
          admin
            ? "Manage the people planning your wedding and their access."
            : "See who’s planning this wedding with you."
        }
        actions={
          admin && (
            <button
              className={primary}
              onClick={() => show({ kind: "invite" })}
            >
              <UserPlus size={17} aria-hidden="true" />
              Invite organizer
            </button>
          )
        }
      />
      {notice && (
        <p
          role="status"
          className="rounded-lg border bg-primary-tint p-3 text-sm font-medium text-primary"
        >
          {notice}
        </p>
      )}
      {admin && (
        <div
          className="flex flex-wrap gap-x-3 border-b"
          aria-label="Organizer views"
        >
          <button
            aria-pressed={tab === "active"}
            onClick={() => setTab("active")}
            className={
              tabClass +
              (tab === "active"
                ? " border-primary text-primary"
                : " border-transparent text-muted-foreground")
            }
          >
            Active organizers
          </button>
          <button
            aria-pressed={tab === "invitations"}
            onClick={showInvitations}
            className={
              tabClass +
              (tab === "invitations"
                ? " border-primary text-primary"
                : " border-transparent text-muted-foreground")
            }
          >
            Pending invitations
          </button>
        </div>
      )}
      {tab === "active" ? (
        <>
          <section
            className="rounded-xl border bg-card"
            aria-labelledby="roster-heading"
          >
            <h2
              id="roster-heading"
              className="flex items-center gap-2 border-b p-4 font-semibold sm:px-5"
            >
              <UsersRound
                aria-hidden="true"
                size={18}
                className="text-primary"
              />{" "}
              Active organizers{" "}
              <span className="text-sm font-normal text-muted-foreground">
                ({initial.length})
              </span>
            </h2>
            <div
              aria-hidden="true"
              className={
                "hidden gap-3 border-b bg-background px-5 py-3 text-sm font-semibold text-muted-foreground xl:grid " +
                rosterColumns
              }
            >
              <span>Organizer</span>
              <span>Role and relationship</span>
              <span>Joined</span>
              <span>Status</span>
              {admin && <span>Actions</span>}
            </div>
            <ul className="divide-y">
              {initial.map((member) => (
                <li
                  key={member.id}
                  className={
                    "grid items-center gap-3 p-4 sm:px-5 " + rosterColumns
                  }
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <span
                      className="grid size-10 shrink-0 place-items-center rounded-full bg-primary-tint text-sm font-semibold text-primary"
                      aria-hidden="true"
                    >
                      {initials(member.name)}
                    </span>
                    <div className="min-w-0">
                      <p className="break-words font-semibold">
                        {member.name}
                        {member.id === membership.id && (
                          <span className="ml-2 text-xs font-normal text-muted-foreground">
                            You
                          </span>
                        )}
                      </p>
                      <p className="break-all text-sm text-muted-foreground">
                        {member.email}
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <RoleBadge role={member.role} />
                    {member.relationshipLabel && (
                      <span className="max-w-full break-words text-sm text-muted-foreground">
                        {member.relationshipLabel}
                      </span>
                    )}
                  </div>
                  <p className="text-sm text-muted-foreground">
                    Joined{" "}
                    <time dateTime={member.joinedAt}>
                      {organizerDate(member.joinedAt)}
                    </time>
                  </p>
                  <p className="text-sm text-muted-foreground">Active</p>
                  {admin && (
                    <div className="flex flex-wrap gap-2">
                      <button
                        className={secondary}
                        aria-label={"Edit relationship for " + member.name}
                        onClick={() => show({ kind: "edit", member })}
                      >
                        Edit relationship
                      </button>
                      <button
                        className={secondary}
                        aria-label={"Change role for " + member.name}
                        onClick={() => show({ kind: "role", member })}
                      >
                        Change role
                      </button>
                      {member.role === "MANAGER" &&
                        member.id !== membership.id && (
                          <button
                            className={secondary + " text-destructive"}
                            aria-label={"Remove " + member.name}
                            onClick={() => show({ kind: "remove", member })}
                          >
                            Remove
                          </button>
                        )}
                    </div>
                  )}
                </li>
              ))}
            </ul>
          </section>
          <section
            className="flex flex-wrap items-start justify-between gap-4 rounded-xl border bg-card p-5"
            aria-labelledby="membership-heading"
          >
            <div className="space-y-2">
              <h2
                id="membership-heading"
                className="flex items-center gap-2 font-semibold"
              >
                <ShieldCheck
                  size={18}
                  className="text-primary"
                  aria-hidden="true"
                />{" "}
                Your membership
              </h2>
              <p className="text-sm text-muted-foreground">
                {roleDetail(membership.role)}
              </p>
              {lastAdmin && (
                <p id="last-admin-note" className="text-sm text-primary">
                  You’re the only Admin. Invite or promote another Admin before
                  leaving.
                </p>
              )}
            </div>
            <button
              className={secondary + " text-destructive"}
              disabled={lastAdmin}
              aria-describedby={lastAdmin ? "last-admin-note" : undefined}
              onClick={() => show({ kind: "leave" })}
            >
              Leave wedding
            </button>
          </section>
        </>
      ) : (
        <section aria-label="Invitations" className="rounded-xl border bg-card">
          <div className="flex items-center gap-2 border-b p-4 font-semibold sm:px-5">
            <Mail aria-hidden="true" size={18} className="text-primary" />{" "}
            Invitations
          </div>
          {loadError && (
            <div className="space-y-3 p-5">
              <p role="alert" className="text-sm text-destructive">
                {loadError}
              </p>
              <button
                className={secondary}
                onClick={() => setVersion((value) => value + 1)}
              >
                Try again
              </button>
            </div>
          )}
          {!invites && !loadError && (
            <p className="p-5 text-muted-foreground" role="status">
              Loading invitations…
            </p>
          )}
          {invites?.data.length === 0 && (
            <p className="p-5 text-muted-foreground">
              No invitations yet. Invite an organizer to plan together.
            </p>
          )}
          {Boolean(invites?.data.length) && (
            <ul className="divide-y">
              {invites?.data.map((invitation) => {
                const pending = invitation.status === "PENDING";
                return (
                  <li
                    key={invitation.id}
                    className="grid min-w-0 items-center gap-3 p-4 sm:px-5 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)_auto]"
                  >
                    <div className="min-w-0">
                      <p className="break-all font-semibold">
                        {invitation.recipientEmail}
                      </p>
                      <p className="text-sm text-muted-foreground">
                        Expires{" "}
                        <time dateTime={invitation.expiresAt}>
                          {organizerDate(invitation.expiresAt)}
                        </time>
                      </p>
                    </div>
                    <div>
                      <RoleBadge role={invitation.role} />
                    </div>
                    <div>
                      <p className="text-sm font-semibold capitalize">
                        {invitation.status.toLowerCase()}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {invitation.emailStatus
                          ? emailLabels[invitation.emailStatus]
                          : "Delivery status unavailable"}
                      </p>
                      {emailFailureMessage(invitation.emailFailureCode) && (
                        <p className="mt-1 text-sm text-muted-foreground">
                          {emailFailureMessage(invitation.emailFailureCode)}
                        </p>
                      )}
                      {!invitation.emailFailureCode &&
                        invitation.emailStatus === "FAILED" && (
                          <p className="mt-1 text-sm text-muted-foreground">
                            Check the recipient address and email provider
                            configuration before resending.
                          </p>
                        )}
                      {!invitation.emailFailureCode &&
                        invitation.emailStatus === "UNKNOWN" && (
                          <p className="mt-1 text-sm text-muted-foreground">
                            Contact support to review delivery before sending
                            again.
                          </p>
                        )}
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {(pending || invitation.status === "EXPIRED") &&
                        !invitation.emailNeedsReview &&
                        invitation.emailStatus !== "UNKNOWN" && (
                          <button
                            className={secondary}
                            onClick={() => show({ kind: "resend", invitation })}
                          >
                            Resend
                          </button>
                        )}
                      {pending && (
                        <button
                          className={secondary + " text-destructive"}
                          onClick={() => show({ kind: "cancel", invitation })}
                        >
                          Cancel invite
                        </button>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
          {invites && invites.meta.totalPages > 1 && (
            <div className="flex flex-wrap items-center justify-between gap-2 border-t p-4">
              <button
                className={secondary}
                disabled={page === 1}
                onClick={() => invitationPage(page - 1)}
              >
                Previous
              </button>
              <span className="text-sm text-muted-foreground">
                Page {page} of {invites.meta.totalPages}
              </span>
              <button
                className={secondary}
                disabled={page === invites.meta.totalPages}
                onClick={() => invitationPage(page + 1)}
              >
                Next
              </button>
            </div>
          )}
        </section>
      )}
      {action && (
        <OrganizerDialog
          title={titles[action.kind]}
          pending={pending}
          onClose={() => setAction(null)}
        >
          <form onSubmit={submit} className="space-y-4">
            <p className="break-words text-sm text-muted-foreground">
              {description}
            </p>
            {action.kind === "invite" && (
              <label className="block text-sm font-semibold">
                Email address
                <input
                  className={accountInputClass}
                  name="email"
                  type="email"
                  maxLength={254}
                  required
                  autoComplete="email"
                />
              </label>
            )}
            {(action.kind === "invite" || action.kind === "role") && (
              <>
                <label className="block text-sm font-semibold">
                  Role
                  <select
                    className={accountInputClass}
                    value={role}
                    onChange={(event) =>
                      setRole(event.target.value as OrganizerRole)
                    }
                  >
                    <option
                      value="MANAGER"
                      disabled={
                        action.kind === "role" &&
                        action.member.id === membership.id &&
                        lastAdmin
                      }
                    >
                      Manager
                    </option>
                    <option value="ADMIN">Admin</option>
                  </select>
                </label>
                <p className="text-sm text-muted-foreground">
                  {roleDetail(role)}
                </p>
                {action.kind === "role" &&
                  action.member.id === membership.id &&
                  lastAdmin && (
                    <p className="text-sm text-primary">
                      Promote another organizer before changing your role.
                    </p>
                  )}
              </>
            )}
            {action.kind === "edit" && (
              <label className="block text-sm font-semibold">
                Relationship label{" "}
                <span className="font-normal text-muted-foreground">
                  (optional)
                </span>
                <input
                  className={accountInputClass}
                  name="relationshipLabel"
                  maxLength={120}
                  defaultValue={action.member.relationshipLabel}
                />
              </label>
            )}
            {error && (
              <p
                role="alert"
                className="rounded-md border border-destructive/30 p-3 text-sm text-destructive"
              >
                {error}
              </p>
            )}
            <div className="flex flex-wrap justify-end gap-2 border-t pt-4">
              <button
                type="button"
                className={secondary}
                onClick={() => setAction(null)}
                disabled={pending}
              >
                Go back
              </button>
              <button className={primary} disabled={pending}>
                {pending
                  ? "Please wait…"
                  : action.kind === "invite"
                    ? "Send invitation"
                    : action.kind === "edit" || action.kind === "role"
                      ? "Save changes"
                      : titles[action.kind]}
              </button>
            </div>
          </form>
        </OrganizerDialog>
      )}
    </div>
  );
}

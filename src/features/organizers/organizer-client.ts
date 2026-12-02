import type { OrganizerRole } from "@/shared/contracts/organizers";

export const organizerApi = "/api/v1/organizers";
export const primary =
  "workspace-button bg-primary text-primary-foreground hover:bg-primary-hover";
export const secondary =
  "workspace-button border bg-card text-primary hover:border-primary/25 hover:bg-primary-tint";
export const roleLabel = (role: OrganizerRole) =>
  role === "ADMIN" ? "Admin" : "Manager";
export const roleDetail = (role: OrganizerRole) =>
  role === "ADMIN"
    ? "Admins can manage wedding plans, invitations, and organizer access."
    : "Managers can work on wedding plans and collaborate with the team.";
const date = new Intl.DateTimeFormat("en-IN", {
  dateStyle: "medium",
  timeZone: "Asia/Kolkata",
});
export const organizerDate = (value: string) => date.format(new Date(value));

export class OrganizerRequestError extends Error {
  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

export async function organizerRequest<T>(
  path: string,
  method = "GET",
  body?: unknown,
): Promise<T> {
  const response = await fetch(path, {
    method,
    cache: "no-store",
    signal: AbortSignal.timeout(15_000),
    ...(body === undefined
      ? {}
      : {
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        }),
  });
  if (response.status === 204) return undefined as T;
  const payload = await response.json();
  if (!response.ok)
    throw new OrganizerRequestError(
      payload.error?.code,
      payload.error?.message ?? "Please try again.",
    );
  return payload as T;
}

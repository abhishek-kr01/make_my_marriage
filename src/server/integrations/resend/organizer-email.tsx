import "server-only";
import { render } from "@react-email/render";
import type { OrganizerRole } from "@/shared/contracts/organizers";

export async function organizerEmail({
  from,
  title,
  inviter,
  role,
  link,
  expiresAt,
}: {
  from: string;
  title: string;
  inviter: string;
  role: OrganizerRole;
  link: string;
  expiresAt: string;
}) {
  const roleName = role === "ADMIN" ? "Admin" : "Manager";
  const expiry =
    new Intl.DateTimeFormat("en-IN", {
      dateStyle: "long",
      timeStyle: "short",
      timeZone: "Asia/Kolkata",
    }).format(new Date(expiresAt)) + " IST";
  const intro =
    inviter +
    " invited you to help plan " +
    title +
    " as a wedding " +
    roleName +
    ".";
  const guidance =
    role === "ADMIN"
      ? "Admins can plan together, invite organizers, and manage workspace access."
      : "Managers can work on wedding plans and collaborate with other organizers.";
  const html = await render(
    <html lang="en">
      <body
        style={{
          background: "#faf8f5",
          color: "#252323",
          fontFamily: "Arial, sans-serif",
          padding: 24,
        }}
      >
        <main
          style={{
            background: "#fff",
            maxWidth: 520,
            margin: "0 auto",
            padding: 32,
          }}
        >
          <p style={{ color: "#722f43", fontWeight: 600 }}>Make My Marriage</p>
          <p style={{ color: "#722f43", fontWeight: 600 }}>
            {roleName} invitation
          </p>
          <h1 style={{ fontFamily: "Georgia, serif" }}>
            Join the {title} wedding workspace
          </h1>
          <p>{intro}</p>
          <p>{guidance}</p>
          <p>
            <a
              href={link}
              style={{
                display: "inline-block",
                background: "#722f43",
                color: "#fff",
                padding: "12px 18px",
                borderRadius: 6,
              }}
            >
              Review invitation
            </a>
          </p>
          <p>Invitation expires {expiry}. Only the invited email can join.</p>
          <p>
            If you weren’t expecting this invitation, you can ignore this email.
          </p>
        </main>
      </body>
    </html>,
  );
  return {
    from,
    subject: "You’re invited to help plan " + title,
    html,
    text: [
      intro,
      guidance,
      "Review invitation: " + link,
      "Invitation expires " + expiry + ".",
      "If you weren’t expecting this invitation, you can ignore this email.",
    ].join("\n\n"),
  };
}

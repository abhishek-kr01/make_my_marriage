import "server-only";
import { render } from "@react-email/render";
import type { GuestInvitationView } from "@/shared/contracts/guests";
import type { CampaignType } from "@/shared/contracts/guest-mail";
export async function guestEmail(
  from: string,
  type: CampaignType,
  invitation: GuestInvitationView,
  link: string,
) {
  const {
    weddingTitle,
    recipientName,
    events,
    invitationMessage,
    rsvpDeadlineAt,
  } = invitation;
  const heading =
    type === "RSVP_REMINDER" ? "A reminder to RSVP" : "You’re invited";
  const description =
    type === "RSVP_REMINDER"
      ? "Please let us know whether your group can join."
      : "We’d love to celebrate with your group.";
  const date = (value?: string) =>
    value
      ? new Intl.DateTimeFormat("en-IN", {
          dateStyle: "long",
          timeZone: "UTC",
        }).format(new Date(value + "T00:00:00Z"))
      : "";
  const deadline = rsvpDeadlineAt
    ? new Intl.DateTimeFormat("en-IN", {
        dateStyle: "long",
        timeStyle: "short",
        timeZone: invitation.timezone,
      }).format(new Date(rsvpDeadlineAt))
    : "";
  const eventText = events.map((event) =>
    [event.name, date(event.localStartDate), event.location?.venueName]
      .filter(Boolean)
      .join(" · "),
  );
  const html = await render(
    <html lang="en">
      <body
        style={{
          background: "#faf8f5",
          color: "#252323",
          fontFamily: "Arial,sans-serif",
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
          <p style={{ color: "#722f43" }}>Make My Marriage</p>
          <h1 style={{ fontFamily: "Georgia,serif" }}>{heading}</h1>
          <h2>{weddingTitle}</h2>
          <p>Dear {recipientName},</p>
          <p>{description}</p>
          {invitationMessage && (
            <p style={{ whiteSpace: "pre-wrap" }}>{invitationMessage}</p>
          )}
          <ul>
            {eventText.map((event, index) => (
              <li key={index}>{event}</li>
            ))}
          </ul>
          {deadline && <p>RSVP by {deadline}.</p>}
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
              View your invitation
            </a>
          </p>
          <p>You can opt out of reminders from your invitation.</p>
        </main>
      </body>
    </html>,
  );
  return {
    from,
    subject: heading + " — " + weddingTitle.replace(/[\r\n]+/g, " "),
    html,
    text: [
      heading + " — " + weddingTitle,
      "Dear " + recipientName + ",",
      description,
      invitationMessage,
      ...eventText,
      deadline ? "RSVP by " + deadline + "." : "",
      link,
      "You can opt out of reminders from your invitation.",
    ]
      .filter(Boolean)
      .join("\n\n"),
  };
}

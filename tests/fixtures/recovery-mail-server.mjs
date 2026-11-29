import { randomUUID } from "node:crypto";
import { createServer } from "node:http";

const deliveries = new Map();
const failedOnce = new Set();
const rejectedOnce = new Set();
const server = createServer(async (request, response) => {
  const url = new URL(request.url, "http://127.0.0.1");
  response.setHeader("Content-Type", "application/json");
  if (request.method === "GET" && url.pathname === "/inbox") {
    const delivery = [...deliveries.values()]
      .reverse()
      .find(({ to }) => to.includes(url.searchParams.get("recipient")));
    response.end(JSON.stringify(delivery ?? null));
    return;
  }
  if (request.method !== "POST" || url.pathname !== "/emails") {
    response.writeHead(404).end("{}");
    return;
  }
  const key = request.headers["idempotency-key"];
  if (!key) {
    response
      .writeHead(400)
      .end(JSON.stringify({ message: "Missing idempotency key" }));
    return;
  }
  if (!deliveries.has(key)) {
    const chunks = [];
    for await (const chunk of request) chunks.push(chunk);
    try {
      const message = JSON.parse(Buffer.concat(chunks).toString());
      const to = Array.isArray(message.to) ? message.to : [message.to];
      const guestRejection = to.find(
        (email) =>
          email.startsWith("guest-permanent-") && !rejectedOnce.has(email),
      );
      if (
        to.some((email) => email.startsWith("organizer-permanent-")) ||
        guestRejection
      ) {
        if (guestRejection) rejectedOnce.add(guestRejection);
        response.writeHead(403).end(
          JSON.stringify({
            name: "validation_error",
            statusCode: 403,
            message:
              "You can only send testing emails to your own email address (private@example.invalid).",
          }),
        );
        return;
      }
      if (
        to.some((email) => /^(recovery|organizer|guest)-retry-/.test(email)) &&
        !failedOnce.has(key)
      ) {
        failedOnce.add(key);
        response
          .writeHead(503)
          .end(JSON.stringify({ message: "Temporary test failure" }));
        return;
      }
      const link = message.text?.match(
        /https?:\/\/[^\s]+\/(?:reset-password|organizer-invite|invite)#token=[A-Za-z0-9_-]{43}/,
      )?.[0];
      if (!link) throw new Error("Missing secure link");
      deliveries.set(key, { to, link, id: randomUUID() });
    } catch {
      response
        .writeHead(422)
        .end(JSON.stringify({ message: "Invalid email payload" }));
      return;
    }
  }
  response.end(JSON.stringify({ id: deliveries.get(key).id }));
});

server.listen(Number(process.env.RECOVERY_MAIL_PORT ?? "3195"), "127.0.0.1");

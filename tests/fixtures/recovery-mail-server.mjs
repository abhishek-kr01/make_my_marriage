import { randomUUID } from "node:crypto";
import { createServer } from "node:http";

const deliveries = new Map();
const server = createServer(async (request, response) => {
  const url = new URL(request.url, "http://127.0.0.1");
  response.setHeader("Content-Type", "application/json");
  if (request.method === "GET" && url.pathname === "/inbox") {
    const delivery = [...deliveries.values()].find(({ to }) =>
      to.includes(url.searchParams.get("recipient")),
    );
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
      const link = message.text?.match(
        /https?:\/\/[^\s]+\/reset-password#token=[A-Za-z0-9_-]{43}/,
      )?.[0];
      if (!link) throw new Error("Missing reset link");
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

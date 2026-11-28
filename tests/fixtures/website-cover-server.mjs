import { createServer } from "node:http";

const covers = new Map();
createServer(async (request, response) => {
  const path = new URL(request.url, "http://127.0.0.1").pathname;
  if (path === "/health" && request.method === "GET") {
    response.end("ready");
    return;
  }
  if (
    !request.headers.authorization?.startsWith("AWS4-HMAC-SHA256 ") ||
    !path.startsWith("/website-covers/weddings/")
  ) {
    response.writeHead(403).end();
    return;
  }
  switch (request.method) {
    case "PUT": {
      const chunks = [];
      for await (const chunk of request) chunks.push(chunk);
      covers.set(path, Buffer.concat(chunks));
      response.setHeader("ETag", '"test-cover"');
      response.end();
      return;
    }
    case "GET": {
      const body = covers.get(path);
      if (!body) {
        response.writeHead(404).end();
        return;
      }
      response
        .writeHead(200, {
          "Content-Type": "image/webp",
          "Content-Length": body.length,
        })
        .end(body);
      return;
    }
    case "DELETE":
      covers.delete(path);
      response.writeHead(204).end();
      return;
    default:
      response.writeHead(405).end();
  }
}).listen(3196, "127.0.0.1");

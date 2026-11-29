import { createServer } from "node:http";
import { createHash, createHmac, timingSafeEqual } from "node:crypto";

const covers = new Map();
const allowedOrigins = new Set([
  "http://127.0.0.1:3100",
  "http://127.0.0.1:3118",
  "http://127.0.0.1:3119",
]);
const hash = (value) => createHash("sha256").update(value).digest("hex");
const hmac = (key, value) => createHmac("sha256", key).update(value).digest();
const encode = (value) =>
  encodeURIComponent(value).replace(
    /[!'()*]/g,
    (c) => "%" + c.charCodeAt(0).toString(16).toUpperCase(),
  );

function signed(request, url) {
  if (request.headers.authorization?.startsWith("AWS4-HMAC-SHA256 "))
    return true;
  const params = url.searchParams;
  const supplied = params.get("X-Amz-Signature");
  const credential = params.get("X-Amz-Credential");
  const timestamp = params.get("X-Amz-Date");
  const names = params.get("X-Amz-SignedHeaders");
  const expires = Number(params.get("X-Amz-Expires"));
  if (
    !supplied ||
    !/^[a-f\d]{64}$/.test(supplied) ||
    !credential ||
    !timestamp ||
    !names ||
    !Number.isInteger(expires) ||
    expires < 1 ||
    expires > 300
  )
    return false;
  const signedAt = Date.parse(
    timestamp.replace(
      /^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})Z$/,
      "$1-$2-$3T$4:$5:$6Z",
    ),
  );
  if (!Number.isFinite(signedAt) || Date.now() - signedAt > expires * 1000)
    return false;
  const [account, date, region, service, version] = credential.split("/");
  if (
    account !== "website-fixture-account" ||
    service !== "s3" ||
    version !== "aws4_request"
  )
    return false;
  const query = [...params]
    .filter(([key]) => key !== "X-Amz-Signature")
    .map(([key, value]) => `${encode(key)}=${encode(value)}`)
    .sort()
    .join("&");
  const headerValues = names
    .split(";")
    .map((name) => request.headers[name]?.trim().replace(/\s+/g, " "));
  if (headerValues.some((value) => !value)) return false;
  const canonicalHeaders = names
    .split(";")
    .map((name, i) => `${name}:${headerValues[i]}\n`)
    .join("");
  const canonical = [
    request.method,
    url.pathname,
    query,
    canonicalHeaders,
    names,
    "UNSIGNED-PAYLOAD",
  ].join("\n");
  const scope = [date, region, service, version].join("/");
  const signature = hmac(
    hmac(
      hmac(hmac(hmac("AWS4local-playwright-cover-key", date), region), service),
      version,
    ),
    ["AWS4-HMAC-SHA256", timestamp, scope, hash(canonical)].join("\n"),
  );
  return timingSafeEqual(signature, Buffer.from(supplied, "hex"));
}

createServer(async (request, response) => {
  const url = new URL(request.url, "http://127.0.0.1");
  const path = url.pathname;
  if (allowedOrigins.has(request.headers.origin)) {
    response.setHeader("Access-Control-Allow-Origin", request.headers.origin);
    response.setHeader("Access-Control-Allow-Methods", "PUT, GET, HEAD");
    response.setHeader("Access-Control-Allow-Headers", "Content-Type");
  }
  if (request.method === "OPTIONS") {
    response.writeHead(204).end();
    return;
  }
  if (path === "/health" && request.method === "GET") {
    response.end("ready");
    return;
  }
  if (
    !signed(request, url) ||
    !/^\/website-covers\/(?:staging\/)?(?:weddings|users)\//.test(path)
  ) {
    response.writeHead(403).end();
    return;
  }
  switch (request.method) {
    case "PUT": {
      const chunks = [];
      for await (const chunk of request) chunks.push(chunk);
      covers.set(path, {
        body: Buffer.concat(chunks),
        type: request.headers["content-type"] ?? "application/octet-stream",
      });
      response.setHeader("ETag", '"test-cover"');
      response.end();
      return;
    }
    case "GET":
    case "HEAD": {
      const value = covers.get(path);
      if (!value) {
        response.writeHead(404).end();
        return;
      }
      if (url.searchParams.has("response-content-disposition"))
        response.setHeader(
          "Content-Disposition",
          url.searchParams.get("response-content-disposition"),
        );
      response
        .writeHead(200, {
          "Content-Type": value.type,
          "Content-Length": value.body.length,
        })
        .end(request.method === "HEAD" ? undefined : value.body);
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

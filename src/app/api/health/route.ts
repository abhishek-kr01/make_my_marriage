import { randomUUID } from "node:crypto";

export const runtime = "nodejs";

const allowedMethods = "GET, HEAD, OPTIONS";

function healthHeaders() {
  return {
    "Cache-Control": "no-store",
    "X-Request-Id": randomUUID(),
  };
}

export function GET() {
  return Response.json({ status: "ok" }, { headers: healthHeaders() });
}

export function HEAD() {
  return new Response(null, {
    headers: { ...healthHeaders(), "Content-Type": "application/json" },
  });
}

export function OPTIONS() {
  return new Response(null, {
    status: 204,
    headers: { ...healthHeaders(), Allow: allowedMethods },
  });
}

function methodNotAllowed() {
  const headers = { ...healthHeaders(), Allow: allowedMethods };

  return Response.json(
    {
      error: {
        code: "METHOD_NOT_ALLOWED",
        message: "Method not allowed.",
        requestId: headers["X-Request-Id"],
      },
    },
    { status: 405, headers },
  );
}

export const POST = methodNotAllowed;
export const PUT = methodNotAllowed;
export const PATCH = methodNotAllowed;
export const DELETE = methodNotAllowed;

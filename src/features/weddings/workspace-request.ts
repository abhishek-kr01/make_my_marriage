"use client";

import { restoreSession } from "@/features/auth/session-controls";

export async function workspaceMutation(
  path: "/api/v1/weddings" | "/api/v1/weddings/current",
  method: "POST" | "PATCH",
  data: unknown,
) {
  const send = () =>
    fetch(path, {
      method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
      signal: AbortSignal.timeout(20_000),
    });
  const response = await send();
  // An explicit 401 means the server did not perform the mutation.
  if (response.status === 401 && (await restoreSession())) return send();
  return response;
}

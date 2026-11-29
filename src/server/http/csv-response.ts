import "server-only";
import { NextResponse } from "next/server";

function cell(value: string | number | undefined) {
  let text = String(value ?? "");
  if (
    /^[\s]*[\t\r\n]/.test(text) ||
    /^[=+\-@]/.test(text.replace(/^[\s\p{Cc}\p{Cf}]+/u, ""))
  )
    text = "'" + text;
  return '"' + text.replace(/"/g, '""') + '"';
}

export function csvResponse(
  name: string,
  rows: Array<Array<string | number | undefined>>,
) {
  return new NextResponse(
    rows.map((row) => row.map(cell).join(",")).join("\r\n") + "\r\n",
    {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": 'attachment; filename="' + name + '.csv"',
        "X-Content-Type-Options": "nosniff",
      },
    },
  );
}

import "server-only";
import { organizerMutation } from "@/server/modules/organizers/organizer-members";
import { requireWeddingAccess } from "@/server/modules/weddings/wedding-access";
import type { SessionIdentity } from "@/server/auth/auth-tokens";
import { invalidPlanning } from "@/server/modules/planning/planning-read";
import {
  importRow,
  type ImportRow,
  type ImportIssue,
} from "@/shared/contracts/guests";
import { guestStore } from "./guest-store";
import { guestDto, newGuestRow } from "./guest-service";
import { AuthError } from "@/server/auth/auth-errors";

const columns = [
  "name",
  "email",
  "phone",
  "category",
  "familySide",
  "maxAdditionalGuests",
  "notes",
];
export const guestCsvTemplate = columns.join(",") + "\r\n";
function csvRecords(source: string) {
  const content = source.replace(/^\uFEFF/, "");
  const rows: string[][] = [];
  let row: string[] = [],
    field = "",
    quoted = false,
    closed = false;
  const cell = () => {
    row.push(field);
    field = "";
    closed = false;
  };
  const end = () => {
    cell();
    rows.push(row);
    row = [];
    if (rows.length > 1001)
      throw invalidPlanning("A CSV file can contain up to 1,000 guest groups.");
  };
  for (let index = 0; index < content.length; index++) {
    const char = content[index];
    if (quoted) {
      if (char === '"') {
        if (content[index + 1] === '"') {
          field += '"';
          index++;
        } else {
          quoted = false;
          closed = true;
        }
      } else field += char;
    } else if (char === ",") cell();
    else if (char === "\n" || char === "\r") {
      end();
      if (char === "\r" && content[index + 1] === "\n") index++;
    } else if (char === '"' && !field && !closed) quoted = true;
    else if (char === '"' || closed)
      throw invalidPlanning("Check quoted CSV fields and try again.");
    else field += char;
  }
  if (quoted) throw invalidPlanning("A quoted CSV field is incomplete.");
  if (field || row.length || closed) end();
  return rows;
}
const rowIssue = (
  rowNumber: number,
  code: string,
  message: string,
  field?: string,
): ImportIssue => ({ rowNumber, code, message, field });
const contactKey = (row: { email?: string; phone?: string }) => [
  ...(row.email ? ["email:" + row.email.toLowerCase()] : []),
  ...(row.phone ? ["phone:" + row.phone.replace(/\D/g, "")] : []),
];
export async function previewGuests(userId: string, body: string) {
  const { wedding } = await requireWeddingAccess(userId);
  const [header, ...records] = csvRecords(body);
  if (
    !header ||
    header.length !== columns.length ||
    header.some((column, i) => column.trim() !== columns[i])
  ) {
    throw invalidPlanning(
      "Use the guest CSV template with its column headers.",
    );
  }
  const { guests } = await guestStore();
  const existing = await guests
    .find({ weddingId: wedding._id }, { projection: { email: 1, phone: 1 } })
    .toArray();
  const known = new Set(existing.flatMap(contactKey));
  const errors: ImportIssue[] = [],
    duplicates: ImportIssue[] = [],
    validRows: ImportRow[] = [];
  for (const [index, cells] of records.entries()) {
    if (cells.every((cell) => !cell.trim())) continue;
    const rowNumber = index + 2;
    if (cells.length !== columns.length) {
      errors.push(
        rowIssue(
          rowNumber,
          "COLUMNS",
          "Each row must use all template columns.",
        ),
      );
      continue;
    }
    const values = Object.fromEntries(
      columns
        .map((key, i) => [key, cells[i].trim()])
        .filter(([, value]) => value),
    );
    const result = importRow.safeParse({
      ...values,
      rowNumber,
      ...(values.maxAdditionalGuests
        ? { maxAdditionalGuests: Number(values.maxAdditionalGuests) }
        : {}),
    });
    if (!result.success) {
      for (const issue of result.error.issues)
        errors.push(
          rowIssue(
            rowNumber,
            "INVALID_FIELD",
            issue.message,
            String(issue.path[0] ?? ""),
          ),
        );
      continue;
    }
    const contacts = contactKey(result.data);
    if (contacts.some((key) => known.has(key)))
      duplicates.push(
        rowIssue(
          rowNumber,
          "POSSIBLE_DUPLICATE",
          "This email or phone is already present.",
        ),
      );
    for (const key of contacts) known.add(key);
    validRows.push(result.data);
  }
  return { validRows, errors, duplicates };
}
export function commitGuests(
  identity: SessionIdentity,
  rows: ImportRow[],
  allowPossibleDuplicates: boolean,
) {
  return organizerMutation(identity, false, async ({ wedding }, session) => {
    const { guests } = await guestStore();
    const existing = await guests
      .find(
        { weddingId: wedding._id },
        { session, projection: { phone: 1, email: 1 } },
      )
      .toArray();
    const known = new Set(existing.flatMap(contactKey)),
      seen = new Set<number>();
    const created = [],
      errors: ImportIssue[] = [];
    for (const { rowNumber, ...input } of rows) {
      if (seen.has(rowNumber)) {
        errors.push(
          rowIssue(rowNumber, "REPEATED_ROW", "This row was already supplied."),
        );
        continue;
      }
      seen.add(rowNumber);
      if (
        existing.length + created.length >=
        (wedding.limits?.maxGuests ?? 500)
      ) {
        errors.push(
          rowIssue(
            rowNumber,
            "GUEST_LIMIT",
            "This wedding has reached its guest limit.",
          ),
        );
        continue;
      }
      const contacts = contactKey(input);
      if (!allowPossibleDuplicates && contacts.some((key) => known.has(key))) {
        errors.push(
          rowIssue(
            rowNumber,
            "POSSIBLE_DUPLICATE",
            "Confirm importing groups with shared contact details.",
          ),
        );
        continue;
      }
      try {
        const row = await newGuestRow(wedding, identity.userId, input, session);
        await guests.insertOne(row, { session });
        created.push(guestDto(row));
        for (const key of contacts) known.add(key);
      } catch (error) {
        if (!(error instanceof AuthError) || error.status !== 404) throw error;
        errors.push(
          rowIssue(
            rowNumber,
            "EVENT_UNAVAILABLE",
            "An event assigned to this row is unavailable.",
            "invitedEventIds",
          ),
        );
      }
    }
    return { created, errors };
  });
}

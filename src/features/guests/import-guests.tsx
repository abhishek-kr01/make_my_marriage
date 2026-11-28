"use client";
import { useState } from "react";
import { accountInputClass } from "@/features/auth/auth-fields";
import {
  primary,
  secondary,
  organizerRequest,
} from "@/features/organizers/organizer-client";
import type {
  GuestDto,
  ImportIssue,
  ImportRow,
} from "@/shared/contracts/guests";
type Preview = {
  validRows: ImportRow[];
  errors: ImportIssue[];
  duplicates: ImportIssue[];
};
export function ImportGuests({ done }: { done: () => void }) {
  const [file, setFile] = useState<File>();
  const [preview, setPreview] = useState<Preview>();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [allow, setAllow] = useState(false);
  const [result, setResult] = useState<{
    created: number;
    errors: ImportIssue[];
  }>();
  async function check() {
    if (!file) return;
    setPending(true);
    setError("");
    setResult(undefined);
    try {
      if (file.size > 1024 * 1024) throw new Error("Choose a CSV under 1 MB.");
      const response = await fetch("/api/v1/guests/import/preview", {
        method: "POST",
        headers: { "Content-Type": "text/csv" },
        body: file,
        signal: AbortSignal.timeout(20_000),
      });
      const payload = await response.json();
      if (!response.ok)
        throw new Error(
          payload.error?.message ?? "Unable to preview this file.",
        );
      setPreview(payload.data);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Unable to preview.");
    } finally {
      setPending(false);
    }
  }
  async function commit() {
    if (!preview) return;
    setPending(true);
    setError("");
    let created = 0;
    const errors: ImportIssue[] = [];
    try {
      for (let index = 0; index < preview.validRows.length; index += 100) {
        const response = await organizerRequest<{
          data: { created: GuestDto[]; errors: ImportIssue[] };
        }>("/api/v1/guests/import", "POST", {
          rows: preview.validRows.slice(index, index + 100),
          allowPossibleDuplicates: allow,
        });
        created += response.data.created.length;
        errors.push(...response.data.errors);
      }
      setResult({ created, errors });
      setPreview(undefined);
    } catch (reason) {
      setResult({ created, errors });
      setPreview(undefined);
      setError(
        (reason instanceof Error ? reason.message : "Import interrupted.") +
          " Review the guest list and preview again before retrying.",
      );
    } finally {
      setPending(false);
    }
  }
  return (
    <div className="space-y-4">
      <a href="/api/v1/guests/import/template" className={secondary} download>
        Download CSV template
      </a>
      <label className="block text-sm font-semibold">
        Choose a CSV file
        <input
          aria-label="Choose a CSV file"
          type="file"
          accept=".csv,text/csv"
          className={accountInputClass}
          disabled={pending}
          onChange={(event) => {
            setFile(event.currentTarget.files?.[0]);
            setPreview(undefined);
            setResult(undefined);
          }}
        />
      </label>
      <button
        type="button"
        className={secondary}
        disabled={!file || pending}
        onClick={() => void check()}
      >
        Preview import
      </button>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      {pending && <p role="status">Processing guest groups…</p>}
      {preview && (
        <div className="space-y-3">
          <p>
            {preview.validRows.length} valid rows · {preview.errors.length}{" "}
            validation issues · {preview.duplicates.length} possible duplicates
          </p>
          {[...preview.errors, ...preview.duplicates]
            .slice(0, 25)
            .map((item, index) => (
              <p key={index} className="text-sm">
                Row {item.rowNumber} · {item.field ? item.field + ": " : ""}
                {item.message}
              </p>
            ))}
          <ul className="max-h-40 overflow-auto rounded-md border p-3 text-sm">
            {preview.validRows.map((row) => (
              <li key={row.rowNumber}>
                Row {row.rowNumber} · {row.name}
              </li>
            ))}
          </ul>
          {preview.duplicates.length > 0 && (
            <label className="flex min-h-11 items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={allow}
                onChange={(event) => setAllow(event.target.checked)}
              />
              Allow possible duplicates
            </label>
          )}
          <button
            type="button"
            className={primary}
            disabled={pending || !preview.validRows.length}
            onClick={() => void commit()}
          >
            Import valid rows
          </button>
        </div>
      )}
      {result && (
        <div className="space-y-3">
          <p role="status">
            {result.created} groups imported · {result.errors.length} skipped
          </p>
          {result.errors.slice(0, 25).map((item, index) => (
            <p key={index} className="text-sm">
              Row {item.rowNumber} · {item.message}
            </p>
          ))}
          <button className={primary} onClick={done}>
            Return to guests
          </button>
        </div>
      )}
    </div>
  );
}

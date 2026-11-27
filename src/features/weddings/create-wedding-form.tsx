"use client";

import Link from "next/link";
import { ArrowLeft, Check, Heart } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import {
  defaultWeddingTimezone,
  weddingInput,
  type WeddingDTO,
} from "@/shared/contracts/wedding";
import { displayWeddingDate, initials } from "@/shared/contracts/wedding-date";
import { primaryAction, secondaryAction } from "./onboarding-frame";
import { workspaceMutation } from "./workspace-request";

const inputClass =
  "mt-1 block min-h-11 w-full rounded-md border bg-card px-3 py-2 text-base aria-invalid:border-destructive";
const timezones = [
  [defaultWeddingTimezone, "India Standard Time"],
  ["Asia/Dubai", "Gulf Standard Time"],
  ["Europe/London", "United Kingdom"],
  ["America/New_York", "US Eastern Time"],
  ["America/Los_Angeles", "US Pacific Time"],
  ["UTC", "Coordinated Universal Time"],
] as const;

export function CreateWeddingForm() {
  const [partnerOne, setPartnerOne] = useState("");
  const [partnerTwo, setPartnerTwo] = useState("");
  const [pending, setPending] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [message, setMessage] = useState("");
  const [conflict, setConflict] = useState(false);
  const [created, setCreated] = useState<WeddingDTO>();

  useEffect(() => {
    if (!created) return;
    const timer = window.setTimeout(
      () => window.location.replace("/dashboard"),
      2400,
    );
    return () => window.clearTimeout(timer);
  }, [created]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const form = event.currentTarget;
    const values = new FormData(form);
    const value = (field: string) => String(values.get(field) ?? "").trim();
    const result = weddingInput.safeParse({
      title: value("title"),
      couple: {
        partnerOneName: value("partnerOneName"),
        partnerTwoName: value("partnerTwoName"),
      },
      weddingDate: value("weddingDate") || undefined,
      timezone: value("timezone"),
      location: value("city") ? { city: value("city") } : undefined,
      tradition: value("tradition") || undefined,
      description: value("description") || undefined,
      estimatedGuestCount: value("estimatedGuestCount")
        ? Number(value("estimatedGuestCount"))
        : undefined,
    });

    setMessage("");
    setConflict(false);
    if (!result.success) {
      const fields = Object.fromEntries(
        result.error.issues.map((issue) => {
          const field = String(issue.path.at(-1));
          const labels: Record<string, string> = {
            title: "Enter a wedding title.",
            partnerOneName: "Enter partner 1’s name.",
            partnerTwoName: "Enter partner 2’s name.",
            weddingDate: "Enter a valid wedding date.",
            estimatedGuestCount: "Enter a nonnegative whole number.",
          };
          return [field, labels[field] ?? issue.message];
        }),
      );
      setErrors(fields);
      const first = form.elements.namedItem(Object.keys(fields)[0]);
      if (first instanceof HTMLElement) first.focus();
      return;
    }

    setErrors({});
    setPending(true);
    try {
      const response = await workspaceMutation(
        "/api/v1/weddings",
        "POST",
        result.data,
      );
      const body = await response.json().catch(() => null);
      if (response.ok && body?.data?.id) {
        setCreated(body.data as WeddingDTO);
        return;
      }
      if (
        response.status === 409 &&
        body?.error?.code === "ACTIVE_WEDDING_EXISTS"
      ) {
        setConflict(true);
        setMessage(
          "You already belong to a wedding. Each account can have one active workspace.",
        );
      } else {
        setMessage(
          body?.error?.message ??
            "We couldn’t create your wedding. Your details are still here. Please try again.",
        );
      }
    } catch {
      setMessage(
        "We couldn’t confirm the result. Your details are still here. Try again or return to onboarding to check your workspace.",
      );
    } finally {
      setPending(false);
    }
  }

  if (created)
    return (
      <section className="mx-auto max-w-lg space-y-4 rounded-xl border bg-card p-6 sm:p-8">
        <div role="status" className="space-y-3">
          <Check size={24} className="text-primary" aria-hidden="true" />
          <h1 className="font-editorial text-3xl">Your workspace is ready</h1>
          <p className="break-words">
            {created.title} was created with you as its first Admin.
          </p>
          <p className="text-sm text-muted-foreground">
            {created.weddingDate
              ? displayWeddingDate(created.weddingDate) + " · "
              : ""}
            {created.timezone}
          </p>
        </div>
        <Link href="/dashboard" className={primaryAction}>
          Enter your dashboard
        </Link>
      </section>
    );

  const field = (
    name: string,
    label: string,
    options: {
      required?: boolean;
      maxLength?: number;
      type?: "text" | "date" | "number";
      onChange?: (value: string) => void;
    } = {},
  ) => (
    <div>
      <label htmlFor={name} className="text-sm font-medium">
        {label}
        {options.required ? " *" : ""}
      </label>
      <input
        type={options.type ?? "text"}
        id={name}
        name={name}
        required={options.required}
        maxLength={options.maxLength}
        min={options.type === "number" ? 0 : undefined}
        step={options.type === "number" ? 1 : undefined}
        onChange={
          options.onChange
            ? (event) => options.onChange?.(event.target.value)
            : undefined
        }
        aria-invalid={!!errors[name] || undefined}
        aria-describedby={errors[name] ? name + "-error" : undefined}
        className={inputClass}
      />
      {errors[name] && (
        <p id={name + "-error"} className="mt-1 text-sm text-destructive">
          {errors[name]}
        </p>
      )}
    </div>
  );

  return (
    <div className="mx-auto max-w-xl space-y-5">
      <Link
        href="/welcome"
        className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-primary"
      >
        <ArrowLeft size={16} aria-hidden="true" /> Back to onboarding
      </Link>
      <section className="space-y-6 rounded-xl border bg-card p-5 sm:p-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-2">
            <h1 className="font-editorial text-4xl">Create a wedding</h1>
            <p className="text-sm text-muted-foreground">
              Set up your workspace to start planning together.
            </p>
          </div>
          <span
            aria-hidden="true"
            className="grid size-12 shrink-0 place-items-center rounded-full bg-primary-tint font-editorial text-lg text-primary"
          >
            {partnerOne.trim() || partnerTwo.trim() ? (
              [
                initials(partnerOne).slice(0, 1),
                initials(partnerTwo).slice(0, 1),
              ]
                .filter(Boolean)
                .join(" & ")
            ) : (
              <Heart size={19} />
            )}
          </span>
        </div>
        <form method="post" noValidate onSubmit={submit} className="space-y-4">
          {message && (
            <div
              role="alert"
              className="space-y-2 rounded-md border border-destructive/20 bg-primary-tint p-3 text-sm text-destructive"
            >
              <p>{message}</p>
              {conflict && (
                <Link
                  href="/welcome"
                  className="inline-block font-semibold underline"
                >
                  Open your existing workspace
                </Link>
              )}
            </div>
          )}
          <fieldset disabled={pending} className="space-y-4">
            {field("title", "Wedding title", {
              required: true,
              maxLength: 120,
            })}
            <div className="grid gap-4 sm:grid-cols-2">
              {field("partnerOneName", "Partner 1 name", {
                required: true,
                maxLength: 100,
                onChange: setPartnerOne,
              })}
              {field("partnerTwoName", "Partner 2 name", {
                required: true,
                maxLength: 100,
                onChange: setPartnerTwo,
              })}
            </div>
            {field("weddingDate", "Wedding date (optional)", { type: "date" })}
            <div>
              <label htmlFor="timezone" className="text-sm font-medium">
                Time zone
              </label>
              <select
                id="timezone"
                name="timezone"
                defaultValue={defaultWeddingTimezone}
                className={inputClass}
              >
                {timezones.map(([zone, label]) => (
                  <option key={zone} value={zone}>
                    {label} ({zone})
                  </option>
                ))}
              </select>
            </div>
            <details className="rounded-lg border bg-background px-4">
              <summary className="min-h-11 cursor-pointer py-3 text-sm font-semibold text-primary">
                Optional wedding details
              </summary>
              <div className="grid gap-4 pb-4">
                {field("city", "City", { maxLength: 100 })}
                {field("tradition", "Wedding tradition", { maxLength: 120 })}
                {field("estimatedGuestCount", "Estimated guest count", {
                  type: "number",
                })}
                <div>
                  <label htmlFor="description" className="text-sm font-medium">
                    Description
                  </label>
                  <textarea
                    id="description"
                    name="description"
                    rows={3}
                    maxLength={2000}
                    className={inputClass}
                  />
                </div>
              </div>
            </details>
            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <Link href="/welcome" className={secondaryAction}>
                Cancel
              </Link>
              <button type="submit" className={primaryAction}>
                {pending ? "Creating wedding…" : "Create wedding"}
              </button>
            </div>
          </fieldset>
        </form>
      </section>
      <p className="text-center text-sm text-muted-foreground">
        Joining an existing wedding?{" "}
        <Link
          href="/join-wedding"
          className="font-semibold text-primary underline"
        >
          See how to join
        </Link>
        .
      </p>
    </div>
  );
}

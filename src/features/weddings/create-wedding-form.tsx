"use client";

import Link from "next/link";
import { ArrowLeft, ArrowRight, Check, Heart, Pencil } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  defaultWeddingTimezone,
  weddingInput,
  type WeddingDTO,
  type WeddingInput,
} from "@/shared/contracts/wedding";
import { displayWeddingDate, initials } from "@/shared/contracts/wedding-date";
import { primaryAction, secondaryAction } from "./onboarding-frame";
import { workspaceMutation } from "./workspace-request";

const inputClass =
  "field-control mt-1.5 block w-full rounded-md border bg-card px-3 py-2 aria-invalid:border-destructive";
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
  const [draft, setDraft] = useState<WeddingInput>();
  const [created, setCreated] = useState<WeddingDTO>();
  const formRef = useRef<HTMLFormElement>(null);
  const stepHeading = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    if (draft || created) stepHeading.current?.focus();
  }, [draft, created]);

  function review(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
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
      if (first instanceof HTMLElement) {
        const details = first.closest("details");
        if (details) details.open = true;
        first.focus();
      }
      return;
    }

    setErrors({});
    setDraft(result.data);
  }

  function editDetails() {
    setDraft(undefined);
    setMessage("");
    setConflict(false);
    window.requestAnimationFrame(() => {
      const field = formRef.current?.elements.namedItem("title");
      if (field instanceof HTMLElement) field.focus();
    });
  }

  async function createWedding() {
    if (!draft || pending) return;
    setMessage("");
    setConflict(false);
    setPending(true);
    try {
      const response = await workspaceMutation(
        "/api/v1/weddings",
        "POST",
        draft,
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
      <section className="mx-auto max-w-lg space-y-5 rounded-2xl border bg-card p-6 sm:p-8">
        <div role="status" className="space-y-3">
          <span className="inline-flex rounded-full bg-primary-tint p-3 text-primary">
            <Check size={24} aria-hidden="true" />
          </span>
          <h1 ref={stepHeading} tabIndex={-1} className="page-title">
            Your workspace is ready
          </h1>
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
    <div className="focused-content space-y-6">
      <Link
        href="/welcome"
        className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-primary"
      >
        <ArrowLeft size={16} aria-hidden="true" /> Back to onboarding
      </Link>
      <section className="overflow-hidden rounded-2xl border bg-card shadow-sm">
        <header className="flex flex-wrap items-center justify-between gap-4 border-b bg-linear-to-br from-primary-tint via-background to-secondary/55 p-5 sm:p-8">
          <div className="min-w-0 space-y-2">
            <p className="text-xs font-semibold text-primary">
              Step {draft ? "2" : "1"} of 2
            </p>
            <h1
              ref={draft ? stepHeading : undefined}
              tabIndex={draft ? -1 : undefined}
              className="page-title"
            >
              {draft ? "Review your wedding details" : "Create a wedding"}
            </h1>
            <p className="reading-measure text-muted-foreground">
              {draft
                ? "Check your details before creating your workspace."
                : "Set up your workspace to start planning together."}
            </p>
          </div>
          <span
            aria-hidden="true"
            className="grid aspect-square w-14 shrink-0 place-items-center rounded-full border border-accent/70 bg-card font-editorial text-lg text-primary sm:w-18 sm:text-xl"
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
        </header>
        <form
          ref={formRef}
          hidden={!!draft}
          method="post"
          noValidate
          onSubmit={review}
          className="space-y-4 p-5 sm:p-8"
        >
          <fieldset className="min-w-0 space-y-5">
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
            <div className="grid gap-4 border-t pt-5 sm:grid-cols-2">
              {field("weddingDate", "Wedding date (optional)", {
                type: "date",
              })}
              <div className="min-w-0">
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
            </div>
            <details className="rounded-lg border bg-background px-4">
              <summary className="min-h-11 cursor-pointer py-3 text-sm font-semibold text-primary">
                Optional wedding details
              </summary>
              <div className="grid gap-4 pb-4 sm:grid-cols-2">
                {field("city", "City", { maxLength: 100 })}
                {field("tradition", "Wedding tradition", { maxLength: 120 })}
                {field("estimatedGuestCount", "Estimated guest count", {
                  type: "number",
                })}
                <div className="sm:col-span-2">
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
                Review details <ArrowRight size={17} aria-hidden="true" />
              </button>
            </div>
          </fieldset>
        </form>
        {draft && (
          <div className="space-y-6 p-5 sm:p-8">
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
            <div className="space-y-4 rounded-xl border bg-background p-4 wrap-anywhere sm:p-6">
              <div>
                <p className="text-xs font-medium text-muted-foreground">
                  Wedding title
                </p>
                <p className="card-title font-editorial">{draft.title}</p>
              </div>
              <dl className="grid gap-4 border-t pt-4 sm:grid-cols-2">
                {[
                  ["Partner 1", draft.couple.partnerOneName],
                  ["Partner 2", draft.couple.partnerTwoName],
                  [
                    "Wedding date",
                    draft.weddingDate
                      ? displayWeddingDate(draft.weddingDate)
                      : "Not set",
                  ],
                  [
                    "Time zone",
                    timezones.find(([zone]) => zone === draft.timezone)?.[1] ??
                      draft.timezone,
                  ],
                  ["City", draft.location?.city],
                  ["Wedding tradition", draft.tradition],
                  ["Estimated guest count", draft.estimatedGuestCount],
                ]
                  .filter(([, value]) => value !== undefined)
                  .map(([label, value]) => (
                    <div key={label}>
                      <dt className="text-xs font-medium text-muted-foreground">
                        {label}
                      </dt>
                      <dd className="mt-1 text-sm font-medium">{value}</dd>
                    </div>
                  ))}
              </dl>
              {draft.description && (
                <div className="reading-measure border-t pt-4">
                  <p className="text-xs font-medium text-muted-foreground">
                    Description
                  </p>
                  <p className="mt-1 whitespace-pre-wrap">
                    {draft.description}
                  </p>
                </div>
              )}
            </div>
            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <button
                type="button"
                disabled={pending}
                onClick={editDetails}
                className={secondaryAction}
              >
                <Pencil size={16} aria-hidden="true" /> Edit details
              </button>
              <button
                type="button"
                disabled={pending}
                onClick={() => void createWedding()}
                className={primaryAction}
              >
                {pending ? "Creating wedding…" : "Create wedding"}
              </button>
            </div>
          </div>
        )}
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

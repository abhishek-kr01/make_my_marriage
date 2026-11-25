"use client";

import { useId, useRef } from "react";

export function TemplatePreview({
  name,
  event,
  style,
}: {
  name: string;
  event: string;
  style: string;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  return (
    <>
      <button
        type="button"
        aria-haspopup="dialog"
        aria-label={`Preview ${name}`}
        onClick={() => dialog.current?.showModal()}
        className="min-h-11 cursor-pointer rounded text-sm font-semibold text-primary hover:underline"
      >
        Preview template
      </button>
      <dialog
        ref={dialog}
        aria-labelledby={titleId}
        className="fixed inset-0 m-auto max-h-[calc(100%-2rem)] w-[calc(100%-2rem)] max-w-xl overflow-auto rounded-2xl border bg-card p-5 text-foreground shadow-sm backdrop:bg-foreground/40 sm:p-6"
      >
        <h3 id={titleId} className="font-editorial text-2xl sm:text-[1.75rem]">
          {name} preview
        </h3>
        <div className={`mt-4 rounded-xl border p-5 text-center ${style}`}>
          <p className="text-sm">Sample wedding website</p>
          <p className="mt-2 font-editorial text-3xl">Aarav &amp; Meera</p>
          <p className="mt-4 text-sm">{event}</p>
          <p className="text-sm">Heritage Pavilion, Udaipur</p>
        </div>
        <form method="dialog" className="mt-4 flex justify-end">
          <button className="min-h-11 cursor-pointer rounded-md border px-4 text-sm font-semibold hover:bg-secondary/50">
            Close
          </button>
        </form>
      </dialog>
    </>
  );
}

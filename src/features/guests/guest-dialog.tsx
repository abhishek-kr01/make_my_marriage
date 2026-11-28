"use client";
import { useEffect, useRef, type ReactNode } from "react";
import { X } from "lucide-react";
export function GuestDialog({
  title,
  pending,
  close,
  children,
}: {
  title: string;
  pending: boolean;
  close: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => {
      dialog?.close();
    };
  }, []);
  return (
    <dialog
      ref={ref}
      aria-labelledby="guest-dialog-title"
      onCancel={(event) => {
        event.preventDefault();
        if (!pending) close();
      }}
      className="m-auto max-h-[90dvh] w-[calc(100%-2rem)] max-w-2xl overflow-auto rounded-xl border bg-card p-5 text-foreground shadow-xl backdrop:bg-foreground/45 sm:p-6"
    >
      <div className="mb-4 flex items-center justify-between gap-2">
        <h2
          id="guest-dialog-title"
          className="break-words font-editorial text-3xl"
        >
          {title}
        </h2>
        <button
          type="button"
          aria-label="Close dialog"
          disabled={pending}
          className="grid size-11 shrink-0 place-items-center rounded-md hover:bg-secondary"
          onClick={close}
        >
          <X size={18} />
        </button>
      </div>
      {children}
    </dialog>
  );
}

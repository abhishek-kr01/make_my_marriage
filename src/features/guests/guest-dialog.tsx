"use client";
import { useEffect, useRef, type ReactNode } from "react";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";
export function GuestDialog({
  title,
  pending,
  close,
  children,
  wide = false,
}: {
  title: string;
  pending: boolean;
  close: () => void;
  children: ReactNode;
  wide?: boolean;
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
      className={cn(
        "dialog-panel rounded-xl border bg-card text-foreground shadow-xl backdrop:bg-foreground/45",
        wide && "dialog-panel-wide",
      )}
    >
      <div className="mb-4 flex items-center justify-between gap-2">
        <h2 id="guest-dialog-title" className="dialog-title">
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

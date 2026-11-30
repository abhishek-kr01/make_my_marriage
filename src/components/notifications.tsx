"use client";

import { CheckCircle2, Info, LoaderCircle, X } from "lucide-react";
import { Toaster, toast } from "sonner";

export function notify(
  message: string,
  kind: "success" | "info" = "success",
  toasterId?: string,
) {
  toast[kind](message, { id: `${toasterId ?? "app"}:${message}`, toasterId });
}

export function Notifications({ id }: { id?: string }) {
  return (
    <Toaster
      id={id}
      className="app-notifications"
      theme="light"
      position="top-right"
      containerAriaLabel={id ? "Dialog notifications" : "Notifications"}
      closeButton
      visibleToasts={3}
      duration={4500}
      offset={{ top: "calc(env(safe-area-inset-top) + 1.25rem)", right: 24 }}
      mobileOffset={{
        top: "calc(env(safe-area-inset-top) + 0.75rem)",
        left: 16,
        right: 16,
      }}
      icons={{
        success: <CheckCircle2 aria-hidden="true" size={18} />,
        info: <Info aria-hidden="true" size={18} />,
        loading: (
          <LoaderCircle
            aria-hidden="true"
            className="motion-safe:animate-spin"
            size={18}
          />
        ),
        close: <X aria-hidden="true" size={16} />,
      }}
      toastOptions={{
        closeButtonAriaLabel: "Dismiss notification",
        classNames: {
          toast: "app-toast",
          title: "app-toast-title",
          icon: "app-toast-icon",
        },
      }}
    />
  );
}

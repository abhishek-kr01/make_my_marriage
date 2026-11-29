"use client";

import { useEffect, useState } from "react";
import { secondary } from "@/features/organizers/organizer-client";

type InstallEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

export function RegisterApp() {
  useEffect(() => {
    if ("serviceWorker" in navigator)
      void navigator.serviceWorker.register("/sw.js").catch(() => {});
  }, []);
  return null;
}

export function InstallApp() {
  const [available, setAvailable] = useState<InstallEvent>();
  const [installed, setInstalled] = useState(false);
  useEffect(() => {
    const ready = (event: Event) => {
      event.preventDefault();
      setAvailable(event as InstallEvent);
    };
    const done = () => {
      setInstalled(true);
      setAvailable(undefined);
    };
    window.addEventListener("beforeinstallprompt", ready);
    window.addEventListener("appinstalled", done);
    if (window.matchMedia("(display-mode: standalone)").matches) done();
    return () => {
      window.removeEventListener("beforeinstallprompt", ready);
      window.removeEventListener("appinstalled", done);
    };
  }, []);
  if (installed)
    return <p className="text-sm">Make My Marriage is installed.</p>;
  if (!available)
    return (
      <p className="text-sm">
        Use your browser’s Install app or Add to Home Screen option where
        available.
      </p>
    );
  return (
    <button
      type="button"
      className={secondary}
      onClick={async () => {
        await available.prompt();
        if ((await available.userChoice).outcome === "accepted")
          setInstalled(true);
        setAvailable(undefined);
      }}
    >
      Install Make My Marriage
    </button>
  );
}

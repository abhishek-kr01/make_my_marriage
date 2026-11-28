"use client";

import Link from "next/link";
import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { restoreSession } from "@/features/auth/session-controls";
import { cn } from "@/lib/utils";

type Destination = "/dashboard" | "/welcome" | null | undefined;
const HomeDestination = createContext<Destination>(undefined);

export function HomeSession({ children }: { children: ReactNode }) {
  const [destination, setDestination] = useState<Destination>();

  useEffect(() => {
    let active = true;
    function checkSession() {
      void restoreSession().then(
        (account) => {
          if (active)
            setDestination(
              account ? (account.membership ? "/dashboard" : "/welcome") : null,
            );
        },
        () => {
          if (active) setDestination((current) => current ?? null);
        },
      );
    }

    checkSession();
    window.addEventListener("focus", checkSession);
    window.addEventListener("pageshow", checkRestoredPage);
    function checkRestoredPage(event: PageTransitionEvent) {
      if (event.persisted) checkSession();
    }
    return () => {
      active = false;
      window.removeEventListener("focus", checkSession);
      window.removeEventListener("pageshow", checkRestoredPage);
    };
  }, []);

  return (
    <HomeDestination.Provider value={destination}>
      {children}
    </HomeDestination.Provider>
  );
}

export function HomePlanningLink({
  className,
  onNavigate,
}: {
  className: string;
  onNavigate?: () => void;
}) {
  const destination = useContext(HomeDestination);
  return (
    <Link
      href={destination ?? "/signup"}
      className={cn(className, destination === undefined && "invisible")}
      onNavigate={onNavigate}
      prefetch={false}
    >
      {destination === "/dashboard"
        ? "Go to dashboard"
        : destination === "/welcome"
          ? "Continue setup"
          : "Start Planning for Free"}
    </Link>
  );
}

export function HomeGuestOnly({ children }: { children: ReactNode }) {
  return useContext(HomeDestination) === null ? children : null;
}

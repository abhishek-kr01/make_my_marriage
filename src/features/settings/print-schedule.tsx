"use client";

import { secondary } from "@/features/organizers/organizer-client";

export function PrintSchedule() {
  return (
    <button type="button" className={secondary} onClick={() => window.print()}>
      Print schedule
    </button>
  );
}

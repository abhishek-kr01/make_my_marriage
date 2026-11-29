import { titleCase } from "@/features/planning/planning-display";

export function guestDescription(guest: {
  email?: string;
  phone?: string;
  category?: string;
  familySide?: string;
}) {
  return [
    guest.email,
    guest.phone,
    guest.category,
    guest.familySide && guest.familySide !== "UNSPECIFIED"
      ? titleCase(guest.familySide)
      : undefined,
  ]
    .filter(Boolean)
    .join(" · ");
}

import { PlanningPage } from "@/features/planning/planning-page";

export const metadata = {
  title: "Events | Make My Marriage",
  robots: { index: false },
};

export default function Page() {
  return <PlanningPage kind="events" />;
}

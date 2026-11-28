import { PlanningPage } from "@/features/planning/planning-page";

export const metadata = {
  title: "Wedding calendar | Make My Marriage",
  robots: { index: false },
};

export default function Page() {
  return <PlanningPage kind="calendar" />;
}

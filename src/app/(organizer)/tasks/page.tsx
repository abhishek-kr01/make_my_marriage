import { PlanningPage } from "@/features/planning/planning-page";

export const metadata = {
  title: "Tasks & checklists | Make My Marriage",
  robots: { index: false },
};

export default function Page() {
  return <PlanningPage kind="tasks" />;
}

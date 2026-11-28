import { PlanningPage } from "@/features/planning/planning-page";

export const metadata = {
  title: "Actual expenses | Make My Marriage",
  robots: { index: false },
};

export default function Page() {
  return <PlanningPage kind="expenses" />;
}

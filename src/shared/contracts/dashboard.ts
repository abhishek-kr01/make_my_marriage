import type { WeddingDTO } from "./wedding";

type Preview = { id: string; name: string };

export type DashboardDTO = {
  wedding: Pick<
    WeddingDTO,
    "id" | "title" | "weddingDate" | "timezone" | "status"
  >;
  events: { total: number; upcoming: number };
  tasks: {
    total: number;
    completed: number;
    pending: number;
    inProgress: number;
    overdue: number;
    completionPercent: number | null;
  };
  expenses: { totalInPaise: number; currency: "INR" };
  guests: {
    totalRecords: number;
    issued: number;
    accepted: number;
    declined: number;
    pending: number;
    confirmedAttendees: number;
    responseRate: number | null;
  };
  vendors: { total: number; confirmed: number };
  upcomingEvents: (Preview & { localStartDate: string; startsAt?: string })[];
  overdueTasks: (Preview & { dueDate: string })[];
  recentExpenses: (Preview & { amountInPaise: number; expenseDate: string })[];
  asOf: string;
};

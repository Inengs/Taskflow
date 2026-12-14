import type { MyTask } from "../types/task";

export type DueGroupKey = "overdue" | "today" | "next7" | "later" | "none" | "done";

export const dueGroups: { key: DueGroupKey; label: string }[] = [
  { key: "overdue", label: "Overdue" },
  { key: "today", label: "Due today" },
  { key: "next7", label: "Next 7 days" },
  { key: "later", label: "Later" },
  { key: "none", label: "No due date" },
  { key: "done", label: "Completed" },
];

const localDay = (d: Date) => d.toLocaleDateString("en-CA"); // YYYY-MM-DD in the user's timezone

// The calendar date as it was saved (UTC noon keeps it stable in every timezone).
export const savedDay = (iso: string) => iso.slice(0, 10);

export function groupMyTasks(tasks: MyTask[], now = new Date()): Record<DueGroupKey, MyTask[]> {
  const today = localDay(now);
  const weekAhead = new Date(now);
  weekAhead.setDate(weekAhead.getDate() + 7);
  const limit = localDay(weekAhead);

  const out: Record<DueGroupKey, MyTask[]> = { overdue: [], today: [], next7: [], later: [], none: [], done: [] };
  for (const t of tasks) {
    if (t.status === "done") out.done.push(t);
    else if (!t.due_date) out.none.push(t);
    else {
      const day = savedDay(t.due_date);
      if (day < today) out.overdue.push(t);
      else if (day === today) out.today.push(t);
      else if (day <= limit) out.next7.push(t);
      else out.later.push(t);
    }
  }
  return out; // the server already orders each group by due date, then priority
}
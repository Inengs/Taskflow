const pad = (n: number) => String(n).padStart(2, "0");

// YYYY-MM-DD in the user's local timezone. Matches the calendar date saved for a task.
export const toDayKey = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

export interface CalendarDay {
  key: string;
  date: Date;
  inMonth: boolean;
}

// Full weeks covering the month. Most months need five or six rows.
export function buildMonthGrid(year: number, month: number, weekStart: "monday" | "sunday" = "monday"): CalendarDay[] {
  const first = new Date(year, month, 1);
  const offset = weekStart === "monday" ? (first.getDay() + 6) % 7 : first.getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const rows = Math.ceil((offset + daysInMonth) / 7);

  const days: CalendarDay[] = [];
  for (let i = 0; i < rows * 7; i++) {
    const date = new Date(year, month, 1 - offset + i); // Date normalises out-of-range days
    days.push({ key: toDayKey(date), date, inMonth: date.getMonth() === month });
  }
  return days;
}

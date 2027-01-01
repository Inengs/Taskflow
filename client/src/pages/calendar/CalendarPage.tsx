import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { useCalendarTasks } from "../../hooks/useCalendarTasks";
import { buildMonthGrid, toDayKey } from "../../utils/calendar";
import type { CalendarTask, TaskPriority } from "../../types/task";
import { useCurrentUser } from "../../contexts/CurrentUserContext";

const MONDAY_FIRST = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const SUNDAY_FIRST = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MAX_CHIPS = 3;

const priorityStyles: Record<TaskPriority, string> = {
  high: "bg-red-50 text-red-700 hover:bg-red-100",
  medium: "bg-amber-50 text-amber-700 hover:bg-amber-100",
  low: "bg-sky-50 text-sky-700 hover:bg-sky-100",
};

const chipClass = (t: CalendarTask) =>
  t.status === "done"
    ? "bg-gray-100 text-gray-400 line-through hover:bg-gray-200"
    : priorityStyles[t.priority];

const taskUrl = (t: CalendarTask) => `/projects/${t.project_id}/tasks/${t.id}`;

function DayModal({ dayKey, tasks, onClose }: { dayKey: string; tasks: CalendarTask[]; onClose: () => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const title = new Date(`${dayKey}T12:00:00`).toLocaleDateString("en-GB", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md max-h-[80vh] overflow-y-auto p-5 space-y-3 bg-white shadow-xl rounded-xl"
      >
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold text-gray-900">{title}</h2>
          <button type="button" onClick={onClose} aria-label="Close" className="text-gray-400 hover:text-gray-600">
            <X className="w-5 h-5" />
          </button>
        </div>
        <ul className="space-y-2">
          {tasks.map((t) => (
            <li key={t.id}>
              <Link
                to={taskUrl(t)}
                className="block p-3 border border-gray-200 rounded-lg hover:border-emerald-300"
              >
                <p className={`text-sm font-medium ${t.status === "done" ? "text-gray-400 line-through" : "text-gray-900"}`}>
                  {t.title}
                </p>
                <p className="text-xs text-gray-500">
                  {t.project_name} · <span className="capitalize">{t.priority}</span>
                </p>
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

export default function CalendarPage() {
  const { user } = useCurrentUser();
  const weekStart = user?.preferences.week_start ?? "monday";
  const [cursor, setCursor] = useState(() => {
    const now = new Date();
    return { year: now.getFullYear(), month: now.getMonth() };
  });
  const [openDay, setOpenDay] = useState<string | null>(null);

  const days = useMemo(() => buildMonthGrid(cursor.year, cursor.month, weekStart), [cursor, weekStart]);
  const weekdays = weekStart === "sunday" ? SUNDAY_FIRST : MONDAY_FIRST;
  const from = days[0].key;
  const to = days[days.length - 1].key;
  const { tasks, truncated, loading, error, refetch } = useCalendarTasks(from, to);

  // Group by the calendar date the task was saved with (UTC noon keeps it stable in every timezone).
  const byDay = useMemo(() => {
    const map = new Map<string, CalendarTask[]>();
    for (const t of tasks) {
      const key = t.due_date.slice(0, 10);
      const list = map.get(key);
      if (list) list.push(t);
      else map.set(key, [t]);
    }
    return map;
  }, [tasks]);

  const todayKey = toDayKey(new Date());
  const monthLabel = new Date(cursor.year, cursor.month, 1).toLocaleDateString("en-GB", {
    month: "long",
    year: "numeric",
  });

  function shiftMonth(delta: number) {
    setCursor((c) => {
      const d = new Date(c.year, c.month + delta, 1);
      return { year: d.getFullYear(), month: d.getMonth() };
    });
  }

  function goToday() {
    const now = new Date();
    setCursor({ year: now.getFullYear(), month: now.getMonth() });
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-gray-900">Calendar</h1>
          <p className="mt-1 text-sm text-gray-500">{loading ? "Loading…" : "Tasks assigned to you, by due date"}</p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={goToday}
            className="px-3 py-1.5 text-sm font-medium text-gray-700 bg-white border border-gray-200 rounded-lg hover:bg-gray-50"
          >
            Today
          </button>
          <button
            type="button"
            onClick={() => shiftMonth(-1)}
            aria-label="Previous month"
            className="p-1.5 text-gray-600 bg-white border border-gray-200 rounded-lg hover:bg-gray-50"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <span className="w-36 text-sm font-medium text-center text-gray-900">{monthLabel}</span>
          <button
            type="button"
            onClick={() => shiftMonth(1)}
            aria-label="Next month"
            className="p-1.5 text-gray-600 bg-white border border-gray-200 rounded-lg hover:bg-gray-50"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {error && (
        <div className="flex items-center gap-3 px-4 py-2 text-sm text-red-700 rounded-lg bg-red-50">
          <span>{error}</span>
          <button type="button" onClick={refetch} className="font-medium underline">
            Retry
          </button>
        </div>
      )}
      {truncated && (
        <p className="px-4 py-2 text-sm rounded-lg bg-amber-50 text-amber-700">
          This range has more than 500 tasks. Showing the first 500.
        </p>
      )}

      <div className="overflow-hidden bg-white border border-gray-200 rounded-xl">
        <div className="grid grid-cols-7 border-b border-gray-200 bg-gray-50">
          {weekdays.map((d) => (
            <div key={d} className="px-2 py-2 text-xs font-medium text-center text-gray-500">
              {d}
            </div>
          ))}
        </div>

        <div className="grid grid-cols-7">
          {days.map((day, i) => {
            const list = byDay.get(day.key) ?? [];
            const isToday = day.key === todayKey;
            const lastRow = i >= days.length - 7;
            return (
              <div
                key={day.key}
                className={`min-h-[4.5rem] sm:min-h-[7rem] p-1.5 border-gray-100 ${
                  i % 7 !== 6 ? "border-r" : ""
                } ${lastRow ? "" : "border-b"} ${day.inMonth ? "bg-white" : "bg-gray-50/60"}`}
              >
                <span
                  className={`inline-flex items-center justify-center w-6 h-6 text-xs rounded-full ${
                    isToday
                      ? "bg-emerald-600 text-white font-semibold"
                      : day.inMonth
                        ? "text-gray-700"
                        : "text-gray-300"
                  }`}
                >
                  {day.date.getDate()}
                </span>

                {/* Small screens: a count badge instead of chips */}
                {list.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setOpenDay(day.key)}
                    aria-label={`${list.length} tasks on ${day.key}`}
                    className="block px-1.5 mt-1 text-xs font-medium rounded-full sm:hidden bg-emerald-100 text-emerald-700"
                  >
                    {list.length}
                  </button>
                )}

                <div className="hidden mt-1 space-y-1 sm:block">
                  {list.slice(0, MAX_CHIPS).map((t) => (
                    <Link
                      key={t.id}
                      to={taskUrl(t)}
                      title={`${t.title} · ${t.project_name}`}
                      className={`block px-1.5 py-0.5 text-xs truncate rounded ${chipClass(t)}`}
                    >
                      {t.title}
                    </Link>
                  ))}
                  {list.length > MAX_CHIPS && (
                    <button
                      type="button"
                      onClick={() => setOpenDay(day.key)}
                      className="px-1.5 text-xs font-medium text-gray-500 hover:text-gray-900"
                    >
                      +{list.length - MAX_CHIPS} more
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {openDay && <DayModal dayKey={openDay} tasks={byDay.get(openDay) ?? []} onClose={() => setOpenDay(null)} />}
    </div>
  );
}

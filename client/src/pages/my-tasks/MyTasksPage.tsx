import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { CheckCircle2, Clock, Flag, ListChecks, MessageSquare, Search } from "lucide-react";
import { useMyTasks } from "../../hooks/useMyTasks";
import { dueGroups, groupMyTasks, type DueGroupKey } from "../../utils/groupMyTasks";
import type { MyTask, TaskPriority } from "../../types/task";

const priorityStyles: Record<TaskPriority, string> = {
  high: "bg-red-50 text-red-600",
  medium: "bg-amber-50 text-amber-600",
  low: "bg-sky-50 text-sky-600",
};

const formatDue = (iso: string) =>
  new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

function TaskRow({ task, overdue }: { task: MyTask; overdue: boolean }) {
  return (
    <li>
      <Link
        to={`/projects/${task.project_id}/tasks/${task.id}`}
        className="flex flex-col gap-2 p-3 bg-white border border-gray-200 rounded-xl hover:border-emerald-300 sm:flex-row sm:items-center sm:gap-4"
      >
        <div className="flex-1 min-w-0">
          <p className="font-medium text-gray-900 truncate">{task.title}</p>
          <p className="text-xs text-gray-500 truncate">{task.project_name}</p>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs text-gray-500">
          {task.due_date && (
            <span className={`inline-flex items-center gap-1 ${overdue ? "text-red-600" : ""}`}>
              <Clock className="w-3.5 h-3.5" />
              {formatDue(task.due_date)}
            </span>
          )}
          {task.subtask_total > 0 && (
            <span className="inline-flex items-center gap-1">
              <ListChecks className="w-3.5 h-3.5" />
              {task.subtask_done}/{task.subtask_total}
            </span>
          )}
          <span className="inline-flex items-center gap-1">
            <MessageSquare className="w-3.5 h-3.5" />
            {task.comment_count}
          </span>
          <span
            className={`inline-flex items-center gap-1 px-2 py-0.5 font-medium capitalize rounded-full ${priorityStyles[task.priority]}`}
          >
            <Flag className="w-3 h-3" />
            {task.priority}
          </span>
        </div>
      </Link>
    </li>
  );
}

export default function MyTasksPage() {
  const [includeDone, setIncludeDone] = useState(false);
  const [query, setQuery] = useState("");
  const { tasks, truncated, loading, error, refetch } = useMyTasks(includeDone);

  // Search runs in the browser: the endpoint returns everything (up to 200).
  const grouped = useMemo(() => {
    const q = query.trim().toLowerCase();
    const filtered = q
      ? tasks.filter((t) => t.title.toLowerCase().includes(q) || t.project_name.toLowerCase().includes(q))
      : tasks;
    return { groups: groupMyTasks(filtered), count: filtered.length };
  }, [tasks, query]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold text-gray-900">My Tasks</h1>
          <p className="mt-1 text-sm text-gray-500">
            {loading ? "Loading…" : `${grouped.count} ${grouped.count === 1 ? "task" : "tasks"} assigned to you`}
          </p>
        </div>
        <label className="inline-flex items-center gap-2 text-sm text-gray-600 cursor-pointer">
          <input
            type="checkbox"
            checked={includeDone}
            onChange={(e) => setIncludeDone(e.target.checked)}
            className="rounded text-emerald-600 focus:ring-emerald-500"
          />
          Show completed
        </label>
      </div>

      {loading ? (
        <div className="space-y-3">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="h-16 bg-white border border-gray-200 rounded-xl animate-pulse" />
          ))}
        </div>
      ) : error ? (
        <div className="flex flex-col items-center justify-center py-16 bg-white border border-gray-200 rounded-xl">
          <p className="mb-4 text-sm text-gray-600">{error}</p>
          <button
            onClick={refetch}
            className="px-4 py-2 text-sm font-medium text-white rounded-lg bg-emerald-600 hover:bg-emerald-700"
          >
            Retry
          </button>
        </div>
      ) : tasks.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-20 text-center bg-white border border-gray-200 rounded-xl">
          <CheckCircle2 className="w-10 h-10 mb-3 text-gray-300" />
          <p className="text-sm font-medium text-gray-900">Nothing assigned to you</p>
          <p className="mt-1 text-sm text-gray-500">Tasks assigned to you in any project will show up here.</p>
        </div>
      ) : (
        <>
          <div className="relative w-full max-w-sm">
            <Search className="absolute w-4 h-4 text-gray-400 -translate-y-1/2 left-3 top-1/2" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search by task or project…"
              className="w-full py-2 pl-9 pr-3 text-sm bg-white border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>

          {truncated && (
            <p className="px-4 py-2 text-sm rounded-lg bg-amber-50 text-amber-700">
              Showing your first 200 tasks.
            </p>
          )}

          {grouped.count === 0 ? (
            <p className="py-10 text-sm text-center text-gray-400">No tasks match "{query}".</p>
          ) : (
            dueGroups.map(({ key, label }: { key: DueGroupKey; label: string }) => {
              const list = grouped.groups[key];
              if (list.length === 0) return null;
              return (
                <section key={key} className="space-y-2">
                  <h2
                    className={`text-xs font-semibold tracking-wide uppercase ${
                      key === "overdue" ? "text-red-600" : "text-gray-500"
                    }`}
                  >
                    {label} <span className="font-normal text-gray-400">({list.length})</span>
                  </h2>
                  <ul className="space-y-2">
                    {list.map((t) => (
                      <TaskRow key={t.id} task={t} overdue={key === "overdue"} />
                    ))}
                  </ul>
                </section>
              );
            })
          )}
        </>
      )}
    </div>
  );
}
import { NavLink } from "react-router-dom";
import { useProjectList } from "../../hooks/useProjectList";

const MAX_SHOWN = 6;

export default function SidebarProjects() {
  const { projects, loading, error, refetch } = useProjectList();
  const shown = projects.slice(0, MAX_SHOWN);

  return (
    <div>
      <p className="px-3 pb-2 text-xs font-semibold uppercase tracking-wider text-gray-400">Your Projects</p>

      {loading && projects.length === 0 ? (
        <div className="space-y-2 px-3">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-5 rounded bg-gray-100 animate-pulse" />
          ))}
        </div>
      ) : error ? (
        <p className="px-3 text-xs text-gray-500">
          Couldn't load projects.{" "}
          <button type="button" onClick={refetch} className="font-medium text-emerald-700 hover:underline">
            Retry
          </button>
        </p>
      ) : projects.length === 0 ? (
        <p className="px-3 text-xs text-gray-400">No projects yet.</p>
      ) : (
        <nav className="flex flex-col gap-1">
          {shown.map((p) => (
            <NavLink
              key={p.id}
              to={`/projects/${p.id}`}
              className={({ isActive }) =>
                `flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium transition-colors ${
                  isActive
                    ? "bg-emerald-50 text-emerald-700"
                    : "text-gray-600 hover:bg-gray-50 hover:text-gray-900"
                }`
              }
            >
              <span className="flex items-center justify-center w-5 h-5 text-[10px] font-semibold uppercase rounded bg-emerald-100 text-emerald-700 shrink-0">
                {p.name.charAt(0)}
              </span>
              <span className="truncate">{p.name}</span>
            </NavLink>
          ))}

          {projects.length > MAX_SHOWN && (
            <NavLink
              to="/projects"
              end
              className="px-3 py-1.5 text-xs font-medium text-gray-500 hover:text-gray-900"
            >
              View all ({projects.length})
            </NavLink>
          )}
        </nav>
      )}
    </div>
  );
}
import { NavLink, Outlet } from "react-router-dom";
import { LockKeyhole, SlidersHorizontal, UserRound } from "lucide-react";
import { useCurrentUser } from "../../contexts/CurrentUserContext";

const tabs = [
  { to: "/settings/profile", label: "Profile", Icon: UserRound },
  { to: "/settings/security", label: "Security", Icon: LockKeyhole },
  { to: "/settings/preferences", label: "Preferences", Icon: SlidersHorizontal },
];

export default function SettingsLayout() {
  const { user, loading, error, refetch } = useCurrentUser();

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Settings</h1>
        <p className="mt-1 text-sm text-gray-500">Manage your account and preferences.</p>
      </div>

      <div className="grid gap-6 md:grid-cols-[13rem_minmax(0,1fr)]">
        <nav aria-label="Settings sections" className="-mx-6 overflow-x-auto px-6 md:mx-0 md:overflow-visible md:px-0">
          <div className="flex min-w-max gap-2 md:min-w-0 md:flex-col">
            {tabs.map(({ to, label, Icon }) => (
              <NavLink
                key={to}
                to={to}
                className={({ isActive }) =>
                  `flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors ${
                    isActive
                      ? "bg-emerald-50 text-emerald-700"
                      : "text-gray-600 hover:bg-gray-100 hover:text-gray-900"
                  }`
                }
              >
                <Icon className="h-4 w-4 shrink-0" />
                {label}
              </NavLink>
            ))}
          </div>
        </nav>

        <div className="min-w-0">
          {loading && !user ? (
            <div aria-label="Loading settings" className="space-y-4">
              <div className="h-28 animate-pulse rounded-xl border border-gray-200 bg-white" />
              <div className="h-48 animate-pulse rounded-xl border border-gray-200 bg-white" />
            </div>
          ) : error ? (
            <div className="rounded-xl border border-gray-200 bg-white p-6">
              <p className="text-sm text-red-700">Could not load your account details.</p>
              <button
                type="button"
                onClick={() => void refetch()}
                className="mt-3 rounded-lg bg-emerald-700 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-800"
              >
                Retry
              </button>
            </div>
          ) : (
            <Outlet />
          )}
        </div>
      </div>
    </div>
  );
}

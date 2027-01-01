import { useRef, useState } from "react";
import axios from "axios";
import { CalendarDays } from "lucide-react";
import { updatePreferences } from "../../api/users";
import { useCurrentUser } from "../../contexts/CurrentUserContext";
import type { CurrentUser } from "../../types/user";

type WeekStart = "monday" | "sunday";

export default function PreferencesSection() {
  const { user, setUser } = useCurrentUser();
  const [error, setError] = useState("");
  const latestRequest = useRef(0);

  async function chooseWeekStart(weekStart: WeekStart) {
    if (!user || user.preferences.week_start === weekStart) return;
    const requestId = ++latestRequest.current;
    const previousUser: CurrentUser = user;
    setError("");
    setUser({ ...user, preferences: { ...user.preferences, week_start: weekStart } });

    try {
      const { user: updatedUser } = await updatePreferences({ week_start: weekStart });
      if (requestId === latestRequest.current) setUser(updatedUser);
    } catch (err) {
      if (requestId !== latestRequest.current) return;
      setUser(previousUser);
      if (axios.isAxiosError(err) && err.response?.status === 400) {
        setError(err.response.data?.error || "Could not save this preference.");
      } else if (axios.isAxiosError(err) && err.response?.status === 401) {
        return;
      } else {
        setError("Could not save this preference. Please try again.");
      }
    }
  }

  if (!user) return null;

  return (
    <section className="rounded-xl border border-gray-200 bg-white p-5 sm:p-6">
      <div className="flex items-center gap-3">
        <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
          <CalendarDays className="h-5 w-5" />
        </span>
        <div>
          <h2 className="text-lg font-semibold text-gray-900">Calendar</h2>
          <p className="mt-0.5 text-sm text-gray-500">Used by the Calendar page.</p>
        </div>
      </div>

      <fieldset className="mt-5">
        <legend className="text-sm font-medium text-gray-900">Week starts on</legend>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          {(["monday", "sunday"] as const).map((option) => (
            <label key={option} className={`flex cursor-pointer items-center gap-3 rounded-xl border px-4 py-3 transition-colors ${user.preferences.week_start === option ? "border-emerald-500 bg-emerald-50" : "border-gray-200 hover:bg-gray-50"}`}>
              <input
                type="radio"
                name="week-start"
                value={option}
                checked={user.preferences.week_start === option}
                onChange={() => void chooseWeekStart(option)}
                className="h-4 w-4 accent-emerald-700"
              />
              <span className="text-sm font-medium text-gray-800">{option === "monday" ? "Monday" : "Sunday"}</span>
            </label>
          ))}
        </div>
      </fieldset>
      {error && <p role="alert" className="mt-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
    </section>
  );
}

import { useCallback, useEffect, useRef, useState } from "react";
import { getCalendarTasks } from "../api/tasks";
import type { CalendarTask } from "../types/task";

interface State {
  tasks: CalendarTask[];
  truncated: boolean;
  loading: boolean;
  error: string | null;
}

export function useCalendarTasks(from: string, to: string) {
  const [state, setState] = useState<State>({ tasks: [], truncated: false, loading: true, error: null });
  const latest = useRef(0); // ignore responses from an older range (fast month switching)

  const refetch = useCallback(async () => {
    const requestId = ++latest.current;
    setState((s) => ({ ...s, loading: true, error: null })); // keep the old chips while loading
    try {
      const { tasks, truncated } = await getCalendarTasks(from, to);
      if (requestId !== latest.current) return;
      setState({ tasks, truncated, loading: false, error: null });
    } catch (err) {
      if (requestId !== latest.current) return;
      setState({
        tasks: [],
        truncated: false,
        loading: false,
        error: err instanceof Error ? err.message : "Failed to load the calendar",
      });
    }
  }, [from, to]);

  useEffect(() => {
    refetch();
  }, [refetch]);

  return { ...state, refetch };
}
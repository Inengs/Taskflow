import { useCallback, useEffect, useRef, useState } from "react";
import { getMyTasks } from "../api/tasks";
import type { MyTask } from "../types/task";

interface State {
  tasks: MyTask[];
  truncated: boolean; // the server capped the list at 200
  loading: boolean;
  error: string | null;
}

export function useMyTasks(includeDone: boolean) {
  const [state, setState] = useState<State>({ tasks: [], truncated: false, loading: true, error: null });
  const latest = useRef(0); // ignore responses from an older request (e.g. after toggling quickly)

  const refetch = useCallback(async () => {
    const requestId = ++latest.current;
    setState((s) => ({ ...s, loading: true, error: null }));
    try {
      const { tasks, truncated } = await getMyTasks(includeDone);
      if (requestId !== latest.current) return;
      setState({ tasks, truncated, loading: false, error: null });
    } catch (err) {
      if (requestId !== latest.current) return;
      setState({
        tasks: [],
        truncated: false,
        loading: false,
        error: err instanceof Error ? err.message : "Failed to load your tasks",
      });
    }
  }, [includeDone]);

  useEffect(() => {
    refetch();
  }, [refetch]);

  return { ...state, refetch };
}
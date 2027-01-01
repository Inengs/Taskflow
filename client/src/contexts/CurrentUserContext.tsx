import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { getMe } from "../api/users";
import type { CurrentUser } from "../types/user";

interface CurrentUserValue {
  user: CurrentUser | null;
  loading: boolean;
  error: string | null;
  refetch: () => Promise<void>;
  setUser: (user: CurrentUser | null) => void;
}

const CurrentUserContext = createContext<CurrentUserValue | null>(null);

export function CurrentUserProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<Omit<CurrentUserValue, "refetch" | "setUser">>({
    user: null,
    loading: true,
    error: null,
  });
  const latest = useRef(0);

  const setUser = useCallback((user: CurrentUser | null) => {
    latest.current++;
    setState({ user, loading: false, error: null });
  }, []);

  const refetch = useCallback(async () => {
    const requestId = ++latest.current;
    setState((current) => ({ ...current, loading: true, error: null }));
    try {
      const { user } = await getMe();
      if (requestId !== latest.current) return;
      setState({ user, loading: false, error: null });
    } catch (err) {
      if (requestId !== latest.current) return;
      setState({
        user: null,
        loading: false,
        error: err instanceof Error ? err.message : "Failed to load current user",
      });
    }
  }, []);

  useEffect(() => {
    void refetch();
  }, [refetch]);

  return (
    <CurrentUserContext.Provider value={{ ...state, refetch, setUser }}>
      {children}
    </CurrentUserContext.Provider>
  );
}

export function useCurrentUser() {
  const context = useContext(CurrentUserContext);
  if (!context) throw new Error("useCurrentUser must be used within a CurrentUserProvider");
  return context;
}

import { createContext, useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { getProjects } from "../api/projects";
import type { ProjectListItem } from "../types/project";

interface ProjectListValue {
  projects: ProjectListItem[];
  loading: boolean;
  error: string | null;
  refetch: () => Promise<void>;
}

export const ProjectListContext = createContext<ProjectListValue | null>(null);

export function ProjectListProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<Omit<ProjectListValue, "refetch">>({
    projects: [],
    loading: true,
    error: null,
  });
  const latest = useRef(0); // ignore responses from an older request

  const refetch = useCallback(async () => {
    const requestId = ++latest.current;
    setState((s) => ({ ...s, loading: true, error: null })); // keeps the old list while reloading
    try {
      const { projects } = await getProjects();
      if (requestId !== latest.current) return;
      setState({ projects, loading: false, error: null });
    } catch (err) {
      if (requestId !== latest.current) return;
      setState({
        projects: [],
        loading: false,
        error: err instanceof Error ? err.message : "Failed to load projects",
      });
    }
  }, []);

  useEffect(() => {
    refetch();
  }, [refetch]);

  return <ProjectListContext.Provider value={{ ...state, refetch }}>{children}</ProjectListContext.Provider>;
}
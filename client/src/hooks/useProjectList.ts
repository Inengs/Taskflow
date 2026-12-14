import { useContext } from "react";
import { ProjectListContext } from "../contexts/ProjectListContext";

export function useProjectList() {
  const ctx = useContext(ProjectListContext);
  if (!ctx) throw new Error("useProjectList must be used inside <ProjectListProvider>");
  return ctx;
}
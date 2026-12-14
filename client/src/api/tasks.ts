import api from "../axios/api";
import type { ProjectTask, Subtask, TaskDetail, TaskStatus, UpdateTaskInput, MyTask, CalendarTask } from "../types/task";

export async function updateTaskStatus(
  taskId: number,
  input: { status: TaskStatus; position: number }
): Promise<{
  message: string;
  task: { id: number; status: TaskStatus; position: number; updated_at: string | null };
}> {
  const { data } = await api.patch(`/tasks/${taskId}/status`, input);
  return data;
}

export async function getTask(taskId: number): Promise<{ message: string; task: TaskDetail }> {
  const { data } = await api.get(`/tasks/${taskId}`);
  return data;
}

export async function updateTask(
  taskId: number,
  input: UpdateTaskInput
): Promise<{ message: string; task: ProjectTask }> {
  const { data } = await api.put(`/tasks/${taskId}`, input);
  return data;
}

export async function deleteTask(taskId: number): Promise<{ message: string }> {
  const { data } = await api.delete(`/tasks/${taskId}`);
  return data;
}

export async function addSubtask(taskId: number, title: string): Promise<{ message: string; subtask: Subtask }> {
  const { data } = await api.post(`/tasks/${taskId}/subtasks`, { title });
  return data;
}

export async function updateSubtask(
  id: number,
  patch: { title?: string; done?: boolean }
): Promise<{ message: string; subtask: Subtask }> {
  const { data } = await api.patch(`/subtasks/${id}`, patch);
  return data;
}

export async function deleteSubtask(id: number): Promise<void> {
  await api.delete(`/subtasks/${id}`);
}

export async function getMyTasks(
  includeDone: boolean
): Promise<{ message: string; tasks: MyTask[]; truncated: boolean }> {
  const { data } = await api.get("/tasks/mine", { params: { include_done: includeDone } });
  return data;
}

export async function getCalendarTasks(
  from: string,
  to: string
): Promise<{ message: string; tasks: CalendarTask[]; truncated: boolean }> {
  const { data } = await api.get("/tasks/calendar", { params: { from, to } });
  return data;
}
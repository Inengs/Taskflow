import api from "../axios/api";
import type { TaskComment } from "../types/task";

export async function getTaskComments(
  taskId: number,
  params: { limit?: number; before?: number } = {}
): Promise<{ message: string; comments: TaskComment[]; has_more: boolean; next_before: number | null }> {
  const { data } = await api.get(`/tasks/${taskId}/comments`, { params });
  return data;
}

export async function addTaskComment(taskId: number, body: string): Promise<{ message: string; comment: TaskComment }> {
  const { data } = await api.post(`/tasks/${taskId}/comments`, { body });
  return data;
}

export async function updateComment(id: number, body: string): Promise<{ message: string; comment: TaskComment }> {
  const { data } = await api.put(`/comments/${id}`, { body });
  return data;
}

export async function deleteComment(id: number): Promise<void> {
  await api.delete(`/comments/${id}`);
}
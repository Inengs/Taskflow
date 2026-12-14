import api from "../axios/api";
import type { MyInvitation } from "../types/project";

export async function getMyInvitations(): Promise<{ message: string; invitations: MyInvitation[] }> {
  const { data } = await api.get("/invitations/mine");
  return data;
}

export async function acceptInvitation(id: number): Promise<void> {
  await api.post(`/invitations/${id}/accept`);
}

export async function declineInvitation(id: number): Promise<void> {
  await api.post(`/invitations/${id}/decline`);
}
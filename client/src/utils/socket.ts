import api from "../axios/api";

const WS_URL = import.meta.env.VITE_WS_URL || "wss://taskflow-api.inengiyeemmanuel.site";

// Opens an authenticated socket: asks for a one-time ticket over REST, then connects with it.
export async function openSocket(path: string): Promise<WebSocket> {
  const { data } = await api.post("/ws/ticket");
  return new WebSocket(`${WS_URL}${path}?ticket=${encodeURIComponent(data.ticket)}`);
}
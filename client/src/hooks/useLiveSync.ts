import { useEffect, type Dispatch, type SetStateAction } from "react";
import { openSocket } from "../utils/socket";

interface UseLiveSyncOptions<T> {
  path: string; // e.g. "/ws/tasks"
  prefix: string; // events are `${prefix}_created`, `_updated` and `_deleted`
  setData: Dispatch<SetStateAction<T[]>>;
  enabled?: boolean;
  idOf?: (item: T) => number | string;
}

interface SocketEvent<T> {
  type: string;
  data?: T;
}

// Keeps a list in sync with the WebSocket events <prefix>_created / _updated / _deleted.
export function useLiveSync<T>({
  path,
  prefix,
  setData,
  enabled = true,
  idOf = (x: T) => (x as unknown as { id: number | string }).id,
}: UseLiveSyncOptions<T>) {
  useEffect(() => {
    if (!enabled) return;
    let ws: WebSocket | null = null;
    let cancelled = false;

    openSocket(path)
      .then((socket) => {
        if (cancelled) {
          socket.close(); // unmounted while the ticket request was in flight
          return;
        }
        ws = socket;
        ws.onmessage = (e: MessageEvent) => {
          let msg: SocketEvent<T>;
          try {
            msg = JSON.parse(e.data);
          } catch {
            return;
          }
          if (!msg?.data) return;
          const item = msg.data;
          const id = idOf(item);
          if (msg.type === `${prefix}_created`)
            setData((prev) => (prev.some((x) => idOf(x) === id) ? prev : [...prev, item]));
          else if (msg.type === `${prefix}_updated`)
            setData((prev) => prev.map((x) => (idOf(x) === id ? item : x)));
          else if (msg.type === `${prefix}_deleted`)
            setData((prev) => prev.filter((x) => idOf(x) !== id));
        };
      })
      .catch(() => {}); // live updates are best-effort; the page still works without them

    return () => {
      cancelled = true;
      ws?.close();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [path, prefix, enabled, setData]);
}
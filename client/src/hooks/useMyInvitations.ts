import { useCallback, useEffect, useRef, useState } from "react";
import { getMyInvitations } from "../api/invitations";
import type { MyInvitation } from "../types/project";

export function useMyInvitations() {
  const [invitations, setInvitations] = useState<MyInvitation[]>([]);
  const [loading, setLoading] = useState(true);
  const latest = useRef(0); // ignore responses from an older request

  const refetch = useCallback(async () => {
    const requestId = ++latest.current;
    try {
      const { invitations } = await getMyInvitations();
      if (requestId !== latest.current) return;
      setInvitations(invitations);
    } catch {
      if (requestId !== latest.current) return;
      setInvitations([]); // the inbox is secondary: fail quietly rather than block the page
    } finally {
      if (requestId === latest.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    refetch();
  }, [refetch]);

  const remove = useCallback(
    (id: number) => setInvitations((prev) => prev.filter((i) => i.id !== id)),
    []
  );

  return { invitations, loading, refetch, remove };
}
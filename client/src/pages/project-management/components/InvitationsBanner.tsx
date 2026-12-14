import { useState } from "react";
import axios from "axios";
import { Mail } from "lucide-react";
import { acceptInvitation, declineInvitation } from "../../../api/invitations";
import { useMyInvitations } from "../../../hooks/useMyInvitations";

interface InvitationsBannerProps {
  onAccepted: () => void; // refresh the project list
}

const daysLeft = (iso: string) => Math.max(0, Math.ceil((new Date(iso).getTime() - Date.now()) / 86_400_000));

export default function InvitationsBanner({ onAccepted }: InvitationsBannerProps) {
  const { invitations, loading, refetch, remove } = useMyInvitations();
  const [busyId, setBusyId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (loading || invitations.length === 0) return null;

  async function respond(id: number, action: "accept" | "decline") {
    setBusyId(id);
    setError(null);
    try {
      if (action === "accept") await acceptInvitation(id);
      else await declineInvitation(id);
      remove(id);
      if (action === "accept") onAccepted();
    } catch (err) {
      const status = axios.isAxiosError(err) ? err.response?.status : undefined;
      const message = (axios.isAxiosError(err) && err.response?.data?.error) || "Something went wrong";
      setError(message);
      // Revoked, expired or already handled: drop the stale row.
      if (status === 404 || status === 409 || status === 410) refetch();
    } finally {
      setBusyId(null);
    }
  }

  return (
    <section aria-label="Project invitations" className="p-4 space-y-3 border border-emerald-200 rounded-xl bg-emerald-50">
      <h2 className="flex items-center gap-2 text-sm font-semibold text-emerald-900">
        <Mail className="w-4 h-4" />
        You have {invitations.length} pending {invitations.length === 1 ? "invitation" : "invitations"}
      </h2>

      <ul className="space-y-2">
        {invitations.map((inv) => {
          const days = daysLeft(inv.expires_at);
          return (
            <li
              key={inv.id}
              className="flex flex-col gap-3 p-3 bg-white border border-emerald-100 rounded-lg sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="min-w-0">
                <p className="text-sm text-gray-800">
                  <span className="font-medium">{inv.invited_by_username || "Someone"}</span> invited you to{" "}
                  <span className="font-medium">{inv.project_name}</span> as{" "}
                  <span className="capitalize">{inv.role}</span>
                </p>
                <p className="text-xs text-gray-400">
                  {days === 0 ? "Expires today" : `Expires in ${days} ${days === 1 ? "day" : "days"}`}
                </p>
              </div>
              <div className="flex gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => respond(inv.id, "decline")}
                  disabled={busyId === inv.id}
                  className="px-3 py-1.5 text-sm font-medium text-gray-700 rounded-lg hover:bg-gray-100 disabled:opacity-60"
                >
                  Decline
                </button>
                <button
                  type="button"
                  onClick={() => respond(inv.id, "accept")}
                  disabled={busyId === inv.id}
                  className="px-3 py-1.5 text-sm font-medium text-white rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60"
                >
                  {busyId === inv.id ? "Working…" : "Accept"}
                </button>
              </div>
            </li>
          );
        })}
      </ul>

      {error && <p className="text-xs text-red-600">{error}</p>}
    </section>
  );
}
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import axios from "axios";
import { X } from "lucide-react";
import {
  createProjectInvitation,
  getProjectInvitations,
  getProjectMembers,
  removeProjectMember,
  revokeProjectInvitation,
  updateMemberRole,
} from "../../../api/projects";
import { useCurrentUser } from "../../../contexts/CurrentUserContext";
import type { ProjectInvitationItem, ProjectMember, ProjectRole } from "../../../types/project";
import Avatar from "./Avatar";

const rank: Record<ProjectRole, number> = { member: 1, admin: 2, owner: 3 };

const sortMembers = (list: ProjectMember[]) =>
  [...list].sort((a, b) => rank[b.role] - rank[a.role]); // stable: join order is kept within a role

function errorMessage(err: unknown, fallback: string) {
  const data = axios.isAxiosError(err) ? err.response?.data : null;
  return data?.error ?? data?.errors?.join(", ") ?? fallback;
}

type Pending = { kind: "remove" | "leave" | "transfer"; userId: number } | null;

interface MembersModalProps {
  projectId: number;
  myRole: ProjectRole;
  onClose: (changed: boolean) => void; // changed = the header should refresh
  onLeft: () => void;
}

export default function MembersModal({ projectId, myRole: initialRole, onClose, onLeft }: MembersModalProps) {
  const { user } = useCurrentUser();
  const me = user?.id ?? null;
  const [myRole, setMyRole] = useState<ProjectRole>(initialRole);
  const isAdmin = rank[myRole] >= rank.admin;

  const [members, setMembers] = useState<ProjectMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [invites, setInvites] = useState<ProjectInvitationItem[]>([]);

  const [pending, setPending] = useState<Pending>(null);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [email, setEmail] = useState("");
  const [inviteRole, setInviteRole] = useState<ProjectRole>("member");
  const [inviting, setInviting] = useState(false);
  const [inviteNote, setInviteNote] = useState<string | null>(null);

  const changed = useRef(false);
  const close = useCallback(() => onClose(changed.current), [onClose]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [close]);

  const loadMembers = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const { members } = await getProjectMembers(projectId);
      setMembers(sortMembers(members));
    } catch (err) {
      setLoadError(errorMessage(err, "Could not load members"));
    } finally {
      setLoading(false);
    }
  }, [projectId]);

  const loadInvites = useCallback(async () => {
    try {
      const { invitations } = await getProjectInvitations(projectId);
      setInvites(invitations);
    } catch {
      setInvites([]); // secondary list: fail quietly
    }
  }, [projectId]);

  useEffect(() => {
    loadMembers();
  }, [loadMembers]);

  useEffect(() => {
    if (isAdmin) loadInvites();
  }, [isAdmin, loadInvites]);

  async function changeRole(m: ProjectMember, role: ProjectRole) {
    setBusyId(m.id);
    setError(null);
    try {
      await updateMemberRole(projectId, m.id, role);
      setMembers((prev) => sortMembers(prev.map((x) => (x.id === m.id ? { ...x, role } : x))));
      changed.current = true;
    } catch (err) {
      setError(errorMessage(err, "Could not change the role"));
    } finally {
      setBusyId(null);
    }
  }

  async function transferOwnership(m: ProjectMember) {
    setBusyId(m.id);
    setError(null);
    try {
      await updateMemberRole(projectId, m.id, "owner");
      setMembers((prev) =>
        sortMembers(
          prev.map((x) =>
            x.id === m.id ? { ...x, role: "owner" as const } : x.id === me ? { ...x, role: "admin" as const } : x
          )
        )
      );
      setMyRole("admin");
      changed.current = true;
    } catch (err) {
      setError(errorMessage(err, "Could not transfer ownership"));
    } finally {
      setBusyId(null);
      setPending(null);
    }
  }

  async function removeMember(m: ProjectMember) {
    setBusyId(m.id);
    setError(null);
    try {
      await removeProjectMember(projectId, m.id);
      if (m.id === me) {
        onLeft(); // we left: the page navigates away
        return;
      }
      setMembers((prev) => prev.filter((x) => x.id !== m.id));
      changed.current = true;
    } catch (err) {
      setError(errorMessage(err, "Could not remove the member"));
    } finally {
      setBusyId(null);
      setPending(null);
    }
  }

  async function handleInvite(e: FormEvent) {
    e.preventDefault();
    const value = email.trim();
    if (!value || inviting) return;
    setInviting(true);
    setError(null);
    setInviteNote(null);
    try {
      await createProjectInvitation(projectId, { email: value, role: inviteRole });
      setEmail("");
      setInviteNote(`Invitation created for ${value}.`);
      loadInvites();
    } catch (err) {
      setError(errorMessage(err, "Could not create the invitation"));
    } finally {
      setInviting(false);
    }
  }

  async function revoke(inv: ProjectInvitationItem) {
    setBusyId(inv.id);
    setError(null);
    try {
      await revokeProjectInvitation(projectId, inv.id);
      setInvites((prev) => prev.filter((x) => x.id !== inv.id));
    } catch (err) {
      if (axios.isAxiosError(err) && err.response?.status === 404) {
        setInvites((prev) => prev.filter((x) => x.id !== inv.id)); // already gone
      } else {
        setError(errorMessage(err, "Could not revoke the invitation"));
      }
    } finally {
      setBusyId(null);
    }
  }

  const confirmButtons = (label: string, onConfirm: () => void) => (
    <span className="flex items-center gap-2 text-xs">
      <button type="button" onClick={onConfirm} className="font-medium text-red-600 hover:underline">
        {label}
      </button>
      <button type="button" onClick={() => setPending(null)} className="text-gray-500 hover:text-gray-800">
        Cancel
      </button>
    </span>
  );

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40" onClick={close}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="members-title"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg max-h-[85vh] overflow-y-auto p-6 space-y-6 bg-white shadow-xl rounded-xl"
      >
        <div className="flex items-center justify-between">
          <h2 id="members-title" className="text-lg font-semibold text-gray-900">
            Members
          </h2>
          <button type="button" onClick={close} aria-label="Close" className="text-gray-400 hover:text-gray-600">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Members */}
        {loading ? (
          <div className="space-y-2">
            {[0, 1, 2].map((i) => (
              <div key={i} className="h-10 bg-gray-100 rounded-lg animate-pulse" />
            ))}
          </div>
        ) : loadError ? (
          <div className="flex items-center gap-3 text-sm text-gray-600">
            <span>{loadError}</span>
            <button type="button" onClick={loadMembers} className="font-medium text-emerald-700 hover:underline">
              Retry
            </button>
          </div>
        ) : (
          <ul className="divide-y divide-gray-100">
            {members.map((m) => {
              const isMe = m.id === me;
              const canChangeRole = myRole === "owner" && !isMe && m.role !== "owner";
              const canRemove = !isMe && isAdmin && rank[myRole] > rank[m.role];
              const canLeave = isMe && myRole !== "owner";
              const isPending = (kind: "remove" | "leave" | "transfer") =>
                pending?.kind === kind && pending.userId === m.id;

              return (
                <li key={m.id} className="flex flex-wrap items-center gap-3 py-2.5">
                  <Avatar name={m.username} url={m.avatar_url} />
                  <span className="flex-1 min-w-0 text-sm text-gray-900 truncate">
                    {m.username}
                    {isMe && <span className="ml-1 text-gray-400">(you)</span>}
                  </span>

                  {canChangeRole ? (
                    <select
                      value={m.role}
                      disabled={busyId === m.id}
                      onChange={(e) => changeRole(m, e.target.value as ProjectRole)}
                      aria-label={`Role for ${m.username}`}
                      className="px-2 py-1 text-xs border border-gray-200 rounded-md"
                    >
                      <option value="member">Member</option>
                      <option value="admin">Admin</option>
                    </select>
                  ) : (
                    <span className="px-2 py-0.5 text-xs capitalize rounded-full bg-gray-100 text-gray-600">
                      {m.role}
                    </span>
                  )}

                  {canChangeRole && m.role === "admin" &&
                    (isPending("transfer") ? (
                      confirmButtons("Make owner (you become admin)", () => transferOwnership(m))
                    ) : (
                      <button
                        type="button"
                        onClick={() => setPending({ kind: "transfer", userId: m.id })}
                        className="text-xs text-gray-500 hover:text-gray-900"
                      >
                        Make owner
                      </button>
                    ))}

                  {canRemove &&
                    (isPending("remove") ? (
                      confirmButtons("Confirm remove", () => removeMember(m))
                    ) : (
                      <button
                        type="button"
                        onClick={() => setPending({ kind: "remove", userId: m.id })}
                        className="text-xs text-gray-500 hover:text-red-600"
                      >
                        Remove
                      </button>
                    ))}

                  {canLeave &&
                    (isPending("leave") ? (
                      confirmButtons("Confirm leave", () => removeMember(m))
                    ) : (
                      <button
                        type="button"
                        onClick={() => setPending({ kind: "leave", userId: m.id })}
                        className="text-xs text-gray-500 hover:text-red-600"
                      >
                        Leave
                      </button>
                    ))}
                </li>
              );
            })}
          </ul>
        )}

        {/* Invites: admin and above */}
        {isAdmin && (
          <section className="space-y-3">
            <h3 className="text-sm font-semibold text-gray-900">Invite someone</h3>
            <form onSubmit={handleInvite} className="flex flex-col gap-2 sm:flex-row">
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@example.com"
                aria-label="Email to invite"
                className="flex-1 min-w-0 px-3 py-2 text-sm border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
              <select
                value={inviteRole}
                onChange={(e) => setInviteRole(e.target.value as ProjectRole)}
                aria-label="Role for the invitee"
                className="px-2 py-2 text-sm border border-gray-200 rounded-lg"
              >
                <option value="member">Member</option>
                {myRole === "owner" && <option value="admin">Admin</option>}
              </select>
              <button
                type="submit"
                disabled={inviting || !email.trim()}
                className="px-4 py-2 text-sm font-medium text-white rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60"
              >
                {inviting ? "Inviting…" : "Invite"}
              </button>
            </form>
            <p className="text-xs text-gray-400">
              They'll see the invitation on their Projects page once they sign in with a verified account on this
              email. No email is sent yet.
            </p>
            {inviteNote && <p className="text-xs text-emerald-700">{inviteNote}</p>}

            {invites.length > 0 && (
              <div className="space-y-1">
                <h4 className="text-xs font-medium tracking-wide text-gray-500 uppercase">Pending</h4>
                <ul className="divide-y divide-gray-100">
                  {invites.map((inv) => (
                    <li key={inv.id} className="flex items-center gap-3 py-2">
                      <span className="flex-1 min-w-0 text-sm text-gray-800 truncate">{inv.email}</span>
                      <span className="px-2 py-0.5 text-xs capitalize rounded-full bg-gray-100 text-gray-600">
                        {inv.role}
                      </span>
                      <button
                        type="button"
                        onClick={() => revoke(inv)}
                        disabled={busyId === inv.id}
                        className="text-xs text-gray-500 hover:text-red-600 disabled:opacity-60"
                      >
                        Revoke
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </section>
        )}

        {error && <p className="text-xs text-red-600">{error}</p>}
      </div>
    </div>
  );
}

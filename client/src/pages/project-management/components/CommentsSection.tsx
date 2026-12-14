import { useCallback, useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import axios from "axios";
import { addTaskComment, deleteComment, getTaskComments, updateComment } from "../../../api/comments";
import type { TaskComment } from "../../../types/task";

const PAGE_SIZE = 20;

const errorMessage = (err: unknown, fallback: string) =>
  (axios.isAxiosError(err) && err.response?.data?.error) || fallback;

const formatTime = (iso: string) =>
  new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

function Avatar({ name, url }: { name: string; url?: string }) {
  if (url) return <img src={url} alt="" className="object-cover w-8 h-8 rounded-full shrink-0" />;
  return (
    <span className="flex items-center justify-center w-8 h-8 text-xs font-medium uppercase rounded-full bg-emerald-100 text-emerald-700 shrink-0">
      {name.charAt(0) || "?"}
    </span>
  );
}

interface CommentsSectionProps {
  taskId: number;
  total: number; // the task's comment_count
  onCountChange: (delta: number) => void;
}

export default function CommentsSection({ taskId, total, onCountChange }: CommentsSectionProps) {
  const [comments, setComments] = useState<TaskComment[]>([]); // oldest first
  const [hasMore, setHasMore] = useState(false);
  const [nextBefore, setNextBefore] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [body, setBody] = useState("");
  const [posting, setPosting] = useState(false);

  const [editingId, setEditingId] = useState<number | null>(null);
  const [editDraft, setEditDraft] = useState("");
  const [saving, setSaving] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Always call the latest callback, even from an async continuation.
  const onCountRef = useRef(onCountChange);
  onCountRef.current = onCountChange;

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const res = await getTaskComments(taskId, { limit: PAGE_SIZE });
      setComments([...res.comments].reverse()); // server sends newest first
      setHasMore(res.has_more);
      setNextBefore(res.next_before);
    } catch (err) {
      setLoadError(errorMessage(err, "Could not load comments"));
    } finally {
      setLoading(false);
    }
  }, [taskId]);

  useEffect(() => {
    load();
  }, [load]);

  async function loadEarlier() {
    if (nextBefore === null || loadingMore) return;
    setLoadingMore(true);
    setError(null);
    try {
      const res = await getTaskComments(taskId, { limit: PAGE_SIZE, before: nextBefore });
      setComments((prev) => [...[...res.comments].reverse(), ...prev]);
      setHasMore(res.has_more);
      setNextBefore(res.next_before);
    } catch (err) {
      setError(errorMessage(err, "Could not load earlier comments"));
    } finally {
      setLoadingMore(false);
    }
  }

  async function handlePost(e?: FormEvent) {
    e?.preventDefault();
    const text = body.trim();
    if (!text || posting) return;
    setPosting(true);
    setError(null);
    try {
      const { comment } = await addTaskComment(taskId, text);
      setComments((prev) => [...prev, comment]);
      setBody("");
      onCountRef.current(1);
    } catch (err) {
      setError(errorMessage(err, "Could not post the comment"));
    } finally {
      setPosting(false);
    }
  }

  function onComposerKey(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) handlePost();
  }

  async function saveEdit(c: TaskComment) {
    const text = editDraft.trim();
    if (!text || saving) return;
    if (text === c.body) {
      setEditingId(null);
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const { comment } = await updateComment(c.id, text);
      setComments((prev) => prev.map((x) => (x.id === c.id ? comment : x)));
      setEditingId(null);
    } catch (err) {
      setError(errorMessage(err, "Could not save the comment"));
    } finally {
      setSaving(false);
    }
  }

  async function remove(c: TaskComment) {
    setError(null);
    try {
      await deleteComment(c.id);
    } catch (err) {
      // 404 means someone already deleted it: treat it as gone.
      if (!(axios.isAxiosError(err) && err.response?.status === 404)) {
        setError(errorMessage(err, "Could not delete the comment"));
        return;
      }
    }
    setComments((prev) => prev.filter((x) => x.id !== c.id));
    setConfirmDeleteId(null);
    onCountRef.current(-1);
  }

  return (
    <section className="space-y-4">
      <h3 className="text-sm font-semibold text-gray-900">
        Comments <span className="font-normal text-gray-400">({total})</span>
      </h3>

      {loading ? (
        <div className="space-y-3">
          {[0, 1].map((i) => (
            <div key={i} className="h-14 bg-gray-100 rounded-lg animate-pulse" />
          ))}
        </div>
      ) : loadError ? (
        <div className="flex items-center gap-3 text-sm text-gray-600">
          <span>{loadError}</span>
          <button type="button" onClick={load} className="font-medium text-emerald-700 hover:underline">
            Retry
          </button>
        </div>
      ) : (
        <>
          {hasMore && (
            <button
              type="button"
              onClick={loadEarlier}
              disabled={loadingMore}
              className="text-sm font-medium text-emerald-700 hover:underline disabled:opacity-60"
            >
              {loadingMore ? "Loading…" : "Load earlier comments"}
            </button>
          )}

          {comments.length === 0 ? (
            <p className="text-sm text-gray-400">No comments yet. Start the conversation.</p>
          ) : (
            <ul className="space-y-4">
              {comments.map((c) => {
                const name = c.author?.username ?? "Deleted user";
                return (
                  <li key={c.id} className="flex gap-3">
                    <Avatar name={name} url={c.author?.avatar_url} />
                    <div className="flex-1 min-w-0">
                      <div className="flex flex-wrap items-baseline gap-x-2">
                        <span className="text-sm font-medium text-gray-900">{name}</span>
                        <span className="text-xs text-gray-400">{formatTime(c.created_at)}</span>
                        {c.edited_at && <span className="text-xs text-gray-400">(edited)</span>}
                      </div>

                      {editingId === c.id ? (
                        <div className="mt-1 space-y-2">
                          <textarea
                            autoFocus
                            rows={3}
                            maxLength={5000}
                            value={editDraft}
                            onChange={(e) => setEditDraft(e.target.value)}
                            className="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg resize-none focus:outline-none focus:ring-2 focus:ring-emerald-500"
                          />
                          <div className="flex gap-2">
                            <button
                              type="button"
                              onClick={() => saveEdit(c)}
                              disabled={saving || !editDraft.trim()}
                              className="px-3 py-1 text-xs font-medium text-white rounded-md bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60"
                            >
                              {saving ? "Saving…" : "Save"}
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingId(null)}
                              className="px-3 py-1 text-xs font-medium text-gray-600 rounded-md hover:bg-gray-100"
                            >
                              Cancel
                            </button>
                          </div>
                        </div>
                      ) : (
                        <>
                          <p className="mt-0.5 text-sm text-gray-700 whitespace-pre-wrap break-words">{c.body}</p>
                          {(c.can_edit || c.can_delete) && (
                            <div className="flex items-center gap-3 mt-1 text-xs text-gray-400">
                              {c.can_edit && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingId(c.id);
                                    setEditDraft(c.body);
                                    setConfirmDeleteId(null);
                                  }}
                                  className="hover:text-gray-700"
                                >
                                  Edit
                                </button>
                              )}
                              {c.can_delete &&
                                (confirmDeleteId === c.id ? (
                                  <span className="flex items-center gap-2">
                                    <button
                                      type="button"
                                      onClick={() => remove(c)}
                                      className="font-medium text-red-600 hover:underline"
                                    >
                                      Confirm delete
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setConfirmDeleteId(null)}
                                      className="hover:text-gray-700"
                                    >
                                      Cancel
                                    </button>
                                  </span>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteId(c.id)}
                                    className="hover:text-red-600"
                                  >
                                    Delete
                                  </button>
                                ))}
                            </div>
                          )}
                        </>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}

          <form onSubmit={handlePost} className="space-y-2">
            <textarea
              rows={3}
              maxLength={5000}
              value={body}
              onChange={(e) => setBody(e.target.value)}
              onKeyDown={onComposerKey}
              disabled={posting}
              placeholder="Write a comment…  (Ctrl/⌘ + Enter to send)"
              className="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg resize-none focus:outline-none focus:ring-2 focus:ring-emerald-500 disabled:opacity-60"
            />
            <div className="flex justify-end">
              <button
                type="submit"
                disabled={posting || !body.trim()}
                className="px-4 py-1.5 text-sm font-medium text-white rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60"
              >
                {posting ? "Posting…" : "Comment"}
              </button>
            </div>
          </form>
        </>
      )}

      {error && <p className="text-xs text-red-600">{error}</p>}
    </section>
  );
}
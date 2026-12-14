import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import axios from "axios";
import { Check, Trash2 } from "lucide-react";
import { addSubtask, deleteSubtask, updateSubtask } from "../../../api/tasks";
import type { Subtask } from "../../../types/task";

interface SubtasksSectionProps {
  taskId: number;
  initial: Subtask[];
  onChange: (subtasks: Subtask[]) => void;
}

const errorMessage = (err: unknown, fallback: string) =>
  (axios.isAxiosError(err) && err.response?.data?.error) || fallback;

export default function SubtasksSection({ taskId, initial, onChange }: SubtasksSectionProps) {
  const [items, setItems] = useState<Subtask[]>(initial);
  const [newTitle, setNewTitle] = useState("");
  const [adding, setAdding] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [draft, setDraft] = useState("");
  const [error, setError] = useState<string | null>(null);
  const cancelRename = useRef(false);

  // Report changes to the parent (not the first render).
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    onChangeRef.current(items);
  }, [items]);

  const done = items.filter((s) => s.done).length;
  const pct = items.length > 0 ? Math.round((done / items.length) * 100) : 0;

  const patchLocal = (id: number, patch: Partial<Subtask>) =>
    setItems((prev) => prev.map((s) => (s.id === id ? { ...s, ...patch } : s)));

  async function toggle(s: Subtask) {
    setError(null);
    patchLocal(s.id, { done: !s.done }); // optimistic
    try {
      await updateSubtask(s.id, { done: !s.done });
    } catch (err) {
      patchLocal(s.id, { done: s.done }); // roll back
      setError(errorMessage(err, "Could not update the subtask"));
    }
  }

  async function commitRename(s: Subtask) {
    const title = draft.trim();
    setEditingId(null);
    if (!title || title === s.title) return;
    setError(null);
    patchLocal(s.id, { title });
    try {
      await updateSubtask(s.id, { title });
    } catch (err) {
      patchLocal(s.id, { title: s.title });
      setError(errorMessage(err, "Could not rename the subtask"));
    }
  }

  function onRenameKey(e: KeyboardEvent<HTMLInputElement>, s: Subtask) {
    if (e.key === "Enter") commitRename(s);
    if (e.key === "Escape") {
      cancelRename.current = true; // stops the blur handler from saving
      setEditingId(null);
    }
  }

  async function remove(s: Subtask) {
    setError(null);
    setItems((prev) => prev.filter((x) => x.id !== s.id)); // optimistic
    try {
      await deleteSubtask(s.id);
    } catch (err) {
      if (axios.isAxiosError(err) && err.response?.status === 404) return; // already gone
      setItems((prev) => [...prev, s].sort((a, b) => a.position - b.position));
      setError(errorMessage(err, "Could not delete the subtask"));
    }
  }

  async function handleAdd(e: FormEvent) {
    e.preventDefault();
    const title = newTitle.trim();
    if (!title || adding) return;
    setAdding(true);
    setError(null);
    try {
      const { subtask } = await addSubtask(taskId, title); // not optimistic: we need the real id
      setItems((prev) => [...prev, subtask]);
      setNewTitle("");
    } catch (err) {
      setError(errorMessage(err, "Could not add the subtask"));
    } finally {
      setAdding(false);
    }
  }

  return (
    <section className="space-y-3">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold text-gray-900">Subtasks</h3>
        {items.length > 0 && (
          <span className="text-xs text-gray-500">
            {done}/{items.length}
          </span>
        )}
      </div>

      {items.length > 0 && (
        <div className="h-1.5 overflow-hidden bg-gray-100 rounded-full">
          <div className="h-full rounded-full bg-emerald-500" style={{ width: `${pct}%` }} />
        </div>
      )}

      <ul className="space-y-1">
        {items.map((s) => (
          <li key={s.id} className="flex items-center gap-2 px-1 py-1 rounded-lg group hover:bg-gray-50">
            <button
              type="button"
              role="checkbox"
              aria-checked={s.done}
              aria-label={s.done ? "Mark as not done" : "Mark as done"}
              onClick={() => toggle(s)}
              className={`flex items-center justify-center w-5 h-5 border rounded shrink-0 ${
                s.done ? "bg-emerald-500 border-emerald-500 text-white" : "border-gray-300 bg-white"
              }`}
            >
              {s.done && <Check className="w-3.5 h-3.5" />}
            </button>

            {editingId === s.id ? (
              <input
                autoFocus
                maxLength={255}
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={(e) => onRenameKey(e, s)}
                onBlur={() => {
                  if (cancelRename.current) {
                    cancelRename.current = false;
                    return;
                  }
                  commitRename(s);
                }}
                className="flex-1 min-w-0 px-2 py-0.5 text-sm border border-gray-200 rounded focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            ) : (
              <button
                type="button"
                onClick={() => {
                  setEditingId(s.id);
                  setDraft(s.title);
                }}
                className={`flex-1 min-w-0 text-sm text-left truncate ${
                  s.done ? "text-gray-400 line-through" : "text-gray-800"
                }`}
                title="Click to rename"
              >
                {s.title}
              </button>
            )}

            <button
              type="button"
              onClick={() => remove(s)}
              aria-label="Delete subtask"
              className="p-1 text-gray-400 rounded opacity-0 group-hover:opacity-100 focus:opacity-100 hover:text-red-600"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </li>
        ))}
      </ul>

      <form onSubmit={handleAdd}>
        <input
          value={newTitle}
          onChange={(e) => setNewTitle(e.target.value)}
          maxLength={255}
          disabled={adding}
          placeholder="Add a subtask and press Enter"
          className="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500 disabled:opacity-60"
        />
      </form>

      {error && <p className="text-xs text-red-600">{error}</p>}
    </section>
  );
}
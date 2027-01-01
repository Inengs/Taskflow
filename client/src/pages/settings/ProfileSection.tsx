import { useEffect, useMemo, useState } from "react";
import { Check, Save, X } from "lucide-react";
import axios from "axios";
import Avatar from "../project-management/components/Avatar";
import { updateProfile, resendVerification } from "../../api/users";
import { useCurrentUser } from "../../contexts/CurrentUserContext";

interface ProfileForm {
  username: string;
  avatar_url: string;
}

const usernamePattern = /^[A-Za-z0-9_-]{3,20}$/;

function validAvatarURL(value: string) {
  if (value.length > 500) return false;
  if (value === "") return true;
  try {
    const url = new URL(value);
    return (url.protocol === "http:" || url.protocol === "https:") && Boolean(url.hostname);
  } catch {
    return false;
  }
}

export default function ProfileSection() {
  const { user, setUser } = useCurrentUser();
  const [form, setForm] = useState<ProfileForm>({ username: "", avatar_url: "" });
  const [saving, setSaving] = useState(false);
  const [resending, setResending] = useState(false);
  const [resendDisabledUntil, setResendDisabledUntil] = useState(0);
  const [now, setNow] = useState(Date.now());
  const [saved, setSaved] = useState(false);
  const [usernameError, setUsernameError] = useState("");
  const [error, setError] = useState("");
  const [resendMessage, setResendMessage] = useState("");
  const [avatarFailed, setAvatarFailed] = useState(false);

  useEffect(() => {
    if (!user) return;
    setForm({ username: user.username, avatar_url: user.avatar_url || "" });
    setAvatarFailed(false);
  }, [user]);

  useEffect(() => {
    if (resendDisabledUntil <= Date.now()) return;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [resendDisabledUntil]);

  const dirty = Boolean(user) && (form.username !== user?.username || form.avatar_url !== (user?.avatar_url || ""));
  const valid = usernamePattern.test(form.username) && validAvatarURL(form.avatar_url);
  const resendCoolingDown = now < resendDisabledUntil;
  const fieldClass = "mt-1 block w-full rounded-lg border border-gray-300 px-3 py-2.5 text-sm text-gray-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-100 disabled:bg-gray-50 disabled:text-gray-500";

  const avatarURL = useMemo(() => (avatarFailed ? "" : form.avatar_url), [avatarFailed, form.avatar_url]);

  if (!user) return null;
  const currentUser = user;

  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!dirty || !valid || saving) return;
    setSaving(true);
    setError("");
    setUsernameError("");
    setSaved(false);
    const changes: { username?: string; avatar_url?: string } = {};
    if (form.username !== currentUser.username) changes.username = form.username;
    if (form.avatar_url !== (currentUser.avatar_url || "")) changes.avatar_url = form.avatar_url;
    try {
      const { user: updatedUser } = await updateProfile(changes);
      setUser(updatedUser);
      setForm({ username: updatedUser.username, avatar_url: updatedUser.avatar_url || "" });
      setAvatarFailed(false);
      setSaved(true);
    } catch (err) {
      if (axios.isAxiosError(err)) {
        const status = err.response?.status;
        if (status === 409) setUsernameError("That username is taken");
        else if (status === 400) setError(err.response?.data?.error || "Please check your profile details.");
        else if (status !== 401) setError("Could not save your profile. Please try again.");
      } else {
        setError("Could not save your profile. Please try again.");
      }
    } finally {
      setSaving(false);
    }
  }

  async function resend() {
    if (resending || resendCoolingDown) return;
    setResending(true);
    setError("");
    setResendMessage("");
    try {
      const response = await resendVerification();
      setResendMessage(response.message);
      setResendDisabledUntil(Date.now() + 60_000);
      setNow(Date.now());
    } catch (err) {
      if (axios.isAxiosError(err)) {
        if (err.response?.status === 429) setError("Too many attempts, try again later");
        else if (err.response?.status === 400) setError(err.response.data?.error || "Could not resend verification email.");
        else if (err.response?.status !== 401) setError("Could not resend verification email. Please try again.");
      } else {
        setError("Could not resend verification email. Please try again.");
      }
    } finally {
      setResending(false);
    }
  }

  return (
    <section className="rounded-xl border border-gray-200 bg-white p-5 sm:p-6">
      <div className="flex items-center gap-4 border-b border-gray-100 pb-5">
        <div className="[&>img]:h-16 [&>img]:w-16 [&>span]:h-16 [&>span]:w-16 [&>span]:text-lg">
          <Avatar name={form.username} url={avatarURL || undefined} onError={() => setAvatarFailed(true)} />
        </div>
        <div className="min-w-0">
          <h2 className="truncate text-lg font-semibold text-gray-900">{user.username}</h2>
          <p className="text-sm text-gray-500">Profile information</p>
        </div>
      </div>

      <form onSubmit={save} className="mt-5 space-y-4">
        <div>
          <label htmlFor="settings-username" className="block text-sm font-medium text-gray-700">Username</label>
          <input
            id="settings-username"
            className={fieldClass}
            value={form.username}
            minLength={3}
            maxLength={20}
            autoComplete="username"
            onChange={(event) => { setForm({ ...form, username: event.target.value }); setUsernameError(""); setSaved(false); }}
            aria-invalid={Boolean(usernameError) || Boolean(form.username && !usernamePattern.test(form.username))}
            aria-describedby="settings-username-hint settings-username-error"
          />
          <p id="settings-username-hint" className="mt-1 text-xs text-gray-500">Letters, numbers, _ and - only. Other characters are removed.</p>
          {usernameError && <p id="settings-username-error" className="mt-1 text-sm text-red-700">{usernameError}</p>}
        </div>

        <div>
          <label htmlFor="settings-avatar-url" className="block text-sm font-medium text-gray-700">Avatar URL</label>
          <input
            id="settings-avatar-url"
            type="url"
            maxLength={500}
            className={fieldClass}
            value={form.avatar_url}
            onChange={(event) => { setForm({ ...form, avatar_url: event.target.value }); setAvatarFailed(false); setSaved(false); }}
            aria-describedby="settings-avatar-hint"
          />
          <p id="settings-avatar-hint" className="mt-1 text-xs text-gray-500">Optional absolute HTTP or HTTPS URL, up to 500 characters. Clear the field to remove your avatar.</p>
        </div>

        <div>
          <label htmlFor="settings-email" className="block text-sm font-medium text-gray-700">Email</label>
          <input id="settings-email" type="email" className={fieldClass} value={user.email} disabled readOnly />
          <p className="mt-1 text-xs text-gray-500">Email can&apos;t be changed yet</p>
          <div className="mt-2 flex flex-wrap items-center gap-3">
            {user.verified ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700"><Check className="h-3.5 w-3.5" />Verified</span>
            ) : (
              <>
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-700"><X className="h-3.5 w-3.5" />Unverified</span>
                <button type="button" onClick={() => void resend()} disabled={resending || resendCoolingDown} className="text-sm font-semibold text-emerald-700 hover:text-emerald-800 disabled:cursor-not-allowed disabled:text-gray-400">
                  {resending ? "Sending…" : resendCoolingDown ? `Try again in ${Math.ceil((resendDisabledUntil - now) / 1000)}s` : "Resend verification email"}
                </button>
              </>
            )}
          </div>
          {resendMessage && <p role="status" className="mt-2 text-sm text-emerald-700">{resendMessage}</p>}
        </div>

        {error && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
        {saved && <p role="status" className="text-sm font-medium text-emerald-700">Saved</p>}

        <div className="border-t border-gray-100 pt-4">
          <button type="submit" disabled={!dirty || !valid || saving} className="inline-flex items-center gap-2 rounded-lg bg-emerald-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-50">
            <Save className="h-4 w-4" />{saving ? "Saving…" : "Save changes"}
          </button>
        </div>
      </form>
    </section>
  );
}

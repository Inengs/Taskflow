import { useMemo, useState } from "react";
import axios from "axios";
import { Eye, EyeOff, LockKeyhole } from "lucide-react";
import { changePassword } from "../../api/users";

type PasswordField = "current" | "next" | "confirm";

export default function SecuritySection() {
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [visible, setVisible] = useState<Record<PasswordField, boolean>>({ current: false, next: false, confirm: false });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [currentError, setCurrentError] = useState("");
  const [success, setSuccess] = useState(false);

  const newPasswordBytes = useMemo(() => new TextEncoder().encode(newPassword).length, [newPassword]);
  const passwordLengthValid = newPasswordBytes >= 6 && newPasswordBytes <= 32;
  const passwordsDiffer = newPassword !== currentPassword;
  const confirmMatches = confirmPassword === newPassword;
  const valid = Boolean(currentPassword && newPassword && confirmPassword) && passwordLengthValid && passwordsDiffer && confirmMatches;
  const fieldClass = "mt-1 block w-full rounded-lg border border-gray-300 px-3 py-2.5 pr-11 text-sm text-gray-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-100";

  function toggle(field: PasswordField) {
    setVisible((previous) => ({ ...previous, [field]: !previous[field] }));
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!valid || loading) return;
    setLoading(true);
    setError("");
    setCurrentError("");
    setSuccess(false);
    try {
      await changePassword({ current_password: currentPassword, new_password: newPassword });
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setSuccess(true);
    } catch (err) {
      if (axios.isAxiosError(err)) {
        const status = err.response?.status;
        if (status === 403) setCurrentError("Current password is incorrect");
        else if (status === 429) setError("Too many attempts, try again in a minute");
        else if (status === 400) setError(err.response?.data?.error || "Please check your password details.");
        else if (status !== 401) setError("Could not update your password. Please try again.");
      } else {
        setError("Could not update your password. Please try again.");
      }
    } finally {
      setLoading(false);
    }
  }

  function passwordInput(field: PasswordField, label: string, value: string, onChange: (value: string) => void, autoComplete: "current-password" | "new-password", invalid = false) {
    return (
      <div>
        <label htmlFor={`settings-password-${field}`} className="block text-sm font-medium text-gray-700">{label}</label>
        <div className="relative">
          <input
            id={`settings-password-${field}`}
            type={visible[field] ? "text" : "password"}
            autoComplete={autoComplete}
            className={fieldClass}
            value={value}
            onChange={(event) => onChange(event.target.value)}
            aria-invalid={invalid}
          />
          <button type="button" onClick={() => toggle(field)} aria-label={`${visible[field] ? "Hide" : "Show"} ${label.toLowerCase()}`} className="absolute inset-y-0 right-0 flex items-center px-3 text-gray-500 hover:text-gray-800">
            {visible[field] ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
          </button>
        </div>
      </div>
    );
  }

  return (
    <section className="rounded-xl border border-gray-200 bg-white p-5 sm:p-6">
      <div className="flex items-center gap-3">
        <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700"><LockKeyhole className="h-5 w-5" /></span>
        <div><h2 className="text-lg font-semibold text-gray-900">Change password</h2><p className="mt-0.5 text-sm text-gray-500">Choose a new password for your account.</p></div>
      </div>
      <form onSubmit={submit} className="mt-5 space-y-4">
        {passwordInput("current", "Current password", currentPassword, (value) => { setCurrentPassword(value); setCurrentError(""); setSuccess(false); }, "current-password", Boolean(currentError))}
        {passwordInput("next", "New password", newPassword, (value) => { setNewPassword(value); setSuccess(false); }, "new-password")}
        {newPassword && <p className="-mt-2 text-xs text-gray-500">Use 6 to 32 bytes ({newPasswordBytes}/32 bytes).</p>}
        {newPassword && currentPassword && !passwordsDiffer && <p className="-mt-2 text-xs text-amber-700">New password must differ from the current password.</p>}
        {passwordInput("confirm", "Confirm new password", confirmPassword, (value) => { setConfirmPassword(value); setSuccess(false); }, "new-password", Boolean(confirmPassword && !confirmMatches))}
        {confirmPassword && !confirmMatches && <p className="-mt-2 text-xs text-amber-700">Passwords do not match.</p>}
        {currentError && <p role="alert" className="text-sm text-red-700">{currentError}</p>}
        {error && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
        {success && <p role="status" className="text-sm font-medium text-emerald-700">Password updated</p>}
        <div className="border-t border-gray-100 pt-4"><button type="submit" disabled={!valid || loading} className="rounded-lg bg-emerald-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-50">{loading ? "Updating…" : "Update password"}</button></div>
      </form>
      <p className="mt-4 text-xs text-gray-500">Signing out of other devices isn&apos;t available yet. {/* TODO(sessions) */}</p>
    </section>
  );
}

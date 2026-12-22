import { useState } from "react";
import { useAuth } from "../../contexts/AuthContext";
import api from "../../axios/api";

export default function Profile() {
  const { user, setUser } = useAuth();
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState({ username: user?.username || "", email: user?.email || "" });
  const [password, setPassword] = useState({ current_password: "", new_password: "" });
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  if (!user) return <p className="p-8 text-gray-600">Loading profile…</p>;
  const username = user.username || "User";
  const initials = username.split(/[\s_-]+/).filter(Boolean).slice(0, 2).map((part) => part[0]).join("").toUpperCase();
  const update = async (event) => {
    event.preventDefault(); setBusy(true); setError(""); setMessage("");
    try { const response = await api.patch("/users/me", form); setUser(response.data.user); setForm({ username: response.data.user.username, email: response.data.user.email }); setEditing(false); setMessage("Profile updated successfully."); }
    catch (err) { setError(err.response?.data?.error || "Could not update your profile."); }
    finally { setBusy(false); }
  };
  const changePassword = async (event) => {
    event.preventDefault(); setBusy(true); setError(""); setMessage("");
    try { await api.patch("/users/me/password", password); setPassword({ current_password: "", new_password: "" }); setMessage("Password updated successfully."); }
    catch (err) { setError(err.response?.data?.error || "Could not update your password."); }
    finally { setBusy(false); }
  };
  const field = "mt-1 block w-full rounded-lg border border-gray-300 px-3 py-2.5 text-sm text-gray-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-100";
  return <div className="mx-auto max-w-3xl space-y-6 py-3">
    <div><h1 className="text-2xl font-bold text-gray-900">Profile</h1><p className="mt-1 text-sm text-gray-500">Manage your personal information and password.</p></div>
    {(message || error) && <p role="status" className={`rounded-lg px-4 py-3 text-sm ${error ? "bg-red-50 text-red-700" : "bg-emerald-50 text-emerald-800"}`}>{error || message}</p>}
    <section className="rounded-xl border border-gray-200 bg-white p-5 sm:p-6"><div className="flex items-center gap-4"><div aria-label={`${username} initials`} className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-lg font-bold text-emerald-800">{initials}</div><div className="min-w-0"><h2 className="truncate text-lg font-bold text-gray-900">{username}</h2><p className="truncate text-sm text-gray-500">{user.email}</p></div></div>
    <div className="mt-5 border-t border-gray-100 pt-4"><h3 className="font-semibold text-gray-900">Personal information</h3>{editing ? <form onSubmit={update} className="mt-4 space-y-4"><label className="block text-sm font-medium text-gray-700">Username<input className={field} required minLength="3" maxLength="20" pattern="[A-Za-z0-9_-]+" value={form.username} onChange={(e)=>setForm({...form,username:e.target.value})}/></label><label className="block text-sm font-medium text-gray-700">Email<input className={field} type="email" required value={form.email} onChange={(e)=>setForm({...form,email:e.target.value})}/></label><div className="flex gap-3"><button disabled={busy} className="rounded-lg bg-emerald-700 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-50">{busy?"Saving…":"Save changes"}</button><button type="button" onClick={()=>{setEditing(false);setForm({username:user.username,email:user.email});setError("");}} className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-semibold text-gray-700">Cancel</button></div></form> : <><dl className="mt-3 divide-y divide-gray-100 text-sm"><div className="flex justify-between gap-4 py-3"><dt className="text-gray-500">Email status</dt><dd className={user.verified?"font-medium text-emerald-700":"font-medium text-amber-700"}>{user.verified?"Verified":"Not verified"}</dd></div><div className="flex justify-between gap-4 py-3"><dt className="text-gray-500">Member since</dt><dd className="text-right text-gray-800">{user.created_at?new Date(user.created_at).toLocaleDateString():"—"}</dd></div></dl><button onClick={()=>{setEditing(true);setMessage("");}} className="mt-2 rounded-lg border border-gray-300 px-4 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-50">Edit profile</button></>}</div></section>
    <section className="rounded-xl border border-gray-200 bg-white p-5 sm:p-6"><h2 className="font-semibold text-gray-900">Change password</h2><form onSubmit={changePassword} className="mt-4 space-y-4"><label className="block text-sm font-medium text-gray-700">Current password<input className={field} type="password" autoComplete="current-password" required value={password.current_password} onChange={(e)=>setPassword({...password,current_password:e.target.value})}/></label><label className="block text-sm font-medium text-gray-700">New password<input className={field} type="password" autoComplete="new-password" minLength="6" maxLength="32" required value={password.new_password} onChange={(e)=>setPassword({...password,new_password:e.target.value})}/><span className="mt-1 block text-xs text-gray-500">Use 6–32 characters.</span></label><button disabled={busy} className="rounded-lg bg-emerald-700 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-50">Update password</button></form></section>
  </div>;
}

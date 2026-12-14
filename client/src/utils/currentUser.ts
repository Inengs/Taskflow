// Reads the user id from the JWT payload. UI hints only: the server enforces permissions.
export function getCurrentUserId(): number | null {
  try {
    const token = localStorage.getItem("token");
    if (!token) return null;
    const payload = token.split(".")[1];
    const json = atob(payload.replace(/-/g, "+").replace(/_/g, "/"));
    const id = JSON.parse(json).user_id;
    return typeof id === "number" ? id : null;
  } catch {
    return null;
  }
}
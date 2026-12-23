export function esc(value) {
  return String(value ?? "").replace(/[&<>"']/g, (char) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#039;",
  }[char]));
}

export function debounce(fn, delay = 180) {
  let timeoutId;
  return (...args) => {
    clearTimeout(timeoutId);
    timeoutId = setTimeout(() => fn(...args), delay);
  };
}

/**
 * Parse a date value into a local-time Date object.
 * Bare `YYYY-MM-DD` strings are treated as local calendar dates —
 * `new Date("2026-08-30")` would otherwise parse as UTC midnight and
 * roll back a day in negative timezones (e.g. EDT → Aug 29).
 */
export function parseDateLocal(value) {
  if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const [y, m, d] = value.split("-").map(Number);
    return new Date(y, m - 1, d);
  }
  return new Date(value);
}

/**
 * The handle to address the player by — their username when set.
 */
export function playerHandle(state) {
  const username =
    (state?.profile && state.profile.username) ||
    (state?.user && state.user.username) ||
    "";
  return username ? `@${username}` : "";
}

/**
 * A friendly display name for the current account:
 * username first, then full name, then email prefix.
 */
export function displayName(state, fallback = "Athlete") {
  const handle = playerHandle(state);
  if (handle) return handle;
  const u = state?.user || {};
  return u.name || u.email?.split("@")[0] || fallback;
}

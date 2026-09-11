/**
 * Client-side sync layer.
 *
 * Pushes the current app state to the OPTIMICSE sync server and
 * pulls a user's saved state back down, so an account's data follows
 * them across devices.
 *
 * Local storage remains the source of truth for offline/first render;
 * the server is the cross-device mirror. Modules import this lazily
 * (dynamic import) to avoid circular dependencies.
 */

import { apiBase } from "./config.js";

let lastPush = Date.now();

/**
 * Get the user's Auth0 access token (lazily imported to avoid
 * a circular import chain with auth0.js → state.js → sync.js).
 */
async function getToken() {
  const { getToken } = await import("./auth0.js");
  return await getToken();
}

/**
 * Build a snapshot of the current app state to send to the server.
 */
export async function buildSnapshot() {
  // Lazily import state to keep the module graph acyclic
  const { getState } = await import("./state.js");
  const s = getState();
  if (!s.user) return null;
  return {
    profile: s.profile ?? null,
    sessions: s.sessions ?? [],
    plans: s.plans ?? [],
    drills: s.drills ?? { saved: [], completed: [] },
    wellness: s.wellness ?? [],
    selectedSport: s.selectedSport ?? null,
    calendarMonth: s.calendarMonth ?? null,
    calendarYear: s.calendarYear ?? null,
    team: s.team ?? null,
    roster: s.roster ?? [],
    defaultVisibility: s.defaultVisibility ?? "private",
    sharedSessions: s.sharedSessions ?? [],
  };
}

/**
 * Fetch the authenticated user's saved state from the server.
 * @returns {Promise<object|null>} snapshot object, or null if none /
 *   not authenticated / server unreachable.
 */
export async function fetchRemoteState() {
  const token = await getToken();
  if (!token) return null;

  try {
    const res = await fetch(`${apiBase()}/api/state`, {
      method: "GET",
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) return null;
    const json = await res.json();
    return json && json.data ? json.data : null;
  } catch (err) {
    console.warn("Fetch remote state failed:", err);
    return null;
  }
}

/**
 * Push the current app state to the server (debounced so rapid
 * saves coalesce into one request).
 */
export async function pushCurrentState() {
  const snapshot = await buildSnapshot();
  if (!snapshot) return;

  const now = Date.now();
  if (now - lastPush < 800) {
    scheduleDebouncedFlush();
    return;
  }
  lastPush = now;
  flushToServer(snapshot);
}

let flushTimer = null;
function scheduleDebouncedFlush() {
  if (flushTimer) return;
  flushTimer = setTimeout(async () => {
    flushTimer = null;
    lastPush = Date.now();
    const snap = await buildSnapshot();
    if (snap) flushToServer(snap);
  }, 800);
}

async function flushToServer(snapshot, keepalive = false) {
  const token = await getToken();
  if (!token) return;

  try {
    await fetch(`${apiBase()}/api/state`, {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(snapshot),
      keepalive,
    });
  } catch (err) {
    // Non-fatal: localStorage still has the data locally
    console.warn("Push state failed:", err);
  }
}

// Flush any pending push before the page unloads
window.addEventListener("pagehide", () => {
  if (flushTimer) {
    clearTimeout(flushTimer);
    flushTimer = null;
  }
  buildSnapshot().then((snap) => {
    if (snap) flushToServer(snap, true);
  });
});
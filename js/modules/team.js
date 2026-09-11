/**
 * Team management module — join-code helpers, team CRUD, roster helpers.
 *
 * ── Join codes ──────────────────────────────────────────────────────
 *
 * 6-character alphanumeric codes, excluding ambiguous characters
 * (0/O/1/I/L). Generated server-side so codes are unique. The client
 * only validates format before submitting.
 *
 * ── Team entity ─────────────────────────────────────────────────────
 *
 * A team is owned by exactly one coach. Players join via join code.
 * The team object is stored per-user in localStorage and mirrored to
 * the server. Roster is always the full member list returned by the
 * server.
 */

const CODE_RE = /^[A-Z0-9]{6}$/;

export function validateJoinCode(code) {
  return CODE_RE.test(String(code || "").toUpperCase());
}

export function isOnTeam(state) {
  return Boolean(state.team && state.team.id);
}

export function teamDisplayName(team) {
  return team?.name || "Untitled Team";
}

function authHeaders(token) {
  return {
    "Content-Type": "application/json",
    Authorization: `Bearer ${token}`,
  };
}

async function getToken() {
  const { getToken } = await import("./auth0.js");
  return await getToken();
}

export async function createTeam(state, { name, sport, accentColor }) {
  const user = state.user;
  if (!user) throw new Error("Must be logged in");
  if (!name || typeof name !== "string") throw new Error("Team name is required");

  const token = await getToken();
  const resp = await fetch("/api/teams", {
    method: "POST",
    headers: authHeaders(token),
    body: JSON.stringify({ name, sport, accentColor }),
  });
  if (!resp.ok) {
    const err = await resp.json().catch(() => ({}));
    throw new Error(err.error || "Failed to create team");
  }
  const { team } = await resp.json();

  const roster = [
    {
      sub: user.sub,
      username: user.username || "",
      firstName: user.firstName || "",
      lastName: user.lastName || "",
      photo: user.photo || "",
      position: "Coach",
      joinedAt: team.createdAt,
    },
  ];

  const { setState } = await import("./state.js");
  setState({ team, roster, defaultVisibility: state.defaultVisibility || "private" });
  return team;
}

export async function regenerateJoinCode(state) {
  if (!isOnTeam(state)) throw new Error("No team to update");
  const token = await getToken();
  const resp = await fetch(`/api/teams/${encodeURIComponent(state.team.id)}/code`, {
    method: "PUT",
    headers: authHeaders(token),
  });
  if (!resp.ok) {
    const err = await resp.json().catch(() => ({}));
    throw new Error(err.error || "Failed to regenerate code");
  }
  const { joinCode } = await resp.json();
  const team = { ...state.team, joinCode, updatedAt: new Date().toISOString() };

  const { setState } = await import("./state.js");
  setState({ team });
  return joinCode;
}

export async function joinTeam(state, code) {
  const user = state.user;
  if (!user) throw new Error("Must be logged in");
  if (!validateJoinCode(code)) throw new Error("Invalid code format");

  const token = await getToken();
  const resp = await fetch("/api/teams/join", {
    method: "POST",
    headers: authHeaders(token),
    body: JSON.stringify({
      code: code.toUpperCase(),
      player: {
        username: user.username || "",
        firstName: user.firstName || "",
        lastName: user.lastName || "",
        photo: user.photo || "",
      },
    }),
  });
  if (!resp.ok) {
    const err = await resp.json().catch(() => ({}));
    throw new Error(err.error || "Failed to join team");
  }
  const { team } = await resp.json();

  const roster = [
    ...(state.roster || []),
    {
      sub: user.sub,
      username: user.username || "",
      firstName: user.firstName || "",
      lastName: user.lastName || "",
      photo: user.photo || "",
      position: "",
      joinedAt: new Date().toISOString(),
    },
  ];
  // De-duplicate in case state.roster already listed this user
  const dedup = roster.filter(
    (r, idx) => roster.findIndex((x) => x.sub === r.sub) === idx
  );

  const { setState } = await import("./state.js");
  setState({ team, roster: dedup, sharedSessions: [] });
  return team;
}

export async function leaveTeam(state) {
  if (!isOnTeam(state)) throw new Error("No team to leave");

  const token = await getToken();
  try {
    await fetch("/api/teams/leave", {
      method: "POST",
      headers: authHeaders(token),
      body: JSON.stringify({ teamId: state.team.id }),
    });
  } catch (e) {
    // Non-fatal: server roster cleanup can be retried next login
    console.warn("Leave team: server call failed", e);
  }

  const { setState } = await import("./state.js");
  setState({ team: null, roster: [], sharedSessions: [] });
}

export async function removePlayer(state, playerSub) {
  if (!isOnTeam(state)) throw new Error("No team");
  if (playerSub === state.user?.sub) throw new Error("Cannot remove yourself");

  const token = await getToken();
  const resp = await fetch(
    `/api/teams/${encodeURIComponent(state.team.id)}/players/${encodeURIComponent(playerSub)}`,
    { method: "DELETE", headers: authHeaders(token) }
  );
  if (!resp.ok) {
    const err = await resp.json().catch(() => ({}));
    throw new Error(err.error || "Failed to remove player");
  }
  const { roster } = await resp.json();

  const { setState } = await import("./state.js");
  setState({ roster, sharedSessions: [] });
}

/**
 * Fetch every roster member's `shared` sessions. Coaches only — the
 * server verifies team ownership. Returns [] when unavailable.
 */
export async function fetchSharedSessions(state) {
  if (!isOnTeam(state)) return [];
  const token = await getToken();
  if (!token) return [];
  try {
    const resp = await fetch(
      `/api/teams/${encodeURIComponent(state.team.id)}/sessions`,
      { headers: authHeaders(token) }
    );
    if (!resp.ok) return [];
    const { sessions } = await resp.json();
    return Array.isArray(sessions) ? sessions : [];
  } catch (e) {
    console.warn("fetchSharedSessions failed:", e);
    return [];
  }
}

export function avgRecentLoad(sessions, days = 7) {
  if (!Array.isArray(sessions) || sessions.length === 0) return 0;
  const cutoff = Date.now() - days * 86400000;
  const recent = sessions.filter((s) => {
    const ts = new Date(s.date).getTime();
    return ts >= cutoff && (s.load || 0) > 0;
  });
  if (recent.length === 0) return 0;
  return recent.reduce((sum, s) => sum + (s.load || 0), 0) / recent.length;
}

/**
 * Load trend for one player: average load over the last 7 days vs the
 * last 28, with the ratio used to colour the coach's tile.
 */
export function loadTrend(sessions) {
  const avg7 = avgRecentLoad(sessions, 7);
  const avg28 = avgRecentLoad(sessions, 28);
  const ratio = avg28 > 0 ? avg7 / avg28 : (avg7 > 0 ? 1 : 0);
  let band = "ok";
  if (avg28 > 0 && ratio > 1.3) band = "high";
  else if (avg28 > 0 && ratio < 0.5) band = "fresh";
  return { avg7, avg28, ratio, band };
}

export function playerSummaryText(playerSessions) {
  if (!Array.isArray(playerSessions) || playerSessions.length === 0) {
    return "No sessions yet";
  }
  const weekStart = Date.now() - 7 * 86400000;
  const thisWeek = playerSessions.filter(
    (s) => new Date(s.date).getTime() >= weekStart
  );
  return thisWeek.length === 1
    ? "1 session this week"
    : `${thisWeek.length} sessions this week`;
}
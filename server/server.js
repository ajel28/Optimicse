/**
 * OPTIMICSE sync server.
 *
 * Serves the SPA (static files) AND provides a per-user state API
 * so an account's data syncs across devices.
 *
 *   GET  /api/state  → returns the authenticated user's saved state
 *   PUT  /api/state  → stores the authenticated user's state
 *
 * Authentication: every /api request must include the user's Auth0
 * access token as `Authorization: Bearer <token>`. The token is
 * verified against the Auth0 tenant's public keys (JWKS). The user id
 * comes from the token's `sub` claim — no dashboard configuration
 * required, reuses the existing Auth0 login.
 *
 * Data is persisted to server/data.json (one record per user).
 */

import express from "express";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRemoteJWKSet, jwtVerify } from "jose";

// ── Config ──────────────────────────────────────────────────────────

const AUTH0_DOMAIN =
  process.env.AUTH0_DOMAIN ||
  "dev-q0ifv2kkqu2dra0z.us.auth0.com";

const PORT = process.env.PORT || 3000;

// Optional Postgres for durable storage (Render free/managed DB).
// Falls back to a JSON file when DATABASE_URL is not set.
const DATABASE_URL = process.env.DATABASE_URL || "";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const WEBROOT = path.resolve(__dirname, "..");
const DATA_FILE = path.join(__dirname, "data.json");

// ── Data store ──────────────────────────────────────────────────────
// Two backends:
//   1. Postgres (when DATABASE_URL is set) — durable across deploys
//   2. JSON file (default) — simple local fallback

const usePostgres = Boolean(DATABASE_URL);

// Join codes never use ambiguous characters (0/O/1/I/L).
const CODE_CHARS = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";

function generateJoinCode() {
  let out = "";
  for (let i = 0; i < 6; i++) {
    out += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
  }
  return out;
}

// ── Postgres backend ───────────────────────────────────────────────

let pg = null;

async function initPostgres() {
  const { default: pgModule } = await import("pg");
  pg = new pgModule.Pool({ connectionString: DATABASE_URL });
  await pg.query(`
    CREATE TABLE IF NOT EXISTS user_state (
      sub        TEXT PRIMARY KEY,
      data       JSONB NOT NULL,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );
  `);
  await pg.query(`
    CREATE TABLE IF NOT EXISTS teams (
      id         TEXT PRIMARY KEY,
      data       JSONB NOT NULL,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );
  `);
  console.log("Using Postgres storage.");
}

async function pgGet(sub) {
  const { rows } = await pg.query(
    "SELECT data FROM user_state WHERE sub = $1",
    [sub]
  );
  return rows.length ? rows[0].data : null;
}

async function pgPut(sub, record) {
  await pg.query(
    `INSERT INTO user_state (sub, data, updated_at)
     VALUES ($1, $2, now())
     ON CONFLICT (sub)
     DO UPDATE SET data = EXCLUDED.data, updated_at = now()`,
    [sub, JSON.stringify(record)]
  );
}

async function pgGetTeam(teamId) {
  const { rows } = await pg.query(
    "SELECT data FROM teams WHERE id = $1",
    [teamId]
  );
  return rows.length ? rows[0].data : null;
}

async function pgPutTeam(team) {
  await pg.query(
    `INSERT INTO teams (id, data, updated_at)
     VALUES ($1, $2, now())
     ON CONFLICT (id)
     DO UPDATE SET data = EXCLUDED.data, updated_at = now()`,
    [team.id, JSON.stringify(team)]
  );
}

async function pgRemoveTeamMember(teamId, sub) {
  const team = await pgGetTeam(teamId);
  if (!team) return null;
  team.roster = (team.roster || []).filter((r) => r.sub !== sub);
  await pgPutTeam(team);
  return team;
}

async function pgRegenerateTeamCode(team) {
  let code = generateJoinCode();
  let existing = await findTeamByCode(code);
  let tries = 0;
  while (existing && tries < 10) {
    code = generateJoinCode();
    existing = await findTeamByCode(code);
    tries++;
  }
  team.joinCode = code;
  team.updatedAt = new Date().toISOString();
  await pgPutTeam(team);
  return team;
}

// ── JSON file backend ───────────────────────────────────────────────

let store = {};
let storeDirty = false;

function loadStore() {
  try {
    if (fs.existsSync(DATA_FILE)) {
      store = JSON.parse(fs.readFileSync(DATA_FILE, "utf8"));
      store.teams = store.teams || {};
    }
  } catch (err) {
    console.error("Failed to load data file:", err);
    store = { teams: {} };
  }
}

let writeTimer = null;
function scheduleSave() {
  storeDirty = true;
  if (writeTimer) return;
  // Coalesce rapid writes, flush shortly after the last write
  writeTimer = setTimeout(() => writeTimer = null, 300);
  setTimeout(flushStore, 400);
}

function flushStore() {
  if (!storeDirty) return;
  storeDirty = false;
  try {
    fs.writeFileSync(DATA_FILE, JSON.stringify(store, null, 2), "utf8");
    console.log("Data persisted.");
  } catch (err) {
    console.error("Failed to persist data:", err);
  }
}

// ── Unified storage API ─────────────────────────────────────────────

async function getRecord(sub) {
  if (usePostgres) return await pgGet(sub);
  return store[sub] || null;
}

async function putRecord(sub, record) {
  if (usePostgres) {
    await pgPut(sub, record);
    return;
  }
  store[sub] = record;
  scheduleSave();
}

// ── Team storage API ────────────────────────────────────────────────

async function getTeam(teamId) {
  if (usePostgres) return await pgGetTeam(teamId);
  return store.teams[teamId] || null;
}

async function putTeam(team) {
  if (usePostgres) {
    await pgPutTeam(team);
    return;
  }
  store.teams = store.teams || {};
  store.teams[team.id] = team;
  scheduleSave();
}

async function findTeamByCode(code) {
  const lookup = String(code || "").toUpperCase();
  if (usePostgres) {
    const { rows } = await pg.query(
      `SELECT data FROM teams WHERE data->>'joinCode' = $1 LIMIT 1`,
      [lookup]
    );
    return rows.length ? rows[0].data : null;
  }
  for (const team of Object.values(store.teams || {})) {
    if (String(team.joinCode || "").toUpperCase() === lookup) return team;
  }
  return null;
}

async function removeTeamMember(teamId, sub) {
  if (usePostgres) return await pgRemoveTeamMember(teamId, sub);
  const team = store.teams[teamId];
  if (!team) return null;
  team.roster = (team.roster || []).filter((r) => r.sub !== sub);
  scheduleSave();
  return team;
}

async function regenerateTeamCode(team) {
  if (usePostgres) return await pgRegenerateTeamCode(team);
  team.joinCode = generateJoinCode();
  team.updatedAt = new Date().toISOString();
  scheduleSave();
  return team;
}

/**
 * Check whether a username is already in use by another account.
 * Usernames are stored in each user's state blob under
 * `profile.username`. Case-insensitive, trailing/leading whitespace
 * ignored.
 */
async function usernameTaken(name, exclude = "") {
  const needle = name.toLowerCase();
  const excluded = exclude.toLowerCase();
  const skipSelf = (u) =>
    typeof u === "string" && u.trim().toLowerCase() === excluded;
  if (usePostgres) {
    const { rows } = await pg.query(
      `SELECT 1 FROM user_state
       WHERE lower(btrim((data->'data'->'profile'->>'username')::text)) = $1
         AND lower(btrim((data->'data'->'profile'->>'username')::text)) <> $2
       LIMIT 1`,
      [needle, excluded]
    );
    return rows.length > 0;
  }
  return Object.values(store).some((record) => {
    const u = record?.data?.profile?.username;
    if (typeof u !== "string" || u.trim().toLowerCase() !== needle) return false;
    return !skipSelf(u);
  });
}

// Flush pending writes on shutdown
process.on("SIGINT", () => { flushStore(); process.exit(0); });
process.on("SIGTERM", () => { flushStore(); process.exit(0); });

// ── Auth0 token verification ────────────────────────────────────────

const JWKS = createRemoteJWKSet(
  new URL(`https://${AUTH0_DOMAIN}/.well-known/jwks.json`)
);

/**
 * Verify an Auth0 access token and return the user's `sub`.
 * Returns null if the token is missing or invalid.
 */
async function verifyToken(token) {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, JWKS, {
      issuer: `https://${AUTH0_DOMAIN}/`,
    });
    return payload.sub || null;
  } catch (err) {
    console.warn("Token verification failed:", err.message);
    return null;
  }
}

async function requireAuth(req, res, next) {
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : null;
  const sub = await verifyToken(token);
  if (!sub) {
    res.status(401).json({ error: "Unauthorized" });
    return;
  }
  req.userSub = sub;
  next();
}

// ── App ─────────────────────────────────────────────────────────────

const app = express();
// 15 MB limit — profile photos are stored as base64 data URLs
app.use(express.json({ limit: "15mb" }));

// Never expose server internals / dependencies
app.use(["/server", "/node_modules", "/.git"], (req, res) =>
  res.status(404).send("Not found")
);

// Health check (used by Render to consider the service up)
app.get("/api/health", (req, res) => {
  res.json({ ok: true, storage: usePostgres ? "postgres" : "file" });
});

// Username availability — public, no auth. Validates shape before
// touching the store so the endpoint can double as a format gate.
app.get("/api/username/:username", async (req, res) => {
  const name = String(req.params.username || "").trim();
  const exclude = String(req.query.exclude || "").trim().toLowerCase();
  if (!/^[a-z0-9._-]{3,20}$/i.test(name)) {
    res.json({ valid: false, available: false });
    return;
  }
  try {
    const taken = await usernameTaken(name, exclude);
    res.json({ valid: true, available: !taken });
  } catch (err) {
    console.error("GET /api/username failed:", err);
    res.status(500).json({ error: "Server error" });
  }
});

// ── State API ───────────────────────────────────────────────────────

app.get("/api/state", requireAuth, async (req, res) => {
  try {
    const record = await getRecord(req.userSub);
    if (!record) {
      res.status(404).json({ error: "No data yet" });
      return;
    }
    res.json(record);
  } catch (err) {
    console.error("GET /api/state failed:", err);
    res.status(500).json({ error: "Server error" });
  }
});

app.put("/api/state", requireAuth, async (req, res) => {
  const body = req.body || {};
  if (typeof body !== "object" || Array.isArray(body)) {
    res.status(400).json({ error: "Expected an object" });
    return;
  }

  const record = {
    updatedAt: new Date().toISOString(),
    data: {
      profile: body.profile ?? null,
      sessions: body.sessions ?? [],
      plans: body.plans ?? [],
      drills: body.drills ?? { saved: [], completed: [] },
      wellness: body.wellness ?? [],
      selectedSport: body.selectedSport ?? null,
      calendarMonth: body.calendarMonth ?? null,
      calendarYear: body.calendarYear ?? null,
      team: body.team ?? null,
      roster: body.roster ?? [],
      defaultVisibility: body.defaultVisibility ?? "private",
      sharedSessions: body.sharedSessions ?? [],
    },
  };

  try {
    await putRecord(req.userSub, record);
    res.json({ ok: true });
  } catch (err) {
    console.error("PUT /api/state failed:", err);
    res.status(500).json({ error: "Server error" });
  }
});

// ── Team API ────────────────────────────────────────────────────────

// Validate a join code without joining (used by the join form to
// confirm the code exists before submitting).
app.get("/api/teams/lookup", requireAuth, async (req, res) => {
  const code = String(req.query.code || "").trim().toUpperCase();
  if (!/^[A-Z0-9]{6}$/.test(code)) {
    res.status(400).json({ error: "Invalid code format" });
    return;
  }
  try {
    const team = await findTeamByCode(code);
    if (!team) {
      res.status(404).json({ error: "No team found for that code" });
      return;
    }
    const { joinCode, ...safe } = team;
    res.json({ team: { ...safe, hasCode: true } });
  } catch (err) {
    console.error("GET /api/teams/lookup failed:", err);
    res.status(500).json({ error: "Server error" });
  }
});

// Coach creates a team. Server owns join-code generation so codes are
// unique and collision-free.
app.post("/api/teams", requireAuth, async (req, res) => {
  const { name, sport, accentColor } = req.body || {};
  if (!name || typeof name !== "string" || !name.trim()) {
    res.status(400).json({ error: "Team name is required" });
    return;
  }

  const user = req.userSub;
  const now = new Date().toISOString();
  const team = {
    id: `team_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    name: name.trim(),
    sport: sport || "Soccer",
    accentColor: accentColor || "#3b82f6",
    joinCode: generateJoinCode(),
    coachSub: user,
    createdAt: now,
    updatedAt: now,
    roster: [],
  };

  try {
    await putTeam(team);
    res.json({ team });
  } catch (err) {
    console.error("POST /api/teams failed:", err);
    res.status(500).json({ error: "Server error" });
  }
});

// Get a team + roster (coach or roster member).
app.get("/api/teams/:id", requireAuth, async (req, res) => {
  const teamId = String(req.params.id || "");
  if (!teamId) {
    res.status(400).json({ error: "Team id is required" });
    return;
  }
  try {
    const team = await getTeam(teamId);
    if (!team) {
      res.status(404).json({ error: "Team not found" });
      return;
    }
    const isMember = team.coachSub === req.userSub ||
      (team.roster || []).some((r) => r.sub === req.userSub);
    if (!isMember) {
      res.status(403).json({ error: "Not a member of this team" });
      return;
    }
    res.json({ team });
  } catch (err) {
    console.error("GET /api/teams/:id failed:", err);
    res.status(500).json({ error: "Server error" });
  }
});

// Player joins a team by join code.
app.post("/api/teams/join", requireAuth, async (req, res) => {
  const { code, player } = req.body || {};
  const clean = String(code || "").trim().toUpperCase();
  if (!/^[A-Z0-9]{6}$/.test(clean)) {
    res.status(400).json({ error: "Invalid code format" });
    return;
  }
  try {
    const team = await findTeamByCode(clean);
    if (!team) {
      res.status(404).json({ error: "No team found for that code" });
      return;
    }
    const roster = team.roster || [];
    if (team.coachSub === req.userSub) {
      res.status(409).json({ error: "You are the coach of this team" });
      return;
    }
    if (roster.some((r) => r.sub === req.userSub)) {
      res.status(409).json({ error: "Already a member" });
      return;
    }
    roster.push({
      sub: req.userSub,
      username: player?.username || "",
      firstName: player?.firstName || "",
      lastName: player?.lastName || "",
      photo: player?.photo || "",
      position: player?.position || "",
      joinedAt: new Date().toISOString(),
    });
    team.roster = roster;
    team.updatedAt = new Date().toISOString();
    await putTeam(team);
    const { joinCode, ...safe } = team;
    res.json({ team: { ...safe, hasCode: true }, roster: team.roster });
  } catch (err) {
    console.error("POST /api/teams/join failed:", err);
    res.status(500).json({ error: "Server error" });
  }
});

// Player leaves a team.
app.post("/api/teams/leave", requireAuth, async (req, res) => {
  const { teamId } = req.body || {};
  if (!teamId) {
    res.status(400).json({ error: "Team id is required" });
    return;
  }
  try {
    const team = await removeTeamMember(teamId, req.userSub);
    if (!team) {
      res.status(404).json({ error: "Team not found" });
      return;
    }
    res.json({ ok: true });
  } catch (err) {
    console.error("POST /api/teams/leave failed:", err);
    res.status(500).json({ error: "Server error" });
  }
});

// Coach removes a player from the roster.
app.delete("/api/teams/:teamId/players/:playerSub", requireAuth, async (req, res) => {
  const { teamId, playerSub } = req.params;
  try {
    const team = await getTeam(teamId);
    if (!team) {
      res.status(404).json({ error: "Team not found" });
      return;
    }
    if (team.coachSub !== req.userSub) {
      res.status(403).json({ error: "Only the coach can remove players" });
      return;
    }
    const updated = await removeTeamMember(teamId, playerSub);
    res.json({ ok: true, roster: updated.roster });
  } catch (err) {
    console.error("DELETE /api/teams/:id/players/:sub failed:", err);
    res.status(500).json({ error: "Server error" });
  }
});

// Coach regenerates the join code.
app.put("/api/teams/:teamId/code", requireAuth, async (req, res) => {
  const { teamId } = req.params;
  try {
    const team = await getTeam(teamId);
    if (!team) {
      res.status(404).json({ error: "Team not found" });
      return;
    }
    if (team.coachSub !== req.userSub) {
      res.status(403).json({ error: "Only the coach can regenerate the code" });
      return;
    }
    const updated = await regenerateTeamCode(team);
    res.json({ ok: true, joinCode: updated.joinCode });
  } catch (err) {
    console.error("PUT /api/teams/:id/code failed:", err);
    res.status(500).json({ error: "Server error" });
  }
});

// Coach fetches every roster member's `shared` sessions.
app.get("/api/teams/:teamId/sessions", requireAuth, async (req, res) => {
  const { teamId } = req.params;
  try {
    const team = await getTeam(teamId);
    if (!team) {
      res.status(404).json({ error: "Team not found" });
      return;
    }
    if (team.coachSub !== req.userSub) {
      res.status(403).json({ error: "Only the coach can view team sessions" });
      return;
    }
    const sessions = [];
    for (const member of team.roster || []) {
      const record = await getRecord(member.sub);
      const shared = record?.data?.sessions || [];
      shared
        .filter((s) => s.visibility === "shared")
        .forEach((s) => sessions.push({ ...s, playerSub: member.sub }));
    }
    res.json({ sessions });
  } catch (err) {
    console.error("GET /api/teams/:id/sessions failed:", err);
    res.status(500).json({ error: "Server error" });
  }
});

// ── Static SPA ──────────────────────────────────────────────────────

app.use(express.static(WEBROOT, { extensions: ["html"] }));

// SPA fallback for any non-file route
app.get("*", (req, res, next) => {
  if (req.path.startsWith("/api/")) return next();
  res.sendFile(path.join(WEBROOT, "index.html"));
});

// ── Start ───────────────────────────────────────────────────────────

async function start() {
  if (usePostgres) {
    try {
      await initPostgres();
    } catch (err) {
      console.error("Postgres init failed:", err);
      process.exit(1);
    }
  } else {
    loadStore();
  }

  app.listen(PORT, () => {
    console.log(`OPTIMICSE running at http://localhost:${PORT}`);
  });
}

start();
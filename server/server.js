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

// ── JSON file backend ───────────────────────────────────────────────

let store = {};
let storeDirty = false;

function loadStore() {
  try {
    if (fs.existsSync(DATA_FILE)) {
      store = JSON.parse(fs.readFileSync(DATA_FILE, "utf8"));
    }
  } catch (err) {
    console.error("Failed to load data file:", err);
    store = {};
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
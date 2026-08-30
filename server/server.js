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

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const WEBROOT = path.resolve(__dirname, "..");
const DATA_FILE = path.join(__dirname, "data.json");

// ── Data store (simple JSON file, one record per user) ─────────────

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
app.use(express.json({ limit: "8mb" }));

// Never expose the data file (it's under server/)
app.use("/server", (req, res) => res.status(404).send("Not found"));

// ── State API ───────────────────────────────────────────────────────

app.get("/api/state", requireAuth, (req, res) => {
  const record = store[req.userSub];
  if (!record) {
    res.status(404).json({ error: "No data yet" });
    return;
  }
  res.json(record);
});

app.put("/api/state", requireAuth, (req, res) => {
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
      selectedSport: body.selectedSport ?? null,
      calendarMonth: body.calendarMonth ?? null,
      calendarYear: body.calendarYear ?? null,
    },
  };

  store[req.userSub] = record;
  scheduleSave();
  res.json({ ok: true });
});

// ── Static SPA ──────────────────────────────────────────────────────

app.use(express.static(WEBROOT, { extensions: ["html"] }));

// SPA fallback for any non-file route
app.get("*", (req, res, next) => {
  if (req.path.startsWith("/api/")) return next();
  res.sendFile(path.join(WEBROOT, "index.html"));
});

// ── Start ───────────────────────────────────────────────────────────

loadStore();
app.listen(PORT, () => {
  console.log(`OPTIMICSE running at http://localhost:${PORT}`);
});
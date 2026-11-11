# Phase 4 — authoritative teams and plans

Extended Express rather than adding another web service. Existing JSON/JSONB account records remain readable. Account roles are stored outside client-editable state, selected once at enrollment, with signed Auth0 role claims and existing team ownership recognized for migration. Ownership is checked again for every team operation. A role alone grants no access to another team's athletes.

Changed: `server/server.js`, new `server/app.js`, `server/storage.js`, `server/schemas.js`; `.env.example`, `.gitignore`, `render.yaml`, package scripts/engine and lock metadata; `tests/server.test.js`, `tests/storage.test.js`. Frontend changes are documented separately in phase-4.md.

API: `/api/account` GET/POST, `/api/teams/current` GET, existing team operations, coach-only `/api/teams/:id/plan` GET/PUT, player-only `/api/plans` GET, authenticated `/api/events` streaming invalidations. Block plans retain their original shape with `startDate` and optional per-session `playerSub`. Players receive only team-wide or their own assignments. Session sharing is bound server-side to the intended team so a later team change does not disclose old sessions.

State accepts validated session metrics, recomputes load, ignores forged membership/cache fields, preserves nutrition/preferences, and supports ETag/If-Match optimistic concurrency. Photos accept only bounded raster data URLs. Team lookup reveals only identity/name/sport, not roster or coach details. JSON writes use private permissions and atomic replacement; corrupt files fail closed instead of resetting accounts. PostgreSQL retains the existing tables and adds a unique join-code index.

## Run and verify

1. Node 22.9+; `npm ci`; copy `.env.example` to `.env` and set deployment values.
2. Auth0 must have a Custom API with identifier matching `AUTH0_AUDIENCE` (default `https://optimicse.com/api`). Configure allowed callback/logout/web origins for localhost and deployment. Domain/client ID are public; no secret belongs in the browser. Audience/signature/issuer/expiry are checked on the server. See [Auth0 token validation](https://auth0.com/docs/secure/tokens/access-tokens/validate-access-tokens).
3. `npm start`; `npm test`; `npm run check`.
4. With a coach and two player accounts, create/join a team, log private/shared sessions, scope a plan to one player, and check the other player receives only team-wide assignments. Remove membership and verify access ends.

19 tests currently pass, covering authorization, wrong roles, private-session isolation, forged membership, scoped plans, removal, team-change sharing, ETag conflicts, rate limits, SSE payload privacy, static private-file denial, durable legacy round trips, corrupt-file preservation, escaping, local dates and load bounds. Tests inject identities into an app factory and use disposable in-memory/temporary stores; production has no test-login route.

## Limits

Auth0 tenant configuration and deployed PostgreSQL are external prerequisites and have not been changed or verified. Existing API tokens without the configured audience must be renewed after the Custom API is configured. Production static hosting now uses an explicit allowlist; server/data/model/configuration files cannot be served.

Run one application process for JSON storage and in-process rate limits/SSE. PostgreSQL enables durable storage, but multi-replica deployment additionally requires shared rate-limit/pubsub/locking infrastructure; it is not claimed here. Back up an existing database before deployment. If legacy duplicate join codes prevent the unique index, resolve those duplicates before restart rather than dropping data.

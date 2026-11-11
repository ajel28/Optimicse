# Phase 7 — Opto dashboard, widget and controls

## What changed

Opto is now a dedicated `#/opto` destination for players and coaches, plus a soft floating launcher. On phones the launcher sits above the bottom tabs/safe area and opens a bottom sheet; desktop uses a rounded corner panel. Its small abstract mark and unread context dot use the shared tokens. Idle movement, chart transitions and page motion respect reduced-motion preferences. Navigation includes Opto with at most five phone tabs; Training history/Insights remains available through the account menu and Opto dashboard.

The player view shows server-provided structured observations sorted by priority, categorical confidence and model version, a visible Rules-based/approved-model source label, expandable own-data explanations, rounded saved-training trends, accessible weekly-value tables and suggested actions. The large ring compares actual rounded logged minutes with the user's own weekly target; it explicitly is not a readiness or clinical risk score. Disabled, insufficient history, suspicious entry, uncertain, permission, offline/error and loading states all have concrete UI.

The coach view displays only the server's own-team opted-in shared players, grouped by load-review priority, plus coarse counts. It has no arbitrary team/person selector and never requests another person's private data. Shared-only incompleteness and guidance-not-medical-advice are visible.

Accepted duration suggestions prefill an empty tracker duration only. They never save a session, and an existing input is retained rather than overwritten. Other actions open the tracker or Settings. A runtime-only sessionDraft bridges navigation; it is not added to saved session history.

Settings explains the data used and includes a persistent Opto toggle. Switching it off immediately hides the local widget; after account sync the backend also excludes that player's shared data from coach Opto summaries. A pending/error sync banner remains authoritative if the server could not yet save the preference.

The browser sends only selected sport and its IANA timezone. It never sends rows, feature vectors, models, target athlete IDs or training content. Results are kept in memory only, keyed by account/role/sport/timezone. Requests share in-flight work, reuse a 60-second result, and enforce at least a minute between new requests per user even across sport changes. Session/sync events mark context stale and the unread dot; they do not navigate or replace focused insight content. Explicit refresh/open reuses cached results inside the minute. API-side limits remain authoritative across devices/tabs.

Removed the superseded browser nextSession.js prediction/reference UI and getTrainingInsight engine. The legacy Insights destination keeps actual charts, records and wellness and links to Opto for intelligence. The remaining ai.js API is simple development-library focus matching, not a learned prediction; suggestDrillsSync/suggestDrills call sites remain intact.

## Files

- New js/modules/optoClient.js, js/modules/renderers/opto.js, css/opto.css.
- Updated js/modules/router.js, renderers/settings.js, renderers/insights.js, events.js, live.js, ai.js; css/variables.css, styles.css.
- Deleted js/modules/nextSession.js after updating its sole call site.
- Auth/offline resilience: js/modules/auth0.js now dynamically imports the pinned local SDK at assets/vendor/auth0-spa-js.js. sw.js auth exclusions are narrowed to actual auth routes so public auth modules/vendor code can be cached.
- scripts/build-www.mjs callback guidance updated; js/precache.js and generated www rebuilt with the new public files.
- Root owns the official SDK/license bundling, package dependency/audit updates, build-public/build-vendor scripts and new PWA tests. No server, tests or package files were edited by this frontend phase.

## Verify

1. Restart `npm start`, run `npm run check`, `npm test`, and `npm run build:www`.
2. Sign in with disposable player data, open Opto. Below six sessions/28 calendar days, verify remaining sessions/days and the absence of a fabricated prediction. With adequate history, verify Rules-based/low-confidence label until a model is approved.
3. Expand “Why am I seeing this?”, read the rounded weekly table and check that the minute ring describes a personal target, not readiness/risk. Check entry and low-confidence fixtures show abstention copy.
4. Open the floating widget, close with Escape and verify focus returns to the launcher. At 360px it must clear the tab bar. Disable motion and confirm idle animation stops.
5. Open/refresh dashboard and widget repeatedly: a fresh result is reused for a minute. Changing sport inside the request floor gets a calm wait state rather than hammering the endpoint. Inspect network: only sport/time_zone go to own endpoints, and the team endpoint takes only timezone.
6. Accept a duration suggestion. Tracker should contain that duration but no saved session. If an open tracker duration already has a value, applying a different suggestion must preserve it and explain why.
7. Turn Opto off in Settings. The widget disappears immediately and subsequent own view is disabled. Wait for “All changes synced”; the coach's next authorized summary excludes that player. Re-enable and reload to check account persistence.
8. As coach, verify only opted-in players with sessions shared with the current team appear. Private-only players, other teams and opted-out players must be absent. A coach without a team gets a calm permission/setup error from the service.
9. Check loading, disconnected, expired-auth/permission and rate-limited responses. Inputs/route/focus stay intact; retry is explicit.

## Auth callback configuration change

The OAuth `redirect_uri` and logout return now use the origin root with a trailing slash (`http://localhost:3000/`, deployed HTTPS origin + `/`). The SPA applies `#/auth`/`#/profile` after handling the callback query parameters. Replace old `/#/auth` entries in the Auth0 application's allowed callbacks with the root callback, and allow the same root logout URL and origin. Native callback roots must likewise be allowed; actual native provider flows still need platform validation.

This follows [Auth0's official SPA SDK examples](https://auth0.com/docs/libraries/auth0-single-page-app-sdk), which use a root callback and then handleRedirectCallback. The exact allowed callback must match the configured URL; [Auth0's callback mismatch guidance](https://support.auth0.com/center/s/article/Callback-URL-Mismatch-Error-Is-Not-in-the-List-of-Allowed-Callback-URLs) documents the requirement. Real tenant configuration was not changed or claimed verified.

## Validation and limits

All 28 tests pass, including Opto auth/role/input/rate/abstention/team privacy, synthetic private training/approval/loading, offline-worker privacy, JWT validation and CSS token invariants. All syntax/local-entry checks pass (63 checked JS files after deleting the old reference module). Component CSS has zero raw palette/pixel values outside tokens apart from documented media queries, and no undefined CSS variables. Current native web bundle/public hash is rebuilt after these files; root's final build records the final hash.

No owner dataset was supplied: the real product remains explicitly rules-based. There is no claimed clinical injury prediction, calibrated confidence or training accuracy. Prediction APIs can still be probed; authentication, own-record-only inputs, coarse results and server limits reduce extraction cost, not eliminate it. Browser responsive, interaction and final screenshot QA is performed by root against isolated fixtures. Actual Auth0 signup/provider settings and native compilation remain external prerequisites.

## Final review fixes

Dark strong borders were raised to `#8b7b99` in the token file for visible control boundaries against the overlay surface. Input/select/textarea, macro, meal and team-code controls use the strong border token. The mobile tracker form explicitly uses a vertical flex flow, with min-width protection; tablet uses a two-column grid. This fixes the 360px overflow identified by root browser QA. Opto action handlers use the result actually rendered on screen, so a refresh deferred to preserve focused content cannot apply an unseen newer suggestion.

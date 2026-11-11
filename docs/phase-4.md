# Phase 4 — teams, coach planning and live sharing

## What changed

Team operations now use the shared API client and authoritative membership. Signup role is enrolled once on the server; browser role metadata is only a request. Auth0 uses the configured API audience. Team lookup exposes only minimal identity, roster removal requires confirmation, code/ID are copyable, and failed leave requests no longer clear local membership.

The coach planner uses dated four-week blocks, a stable Monday start, whole-team or individual audiences, quick-add/intensity/removal, drag/drop plus keyboard move menus, previous-week copying scoped to the selected audience, weekly session/intensity summaries, queued server saves and retry feedback. Planned sessions remain visually distinct from completed/shared work. Only players with shared sessions get live-data tiles; the full team roster remains on Team. Tiles are compact squares and open a proper focus-managed drawer.

Player assignments are held in runtime-only `teamPlans` and appear as planned pills in the tracker. They are never written back as a player's own plans. Team membership and shared-session data come from the server rather than editable browser snapshots.

Live updates use an authenticated fetch SSE stream carrying only invalidation types. They refetch authorized data; a 15-second visible-page poll is a fallback for buffering/disconnected proxies. Live refresh avoids active drafts and planner editing controls and does not navigate/focus the page.

State mirror writes are serialized, use the GET ETag with If-Match, and wait until account enrollment. Version conflicts pause syncing and preserve device edits. A persistent review dialog explicitly describes merging sessions/check-ins/drill lists and choosing this device's other values. Both versions are backed up locally before merging. Network errors and username conflicts retain inputs and offer retry.

## Files

Frontend: js/modules/team.js, live.js, sync.js, syncFeedback.js, api.js, auth0.js, state.js, events.js, router.js; js/modules/renderers/team.js, planner.js, coachCalendar.js, tracker.js; css/coach.css, css/variables.css, styles.css, index.html, js/main.js.

Root backend/security contributions: server/server.js, server/app.js, server/storage.js, server/schemas.js and tests/server.test.js/tests/storage.test.js.

## Run and verify

1. Restart `npm start`; run `npm run check` and `npm test`. The latter needs localhost binding outside the sandbox. At this phase, all 19 tests pass; syntax and local asset checks pass.
2. Configure an Auth0 custom API matching `AUTH0_AUDIENCE` (default `https://optimicse.com/api`) and allow the app callback/logout/origin URLs. The API identifier must actually exist in the user's tenant. No test auth bypass was added to production.
3. Use a coach and two disposable player accounts. Create a team, copy its code/ID, join players, and verify the full member list refreshes.
4. Log one private and one shared session. Only shared sessions appear to the owning coach; another coach cannot access them. Only players with shared sessions have tiles. Open/close a tile drawer using keyboard/Escape.
5. In Planner, set a Monday start date, add whole-team sessions, then choose one player and add a different session. Use intensity menus, move menus or drag/drop. Copy a prior week and confirm it affects only the selected audience. Reload to verify persistence.
6. Each player should see whole-team plus their own assigned sessions on the corresponding tracker dates. No other player's assignment appears. Removing/leaving immediately revokes access server-side and subsequent refresh removes assigned plans.
7. In a second browser/device, save sessions or plans. SSE normally updates promptly; fallback updates within 15 seconds. Focus must remain where the user is working. Pending planner drafts are not replaced by live data.
8. Simulate competing device saves. The newer server record is retained; the device shows a conflict banner. Review counts/merge semantics, then explicitly merge or close the dialog without losing pending work. Offline retry preserves inputs.

## Validation and limits

Server tests verify authentication, wrong role, immutable role, schema rejection without history loss, safe lookup, private/shared isolation, membership forgery rejection, intended-player plans, ETag conflicts, removal revocation, no sharing transfer on team changes, rate limiting, private-path denial and SSE payload privacy. Browser multi-account verification is performed by root using isolated disposable fixtures, never a production bypass.

The team plan schema represents planned days and intensity, not prescribed minutes; weekly summaries therefore report actual planned day counts/intensity mix. No fabricated volume or physiological forecast is displayed. SSE can be buffered by hosting proxies; 15-second polling is retained as a documented fallback. Server process restarts reconnect streams.

Role and data authorization belong to the backend. A browser fixture used by QA must explicitly enable sync after its injected test account enrollment; ordinary production flow does that only after authenticated server enrollment. Public Auth0 configuration is not a secret. Tenant configuration and real provider login still require user-side verification.

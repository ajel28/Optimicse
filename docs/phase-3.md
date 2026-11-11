# Phase 3 — player training, development and profile

## What changed

- Compact tracker: sport chips, weekly load/session/streak/trend summaries with tabular numbers and sparklines, paired core fields, collapsible advanced metrics, native-radio sharing choice with clear consequence, and a live weekly time target/progress strip. Existing metrics, wellness, history, CSV and load score remain available.
- Calendar fixes: a new session refreshes week cells using week markup, rather than replacing them with month markup. Calendar view/anchor persist. Sport switching now renders the selected sport. Day cells open keyboard-accessible session detail dialogs. Local save updates calendar, history, summary and weekly progress without navigation or focus theft.
- Development: focused media cards with thumbnails and play-on-demand videos, useful no-focus/no-match states, add-your-own focus chips, keyboard activity tabs, preserved drill completion, and nutrition. Fixed numeric macro progress values and the non-soccer focus taxonomy crash.
- Profile: readable groups; feet/inches default; optional centimeter view; draft-preserving height conversion and actual weight conversion; keyboard-operable photo upload; on-device crop/zoom/position preview; staged photo changes; a sticky dirty-save bar; live team-code lookup; shared confirmation dialog for leaving.
- Persistence: meals, devMode, calendarView, calendarAnchor, settings and weekly target are included in local/remote snapshots. Existing state keys and shapes stay compatible; these are additive fields.
- Shared refinements: fixed clipped square logo/added wordmark, reserved button icon slots (including loading), and removed duplicate progressbar semantics.

## Files

- css/player.css, css/ui.css, css/variables.css, styles.css, index.html
- js/modules/renderers/tracker.js, development.js, profile.js
- js/modules/events.js, state.js, sync.js, validation.js, ai.js, ui.js
- js/modules/photoCrop.js (new)
- Root contributions: server/server.js snapshot fields, scripts/check.mjs, tests/utils.test.js and package.json check/test scripts.

## Run and verify

1. Run `npm start`, `npm run check`, and `npm test`.
2. Open #/tracker. Switch sports, toggle month/week, and reload: view and sport should persist for a signed-in account. Enter a date, distance and duration; save. The relevant cell, history, summary and goal progress update immediately. Week layout must remain a week row after saving.
3. Pick “Just my tracker” or “My tracker + coach” on an account with a team; the session message confirms the visibility. An account without a team can save privately only. Coaches receive a link to their team workspace.
4. Tab to a calendar day and press Enter/Space for details. Use arrow keys for Calendar/History tabs and sleep ratings. CSV notes containing commas/quotes are escaped, and formula-like text is neutralized.
5. Open #/development. Pick a focus, add a custom focus, change activities, complete a drill and refresh. Existing video sources are not verified: previews explicitly disclose unconfirmed match/length, open on demand, and provide the original video link. No duration is fabricated.
6. Nutrition still stores meal slots/items and targets; macro progress uses numbers rather than strings with units. Check saved meals after reload and on remote sync once signed in.
7. In #/profile, edit a field: Save changes appears. Switch feet/inches ↔ cm and kg ↔ lb: the physical values convert while staying unsaved. Pick a photo, zoom/reposition the circular crop, confirm: preview changes; Save changes persists it. Cancel crop leaves the previous photo untouched. Remove photo is staged until save.
8. Team code formatting validates as typed; six-character codes are looked up through the authenticated API and errors are announced. Join/leave use the existing team operations; server response hardening belongs to Phase 4.

## Validation and limits

`npm run check` passes (39 first-party JS files plus local entry assets at this phase); `npm test` passes all three current regression tests (HTML escaping, local dates and load bounds). Root browser QA verifies authenticated flows with disposable fixtures; this phase does not claim a real Auth0 signup or a production team mutation was performed.

The app's existing YouTube links were marked as placeholders in source and reused across unrelated drills. Their original URLs are preserved rather than silently substituted. Video length and match cannot be honestly asserted; the UI labels that limitation and handles unavailable players. A curated video list with verified metadata is needed to remove these notices.

The weekly minutes target is a user's planning preference, not a training prescription. It adds `trainingGoalMinutes` (default 180) to snapshots; the server must preserve it. The athlete's existing custom load formula is preserved, not presented as medically validated. No new training data is created.

Image cropping executes in the browser and persists only a 512-square WebP result. Other profile edits and photo changes remain pending until save. Browser layout/screen-reader testing is separate from syntax/test success.

# Web cleanup and verification log

| Files | Finding | Change or disposition |
|---|---|---|
| js/modules/height.js, renderers/profile.js, events.js | Rounding the displayed imperial height could overwrite precise cm. Excess inches silently rolled into feet. Blank could become zero. | Extracted conversion and validation. Preserve the original cm when its displayed equivalent is unchanged. Keep an invalid draft visible for correction. Accept zero inches with valid feet. |
| tests/height.test.js | Conversion and invalid drafts lacked regression coverage | Added tests. Full suite passed 43/43. |
| js/modules/events.js, renderers/team.js, profile.js, tracker.js, settings.js, styleguide.js | Inconsistent code and sharing terminology obscured the actual audience | Use Join code, Just me and Me + coach. Stored visibility values and permissions are unchanged. |
| js/precache.js | Offline shell needed the new module | Regenerated with npm run build:shell. |

## Checks performed

- In the QA browser, switching 172.3 cm to imperial and back preserved 172.3. Entering 14 inches displayed an error and preserved the entry.
- Checked Tracker, Planner, Team, Profile, Development, Insights, Opto and Settings with player, coach and empty-history player fixtures. No NaN or undefined text appeared in the sampled main views. No warning or error appeared in the sampled browser log. The profile identity changed on each fixture switch.
- Players encountered a role guard at coach Planner. Coaches encountered a team link instead of the player session form at Tracker. Coach navigation directly to Development displayed a player workspace heading. Clarify intended coach resource access before restricting it.
- Of 15 player fixture sessions, five were private. The coach response returned exactly the ten expected shared IDs. The empty-history player had zero. Browser fixtures do not establish isolation during a real Auth0 logout, slow redirect or offline replay.
- The current web server returned HTTP 200 at localhost:3000. To repeat the regression suite, run `cd ~/OptimiCSe && npm test`. Expect all 43 tests to pass. To repeat the browser check without touching real profiles, run `node tests/preview.mjs` from the repo and open `http://localhost:4173/?qaRole=player`, then open Profile.

## Open audit items

| Area / files | Remaining evidence or decision |
|---|---|
| Auth, load.js, sync.js, role renderers | Test real sign-out, login and in-flight network responses on slow connections, including entirely new accounts. Check for a wrong-role flash and stale private tiles, calendar items or insights. |
| events.js, server/schemas.js, form renderers | Height is covered in the web form. Systematically exercise double taps, direct API validation, impossible metrics, edits during pending writes and offline failures across remaining forms. |
| Shell and renderers | Route smoke checks cover the principal workspaces. Individual links, external resources, every button, and deep-link cold starts still need an action-by-action pass. |
| CSS and renderers | Literal px/rem/ms scan outside variables.css found breakpoint values. Other units, computed styles, component states, touch targets, measured contrast, non-color cues and reduced-motion behavior still need visual/accessibility checks. |
| Renderers, styles, service worker | Empty session views were exercised. Remaining loading, offline, disabled, empty-team and error states require dedicated fixtures. Shared components, possible unused selectors and repeated markup require coverage before removal. |
| Copy, logs and fixtures | Team and audience copy normalized. A full terminology/error-copy pass and a production-only debug/sample-content audit remain. Keep intentional QA fixtures and style guide samples separate. |
| Settings, server storage and Auth0 | Confirm policy URL, deletion scope and retention for minors' team, photo and wellness data. Review store requirements before release. [Apple account deletion](https://developer.apple.com/support/offering-account-deletion-in-your-app/) · [Google Play account deletion](https://support.google.com/googleplay/android-developer/answer/13327111) |

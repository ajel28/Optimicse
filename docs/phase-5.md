# Phase 5 — responsive, accessible and native-ready foundations

## What changed

The old screen-style cascade was replaced by one semantic component foundation plus the new shell/player/coach/insights/about styles. Temporary legacy-color and raw-size migration tokens are removed. There are no raw CSS hex/RGB/pixel values outside variables.css, except media-query width boundaries. All component shadows use elevation/focus tokens. Caption text uses the 12px token minimum and controls use 44px minimum targets; numeric chart geometry remains separate from UI dimensions.

About is redesigned with an editorial introduction, practical principles, the existing four-person team and a clear action. Insights now shows actual logged weeks, accessible chart-value tables, real personal records and actual self-reported wellness. It does not invent readiness or give no-data prescriptions. Existing experimental reference targets appear only after five sessions and are explicitly labeled rules-based, not a trained prediction; Opto replaces the intelligence experience in Phase 7. Unverified prep video embeds were removed.

The mismatched legacy video list has been replaced by a small primary-publisher library: FIFA's technical passing circuit, Jr. NBA shooting fundamentals and NHS strength/flex demonstrations. Existing completion IDs remain in saved history; current-library counters count current IDs only. FIFA's 2–4 minutes is labeled practice duration per drill, not video runtime. No video runtime is invented. FIFA/NHS open their original publisher pages; Jr. NBA can play in a modal with an original-source fallback.

The square logo is now fitted to the header and optimized: PNG reduced from approximately 844KB to 46KB, with a 17KB WebP header variant. Hero imagery remains responsive local WebP/JPEG with declared dimensions. Font loading requests Nunito 400/600 with display=swap and fallbacks.

PWA basics now include a manifest, 192/512 icons, viewport safe areas, explicit public-only offline assets, and a service worker. The offline cache version is a deterministic hash of public source/asset contents; generated precache.js is excluded from that hash. API, authenticated, cross-origin, query-bearing and auth-path requests are never cached. The static shell remains usable offline without depending on an external Auth0 module import; sign-in and private API operations need a connection. Service-worker registration is disabled on the QA preview port 4173 and in Capacitor.

Deleted unused legacy account.js/account.css/script.js, which included obsolete local-password flows. Deleted the superseded auth/development/home/planner/profile/team/tracker CSS files. No account data was deleted.

## Files

- css/components.css, variables.css, shell.css, ui.css, player.css, coach.css, insights.css; new css/about.css; styles.css.
- js/modules/renderers/about.js, insights.js, development.js, tracker.js, planner.js, coachCalendar.js, team.js; js/modules/events.js, usernames.js, state.js, ai.js, auth0.js, native.js, live.js.
- index.html, login.html, js/main.js.
- New manifest.webmanifest, sw.js, scripts/build-shell.mjs, js/precache.js; scripts/build-www.mjs updated.
- assets/optimicse-logo.png, new assets/optimicse-logo.webp and assets/icon-512.png.
- Generated www rebuilt from current source; it remains ignored by Git.
- Deleted account.js/account.css/script.js and the seven obsolete screen CSS files listed above.

## Correctness fixes from browser QA

- Session form reset preserves the selected visibility in checked/defaultChecked radios and its consequence text; state and the next save agree.
- Username hints short-circuit the account's known current username; server-side uniqueness remains authoritative.
- Live roster/team data stays fresh while DOM replacement is deferred if a tile/control is focused or a modal is open. Dialog openers stay connected for focus restoration. Coach calendar refresh preserves matching focused controls.
- No emoji UI remains; one line-icon set is used throughout. Reduced-motion rules disable animations and smooth scrolling.

## Run and verify

1. `npm run check`: all first-party syntax/local entry assets pass (51 files at this phase).
2. `npm test`: all 20 tests pass, including real JWT signature/issuer/audience/expiry checks and team/privacy/versioning tests. Localhost tests require permission to bind outside the sandbox.
3. `npm run build:www`: current source, manifest, service worker, icons and content-versioned offline list are copied; the native API base is injected into the generated entry point.
4. Open Home/Auth/Tracker/Development/Profile/Team/Planner/Insights/About/Settings/Styleguide at 360, 768 and 1440px. Root final QA performs this browser matrix. This phase's source checks do not claim that every screen-reader/browser combination was tested.
5. Use keyboard-only navigation for account tabs, segmented choices, tracker tabs/day details, planner moves, profile upload/crop and dialogs. Check that Escape restores focus. Keep a roster tile focused while another account saves: focus must stay put.
6. Test both themes and reduced motion. Check caption/control computed styles against token minimums and contrast against the semantic palette.
7. On a normal web origin (not port 4173), load once online, then go offline and reload. The shell should render using local cached static assets. API/sign-in should fail calmly and not be cached. Rebuild public assets and verify the emitted cache version changes. No personal response belongs in Cache Storage.

## Sources and limitations

FIFA content verified from [FIFA Training Centre](https://www.fifatrainingcentre.com/en/practice/technical-activation/technical-activation-circuit-1.php); NHS content verified from [NHS Strength and Flex demonstrations](https://www.nhs.uk/live-well/exercise/strength-and-flex-exercise-plan-how-to-videos/). Jr. NBA source/title was verified by root QA; browser embedded playback is still subject to publisher availability. No false old drill title/video mappings are shipped.

Media-query breakpoints, responsive image `sizes`, HTML image dimensions/SVG viewBox geometry, and manifest/native theme metadata are documented literal-value exceptions: CSS custom properties cannot supply all of these formats. Dynamic `--load-width` percentages represent data, not new design constants. Color/size/elevation rules for components remain token-based.

This phase does not claim a medical validation of the preserved custom load score, real Auth0 tenant setup, native iOS/Android compilation, or a completed offline browser test; those are separate checks. Current custom-icon shapes follow one stroke convention. Dark semantic palette contrast was numerically checked by root (primary text >12:1, tertiary >5.9:1 on intended dark surfaces); root final QA reports practical keyboard/responsive results and remaining limits.

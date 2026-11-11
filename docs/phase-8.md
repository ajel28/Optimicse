# Phase 8 — final QA and handoff

## Result and visual changes

The previous disconnected screen styles now share warm matte dark/light layers, lavender actions, Nunito typography, semantic tokens, consistent rounded controls, simple line icons and responsive navigation. Tracker prioritizes the calendar and compact logging; profiles stage edits and photos before saving; coaches have a separate anchored planner and shared-only roster. Opto adds a floating panel, dashboard, explanations, weekly trends, opt-out and scoped team summaries. Generated training artwork is disclosed.

## Verification

- `npm run check`: first-party JavaScript syntax and entry assets.
- `npm test`: 28 checks covering JWT signature/issuer/audience/expiry, immutable roles, team access and revocation, session validation/privacy, scoped plans, optimistic concurrency, SSE privacy, storage preservation, rate limits, Opto inputs/states/training and public cache exclusions.
- `npm run build:www`: rebuilds the official local Auth0 SDK, versioned public offline shell and generated Capacitor web bundle. No private server/model/data paths enter the precache.
- Dependency audit after compatible patch updates and the pinned `qs` override: zero reported vulnerabilities. This is a point-in-time dependency check.
- Disposable signed-in browser matrix: player tracker/development/Opto/insights/profile/settings and coach planner/team/Opto/profile/settings at 360, 768 and 1440 CSS pixels. No document horizontal overflow after correcting the narrow tracker form. Player matrix has no duplicate IDs and one primary heading per checked screen.
- Browser interactions: private/shared logging and immediate calendar/stat updates; coach receives shared sessions; planner quick-add/save; profile height conversion, staged crop and save; explanation expansion; insufficient-history and disabled Opto states. Account menu/dialog focus restoration and keyboard dismissal were checked during earlier phases.
- Production entry point starts on localhost:3000 and renders home/auth without captured warning/error logs. Signed-in previews also produced no captured warning/error logs during the checked routes.
- Component CSS regression checks enforce token use for palette/dimensions/shadows. Token contrast and control borders were reviewed; stronger dark borders corrected. This is not an exhaustive automated accessibility certification.
- Independent source/design review passed after binding Opto actions to the exact result rendered on screen. A different-provider evaluator was unavailable; no independent browser review is claimed.

## Checklist limits and external setup

Real Auth0 login still requires the owner's provider settings and custom API audience. Configure callback URLs as the origin root with a trailing slash, e.g. `http://localhost:3000/`; routes are restored after handling the callback. Logout origins and allowed web origins must match the environment. No real account login or signup was performed during QA.

The private training/evaluation/approval pipeline was exercised with disposable synthetic data only. No real dataset was supplied, so no production model is trained or approved. The UI honestly uses the rules fallback. API tests verify own-user input, coach scope, opt-out, categorical outputs, rate limiting and denial of private artifact paths. Public bundles contain no model weights or training rows. Known private paths have no tracked Git history; this is not a forensic guarantee about every historical secret. Run the owner's preferred secret scanner before public hosting.

PostgreSQL deployment, multi-device real-provider sessions, iOS/Android compilation, store release, all assistive technologies and quantitative CLS/Lighthouse measurements were not performed. Images have explicit layout sizing and optimized assets, but zero layout shift is not claimed. Current server coordination is for one process; scale-out needs database locking, shared limits and pubsub. See README for deployment requirements.

## Files and reproduction

Phase records 1–7 describe the changes and file groups. README covers setup, APIs, training and deployment. All complete source files are saved in this project; the source ZIP excludes credentials, account data, private datasets/models, Git metadata, dependencies and generated native output. Run `npm ci`, copy `.env.example` to `.env`, configure the provider, then `npm start`. Use `node tests/preview.mjs` only for disposable local UI QA.

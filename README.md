# OPTIMICSE

Sports training for players and coaches. The mobile app in `mobile/` is where people log sessions, check in, plan and track drills. The website is its companion: it introduces the app, handles accounts and teams, and shows training and plans to read. Vanilla JavaScript on the client; Express with Auth0 and JSON/PostgreSQL storage on the server.

## Run locally

Requires Node **22.9+** and npm.

```sh
npm ci
cp .env.example .env
npm start
```

Open http://localhost:3000.  Installation/startup prepare the locally bundled official Auth0 SDK and content-versioned public offline allowlist. Public sources/assets are served explicitly; repository internals are not public.

Set `AUTH0_DOMAIN`, `AUTH0_CLIENT_ID`, and `AUTH0_AUDIENCE` in `.env`. The default audience is `https://optimicse.com/api`; create a matching **Custom API** in your Auth0 tenant. Signature, issuer, audience and expiry are verified. Public client configuration is returned by `/api/config`; secrets and database credentials never are. Account role enrollment happens once on the server. A coach role does not grant access to other coaches' teams.

Configure Auth0 Allowed Callback URLs with the origin root and trailing slash (for example `http://localhost:3000/` and your HTTPS deployment root). Set Allowed Logout URLs and Allowed Web Origins to the matching origins. SPA routes are restored after callback handling; remove the former fragment callback if configured. Real provider sign-in requires those settings; the repository's synthetic tests do not substitute for a live Auth0 account test. Renew old tokens after configuring the API audience. See [Auth0 token validation](https://auth0.com/docs/secure/tokens/access-tokens/validate-access-tokens).

Local JSON storage defaults to `server/data.json` and retains the original record shape. `DATABASE_URL` selects the existing PostgreSQL tables. Back up existing data before deployment. Corrupt JSON fails closed instead of resetting accounts. Local writes use atomic replacement and private permissions.

## Product behavior

What the website does:

| Page | Reading | Changing |
|---|---|---|
| Training (player) | Weekly goal, this month, eight weeks, personal bests, latest check-in, Opto, nutrition, full history | Spreadsheet download |
| Training (coach) | Each player's shared minutes and recent load, Opto for the team, shared sessions | |
| Plan | The four-week block, with a player's own items for players and everyone's for coaches | |
| Drills | The library with source links, and which drills are saved or completed | |
| Team | Players and the join code | Create, join or leave a team, replace the code, remove a player |
| Profile, Settings | | Name, photo, measurements, sport, appearance, Opto on or off |

Logging, check-ins, the weekly goal, planning, drill progress and nutrition entries belong to the app. Old addresses (`#/tracker`, `#/insights`, `#/opto`, `#/planner`, `#/development`) open the page that replaced them.

- The website and the app share one account record. The website saves only the fields a form changed, on top of the server's current copy, so it can't overwrite a session the app has just saved.
- Players receive only team-wide or their own assigned plan items. Private sessions are excluded from coach responses. Shared sessions are bound to the intended team and do not transfer automatically to a new coach.
- Authenticated event streams carry invalidation types only; the page refetches authorized data and redraws if something changed. A refresh every minute covers a dropped stream. Open forms are never redrawn.
- Dark by default, to match the app. Light is a choice in Settings.

## Opto

Opto appears on the Training page and in the app. It returns structured, explainable observations about **logged training**, not diagnoses, injury probabilities, or a clinically validated readiness score.

Until you provide a curated dataset and approve an evaluated model, Opto uses a clearly labeled rules fallback with low confidence. It needs at least six sessions across 28 days, flags suspicious entries, and abstains when the trained model is uncertain or outside its tested range. Coach insights use only opted-in, team-shared logs; this is necessarily an incomplete view.

The private baseline is L2-regularized logistic regression for an owner-defined elevated logged-load label. Training holds out entire athletes, uses training-only scaling, and reports precision, recall, F1, balanced accuracy, ROC AUC, Brier/log loss, baseline comparison and sport coverage. These are engineering checks, not proof of clinical validity. No real dataset or trained model is included in this repository.

### Train, review and approve

Store a CSV or JSON array in `server/private/data/` or another private directory. Use `OPTO_PRIVATE_DIR` to locate private artifacts outside the checkout if preferred. The dataset must have private `athlete_id`, `date`, `sport`, session metrics and a curated binary `label`; full schema and label cautions are in [phase 6](docs/phase-6.md).

```sh
npm run opto:train -- /absolute/private/training.csv
npm run opto:approve -- opto-VERSION.json
npm start
```

Training writes versioned private artifacts and evaluation reports, including training date and dataset hash. Approval is an explicit operator CLI step; the app loads the approved model once at startup. Approve a previous valid version and restart to roll back. Neither live sessions nor user edits are automatically added to training. There is no HTTP training/export/batch endpoint.

Player inference reads only authenticated own records; coach summaries verify team ownership and sharing on every request. Responses omit training rows, features, weights, data hashes and private reports. Default prediction limits are 20/user and 60/IP per ten minutes; outputs are categorical/rounded. Any prediction API can still be probed: these controls raise extraction cost rather than eliminating it.

## Verify

```sh
npm test
npm run check
npm run build:www
```

Tests cover real JWT validation, roles/team boundaries, private/shared isolation, plan delivery, revoked membership, team changes, state conflicts, rate limits, event privacy, storage migration, Opto states, private artifact denial, a disposable synthetic training pipeline, and offline cache exclusions. Synthetic tests do **not** establish predictive accuracy on real athletes.

For signed-in UI QA without real account changes:

```sh
node tests/preview.mjs
```

Open http://localhost:4173/?qaRole=player#/training or http://localhost:4173/?qaRole=coach#/plan. This separate localhost-only process uses disposable in-memory records and visibly labels itself QA preview. It is not imported or served by production and has no real account signup.

## Deployment and native readiness

`render.yaml` uses Node and binds to `0.0.0.0`. Set Auth0 variables, a durable `DATABASE_URL`, and environment secrets in the hosting provider. `.env`, account data, private datasets/models and maps are ignored by Git and excluded from public serving. Never deploy a repository-wide generic static file server.

To serve the site from its own domain, connect the domain in the hosting provider, add it to the Auth0 web application (callback and logout `https://your-domain/`, web origin and CORS origin `https://your-domain`), confirm sign-in works there, and only then set `SITE_URL=https://your-domain`. Link previews then use that address, and pages opened at the `onrender.com` address redirect to it. `/api` keeps answering at both, so app builds that point at the old address continue to work. `AUTH0_AUDIENCE` is an identifier, not an address; do not change it.

Use one app process with the current in-memory rate limits/event subscriptions and read/modify/write serialization. Multiple replicas require shared rate limiting/pubsub and database locking first. JSON files on ephemeral hosting are not durable; use PostgreSQL for deployed accounts. Set `TRUST_PROXY_HOPS` only to the known number of trusted proxies, and `ALLOWED_ORIGINS` only to explicitly permitted native origins.

The PWA caches an explicit content-versioned public shell. It never caches authenticated requests, API responses, auth callbacks or query-bearing navigation. Offline account data remains in per-account localStorage; signing in and remote sync require a connection. An optimized, locally generated sports image is labeled as such; it does not depict real user activity.

`npm run build:www` regenerates the Capacitor bundle with current CSS/JS/assets/manifest. Set `OPTIMICSE_API_URL` when building for a different backend. Native camera/push/platform packages and an actual iOS/Android build remain separate setup; no native-store release is claimed.

## Code map and phase records

- `js/modules/`: state, API/auth/sync/live boundaries, shared UI, routing and screen renderers.
- `css/variables.css`: semantic themes, type, spacing, radius, motion and elevation tokens. Component CSS consumes tokens. Literal media-query boundaries, SVG geometry, manifest/native metadata and third-party SDK code are intentional exceptions.
- `server/`: auth, validated API, storage; `server/opto/`: private feature/model/training/inference code.
- `scripts/`: vendor/public/native builds, syntax/assets check and admin training CLI.
- `tests/`: isolated regressions and disposable QA preview. `www/` is generated and ignored.
- [Phase 1](docs/phase-1.md), [Phase 2](docs/phase-2.md), [Phase 3](docs/phase-3.md), [Phase 4](docs/phase-4.md), [backend boundaries](docs/phase-4-backend.md), [Phase 5](docs/phase-5.md), [Phase 6](docs/phase-6.md), [Phase 7](docs/phase-7.md), and [final QA](docs/phase-8.md) document file changes, verification and limitations.

No public deployment, real-account provider login, deployed PostgreSQL migration, native build, or medically predictive model validation is implied by local tests. Final verification evidence is recorded in the QA report.

## Account deletion

`DELETE /api/account` removes the signed-in person's Auth0 login, saved record and everything about them in any team. Deleting a coach also deletes their team. It refuses to start until the server can delete Auth0 logins, so nobody ends up half deleted:

1. In Auth0, create a **Machine to Machine** application and authorize it for the **Auth0 Management API** with only `delete:users`.
2. Set `AUTH0_MANAGEMENT_CLIENT_ID` and `AUTH0_MANAGEMENT_CLIENT_SECRET` on the server. Never put them in the mobile app.
3. Delete a throwaway account from the app and check that it is gone from Auth0.

The server keeps only the account ID and deletion time, for at least 30 days, so an access token issued before the deletion can't write the data back. Database backups are separate and follow the hosting provider's retention.

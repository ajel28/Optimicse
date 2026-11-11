# Phase 6 — Opto private intelligence service

Implemented in the existing Node/Express process. New files: `server/opto/features.js`, `model.js`, `predict.js`, `routes.js`, `train.js`; `scripts/train-opto.mjs`; `tests/opto.test.js`. Updated server startup, the disposable QA preview, and npm commands. Test fixtures were separated into `tests/helpers.js`.

## Architecture and model choice

The first trained baseline is class-balanced L2 logistic regression for an owner-curated **elevated logged-load** label. It is small, reproducible, explainable at the product level and uses the existing Node runtime; a second Python web service and deployment are unnecessary. This is a baseline, not a claim of clinical injury prediction or calibrated probability. Eight-week trends are descriptive totals, not trained performance forecasts.

Only server code engineers acute/chronic daily load, weekly change, frequency, days without logs, recency, minutes/distance, wearable speed/sprints/high-speed distance/heart rate/accelerations/decelerations, and sport indicators. New feature code and all weights stay beneath the blocked server tree. The existing public load score remains part of the tracker; it is not the private learned model.

Until a dataset is supplied and an evaluated model approved, responses explicitly identify `source: rules`, `model_version: rules-v1`, and low confidence. Opto abstains below six sessions/28 days, for suspicious entries, unsupported model ranges/sports, and ambiguous model signals. Descriptions refer to logged activity; missing records are never treated as proof of recovery.

## API contract

- `GET /api/opto?sport=Soccer&time_zone=America%2FNew_York` or `POST /api/opto/predict` with `{ "sport": "Soccer", "time_zone": "America/New_York" }`: player only, authenticated own saved state. Both fields optional; no arbitrary sessions, athlete ID, batch, file or model selector is accepted.
- `GET /api/opto/team?time_zone=America%2FNew_York`: coach only, their own team, only team-bound shared sessions, excluding opted-out players. Returns a compact team status list, never private records.
- Results include `state` (`ready`, `disabled`, `insufficient_data`, `check_entry`, `low_confidence`), `source`, `model_version`, `risk_level` (`steady`, `elevated`, `unknown`, `check_entry`), categorical `confidence`, `insight`, `short_reason`, `suggested_action`, `guidance`; player results include a small rounded `trend`, coverage counts, and coarse own-data totals. Elevated is a load-review flag, not injury likelihood.
- `suggested_action.type` is `review`, `log`, `settings`, or `prefill`. A prefill may include `duration_minutes` and `volume_adjustment_percent`; it never saves a session automatically.

Predictions default to 20 requests/user/10 minutes and 60/IP/10 minutes, in addition to general API limits. Logs never include training content or inference request bodies. The browser never receives weights, data hashes, feature vectors, training IDs/rows, metrics reports or private paths. There is no HTTP training or export endpoint.

## Dataset and retraining

1. Put a curated CSV or JSON array in `server/private/data/` or another private directory. Never put it under `assets`, `js`, or `www`. `OPTO_PRIVATE_DIR` defaults to `server/private` and can point outside the checkout.
2. Each row describes one session: `athlete_id`, `date` (YYYY-MM-DD), `sport`, metric columns (`distance` km, `duration` min, `speed` km/h, `sprints`, `highSpeed` m, `heartAvg`, `heartMax`, `accelerations`, `decelerations`), and `label` (0/1 for the owner-defined elevated-load outcome). Optional `id`; missing metrics become zero. Blank labels may contribute history but are not training examples. Same athlete/sport/day labels must agree. Curate the label definition independently; never generate labels from a rule and claim clinical validation.
3. `npm run opto:train -- /absolute/private/training.csv` validates rows, constructs only past/current daily features, requires at least 60 eligible labeled days from five athletes, and holds out entire athletes. Scaling uses training athletes only. Live account data is never read or automatically merged into training.
4. Review the private versioned `.evaluation.json`: precision, recall, F1, balanced accuracy, ROC AUC, Brier/log loss, confusion matrix, majority baseline, per-sport coverage, date and SHA-256 dataset hash. A minimum approval gate requires precision/recall >=0.55 and Brier <=0.25; these modest engineering thresholds are not clinical validation.
5. `npm run opto:approve -- opto-VERSION.json` approves an existing artifact. Or pass `--approve` to the training command when intentionally training-and-approving after prior evaluation. Only an operator with private filesystem access can do this.
6. Restart the server. The approved model loads once at startup. Missing, invalid, or incompatible artifacts retain the labeled rules fallback. To roll back, approve a prior valid version and restart.

Private directories/files use 0700/0600 permissions, are Git-ignored, and are not statically served. Back up private artifacts outside public hosting. OS/filesystem access is the admin boundary; do not give web users deployment-shell access.

## Verification and limitations

`npm test` passes 25 checks including real JWT validation, invalid/unauthorized/wrong-role predictions, per-user/IP rate limiting, insufficient/uncertain paths, opted-in shared-only coach scope, private-file denial, and synthetic end-to-end training/evaluation/approval/loading. Synthetic test data is created in an isolated temporary directory and removed; it is not a model shipped to users. `npm run check` verifies syntax/assets.

No user dataset was provided. No real model has been trained or approved, and no predictive accuracy or fairness claim is made. Held-out athlete evaluation and per-sport reports are a starting point; prospective validation, better labels and representative data are required before stronger claims. Workload ratios alone cannot establish injury risk; see the [methodological review](https://pubmed.ncbi.nlm.nih.gov/32502973/).

Any prediction API can be probed. Authentication, own-record-only input, categorical/rounded outputs, and rate limits raise extraction cost; they do not eliminate extraction. In-process limits and invalidation streams assume a single application process. Multi-replica deployment needs shared limits/pubsub and database locking before production scaling.

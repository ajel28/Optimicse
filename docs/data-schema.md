# OPTIMICSE data and logic map

Express verifies Auth0 identity and enforces membership and role. Supabase storage is in the private schema. Mobile clients should use the same authorized API. The two physical tables hold JSON records. The items below are logical entities, not separate SQL tables.

| Entity | Storage and identity | Access or relationship |
|---|---|---|
| Account | optimicse_private.user_state, keyed by Auth0 sub, with JSONB data and updated_at | The stored account record wraps the role and nested application data. The server protects the saved role. |
| Profile | Nested user record | Names, photo, measurements, preferences and goal. Photo can be a data URL. Team-facing profile fields may also be represented in the roster. |
| Team | optimicse_private.teams, keyed by id, with JSONB data and updated_at | Unique join code, coach ownership, current roster, plans. Rebuild authorized team views server-side. |
| Session | User session list, identified by session ID | Local date, sport, duration, optional metrics, notes, load and visibility. Shared sessions are scoped by sharedWithTeamId. Legacy records may fall back to current team identity. Private sessions stay outside coach results. |
| Plan | Team plan, week and day entries | Includes intensity and optional player scope. Team entries and personal entries must be filtered for the signed-in reader. |
| Drill progress | User state references catalog drill IDs | Saved and completed records belong to the player. Catalog metadata is separate. |
| Wellness | User check-ins by date | Sleep, energy, soreness and related entries. Authorize derived insights as well as raw data. |
| Sync | Web per-user local state and Express state version checks | Reconcile conflicts against the server. A native offline queue with replay deduplication still needs implementation and testing. |

Inspect server/storage.js for physical layout, server/schemas.js for accepted input, server/app.js for access and conflict handling, and js/modules/state.js for web state and local persistence. Keep server authorization authoritative even if the app adds equivalent presentation guards.

| Reuse candidate | Boundary |
|---|---|
| js/modules/height.js | cmToFtIn and heightFromFields are independent of the DOM. Port with the regression cases. |
| js/modules/load.js | computeLoad and loadTier are calculation functions. Compare identical metric inputs on both platforms. |
| js/modules/alerts.js | Load alerts, planned vs actual and personal-best calculations. Port calculations with explicit inputs and fixtures. |
| js/modules/ai.js | suggestDrillsSync matches catalog entries using focus and completion inputs. Keep separate from Opto predictions. |
| js/modules/wellness.js | sorenessAverage and soreRegions are calculation candidates. Other helpers read shared state. |
| js/modules/utils.js | Local-date parsing, formatting and sums can be isolated. Keep HTML escaping/rendering in the web layer. |
| renderers/tracker.js and events.js | Streak computation is embedded with screen work. Extract and test local-date boundaries before porting. Forms, events and HTML generation stay platform-specific. |
| server/schemas.js and server/opto | Validation, access-controlled features and prediction endpoints remain on Express. Reuse API contracts and test vectors on mobile. |

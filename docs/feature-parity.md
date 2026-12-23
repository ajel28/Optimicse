# OptimiCSe web-to-iPhone inventory for approval

Status describes the existing Expo implementation. “Done” means the main operation is implemented. “Verified” requires the full acceptance checklist below. Where the web source is unclear, the row identifies the requested capability without implying it exists.

| Web location | What it does | Expo screen or component | Data read → written | Mobile difference or remaining work | Status |
|---|---|---|---|---|---|
| Auth | Sign in and return | AccountEntry | Auth0 identity → SDK credentials | System login and native callback | done |
| Auth / Home | Restore role after sign-in | AccountEntry / Home | Account role → destination | Native route, server-enforced role | done |
| Onboarding | Create or join a team | AccountEntry | Role, team name or code → membership | Check keyboard and error recovery on small phone | done |
| Profile / header | Show initial when photo absent | ProfileWorkspace | Name/photo → display | Add circular initials fallback | in progress |
| Profile | Edit identity and training goal | ProfileWorkspace | Profile → name, bio, sport, position, goal | Native form | done |
| Profile | Show and change photo | ProfileWorkspace | Profile photo → replacement image | Existing photo displays. Add native picker and compression | in progress |
| Profile | Review stats | ProfileWorkspace / Home | Profile, sessions → totals | Match stat definitions and empty values | in progress |
| Profile | Enter height in cm or separate ft and in | ProfileWorkspace | Height and units → canonical cm | Reuse tested conversion and validation | not started |
| Profile | Join team with code | AccountEntry / ProfileWorkspace | Code → membership | Onboarding exists. Check already-onboarded teamless flow | in progress |
| Profile | Leave team | ProfileWorkspace | Membership → roster change | Leave confirmation explains that the former coach keeps previously shared sessions | in progress |
| Tracker | Select sport | LogSession | Sport → session | Native selector | done |
| Tracker | Enter vest metrics | LogSession | Distance and optional metrics → session | Manual entry exists. File import needs a format decision | in progress |
| Tracker | Review weekly strip | Training / WeeklyTrend | Dated sessions → weekly totals | Match web metric, date boundaries and day selection | in progress |
| Tracker | Log, edit and review history | Training / LogSession | Session list → dated session by ID | Native form and history filters | done |
| Tracker | Set session audience | LogSession | Membership, audience → visibility and team scope | New sessions remember the last saved choice for this player and team. Edits retain their own audience. Simulator relaunch passed. Team-switch check pending. | in progress |
| Player calendar | Compare plans with logged sessions | Calendar | Plan and sessions → selected day | Existing month grid. Propose swipeable week with expandable month | in progress |
| Player calendar | Receive team updates | PlanWorkspace | Team changes → refreshed plan | Authenticated live updates with reconnect refresh. Two-device verification pending | in progress |
| Development | Choose improvement areas | DrillLibrary | Player focus → preferences | Add editable focus selection | not started |
| Development | Match drills to focus | DrillLibrary | Focus, catalog, completions → suggestions | Reuse deterministic matching and explain why each drill appears | not started |
| Development | Watch drill video | DrillLibrary | Catalog source → playback | External links exist. Approve in-app playback where source permits | in progress |
| Development | Save drills | DrillLibrary | Saved IDs → updated favorites | Native toggle | done |
| Development | Mark drills complete | DrillLibrary | Progress → completion | Native toggle | done |
| Tracker / Development | Show streak | Home / Drills | Dated activity → consecutive days | Web training streak identified. Decide whether drill streak is distinct | in progress |
| Team | Create team | AccountEntry / TeamPanel | Coach and name → team | Shared Express operation | done |
| Team | Issue unique join code | TeamPanel | Existing codes → team code | Server owns uniqueness | done |
| Team | Copy code | TeamPanel | Code → clipboard | Check dedicated copy action separately from system share | in progress |
| Team | Share code | TeamPanel | Code → system share sheet | Native share sheet | done |
| Team | Regenerate code | TeamPanel | Team → replacement code | Verify old code rejection after rotation on two clients | done |
| Team | Review roster | TeamPanel | Team members → list | Cards and refresh | done |
| Team | Remove member | TeamPanel | Member ID → updated membership | Confirm removal and check historical access | done |
| Planner | See live roster tiles | PlanWorkspace / TeamPanel | Roster, shared sessions → player totals | Live refresh connected. Check private totals on two devices | in progress |
| Planner | Navigate planning weeks | PlanWorkspace / PlanEditor | Week index → displayed or edited week | Keep coach planning calendar separate from player activity | in progress |
| Planner | Set team-wide plan | PlanEditor | Team/week → plan entries | Native day and intensity controls | done |
| Planner | Assign personal plan | PlanEditor | Member/week → scoped plan entries | Check visibility using two different players | done |
| Planner | Copy a week forward | PlanEditor | Previous week → destination week | Existing copy-previous action. Test populated destination | done |
| Planner | Save and reapply templates | Templates | Whole-team sessions → coach's template list → open draft | Using one replaces whole-team sessions in the draft. Individual sessions and dates stay. Players see nothing until the coach saves | done |
| Insights / Opto | Show training insights | OptoPanel / WeeklyTrend | Authorized history, consent → guidance | Compare web load with mobile minutes and low-history states | in progress |
| Development suggestions | Recommend drills | DrillLibrary | Catalog and player progress → matches | Web matching uses rules. Preserve results for identical inputs | not started |
| Planner, assistant unconfirmed | Assist plan creation | PlanEditor | Proposed plan context → suggestions | Pressure alerts exist. Confirm what an assistant should change | not started |
| Wellness | Record check-in | CheckIn | Date, ratings and symptoms → check-in | Native form. Compare ranges and privacy | done |
| Insights | Show personal bests | PersonalBests | Sessions in one sport → best metrics | Speed, distance, duration and sprints. Load is left out because it has no unit people know | done |
| Insights / Planner | Flag training load | OptoPanel / PlanWorkspace | Sessions and plan → warning | Align rules and accessible severity labels | in progress |
| Wellness, standalone card unconfirmed | Prepare for upcoming session | Home | Proposed readiness inputs → card | Confirm intended contents | not started |
| Tracker, threaded notes unconfirmed | Exchange notes | Training | Existing session notes. Thread would need authors and permissions | Confirm participants and visibility | not started |
| Insights | Produce progress report | ProgressReport | Own sessions, 4 or 12 weeks → totals | The player shares it as text from the native share sheet. Notes and check-ins are never included | done |
| Profile / Settings | Choose measurement units | AccountPreferences / ProfileWorkspace | Unit preference → display units | Keep canonical values when switching | in progress |
| Settings, notification controls unconfirmed | Manage notifications | AccountPreferences | Proposed preferences → OS permission and schedule | Approve timing before prompting | not started |
| Settings | Delete account | DeleteAccount | Identity → login, record and team traces removed | Needs the Auth0 credentials described in README. A deletion time is kept for at least 30 days to block old access tokens. Check on a real account | done |
| Settings, privacy link unconfirmed | Read privacy terms | AccountPreferences | Published policy URL → view | Supply official policy and disclose wellness/team handling | not started |
| Settings / Opto | Control insight participation | AccountPreferences | Consent preference → saved preference | Verify opt-out after switching identities | done |
| Development / nutrition | Track nutrition targets | Nutrition | Targets and nutrition entries → saved values | Native editors. Check calculations against web | in progress |

## Proposed differences for approval

1. Use role-specific bottom tabs, native stacks and deep links. The current app shares five tab labels across roles. Keep web startup routing intact.
2. Use bottom sheets for short editors, full-screen sheets for longer ones, inline validation, toasts for success, and confirmations for destructive actions.
3. Replace hover with labeled press controls. Pair long-press movement with tap-based day selection. Use a shared native theme, safe areas and 44-point targets.
4. Use cards for roster tables and a swipeable week with an expandable month for calendars. Subscribe to server changes while foregrounded and refresh after reconnect.
5. Keep Express authoritative. Cache by Auth0 identity and queue offline writes with stable IDs and server deduplication. Clear account-scoped UI and cache access on sign-out.
6. Offer camera/library selection with compression. Keep manual vest entry until a supported import format and example file are confirmed. Use the native share sheet plus a dedicated Copy action for codes.
7. Open sourced videos in-app when supported, with a source link fallback. Keep notifications opt-in. Delivery timing and reminder types need a decision.
8. Keep the audience label **Me + coach** unless team members should actually receive access. Approved and implemented for future voluntary departures. Express snapshots the sessions shared with the team at departure. No expiry was specified.
9. Coaches may browse Development. Drill progress and streaks are player-only. Confirm whether a distinct drill streak is required, and which unconfirmed capabilities above were on another version of the web app.

## Acceptance checklist for every row

Compare the same inputs on web and phone. Test empty, loading, success, failure and offline states. Try both roles and a different signed-in identity. Check live updates where applicable. Check wording, contrast, accessibility labels, 44-point targets and safe areas on small and large iPhones. Record the device, fixture and outcome before marking a row verified.

## Cross-feature tests pending after approval

| Scenario | Pass condition |
|---|---|
| Player joins and shares | Coach tile and calendar update on a second device without refresh |
| Player logs privately | No coach session, count, total, calendar item or insight changes |
| Coach plans, player logs | Player receives plan immediately and actual appears on the correct day |
| Player leaves | Historical access follows the approved rule and future sessions remain inaccessible |
| Player logs offline and reconnects | Exactly one server record survives retry and relaunch |
| User switches accounts | No previous identity's profile, calendar, tiles, cached writes or insights appear |

## Expo batch update

The iPhone 18 Pro displayed the signed-in player’s drill catalog, filters and progress controls. The coach browse-only view is implemented. Coach browsing passed for all three categories on iPhone 18 Pro. Express regression tests covered frozen voluntary-departure history, privacy, cross-team access and rejection of coach progress writes. All 45 tests passed. Expo typecheck and lint passed.

### Training sharing preference

The new-session editor remembers Just me or Me + coach after a successful save. Accounts without a team-specific preference start private. Express checks the expected team on shared mobile writes. The server regression suite passes 46 tests, and Expo typecheck and lint pass. Player relaunch passed on iPhone 18 Pro.

### Live updates

Home, Training history and Plan now subscribe while focused. Drafts pause live refresh. Two authenticated Express test clients verified the shared-session and plan events and private-session filtering. Separate API processes rely on a one-minute fallback. Physical-device testing remains open.

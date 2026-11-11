# Phase 2 — shell, home and account access

The application now has a quieter desktop pill navigation, safe-area-aware phone bottom navigation, first-initial account menu (Profile, Settings, Log out), a real Settings route, calmer toasts, a focusable skip link, and the shared dialog primitives from Phase 1.

The home page now varies its rhythm: compact typographic opening with centered action, rounded local sports photography, editorial explanation, a useful three-step strip, distinct player/coach sections, and a closing action. The hero asset is AI-generated sporting photography rather than a photograph of identifiable real athletes; it is labeled as created for OPTIMICSE. It is bundled locally as responsive WebP plus JPEG fallback, with declared image dimensions. No external stock image service is used.

Login now honestly redirects to secure Auth0 Universal Login. It does not collect a password that it ignores, and no local password account fallback remains in the active event flow. Signup still creates an Auth0 account, preserves player/coach choice for onboarding, validates on blur/submit, checks username availability, provides a password visibility toggle and calm preserved-input errors. Tab keyboard navigation and error associations were added.

## Files

- index.html, js/main.js, js/modules/router.js, js/modules/events.js: shared shell, skip link, navigation, event lifecycle, account interactions.
- css/shell.css, css/variables.css, styles.css: responsive shell, home/auth/settings layouts and supporting tokens.
- js/modules/renderers/home.js, auth.js, settings.js: complete screen implementations.
- js/modules/api.js: centralized authenticated/native-aware request helper with timeout and structured errors for subsequent integrations.
- js/modules/auth0.js: public /api/config integration, optional API audience, honest redirect option forwarding.
- js/modules/validation.js: input/error association and alert semantics.
- server/server.js: root agent added public GET /api/config returning Auth0 public domain/clientId/audience configuration.
- assets/training-hero.jpg, training-hero.webp, training-hero-768.webp: local hero image in practical sizes.

## Verify

1. `npm start` (restart to load /api/config), then open http://localhost:3000/.
2. At desktop width, check pill navigation, image, varied home sections and closing action. At 360px, check bottom navigation, menu, and that the toast sits above the tabs.
3. Open #/auth. Login explains the secure redirect and Continue opens Auth0. Signup tab retains inputs on validation errors; Tab then arrow keys switch tabs; Show password toggles the field.
4. Open #/auth?role=coach or ?role=player to verify preselected signup role.
5. When signed in, the initial avatar opens Profile/Settings/Log out. Escape closes the dropdown and restores avatar focus.
6. Open #/settings, switch appearance, reload, and verify it persists.
7. All first-party JS syntax checks pass. Browser visual/layout/auth verification is performed by root QA; no real user account was created by this phase.

## Assumptions and limitations

- Auth0 external provider settings are owned by the user; its real account creation/redirect cannot be verified by syntax checks. The existing deployed domain/client ID are public identifiers, not secrets. Server-supplied public config takes precedence.
- The signup role is an onboarding preference, not authorization. Root Phase 4 introduces persistent server role enrollment and trusted server checks. This phase does not claim server authorization is fixed.
- The photograph was generated with the built-in image tool. Final prompt: candid editorial landscape of two adult amateur soccer athletes in plain charcoal/lavender tops passing a ball on grass in natural late-afternoon light; realistic, calm, unbranded, no text. Original retained under the Codex generated_images directory; bundled final assets are in assets/.
- Existing team, tracker and insight UI still await their assigned phases. No stored data schema changes in this phase.

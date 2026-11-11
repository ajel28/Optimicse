# Phase 1 — design system and shared components

Implemented a warm matte four-layer palette, a full lavender scale, restrained semantic/data colors, dark/light semantic themes, the requested radius and spacing scales, two Nunito weights (400/600), motion/elevation/focus tokens, safe-area primitives, and a shared presentation library. Existing selectors continue to work through compatibility aliases so the functional screens can migrate phase by phase.

Nunito gives readable, rounded letterforms without a second display font. Its Google Fonts request uses display=swap, preconnected origins, only two weights, and an Avenir/Segoe fallback. Self-hosting can replace this URL without changing typography tokens.

## Files

- css/variables.css, css/base.css: design tokens and foundations.
- css/ui.css, js/modules/ui.js: reusable line icons, buttons, fields, number steppers, segmented radios, chips, avatars, badges, alerts, skeletons, progress, calendar cells, radial chart, focus-safe modal/sheet/drawer and confirmation.
- js/modules/renderers/styleguide.js, js/modules/router.js: interactive #/styleguide route.
- index.html, styles.css, js/modules/theme.js: font/system integration and data-theme switching.
- css/auth.css, components.css, development.css, home.css, insights.css, planner.css, profile.css, team.css, tracker.css: literal migration only; existing geometry preserved.
- js/modules/utils.js: corrected HTML escaping, including zero values, as a safe shared primitive.

## Verify

1. Run `npm start`, open http://localhost:3000/#/styleguide.
2. Try the duration stepper, visibility/unit radios with arrow keys, focusable chips, toast, modal, drawer and confirmation. Escape dismisses dialogs; focus returns to the opener.
3. Toggle the existing theme control. Both theme-light compatibility and data-theme are maintained.
4. Navigate to existing screens; state keys and schemas are unchanged.
5. JavaScript syntax checks pass for every first-party module. Focused escaping checks pass for markup, quotes and zero.

## Limits and next migration

- Screen-specific layouts and old decorative values remain behind temporary --legacy-color-* and --size-* compatibility tokens. Phase 5 must remove these temporary palette values in favor of semantic tokens, normalize older caption/control sizes, and centralize remaining composed shadows. This phase deliberately preserves screen behavior before their dedicated redesigns.
- Media query width boundaries remain literals: native CSS custom properties cannot be used as media-query conditions. SVG viewBox coordinates are geometry, not CSS design measurements.
- UI demo numbers are explicitly illustrative and do not create athlete activity.
- Browser screenshot/keyboard/contrast verification is performed by the orchestrator and final QA, not claimed by syntax checks.
- Real video content and sport photography are screen-phase work; no imagery is needed for the component catalogue itself.

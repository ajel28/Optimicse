# OptimiCSe
Sports optimization app for athletes and coaches. A focused workspace for training, performance tracking, and development planning.

## Code Architecture

### Structure
- `index.html` - Main SPA entry point
- `js/main.js` - App initialization
- `js/modules/`
  - `router.js` - SPA routing and layout
  - `state.js` - Global state management with localStorage persistence
  - `events.js` - Event listener binding/cleanup (prevents memory leaks)
  - `validation.js` - Form validation rules
  - `utils.js` - Shared utilities (debounce, formatting, DOM helpers)
  - `renderers/` - Route-specific view generators (home, auth, tracker, planner, development, insights)

- `css/`
  - `variables.css` - Design tokens (colors, spacing, typography, transitions)
  - `base.css` - Global styles and resets
  - `components.css` - Shared component styles (buttons, forms, cards, empty states)
  - Section-specific: `home.css`, `auth.css`, `tracker.css`, `planner.css`, `development.css`, `insights.css`

### Key Improvements

#### 1. **Code Structure Cleanup**
- Created `events.js` module to centralize and properly clean up event listeners (prevents duplicate listeners on re-render)
- Enhanced `state.js` with proper localStorage error handling
- Refactored module imports for consistency
- Added `validation.js` for reusable form validation

#### 2. **Visual Consistency**
- Unified all CSS custom properties in `variables.css`:
  - Color overlays (purple, text, error) for consistent opacity
  - Spacing scale (8px-based: --space-1 through --space-32)
  - Radius scale (4px → 16px) with --radius-full for pills
  - Transition timing (120ms, 180ms, 240ms)
  - Shadow scale (sm, md, lg, glow, focus)
  - Z-index scale for layering

- Replaced all hardcoded rgba/hex values with CSS variables
- Consistent button hierarchy: primary (filled purple) → secondary (outlined) → ghost (text-only)
- Consistent typography scale using clamp() for responsive headings

#### 3. **Micro-interactions & Feedback**
- Hover states on all clickable elements (buttons, cards, nav links)
- Active/pressed states for buttons and toggles
- Visible keyboard focus states with purple glow
- Form validation with inline error messages
- Loading/disabled state opacity (0.4)
- Toast notifications for user feedback
- Smooth transitions (120-240ms) on all state changes

#### 4. **Form & Input Improvements**
- Added validation module with rules: email, password, required, number, positive, date
- Inline error messages below each field (`.input-error`)
- Real form submission handlers (not just browser alerts)
- Success/error message styling (color-coded)
- Disabled state on submit buttons during processing

#### 5. **Accessibility**
- Proper use of `aria-invalid`, `aria-disabled`, `aria-expanded`, `aria-live`
- Semantic HTML: `<form>`, `<fieldset>`, `<legend>`, `<label>`, `<button>` (not `<div onclick>`)
- Focus-visible states for keyboard navigation
- Screen reader announcements for live regions
- Heading hierarchy: h1 → h2 → h3
- `data-validate` attributes for form validation rules

#### 6. **Performance**
- Lazy loading on iframe embeds (YouTube drill videos)
- Debounce/throttle utilities for future search/filter features
- No layout thrash: batch DOM updates instead of read-write loops
- CSS variables reduce specificity and enable dynamic theming
- Efficient event cleanup prevents memory leaks

#### 7. **Edge Cases & Robustness**
- localStorage wrapped in try/catch with safe fallbacks
- Form validation before submission (no empty/invalid data saved)
- No-data states: empty session history, empty drill library render
- Role-based guards: player vs coach access control
- Long content overflow testing (drill titles, player names wrap correctly)

#### 8. **Mobile Responsiveness**
- Tested breakpoints: 375px (mobile), 768px (tablet), 1024px (large)
- Hamburger menu for mobile nav
- Responsive grid layouts (1 column mobile, 2-3 on tablet, 3+ on desktop)
- Responsive typography with clamp() for fluid scaling
- Touch-friendly button sizes (min 44px)

## State Management

```javascript
// Global state shape
{
  user: null | { email, role, name },
  sessions: [ { id, date, sport, distance, load, ... } ],
  plans: [ { id, week, sessions } ],
  drills: { saved: [...], completed: [...] },
  selectedSport: "Soccer"
}
```

State persists to localStorage and loads on app init. All mutations go through `setState()` for consistency.

## Event Handling

Each route calls `bindEvents(routeName)` which returns a cleanup function. On navigation, the previous route's cleanup is called before rendering the next route. This prevents:
- Duplicate event listeners
- Memory leaks from lingering handlers
- Stale closures capturing old state

## Validation

Forms use `data-validate="rule1,rule2"` attributes:
- `email` - Basic email regex
- `password` - Min 8 characters
- `required` - Non-empty string
- `number` - Valid number format
- `positive` - >= 0
- `date` - Parseable ISO date

Validation runs on submit, shows inline errors, prevents form submission if invalid.

## Testing Checklist

- [ ] Tracker: Log session, verify data persists on refresh
- [ ] Planner: Switch weeks, add sessions (coach only)
- [ ] Development: Select areas, view drills, mark complete
- [ ] Auth: Sign up, log in, log out flows
- [ ] Mobile: Test hamburger menu at 375px, grid layouts at 768px
- [ ] Forms: Try invalid emails, short passwords, empty required fields
- [ ] Empty states: View tracker/planner with no data
- [ ] localStorage: Full, corrupted data handling

## Future Enhancements

- OAuth Google sign-in integration
- Coach roster management UI
- Drill filtering by selected focus areas
- Session history filtering/search
- Export to CSV/PDF
- Dark mode toggle
- Multi-language support

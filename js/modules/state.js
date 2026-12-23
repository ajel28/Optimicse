/**
 * State shared by every page, with a copy per account in localStorage so pages open with the
 * last known data. The server's copy always wins: see account.js for reading and saving it.
 *
 * Keys are `optimicse_<name>_<base64(sub|email)>`, so two accounts on one browser never read each other.
 */
const SPORTS = ['Soccer', 'Basketball', 'Football', 'Track', 'Swimming', 'Tennis'];

const list = value => Array.isArray(value) ? value : [];
const record = value => value && typeof value === 'object' && !Array.isArray(value) ? value : null;

/** State field: [storage name, what an unusable value becomes]. */
const FIELDS = {
  profile: ['profile', record],
  sessions: ['sessions', list],
  drills: ['drills', value => ({ ...record(value), saved: list(value?.saved), completed: list(value?.completed) })],
  wellness: ['wellness', list],
  meals: ['meals', record],
  selectedSport: ['sport', value => SPORTS.includes(value) ? value : SPORTS[0]],
  trainingGoalMinutes: ['trainingGoalMinutes', value => Number.isFinite(value) ? value : 180],
  settings: ['settings', value => record(value) || { optoEnabled: true }],
  team: ['team', record],
  roster: ['roster', list],
  teamPlans: ['teamPlans', list],
  sharedSessions: ['sharedSessions', list],
};

const emptyState = () => ({
  user: null,
  loadStatus: 'loading',
  ...Object.fromEntries(Object.entries(FIELDS).map(([field, [, clean]]) => [field, clean(null)])),
});

let state = emptyState();

function read(key) {
  try { return JSON.parse(localStorage.getItem(key)); } catch { return null; }
}

function write(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch (error) { console.error(`Couldn’t keep ${key} on this device:`, error); }
}

export function userKey(name) {
  return `optimicse_${name}_${btoa(state.user?.sub || state.user?.email || 'anon').replace(/=/g, '')}`;
}

function open(user) {
  state = { ...emptyState(), user };
  if (user) for (const [field, [name, clean]] of Object.entries(FIELDS)) state[field] = clean(read(userKey(name)));
}

export function loadState() {
  open(read('optimicse_global')?.user || null);
}

export const getState = () => state;

export function setState(changes) {
  state = { ...state, ...changes };
  if ('user' in changes) write('optimicse_global', { user: state.user });
  if (!state.user) return;
  for (const field of Object.keys(changes)) {
    if (!FIELDS[field]) continue;
    const [name, clean] = FIELDS[field];
    state[field] = clean(state[field]);
    write(userKey(name), state[field]);
  }
}

export function switchUser(user) {
  open(user);
  write('optimicse_global', { user });
}

/** Forgets this browser’s copy of the account’s data, for an account the server no longer has. */
export function clearAccountData() {
  setState(Object.fromEntries(Object.entries(FIELDS).map(([field, [, clean]]) => [field, clean(null)])));
}

export { SPORTS };

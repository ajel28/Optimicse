import { loadPreferences, request } from './account-api.js';

export const sports = ['Soccer', 'Basketball', 'Football', 'Track', 'Swimming', 'Tennis'];
export const metrics = /** @type {const} */ ([
  { key: 'distance', label: 'Distance (km)', max: 300 },
  { key: 'speed', label: 'Top speed (km/h)', max: 80 },
  { key: 'sprints', label: 'Sprints', max: 1000 },
  { key: 'highSpeed', label: 'High-speed distance (m)', max: 300000 },
  { key: 'heartAvg', label: 'Average heart rate (bpm)', max: 240 },
  { key: 'heartMax', label: 'Maximum heart rate (bpm)', max: 260 },
  { key: 'accelerations', label: 'Accelerations', max: 10000 },
  { key: 'decelerations', label: 'Decelerations', max: 10000 },
]);

/** @typedef {typeof metrics[number]['key']} MetricKey */
/** @typedef {{id: string, date: string, sport: string, duration: number, visibility?: 'private'|'shared', sharedWithTeamId?: string, notes?: string, playerSub?: string} & Partial<Record<MetricKey, number>>} TrainingSession */
/** @typedef {Parameters<typeof request>[0]} Credentials */

/** @param {TrainingSession} a @param {TrainingSession} b */
function sameContent(a, b) {
  return a.date === b.date && a.sport === b.sport && a.duration === b.duration &&
    (a.notes || '') === (b.notes || '') && (a.visibility || 'private') === (b.visibility || 'private') &&
    metrics.every(({ key }) => (a[key] || 0) === (b[key] || 0));
}

/** @param {Credentials} credentials @param {string} teamId */
export async function loadSharedTraining(credentials, teamId) {
  const { payload } = await request(credentials, '/api/teams/' + encodeURIComponent(teamId) + '/sessions');
  return /** @type {TrainingSession[]} */ (payload.sessions);
}

/**
 * @param {Credentials} credentials @param {TrainingSession} draft
 * @param {TrainingSession | null} original @param {string | undefined} teamId
 */
export async function persistSession(credentials, draft, original, teamId) {
  for (let attempt = 0; ; attempt++) {
    const { data, etag } = await loadPreferences(credentials);
    const sessions = /** @type {TrainingSession[]} */ (data.sessions || []);
    const existing = sessions.find(s => s.id === draft.id);
    if (!etag) throw new Error('Finish setting up your account before logging a session.');
    if (draft.visibility === 'shared' && (!teamId || data.team?.id !== teamId ||
      (existing?.sharedWithTeamId && existing.sharedWithTeamId !== teamId))) {
      throw new Error('Team membership changed. Reopen this session and review its sharing setting.');
    }
    if (existing && sameContent(existing, draft)) return;
    if (original ? !existing || !sameContent(existing, original) : existing) {
      throw new Error('This session changed on another device. Cancel and open its latest version.');
    }
    const updated = existing ? sessions.map(s => s.id === draft.id ? draft : s) : [draft, ...sessions];
    try {
      await request(credentials, '/api/state', {
        method: 'PUT', headers: { 'If-Match': etag }, body: {
          sessions: updated,
          ...(draft.visibility === 'shared' && { expectedTeamId: teamId }),
          ...(!original && {
            defaultVisibility: draft.visibility || 'private',
            settings: { ...data.settings, sharingTeamId: draft.visibility === 'shared' ? teamId : null },
          }),
        },
      });
      return;
    } catch (error) {
      if (!(error instanceof Error && 'status' in error && error.status === 409) || attempt >= 2) throw error;
    }
  }
}

export function localDate() {
  const d = new Date();
  return [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-');
}
export const regions = { hamstring: 'Hamstring', groin: 'Groin', quadriceps: 'Quadriceps', knee: 'Knee', ankle: 'Ankle/foot', lowerback: 'Lower back' };
/** @typedef {{ date: string; sleep: number; energy: number; readiness: number; soreness: Record<string, number> }} CheckIn */
/** @param {CheckIn | undefined | null} a @param {CheckIn | null} b */
function sameCheckIn(a, b) {
  if (!a || !b) return !a && !b;
  return a.sleep === b.sleep && a.energy === b.energy && a.readiness === b.readiness &&
    Object.keys(regions).every(key => (a.soreness?.[key] || 0) === (b.soreness?.[key] || 0));
}
/** @param {Credentials} credentials @param {CheckIn} draft @param {CheckIn | null} original */
export async function saveCheckIn(credentials, draft, original) {
  for (let attempt = 0; ; attempt++) {
    const { data, etag } = await loadPreferences(credentials);
    if (!etag) throw new Error('Finish setting up your account before saving a check-in.');
    const history = /** @type {CheckIn[]} */ (data.wellness || []);
    const current = history.find(row => row.date === draft.date);
    if (sameCheckIn(current, draft)) return;
    if (!sameCheckIn(current, original)) throw new Error('This check-in changed on another device. Reopen it to see those changes.');
    const wellness = current ? history.map(row => row.date === draft.date ? draft : row) : [...history, draft];
    try {
      await request(credentials, '/api/state', { method: 'PUT', headers: { 'If-Match': etag }, body: { wellness } });
      return;
    } catch (error) {
      if (!(error instanceof Error && 'status' in error && error.status === 409) || attempt >= 2) throw error;
    }
  }
}

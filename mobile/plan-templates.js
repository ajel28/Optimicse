import { loadPreferences, request } from './account-api.js';

/** @typedef {import('./src/plan-model').BlockPlan} BlockPlan */
/** @typedef {import('./src/plan-model').Week} Week */
/** @typedef {{ id: string, name: string, sessions: BlockPlan['sessions'] }} Template */
/** @typedef {Parameters<typeof request>[0]} Credentials */

const weeks = /** @type {Week[]} */ ([1, 2, 3, 4]);
/** @param {BlockPlan['sessions'][Week][number]} item */
const forOnePlayer = item => typeof item !== 'string' && Boolean(item.playerSub);

/** @param {(week: Week) => BlockPlan['sessions'][Week]} pick @returns {BlockPlan['sessions']} */
const eachWeek = pick => ({ 1: pick(1), 2: pick(2), 3: pick(3), 4: pick(4) });

/** Only whole-team sessions go into a template. @param {BlockPlan} plan */
export function templateSessions(plan) {
  return eachWeek(week => (plan.sessions[week] || []).filter(item => !forOnePlayer(item)));
}
/** @param {{ sessions: BlockPlan['sessions'] }} template */
export function countSessions(template) {
  return weeks.reduce((sum, week) => sum + (template.sessions[week] || []).length, 0);
}
/** Replaces the whole-team sessions. The name, dates and individual players' sessions stay. @param {BlockPlan} plan @param {Template} template @returns {BlockPlan} */
export function applyTemplate(plan, template) {
  return { ...plan, sessions: eachWeek(week => [...(template.sessions[week] || []), ...(plan.sessions[week] || []).filter(forOnePlayer)]) };
}

/** @param {Credentials} credentials @returns {Promise<Template[]>} */
export async function loadTemplates(credentials) {
  return (await loadPreferences(credentials)).data.templates || [];
}

/**
 * Applies a change to the latest saved list, so edits on two devices don't erase each other.
 * @param {Credentials} credentials @param {(templates: Template[]) => Template[]} change
 */
export async function updateTemplates(credentials, change) {
  for (let attempt = 0; ; attempt++) {
    const { data, etag } = await loadPreferences(credentials);
    if (!etag) throw new Error('Finish setting up your account before saving a template.');
    const templates = change(data.templates || []);
    try {
      await request(credentials, '/api/state', { method: 'PUT', headers: { 'If-Match': etag }, body: { templates } });
      return templates;
    } catch (error) {
      if (!(error instanceof Error && 'status' in error && error.status === 409) || attempt >= 2) throw error;
    }
  }
}

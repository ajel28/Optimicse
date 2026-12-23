import { getState } from '../state.js';
import { layout, loadingNotice, signInPrompt } from '../router.js';
import { isOnTeam, memberName } from '../team.js';
import { esc } from '../utils.js';
import { INTENSITIES, planWeeks, shortDate, ymd } from '../training.js';

function boardHtml(plan, roster) {
  const today = ymd(new Date());
  const names = new Map(roster.map((member, index) => [member.sub, memberName(member, index)]));
  const item = entry => `<span class="plan-item is-${entry.intensity}">${INTENSITIES[entry.intensity]}${entry.playerSub ? `<small>${esc(names.get(entry.playerSub) || 'One player')}</small>` : ''}</span>`;
  return `<div class="board">${planWeeks(plan).map((days, index) => {
    const current = days.some(day => ymd(day.date) === today);
    return `<section aria-label="Week ${index + 1}"><h2>Week ${index + 1}${current ? ' <span class="tag">This week</span>' : ''}</h2>
      <ol>${days.map(({ date, items }) => `<li class="${items.length ? '' : 'is-open'}"${ymd(date) === today ? ' aria-current="date"' : ''}><time datetime="${ymd(date)}"><span>${date.toLocaleDateString(undefined, { weekday: 'short' })}</span> ${shortDate(date)}</time>${items.map(item).join('')}</li>`).join('')}</ol>
      ${days.some(day => day.items.length) ? '' : '<p class="board-empty">Nothing planned.</p>'}</section>`;
  }).join('')}</div>`;
}

export function renderPlan() {
  const state = getState(), { user } = state;
  if (!user) return layout('Plan', '', signInPrompt('Sign in to see the plan', 'Coaches set it in the app. Players see the sessions planned for them.'));
  const coach = user.role === 'coach';
  if (!isOnTeam(state)) return layout('Plan', '', loadingNotice() || `<section class="prompt"><h2>${coach ? 'Create your team first' : 'Join your team first'}</h2><p>${coach ? 'Then plan their training in the app.' : 'Your coach has a six-character code. The sessions they plan for you will show up here.'}</p><p class="actions"><a class="button button--primary" href="#/team">${coach ? 'Create a team' : 'Enter a code'}</a></p></section>`);
  const plan = state.teamPlans.find(entry => entry?.startDate);
  if (!plan) return layout('Plan', '', loadingNotice() || `<section class="prompt"><h2>No plan yet</h2><p>${coach ? 'Build a four-week block in the app and it will show up here.' : 'When your coach plans a session, it will show up here.'}</p></section>`);
  return layout('Plan', coach ? 'Your four-week block. Make changes in the app and they show up here.' : `What ${esc(state.team.name)} has planned for you.`, loadingNotice() + boardHtml(plan, state.roster));
}

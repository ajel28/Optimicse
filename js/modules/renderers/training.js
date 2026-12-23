import { getState } from '../state.js';
import { layout, loadingNotice, signInPrompt } from '../router.js';
import { isOnTeam, memberName } from '../team.js';
import { esc, parseDateLocal } from '../utils.js';
import { INTENSITIES, addDays, dayMarks, duration, loadOf, minutesOf, mondayOf, personalBests, recentLoad, sessionDay, sessionsInWeek, shortDate, streak, totalMinutes, weeklyMinutes, ymd } from '../training.js';

const RECENT = 10;
const SORENESS = { hamstring: 'hamstring', groin: 'groin', quadriceps: 'quadriceps', knee: 'knee', ankle: 'ankle or foot', lowerback: 'lower back' };
const newestFirst = sessions => sessions.slice().sort((a, b) => b.date.localeCompare(a.date));
const count = (total, noun) => `${total} ${noun}${total === 1 ? '' : 's'}`;
const and = items => new Intl.ListFormat('en').format(items);

function weekHtml(marks) {
  const monday = mondayOf(new Date()), today = ymd(new Date());
  const days = Array.from({ length: 7 }, (_, index) => addDays(monday, index));
  const most = Math.max(60, ...days.map(day => marks.get(ymd(day))?.minutes || 0));
  return `<ol class="week">${days.map(day => {
    const { minutes = 0, planned = [] } = marks.get(ymd(day)) || {};
    const label = [minutes ? `${duration(minutes)} logged` : 'Nothing logged', planned.length && `${INTENSITIES[planned[0].intensity].toLowerCase()} session planned`].filter(Boolean).join(', ');
    return `<li${ymd(day) === today ? ' aria-current="date"' : ''}><span class="week-day${planned.length ? ` is-${planned[0].intensity}` : ''}"><i style="height:${minutes / most * 100}%"></i></span>
      <span aria-hidden="true">${day.toLocaleDateString(undefined, { weekday: 'narrow' })}</span><span class="sr-only">${day.toLocaleDateString(undefined, { weekday: 'long' })}: ${label}</span></li>`;
  }).join('')}</ol>`;
}

function monthHtml(marks) {
  const now = new Date(), today = ymd(now);
  const start = mondayOf(new Date(now.getFullYear(), now.getMonth(), 1));
  const last = new Date(now.getFullYear(), now.getMonth() + 1, 0);
  const rows = [];
  for (let monday = start; monday <= last; monday = addDays(monday, 7)) rows.push(Array.from({ length: 7 }, (_, index) => addDays(monday, index)));
  const cell = day => {
    if (day.getMonth() !== now.getMonth()) return `<td class="is-outside" aria-hidden="true">${day.getDate()}</td>`;
    const { minutes = 0, planned = [] } = marks.get(ymd(day)) || {};
    return `<td${ymd(day) === today ? ' aria-current="date"' : ''}><span class="month-day${planned.length ? ` is-${planned[0].intensity}` : ''}">${day.getDate()}</span><span class="month-minutes">${minutes ? `${minutes}<span class="sr-only"> minutes logged</span>` : ''}</span>${planned.length ? `<span class="sr-only">${INTENSITIES[planned[0].intensity]} session planned</span>` : ''}</td>`;
  };
  return `<table class="month"><caption>${now.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}</caption>
    <thead><tr>${rows[0].map(day => `<th scope="col"><abbr title="${day.toLocaleDateString(undefined, { weekday: 'long' })}">${day.toLocaleDateString(undefined, { weekday: 'narrow' })}</abbr></th>`).join('')}</tr></thead>
    <tbody>${rows.map(row => `<tr>${row.map(cell).join('')}</tr>`).join('')}</tbody></table>`;
}

const legendHtml = () => `<ul class="legend" aria-label="Planned intensity">${Object.entries(INTENSITIES).map(([key, label]) => `<li><i class="is-${key}"></i>${label}</li>`).join('')}</ul>`;

function trendHtml(sessions) {
  const weeks = weeklyMinutes(sessions), most = Math.max(1, ...weeks.map(week => week.minutes));
  return `<ol class="trend">${weeks.map(({ monday, minutes }, index) => `<li title="Week of ${shortDate(monday)}: ${duration(minutes)}"><strong>${minutes}</strong><i style="height:${minutes / most * 100}%"></i><span>${index === weeks.length - 1 ? 'This week' : shortDate(monday)}</span></li>`).join('')}</ol>`;
}

function historyHtml(sessions, nameFor) {
  const row = session => `<tr>
    <th scope="row">${esc(parseDateLocal(session.date).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' }))}</th>
    ${nameFor ? `<td data-label="Player">${esc(nameFor(session))}</td>` : ''}
    <td data-label="Sport">${esc(session.sport)}</td>
    <td data-label="Time">${duration(minutesOf(session))}</td>
    <td data-label="Distance">${Number(session.distance) ? `${Number(session.distance)} km` : '–'}</td>
    <td data-label="Load">${loadOf(session).toLocaleString()}</td>
    ${nameFor ? '' : `<td data-label="Seen by">${session.visibility === 'shared' ? 'You and coach' : 'Only you'}</td>`}
    <td class="notes" data-label="Notes">${esc(session.notes)}</td>
  </tr>`;
  const table = rows => `<table class="history"><thead><tr><th scope="col">Date</th>${nameFor ? '<th scope="col">Player</th>' : ''}<th scope="col">Sport</th><th scope="col">Time</th><th scope="col">Distance</th><th scope="col">Load</th>${nameFor ? '' : '<th scope="col">Seen by</th>'}<th scope="col">Notes</th></tr></thead><tbody>${rows.map(row).join('')}</tbody></table>`;
  const older = sessions.slice(RECENT);
  return table(sessions.slice(0, RECENT)) + (older.length ? `<details id="older-sessions"><summary>Show ${count(older.length, 'earlier session')}</summary>${table(older)}</details>` : '');
}

function checkInHtml(wellness) {
  const last = wellness.reduce((latest, row) => !latest || row.date > latest.date ? row : latest, null);
  if (!last) return '<p>No check-ins yet. The app asks about sleep, energy and soreness.</p>';
  const sore = Object.entries(last.soreness || {}).filter(([, level]) => level >= 2).map(([region]) => SORENESS[region]).filter(Boolean);
  return `<dl class="facts"><div><dt>Sleep</dt><dd>${last.sleep} of 5</dd></div><div><dt>Energy</dt><dd>${last.energy} of 10</dd></div><div><dt>Readiness</dt><dd>${last.readiness} of 10</dd></div></dl>
    <p>${shortDate(last.date)}. ${sore.length ? `Sore: ${and(sore)}.` : 'Nothing sore.'}</p>`;
}

function nutritionHtml(meals) {
  const slots = (meals?.meals || []).filter(slot => slot.items?.length);
  if (!slots.length) return '';
  const total = key => slots.flatMap(slot => slot.items).reduce((all, item) => all + (Number(item[key]) || 0), 0);
  return `<section class="band"><h2>Nutrition</h2><div>
    <dl class="facts">${[['calories', 'Calories', ''], ['protein', 'Protein', ' g'], ['carbs', 'Carbs', ' g'], ['fat', 'Fat', ' g']].map(([key, label, unit]) => `<div><dt>${label}</dt><dd>${total(key).toLocaleString()}${unit}</dd>${Number(meals.targets?.[key]) ? `<dd class="quiet">of ${Number(meals.targets[key]).toLocaleString()}${unit}</dd>` : ''}</div>`).join('')}</dl>
    <dl class="pairs">${slots.map(slot => `<div><dt>${esc(slot.slot)}</dt><dd>${esc(and(slot.items.map(item => item.name || 'Unnamed item')))}</dd></div>`).join('')}</dl>
  </div></section>`;
}

function optoHtml(result) {
  if (!result) return '';
  const source = `${result.source === 'model' ? 'Model-assisted' : 'Rules-based'}, ${result.confidence === 'medium' ? 'medium' : 'limited'} confidence.`;
  const body = result.players
    ? (result.players.length ? `<dl class="pairs">${result.players.map(player => `<div><dt>${esc(player.name)}</dt><dd>${esc(player.insight)} <span class="quiet">${esc(player.short_reason)}</span></dd></div>`).join('')}</dl>` : '<p>Opto has nothing to read yet. It uses only shared sessions from players who have it on.</p>')
    : (result.insights?.length ? result.insights : [result]).map(item => `<h3>${esc(item.insight)}</h3><p>${esc(item.short_reason)}</p>`).join('');
  return `<section class="band"><h2>Opto</h2><div>${body}<p class="quiet">${source} ${esc(result.coverage_note || '')} ${esc(result.guidance || '')}</p></div></section>`;
}

function playerPage(state) {
  const { sessions, trainingGoalMinutes: goal } = state;
  const marks = dayMarks(state.teamPlans, sessions);
  const week = sessionsInWeek(sessions, mondayOf(new Date()));
  const minutes = totalMinutes(week), left = goal - minutes, days = streak(sessions);
  const bests = personalBests(sessions);
  return layout('Training', 'Log sessions and check in with the app. They show up here.', `
    ${loadingNotice()}
    <section class="lead">
      <div>
        <h2 class="figure">${goal && left > 0 ? `${duration(left)} to go` : goal ? 'Goal reached' : duration(minutes)}</h2>
        <p>${goal ? `${duration(minutes)} of your ${duration(goal)} goal this week` : 'logged this week'}${week.length ? ` over ${count(week.length, 'session')}` : ''}.${days > 1 ? ` You’ve trained ${days} days in a row.` : ''}</p>
        ${goal ? `<progress max="${goal}" value="${Math.min(minutes, goal)}" aria-label="Weekly goal"></progress>` : ''}
      </div>
      ${weekHtml(marks)}
    </section>
    <section class="band"><div><h2>This month</h2><p class="quiet">Rings are planned sessions. Numbers are minutes you logged.</p>${legendHtml()}</div>${monthHtml(marks)}</section>
    ${sessions.length ? `<section class="band"><div><h2>Last eight weeks</h2><p class="quiet">Minutes logged each week.</p></div>${trendHtml(sessions)}</section>
    <section class="band"><h2>Personal bests</h2><dl class="facts">${bests.map(best => `<div><dt>${best.label}</dt><dd>${best.value.toLocaleString()}${best.unit ? ` ${best.unit}` : ''}</dd><dd class="quiet">${shortDate(best.date)}</dd></div>`).join('')}</dl></section>` : ''}
    <section class="band"><h2>Latest check-in</h2><div>${checkInHtml(state.wellness)}</div></section>
    ${optoHtml(state.opto)}
    ${nutritionHtml(state.meals)}
    <section class="band band--wide"><div class="band-head"><h2>History</h2>${sessions.length ? '<button class="button button--soft button--sm" id="export-csv" type="button">Download as a spreadsheet</button>' : ''}</div>
      ${sessions.length ? historyHtml(newestFirst(sessions)) : '<p>Nothing logged yet. Your first session will appear here.</p>'}</section>`);
}

function coachPage(state) {
  if (!isOnTeam(state)) return layout('Training', 'Sessions your players share appear here.', loadingNotice() || '<section class="prompt"><h2>Create your team first</h2><p>Players join with a code, then choose which sessions to share with you.</p><p class="actions"><a class="button button--primary" href="#/team">Create a team</a></p></section>');
  const shared = state.sharedSessions, monday = mondayOf(new Date());
  const week = sessionsInWeek(shared, monday);
  const names = new Map(state.roster.map((member, index) => [member.sub, memberName(member, index)]));
  const active = new Set(week.map(session => session.playerSub)).size;
  return layout('Training', `What your players have shared with ${esc(state.team.name)}. Private sessions aren’t counted.`, `
    ${loadingNotice()}
    <section class="lead"><div><h2 class="figure">${duration(totalMinutes(week))} this week</h2><p>${count(week.length, 'shared session')} from ${count(active, 'player')}.</p></div></section>
    <section class="band band--wide"><h2>Players</h2>${state.roster.length ? `<table class="history"><thead><tr><th scope="col">Player</th><th scope="col">This week</th><th scope="col">Shared in total</th><th scope="col">Latest</th><th scope="col">Recent load</th></tr></thead><tbody>${state.roster.map(member => {
      const own = newestFirst(shared.filter(session => session.playerSub === member.sub));
      return `<tr><th scope="row">${esc(names.get(member.sub))}</th><td data-label="This week">${duration(totalMinutes(sessionsInWeek(own, monday)))}</td><td data-label="Shared in total">${count(own.length, 'session')}</td><td data-label="Latest">${own[0] ? shortDate(sessionDay(own[0])) : '–'}</td><td data-label="Recent load">${recentLoad(own)}</td></tr>`;
    }).join('')}</tbody></table>` : '<p>No players yet. Share your join code from the <a class="link" href="#/team">Team page</a>.</p>'}</section>
    ${shared.length ? `<section class="band"><div><h2>Last eight weeks</h2><p class="quiet">Shared minutes across the team.</p></div>${trendHtml(shared)}</section>` : ''}
    ${optoHtml(state.opto)}
    <section class="band band--wide"><h2>Shared sessions</h2>${shared.length ? historyHtml(newestFirst(shared), session => names.get(session.playerSub) || session.playerName || 'Former player') : '<p>Nothing shared yet.</p>'}</section>`);
}

export function renderTraining() {
  const state = getState();
  if (!state.user) return layout('Training', '', signInPrompt('Sign in to see your training', 'Sessions you log in the app show up here with your totals and records.'));
  return state.user.role === 'coach' ? coachPage(state) : playerPage(state);
}

import { duration } from './src/format.js';

/** @typedef {import('./training-api.js').TrainingSession} Session */
/** @typedef {'speed' | 'distance' | 'duration' | 'sprints'} BestKey */
/** @typedef {{ key: BestKey, label: string, text: string, date: string, isNew: boolean }} Best */

/** @type {{ key: BestKey, label: string, format: (value: number) => string }[]} */
const bestMetrics = [
  { key: 'speed', label: 'Top speed', format: value => value + ' km/h' },
  { key: 'distance', label: 'Longest distance', format: value => value + ' km' },
  { key: 'duration', label: 'Longest session', format: duration },
  { key: 'sprints', label: 'Most sprints', format: String },
];

/** Moves a YYYY-MM-DD key by whole days. @param {string} key @param {number} amount */
function shift(key, amount) {
  const date = new Date(key + 'T12:00:00Z');
  date.setUTCDate(date.getUTCDate() + amount);
  return date.toISOString().slice(0, 10);
}
/** @param {string} key */
const mondayOf = key => shift(key, -((new Date(key + 'T12:00:00Z').getUTCDay() + 6) % 7));
/** @param {Session} session */
const dayOf = session => session.date.slice(0, 10);

/**
 * The best value in each metric for one sport. A tie keeps the first date it was reached.
 * "New" means an earlier best was beaten in the last seven days, so a first session is never new.
 * @param {Session[]} sessions @param {string} sport @param {string} today @returns {Best[]}
 */
export function personalBests(sessions, sport, today) {
  const history = sessions.filter(s => s.sport === sport && dayOf(s) <= today).sort((a, b) => dayOf(a).localeCompare(dayOf(b)));
  return bestMetrics.flatMap(({ key, label, format }) => {
    let value = 0, date = '', beaten = false;
    for (const session of history) {
      const next = Number(session[key]) || 0;
      if (next <= value) continue;
      beaten = value > 0;
      value = next;
      date = dayOf(session);
    }
    return value ? [{ key, label, text: format(value), date, isNew: beaten && date > shift(today, -7) }] : [];
  });
}

/**
 * Totals for the last few Monday-to-Sunday weeks, including the current one. The comparison covers
 * the same number of days straight before, so a half-finished week is never compared with a full one.
 * @param {Session[]} sessions @param {number} goal @param {number} weeks @param {string} today
 */
export function trainingReport(sessions, goal, weeks, today) {
  const from = shift(mondayOf(today), -7 * (weeks - 1));
  /** @param {string} start @param {string} end */
  const between = (start, end) => sessions.filter(s => dayOf(s) >= start && dayOf(s) <= end);
  /** @param {Session[]} list */
  const total = list => list.reduce((sum, s) => sum + s.duration, 0);
  const current = between(from, today);
  const sports = [...new Set(current.map(s => s.sport))].map(sport => {
    const own = current.filter(s => s.sport === sport);
    return { sport, sessions: own.length, minutes: total(own) };
  }).sort((a, b) => b.minutes - a.minutes);
  let goalWeeks = 0;
  for (let week = 0; week < weeks; week++) {
    const start = shift(from, week * 7);
    if (goal > 0 && total(between(start, shift(start, 6)).filter(s => dayOf(s) <= today)) >= goal) goalWeeks++;
  }
  return {
    from, to: today, weeks, goal, goalWeeks, sports, sessions: current.length, minutes: total(current),
    previousMinutes: total(between(shift(from, -7 * weeks), shift(today, -7 * weeks))),
  };
}

/** @typedef {ReturnType<typeof trainingReport>} Report */

/** @param {Report} report */
export function comparison({ minutes, previousMinutes, weeks }) {
  const change = minutes - previousMinutes;
  if (!previousMinutes) return '';
  if (!change) return `The same as the ${weeks} weeks before`;
  return `${duration(Math.abs(change))} ${change > 0 ? 'more' : 'less'} than the ${weeks} weeks before`;
}

/** The text a player shares. It never includes notes or check-ins. @param {Report} report @param {Best[]} bests @param {string} sport */
export function reportText(report, bests, sport) {
  return [
    `My training, ${report.from} to ${report.to}`,
    `${duration(report.minutes)} in ${report.sessions} ${report.sessions === 1 ? 'session' : 'sessions'}`,
    comparison(report),
    report.goal > 0 && `Weekly goal of ${duration(report.goal)} met in ${report.goalWeeks} of ${report.weeks} weeks`,
    report.sports.length > 1 && report.sports.map(item => `${item.sport}: ${duration(item.minutes)}`).join('\n'),
    bests.length > 0 && `\n${sport} bests\n` + bests.map(best => `${best.label}: ${best.text}`).join('\n'),
  ].filter(Boolean).join('\n');
}

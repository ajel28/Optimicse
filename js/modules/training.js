/** Read-only views of training data: calendar days, weekly totals, records and the CSV export. */
import { parseDateLocal } from './utils.js';
import { computeLoad } from './load.js';

export const DAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
export const INTENSITIES = { light: 'Light', moderate: 'Moderate', hard: 'Hard' };

export const ymd = date => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
export const sessionDay = session => ymd(parseDateLocal(session.date));
export const minutesOf = session => Number(session.duration) || 0;
export const loadOf = session => Number(session.load) || computeLoad(session);
const sum = (rows, value) => rows.reduce((total, row) => total + value(row), 0);
export const totalMinutes = sessions => sum(sessions, minutesOf);

export function addDays(date, days) {
  const next = new Date(date);
  next.setDate(next.getDate() + days);
  return next;
}

export function mondayOf(date) {
  const day = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  return addDays(day, -((day.getDay() + 6) % 7));
}

export function duration(minutes) {
  const total = Math.round(minutes);
  const hours = Math.floor(total / 60);
  const rest = total % 60;
  return [hours && `${hours} h`, (rest || !hours) && `${rest} min`].filter(Boolean).join(' ');
}

export const shortDate = value => parseDateLocal(value).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });

export function sessionsInWeek(sessions, monday) {
  const start = ymd(monday), end = ymd(addDays(monday, 7));
  return sessions.filter(session => { const day = sessionDay(session); return day >= start && day < end; });
}

/** Planned items for one week. Plans saved before intensities existed hold plain day names. */
export function planItems(plan, week) {
  return (plan?.sessions?.[week] || []).map(item => typeof item === 'string' ? { day: item, intensity: 'moderate' } : item);
}

/** The block as four weeks of seven dated days, each with its planned items. */
export function planWeeks(plan) {
  const start = parseDateLocal(plan.startDate);
  return [1, 2, 3, 4].map(week => DAYS.map((day, index) => ({
    date: addDays(start, (week - 1) * 7 + index),
    items: planItems(plan, week).filter(item => item.day === day),
  })));
}

/** Every calendar day that has something on it, keyed by date. */
export function dayMarks(plans, sessions) {
  const marks = new Map();
  const at = day => marks.get(day) || marks.set(day, { minutes: 0, sessions: 0, planned: [] }).get(day);
  for (const plan of plans) {
    if (!plan?.startDate) continue;
    for (const { date, items } of planWeeks(plan).flat()) if (items.length) at(ymd(date)).planned.push(...items);
  }
  for (const session of sessions) {
    const mark = at(sessionDay(session));
    mark.minutes += minutesOf(session);
    mark.sessions++;
  }
  return marks;
}

export function weeklyMinutes(sessions, now = new Date(), count = 8) {
  const current = mondayOf(now);
  return Array.from({ length: count }, (_, index) => {
    const monday = addDays(current, (index - count + 1) * 7);
    return { monday, minutes: totalMinutes(sessionsInWeek(sessions, monday)) };
  });
}

/** Consecutive training days ending today, or yesterday when today has nothing yet. */
export function streak(sessions, now = new Date()) {
  const days = new Set(sessions.map(sessionDay));
  let cursor = days.has(ymd(now)) ? now : addDays(now, -1);
  let count = 0;
  while (days.has(ymd(cursor))) { count++; cursor = addDays(cursor, -1); }
  return count;
}

export function personalBests(sessions) {
  return [
    ['Distance', s => Number(s.distance), 'km'],
    ['Top speed', s => Number(s.speed), 'km/h'],
    ['Sprints', s => Number(s.sprints), ''],
    ['Load', loadOf, ''],
  ].flatMap(([label, value, unit]) => {
    const best = sessions.reduce((top, session) => value(session) > (top ? value(top) : 0) ? session : top, null);
    return best ? [{ label, value: value(best), unit, date: best.date }] : [];
  });
}

/** Compares the last week with the last four, once there is enough shared history to say anything. */
export function recentLoad(sessions, now = new Date()) {
  const since = days => { const start = ymd(addDays(now, 1 - days)), end = ymd(now); return sessions.filter(s => { const day = sessionDay(s); return day >= start && day <= end; }); };
  const times = sessions.map(session => parseDateLocal(session.date).getTime());
  if (times.length < 6 || Math.max(...times) - Math.min(...times) < 21 * 86400000) return 'Not enough history';
  const week = sum(since(7), loadOf) / 7, month = sum(since(28), loadOf) / 28;
  if (!week || !month) return 'No sessions this week';
  return week / month > 1.5 ? 'Heavier than usual' : week / month < .6 ? 'Lighter than usual' : 'About usual';
}

const COLUMNS = [
  ['Date', s => s.date], ['Sport', s => s.sport], ['Duration (min)', s => s.duration], ['Distance (km)', s => s.distance],
  ['Top speed (km/h)', s => s.speed], ['Sprints', s => s.sprints], ['High-speed distance (m)', s => s.highSpeed],
  ['Average heart rate', s => s.heartAvg], ['Maximum heart rate', s => s.heartMax], ['Accelerations', s => s.accelerations],
  ['Decelerations', s => s.decelerations], ['Load', loadOf], ['Shared with coach', s => s.visibility === 'shared' ? 'Yes' : 'No'], ['Notes', s => s.notes],
];

export function sessionsCsv(sessions) {
  const cell = value => {
    // A leading formula character would run as a formula when the file is opened in a spreadsheet.
    const plain = String(value ?? '');
    const safe = typeof value === 'string' && /^[=+\-@\t\r]/.test(plain) ? `'${plain}` : plain;
    return `"${safe.replaceAll('"', '""')}"`;
  };
  return [COLUMNS.map(([name]) => cell(name)), ...sessions.map(session => COLUMNS.map(([, read]) => cell(read(session))))].map(row => row.join(',')).join('\r\n');
}

import test from 'node:test';
import assert from 'node:assert/strict';
import { dayMarks, duration, personalBests, planWeeks, recentLoad, sessionsCsv, streak, weeklyMinutes, ymd } from '../js/modules/training.js';

const wednesday = new Date(2026, 11, 23, 15);
const session = (date, extra = {}) => ({ id: date, date, sport: 'Soccer', duration: 40, distance: 5, load: 3000, ...extra });

test('durations read as hours and minutes', () => {
  assert.deepEqual([0, 45, 60, 140].map(duration), ['0 min', '45 min', '1 h', '2 h 20 min']);
});

test('weekly totals run Monday to Sunday and end with this week', () => {
  const weeks = weeklyMinutes([session('2026-12-20'), session('2026-12-21'), session('2026-12-23')], wednesday, 2);
  assert.deepEqual(weeks.map(week => [ymd(week.monday), week.minutes]), [['2026-12-14', 40], ['2026-12-21', 80]]);
});

test('a streak survives until the end of a day with nothing logged yet', () => {
  assert.equal(streak([session('2026-12-21'), session('2026-12-22')], wednesday), 2);
  assert.equal(streak([session('2026-12-21')], wednesday), 0);
});

test('plan days land on their dates across a month end, including plans saved as plain day names', () => {
  const plan = { startDate: '2026-12-21', sessions: { 1: ['mon'], 2: [{ day: 'fri', intensity: 'hard' }] } };
  assert.equal(planWeeks(plan).length, 4);
  const marks = dayMarks([plan], [session('2026-12-21'), session('2026-12-21', { duration: 20 })]);
  assert.deepEqual(marks.get('2026-12-21'), { minutes: 60, sessions: 2, planned: [{ day: 'mon', intensity: 'moderate' }] });
  assert.equal(marks.get('2027-01-01').planned[0].intensity, 'hard');
});

test('personal bests skip metrics that were never recorded', () => {
  assert.deepEqual(personalBests([session('2026-12-01'), session('2026-12-02', { distance: 8 })]).map(best => [best.label, best.value, best.date]),
    [['Distance', 8, '2026-12-02'], ['Load', 3000, '2026-12-01']]);
});

test('recent load says nothing without three weeks of history', () => {
  assert.equal(recentLoad([session('2026-12-23')], wednesday), 'Not enough history');
  const steady = ['2026-11-26', '2026-12-01', '2026-12-05', '2026-12-10', '2026-12-15', '2026-12-22'].map(date => session(date));
  assert.equal(recentLoad([...steady, session('2026-12-21'), session('2026-12-23')], wednesday), 'Heavier than usual');
});

test('the spreadsheet export quotes text and never lets a note run as a formula', () => {
  const [header, row] = sessionsCsv([session('2026-12-23', { notes: '=HYPERLINK("x")', visibility: 'shared' })]).split('\r\n');
  assert.match(header, /^"Date","Sport","Duration \(min\)"/);
  assert.match(row, /^"2026-12-23","Soccer","40","5"/);
  assert.ok(row.endsWith(`"Yes","'=HYPERLINK(""x"")"`));
});

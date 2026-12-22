import { dateFor, planItems, weeks, type BlockPlan, type PlanItem } from './plan-model';

export type Logged = { date: string; duration: number; sport?: string };
export type DayMark = { minutes: number; sessions: number; planned: PlanItem[] };
export type DayMarks = Map<string, DayMark>;
const nothing: DayMark = { minutes: 0, sessions: 0, planned: [] };

export function markFor(marks: DayMarks, day: string) {
  return marks.get(day) || nothing;
}

/** Combines what was planned with what was logged, by calendar day. */
export function dayMarks(plan: BlockPlan | null | undefined, logged: Logged[]) {
  const marks: DayMarks = new Map();
  const at = (day: string) => {
    let mark = marks.get(day);
    if (!mark) { mark = { minutes: 0, sessions: 0, planned: [] }; marks.set(day, mark); }
    return mark;
  };
  if (plan) for (const week of weeks) for (const item of planItems(plan, week)) at(dateFor(plan.startDate, week, item.day)).planned.push(item);
  for (const session of logged) {
    const mark = at(session.date.slice(0, 10));
    mark.minutes += session.duration;
    mark.sessions++;
  }
  return marks;
}

export function nextPlanned(marks: DayMarks, today: string) {
  let next: string | null = null;
  for (const [day, mark] of marks) if (mark.planned.length && day >= today && (!next || day < next)) next = day;
  return next;
}

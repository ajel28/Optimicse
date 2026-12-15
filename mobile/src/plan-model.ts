export const weeks = [1, 2, 3, 4] as const;
export type Week = typeof weeks[number];
export const days = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'] as const;
export type Day = typeof days[number];
export const intensities = ['light', 'moderate', 'hard'] as const;
export type Intensity = typeof intensities[number];
export const sports = ['Soccer', 'Basketball', 'Football', 'Track', 'Swimming', 'Tennis'];
export type Role = 'coach' | 'player';
export type Team = { id: string; name: string; sport: string; joinCode?: string };
export type Member = { sub: string; firstName?: string; lastName?: string; username?: string; position?: string };
export type SharedSession = { id: string; archived?: boolean; playerName?: string; sport?: string; playerSub: string; date: string; duration: number };
export type PlanItem = { day: Day; intensity: Intensity; playerSub?: string };
export type BlockPlan = {
  id?: string;
  title: string;
  startDate: string;
  activeWeek: Week;
  sessions: Record<Week, (PlanItem | Day)[]>;
  createdAt?: string;
  updatedAt?: string;
};

function calendarDate(value: string) {
  return new Date(value + 'T12:00:00Z');
}

export function isMonday(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = calendarDate(value);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value && date.getUTCDay() === 1;
}

export function dateFor(startDate: string, week: Week, day: Day) {
  const date = calendarDate(startDate);
  if (!Number.isFinite(date.getTime())) return '';
  date.setUTCDate(date.getUTCDate() + (week - 1) * 7 + days.indexOf(day));
  return date.toISOString().slice(0, 10);
}

export function formatDate(date: string) {
  return date ? calendarDate(date).toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric', timeZone: 'UTC' }) : '';
}

export function newPlan(): BlockPlan {
  const local = new Date();
  const monday = new Date(Date.UTC(local.getFullYear(), local.getMonth(), local.getDate(), 12));
  monday.setUTCDate(monday.getUTCDate() - (monday.getUTCDay() + 6) % 7);
  return {
    title: 'Team training block',
    startDate: monday.toISOString().slice(0, 10),
    activeWeek: 1,
    sessions: { 1: [], 2: [], 3: [], 4: [] },
  };
}

export function planItems(plan: BlockPlan, week: Week): PlanItem[] {
  return (plan.sessions?.[week] || []).map(item => typeof item === 'string'
    ? { day: item, intensity: 'moderate' } : item);
}

export function memberName(member: Member, index: number) {
  return [member.firstName, member.lastName].filter(Boolean).join(' ') || member.username || 'Player ' + (index + 1);
}

export function errorText(error: unknown, fallback: string) {
  return error instanceof Error && 'status' in error ? error.message : fallback;
}

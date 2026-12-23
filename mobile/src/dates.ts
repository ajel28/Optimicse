/** Calendar days travel as local YYYY-MM-DD keys, never as timestamps. */
export function toKey(date: Date) {
  return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-');
}
export function fromKey(key: string) {
  return new Date(key.slice(0, 10) + 'T12:00:00');
}
export function addDays(key: string, amount: number) {
  const date = fromKey(key);
  date.setDate(date.getDate() + amount);
  return toKey(date);
}
export function weekdayIndex(key: string) {
  return (fromKey(key).getDay() + 6) % 7;
}
export function mondayOf(key: string) {
  return addDays(key, -weekdayIndex(key));
}
export function addMonths(key: string, amount: number) {
  const date = fromKey(key);
  const last = new Date(date.getFullYear(), date.getMonth() + amount + 1, 0).getDate();
  return toKey(new Date(date.getFullYear(), date.getMonth() + amount, Math.min(date.getDate(), last), 12));
}
/** Every Monday-to-Sunday row that touches the month, including the neighboring days that complete each week. */
export function monthRows(key: string) {
  const date = fromKey(key);
  const first = mondayOf(toKey(new Date(date.getFullYear(), date.getMonth(), 1, 12)));
  const last = toKey(new Date(date.getFullYear(), date.getMonth() + 1, 0, 12));
  const rows: string[][] = [];
  for (let start = first; start <= last; start = addDays(start, 7)) rows.push(Array.from({ length: 7 }, (_, i) => addDays(start, i)));
  return rows;
}
export function dayTitle(key: string, today: string) {
  if (key === today) return 'Today';
  if (key === addDays(today, -1)) return 'Yesterday';
  if (key === addDays(today, 1)) return 'Tomorrow';
  return fromKey(key).toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' });
}
export function shortDate(key: string) {
  return fromKey(key).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
}
export function duration(minutes: number) {
  if (minutes < 60) return minutes + ' min';
  return Math.floor(minutes / 60) + ' h' + (minutes % 60 ? ' ' + minutes % 60 + ' min' : '');
}

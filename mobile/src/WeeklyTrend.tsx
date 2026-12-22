import { StyleSheet, Text, View } from 'react-native';
import { localDate } from '../training-api';
import { addDays, duration, fromKey, mondayOf } from './dates';
import { colors, type } from './theme';
import { ui } from './ui/controls';
import Touch from './ui/Touch';

type Session = { date: string; duration: number };

/** Eight weeks of training. Picking a week moves the day ribbon to it. */
export default function WeeklyTrend({ sessions, day, onChange }: { sessions: Session[]; day: string; onChange: (day: string) => void }) {
  const today = localDate();
  const current = mondayOf(today);
  const selected = mondayOf(day);
  const weeks = Array.from({ length: 8 }, (_, index) => {
    const start = addDays(current, (index - 7) * 7);
    const end = addDays(start, 7);
    const rows = sessions.filter(session => session.date.slice(0, 10) >= start && session.date.slice(0, 10) < end);
    return { start, minutes: rows.reduce((sum, session) => sum + session.duration, 0), count: rows.length };
  });
  const peak = Math.max(1, ...weeks.map(week => week.minutes));
  const shown = weeks.find(week => week.start === selected);
  const name = (start: string) => start === current ? 'This week' : 'Week of ' + fromKey(start).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  return <View style={{ gap: 14 }}>
    <View style={{ gap: 2 }}>
      <Text accessibilityRole="header" style={type.heading}>Last eight weeks</Text>
      <Text accessibilityLiveRegion="polite" style={type.body}>
        {shown ? `${name(shown.start)}: ${duration(shown.minutes)} in ${shown.count} ${shown.count === 1 ? 'session' : 'sessions'}` : 'Pick a week to see its days above.'}
      </Text>
    </View>
    <View style={trend.chart}>{weeks.map(week => <Touch key={week.start} accessibilityLabel={`${name(week.start)}, ${week.minutes} minutes`}
      accessibilityState={{ selected: week.start === selected }} onPress={() => onChange(week.start === current ? today : week.start)} style={trend.week}>
      <View style={[trend.bar, { height: Math.max(4, week.minutes / peak * 72), backgroundColor: week.start === selected ? colors.primary : colors.border }]} />
    </Touch>)}</View>
    <View style={ui.between}><Text style={type.small}>{fromKey(weeks[0].start).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}</Text><Text style={type.small}>This week</Text></View>
  </View>;
}

const trend = StyleSheet.create({
  chart: { flexDirection: 'row', gap: 6 },
  week: { flex: 1, height: 76, justifyContent: 'flex-end' },
  bar: { borderRadius: 7 },
});

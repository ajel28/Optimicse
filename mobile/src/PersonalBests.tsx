import { StyleSheet, Text, View } from 'react-native';
import { personalBests } from '../progress';
import { localDate, type TrainingSession } from '../training-api';
import { shortDate } from './dates';
import { colors, type } from './theme';
import Touch from './ui/Touch';

/** The best values in one sport. Tapping one opens its day on the calendar. */
export default function PersonalBests({ sessions, sport, onDay }: { sessions: TrainingSession[]; sport: string; onDay: (day: string) => void }) {
  const bests = personalBests(sessions, sport, localDate());
  return <View style={{ gap: 12 }}>
    <Text accessibilityRole="header" style={type.title}>{sport} bests</Text>
    {bests.length === 0 && <Text style={type.body}>Log a {sport.toLowerCase()} session to set your first best.</Text>}
    <View style={best.grid}>{bests.map(item => <Touch key={item.key} onPress={() => onDay(item.date)} style={best.cell}
      accessibilityLabel={`${item.label}, ${item.text}, ${shortDate(item.date)}${item.isNew ? ', new best' : ''}`} accessibilityHint="Shows this day on the calendar">
      <Text style={type.small}>{item.label}</Text>
      <Text style={type.title}>{item.text}</Text>
      <Text style={[type.small, item.isNew && { color: colors.success }]}>{item.isNew ? 'New, ' : ''}{shortDate(item.date)}</Text>
    </Touch>)}</View>
  </View>;
}

const best = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 14 },
  cell: { flexGrow: 1, flexBasis: '45%', gap: 2, paddingVertical: 12, borderTopWidth: 1, borderColor: colors.glassEdge },
});

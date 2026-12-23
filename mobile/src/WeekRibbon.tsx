import { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withDelay, withSpring } from 'react-native-reanimated';
import { localDate } from '../training-api';
import { addDays, dayTitle, mondayOf } from './dates';
import { markFor, type DayMarks } from './day-marks';
import { colors, intensityColor, motion, radius, type } from './theme';
import Touch from './ui/Touch';

const names = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
const tall = 116;

function Column({ day, index, minutes, peak, planned, selected, onPress }: {
  day: string; index: number; minutes: number; peak: number; planned?: keyof typeof intensityColor; selected: boolean; onPress: () => void;
}) {
  const today = localDate();
  const height = useSharedValue(0);
  const target = minutes ? Math.max(14, minutes / peak * tall) : 0;
  useEffect(() => { height.value = withDelay(index * 35, withSpring(target, motion.spring)); }, [height, index, target]);
  const fill = useAnimatedStyle(() => ({ height: Math.max(0, height.value) }));
  return <Touch accessibilityLabel={[dayTitle(day, today), minutes ? minutes + ' minutes logged' : 'nothing logged', planned && planned + ' session planned'].filter(Boolean).join(', ')}
    accessibilityState={{ selected }} onPress={onPress} style={ribbon.day}>
    <View style={[ribbon.track, planned && { borderColor: intensityColor[planned] }, selected && ribbon.trackOn]}>
      <Animated.View style={[ribbon.fill, { backgroundColor: selected ? colors.primary : '#c7a2ff8c' }, fill]} />
    </View>
    <Text style={[type.label, { color: selected ? colors.text : day === today ? colors.primary : colors.faint }]}>{names[index]}</Text>
  </Touch>;
}

/** The week containing `day`, drawn as seven columns that fill with the minutes logged. */
export default function WeekRibbon({ day, onChange, marks }: { day: string; onChange: (day: string) => void; marks: DayMarks }) {
  const monday = mondayOf(day);
  const days = names.map((_, index) => addDays(monday, index));
  const peak = Math.max(60, ...days.map(key => markFor(marks, key).minutes));
  return <View style={ribbon.row}>{days.map((key, index) => {
    const mark = markFor(marks, key);
    return <Column key={index} day={key} index={index} minutes={mark.minutes} peak={peak} planned={mark.planned[mark.planned.length - 1]?.intensity}
      selected={key === day} onPress={() => onChange(key)} />;
  })}</View>;
}

const ribbon = StyleSheet.create({
  row: { flexDirection: 'row', gap: 8 },
  day: { flex: 1, alignItems: 'center', gap: 8 },
  track: { width: '100%', height: tall, borderRadius: radius.control, borderWidth: 2, borderColor: 'transparent', backgroundColor: colors.softStrong, justifyContent: 'flex-end', overflow: 'hidden' },
  trackOn: { backgroundColor: '#b99ae84d' },
  fill: { width: '100%', borderRadius: 13 },
});

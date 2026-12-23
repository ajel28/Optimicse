import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import { localDate } from '../training-api';
import { dayTitle, duration } from './dates';
import { markFor, type DayMarks } from './day-marks';
import { colors, intensityColor, type } from './theme';

const planName = { light: 'Light session planned', moderate: 'Moderate session planned', hard: 'Hard session planned' };

/** What the selected day holds. The calendar above it is the only heading it needs. */
export default function DayAgenda({ day, marks, whoFor, children, empty }: {
  day: string; marks: DayMarks; whoFor?: (playerSub: string | undefined) => string | undefined; children?: ReactNode; empty: string;
}) {
  const mark = markFor(marks, day);
  return <Animated.View key={day} entering={FadeIn.duration(220)} style={{ gap: 12 }}>
    <View style={agenda.top}>
      <Text accessibilityRole="header" accessibilityLiveRegion="polite" style={[type.heading, { flexShrink: 1 }]}>{dayTitle(day, localDate())}</Text>
      {mark.minutes > 0 && <Text style={type.strong}>{duration(mark.minutes)}</Text>}
    </View>
    {mark.planned.map((item, index) => {
      const who = whoFor?.(item.playerSub);
      return <View key={index} style={agenda.line}>
        <View style={[agenda.ring, { borderColor: intensityColor[item.intensity] }]} />
        <Text style={[type.body, { flex: 1, color: colors.text }]}>{planName[item.intensity]}{who ? ' for ' + who : ''}</Text>
      </View>;
    })}
    {!mark.planned.length && !mark.sessions && <Text style={type.body}>{empty}</Text>}
    {children}
  </Animated.View>;
}

const agenda = StyleSheet.create({
  top: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: 12 },
  line: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  ring: { width: 14, height: 14, borderRadius: 7, borderWidth: 3 },
});

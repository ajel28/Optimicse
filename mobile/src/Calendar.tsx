import { useEffect, useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue, withDelay, withSpring, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { localDate } from '../training-api';
import { addDays, addMonths, fromKey, monthRows, weekdayIndex } from './dates';
import { markFor, type DayMarks } from './day-marks';
import { colors, intensityColor, motion, type } from './theme';
import { IconButton, ui } from './ui/controls';
import Icon from './ui/Icon';
import Touch, { tick } from './ui/Touch';

const rowHeight = 56;
const disc = 40;
const weekdays = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

type Props = { day: string; onChange: (day: string) => void; marks?: DayMarks; startOpen?: boolean; latest?: string };

/**
 * One calendar that is both a week and a month. Pull the handle down to open the month, swipe sideways to page.
 * `latest` turns it into a picker that stops at that day.
 */
export default function Calendar({ day, onChange, marks, startOpen = false, latest }: Props) {
  const today = localDate();
  const [open, setOpen] = useState(startOpen);
  const [width, setWidth] = useState(0);
  const rows = useMemo(() => monthRows(day), [day]);
  const row = Math.max(0, rows.findIndex(week => week.includes(day)));
  const column = weekdayIndex(day);
  const month = day.slice(0, 7);
  const cell = width / 7;

  const reveal = useSharedValue(startOpen ? 1 : 0);
  const base = useSharedValue(0);
  const slide = useSharedValue(0);
  const discX = useSharedValue(column);
  const discY = useSharedValue(row);
  const focusRow = useSharedValue(row);
  const rowCount = useSharedValue(rows.length);
  useEffect(() => {
    discX.value = withSpring(column, motion.spring);
    discY.value = withSpring(row, motion.spring);
    focusRow.value = withTiming(row, motion.settle);
    rowCount.value = withTiming(rows.length, motion.settle);
  }, [column, discX, discY, focusRow, row, rowCount, rows.length]);

  // Lifting a finger at the end of a drag must not also count as a tap on whatever is under it.
  const dragging = useSharedValue(0);
  function tap(action: () => void) {
    if (dragging.get() === 0) action();
  }
  function select(next: string) {
    const target = latest && next > latest ? latest : next;
    if (target !== day) onChange(target);
  }
  function page(direction: number) {
    tick();
    select(open ? addMonths(day, direction) : addDays(day, direction * 7));
    slide.value = direction * width * .35;
    slide.value = withSpring(0, motion.spring);
  }
  function settle(next: boolean) {
    if (next !== open) tick();
    setOpen(next);
    reveal.value = withSpring(next ? 1 : 0, { ...motion.spring, overshootClamping: true });
  }

  const swipe = Gesture.Pan().enabled(width > 0).activeOffsetX([-14, 14]).failOffsetY([-12, 12])
    .onStart(() => { dragging.set(1); })
    .onUpdate(event => { slide.value = event.translationX * .6; })
    .onFinalize(() => { dragging.set(withDelay(250, withTiming(0, { duration: 1 }))); })
    .onEnd(event => {
      if (Math.abs(event.translationX) > 56 || Math.abs(event.velocityX) > 620) scheduleOnRN(page, event.translationX < 0 ? 1 : -1);
      else slide.value = withSpring(0, motion.spring);
    });
  const pull = Gesture.Pan().activeOffsetY([-6, 6])
    .onStart(() => { dragging.set(1); base.value = reveal.value; })
    .onUpdate(event => {
      reveal.value = Math.min(1, Math.max(0, base.value + event.translationY / (rowHeight * Math.max(1, rowCount.value - 1))));
    })
    .onFinalize(() => { dragging.set(withDelay(250, withTiming(0, { duration: 1 }))); })
    .onEnd(event => {
      scheduleOnRN(settle, Math.abs(event.velocityY) > 300 ? event.velocityY > 0 : reveal.value > .5);
    });

  const windowStyle = useAnimatedStyle(() => ({ height: rowHeight * (1 + reveal.value * (rowCount.value - 1)) }));
  const gridStyle = useAnimatedStyle(() => ({
    opacity: width ? 1 - Math.min(.7, Math.abs(slide.value) / width) : 1,
    transform: [{ translateX: slide.value }, { translateY: -focusRow.value * rowHeight * (1 - reveal.value) }],
  }));
  const discStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: discX.value * cell + (cell - disc) / 2 }, { translateY: discY.value * rowHeight + 2 }],
  }));
  const chevron = useAnimatedStyle(() => ({ transform: [{ rotate: reveal.value * 180 + 'deg' }] }));
  const atEnd = Boolean(latest) && (open ? month >= latest!.slice(0, 7) : addDays(day, 7 - column) > latest!);

  return <View>
    <View style={ui.between}>
      <Text accessibilityRole="header" accessibilityLiveRegion="polite" numberOfLines={1} style={[type.title, { flex: 1 }]}>
        {fromKey(day).toLocaleDateString(undefined, day.slice(0, 4) === today.slice(0, 4) ? { month: 'long' } : { month: 'short', year: 'numeric' })}
      </Text>
      {day !== today && <Touch onPress={() => select(today)} style={cal.today}><Text style={[type.label, { color: colors.primary }]}>Today</Text></Touch>}
      <IconButton icon="back" label={open ? 'Previous month' : 'Previous week'} onPress={() => page(-1)} />
      <IconButton icon="forward" label={open ? 'Next month' : 'Next week'} disabled={atEnd} onPress={() => page(1)} />
    </View>
    <View style={cal.weekdays} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {weekdays.map((name, index) => <Text key={index} style={[type.small, cal.weekday]}>{name}</Text>)}
    </View>
    <GestureDetector gesture={swipe}>
      <Animated.View onLayout={event => setWidth(event.nativeEvent.layout.width)} style={[{ overflow: 'hidden' }, windowStyle]}>
        <Animated.View style={gridStyle}>
          {width > 0 && <Animated.View style={[cal.disc, discStyle]} />}
          {rows.map((week, index) => <View key={week[0]} style={{ flexDirection: 'row' }}
            accessibilityElementsHidden={!open && index !== row} importantForAccessibility={!open && index !== row ? 'no-hide-descendants' : 'auto'}>
            {week.map(key => <Day key={key} id={key} selected={key === day} today={key === today} outside={open && key.slice(0, 7) !== month}
              disabled={Boolean(latest) && key > latest!} marks={marks} onPress={() => tap(() => select(key))} />)}
          </View>)}
        </Animated.View>
      </Animated.View>
    </GestureDetector>
    <GestureDetector gesture={pull}>
      <View>
        <Touch accessibilityLabel={open ? 'Show one week' : 'Show the whole month'} accessibilityState={{ expanded: open }} quiet
          onPress={() => tap(() => settle(!open))} style={cal.handle}>
          <View style={cal.rule} /><Animated.View style={chevron}><Icon name="down" size={18} color={colors.faint} /></Animated.View><View style={cal.rule} />
        </Touch>
      </View>
    </GestureDetector>
  </View>;
}

function Day({ id, selected, today, outside, disabled, marks, onPress }: {
  id: string; selected: boolean; today: boolean; outside: boolean; disabled: boolean; marks?: DayMarks; onPress: () => void;
}) {
  const mark = marks && markFor(marks, id);
  const planned = mark?.planned[mark.planned.length - 1];
  const label = [
    fromKey(id).toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' }),
    today && 'today', planned && planned.intensity + ' session planned', mark?.minutes && mark.minutes + ' minutes logged',
  ].filter(Boolean).join(', ');
  return <Touch accessibilityLabel={label} accessibilityState={{ selected }} disabled={disabled} onPress={onPress} style={[cal.day, outside && !selected && { opacity: .38 }]}>
    <View style={[cal.number, planned && { borderColor: intensityColor[planned.intensity] }]}>
      <Text maxFontSizeMultiplier={1.3} style={[type.strong, { color: selected ? colors.onPrimary : today ? colors.primary : colors.text }]}>{Number(id.slice(8))}</Text>
    </View>
    <View style={[cal.logged, { width: mark?.minutes ? Math.min(26, 8 + mark.minutes / 6) : 0 }]} />
  </Touch>;
}

const cal = StyleSheet.create({
  today: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 6 },
  weekdays: { flexDirection: 'row', marginTop: 12, marginBottom: 4 },
  weekday: { flex: 1, textAlign: 'center' },
  disc: { position: 'absolute', width: disc, height: disc, borderRadius: disc / 2, backgroundColor: colors.primary },
  day: { flex: 1, height: rowHeight, alignItems: 'center', paddingTop: 2, gap: 5 },
  number: { width: disc, height: disc, borderRadius: disc / 2, borderWidth: 2, borderColor: 'transparent', alignItems: 'center', justifyContent: 'center' },
  logged: { height: 4, borderRadius: 2, backgroundColor: colors.text },
  handle: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 12 },
  rule: { flex: 1, height: 1, backgroundColor: colors.glassEdge },
});

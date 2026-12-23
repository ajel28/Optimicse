import { useEffect, useState, type PropsWithChildren, type ReactNode } from 'react';
import { StyleSheet, Text, TextInput, View, type LayoutChangeEvent, type StyleProp, type TextInputProps, type ViewStyle } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue, withRepeat, withSpring, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { colors, fonts, motion, radius, type } from '../theme';
import Icon, { type IconName } from './Icon';
import Touch, { tick } from './Touch';

type ButtonProps = { label: string; onPress?: () => void; disabled?: boolean; icon?: IconName; kind?: 'primary' | 'soft' | 'plain' | 'danger'; grow?: boolean; accessibilityLabel?: string };
export function Button({ label, onPress, disabled, icon, kind = 'primary', grow, accessibilityLabel }: ButtonProps) {
  const ink = kind === 'primary' ? colors.onPrimary : kind === 'plain' ? colors.primary : kind === 'danger' ? colors.danger : colors.text;
  return <Touch accessibilityLabel={accessibilityLabel || label} disabled={disabled} onPress={onPress}
    style={[ui.button, kind === 'primary' && ui.primary, (kind === 'soft' || kind === 'danger') && ui.soft, kind === 'plain' && ui.plain, grow && ui.grow]}>
    {icon && <Icon name={icon} size={18} color={ink} />}
    <Text numberOfLines={1} style={[type.strong, { color: ink }]}>{label}</Text>
  </Touch>;
}

export function IconButton({ icon, label, onPress, disabled, selected, tint = colors.text }: { icon: IconName; label: string; onPress: () => void; disabled?: boolean; selected?: boolean; tint?: string }) {
  return <Touch accessibilityLabel={label} accessibilityState={{ selected }} disabled={disabled} onPress={onPress} hitSlop={4}
    style={[ui.iconButton, selected && { backgroundColor: colors.primary }]}>
    <Icon name={icon} size={18} color={selected ? colors.onPrimary : tint} />
  </Touch>;
}

/** A soft pane that lets the photo behind the app show through. Keep these few: most content sits straight on the scene. */
export function Pane({ children, style }: PropsWithChildren<{ style?: StyleProp<ViewStyle> }>) {
  return <View style={[ui.pane, style]}>{children}</View>;
}

export function Choices<T extends string>({ options, value, onChange, disabled, labels, wrap }: {
  options: readonly T[]; value: T | ''; onChange: (value: T) => void; disabled?: boolean; labels?: Partial<Record<T, string>>; wrap?: boolean;
}) {
  const items = options.map(option => {
    const on = option === value;
    return <Touch key={option} accessibilityRole="radio" accessibilityState={{ checked: on }} accessibilityLabel={labels?.[option] || option}
      disabled={disabled} onPress={() => onChange(option)} style={[ui.chip, on && ui.chipOn]}>
      <Text style={[type.label, { color: on ? colors.onPrimary : colors.text }]}>{labels?.[option] || option}</Text>
    </Touch>;
  });
  if (wrap) return <View style={ui.wrap}>{items}</View>;
  return <Animated.ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" style={ui.chipScroll} contentContainerStyle={ui.chipRow}>{items}</Animated.ScrollView>;
}

/** Two to four short options with a highlight that slides between them. */
export function Segments<T extends string>({ options, value, onChange, disabled, labels, tone }: {
  options: readonly T[]; value: T; onChange: (value: T) => void; disabled?: boolean; labels?: Partial<Record<T, string>>; tone?: Partial<Record<T, string>>;
}) {
  const [width, setWidth] = useState(0);
  const index = Math.max(0, options.indexOf(value));
  const x = useSharedValue(index);
  useEffect(() => { x.value = withSpring(index, motion.spring); }, [index, x]);
  const cell = width / options.length;
  const highlight = useAnimatedStyle(() => ({ transform: [{ translateX: x.value * cell }] }));
  return <View style={[ui.segments, disabled && { opacity: .45 }]} onLayout={(event: LayoutChangeEvent) => setWidth(event.nativeEvent.layout.width - 8)}>
    {width > 0 && <Animated.View style={[ui.segmentOn, { width: cell, backgroundColor: tone?.[value] || colors.primary }, highlight]} />}
    {options.map(option => <Touch key={option} accessibilityRole="radio" accessibilityState={{ checked: option === value }}
      accessibilityLabel={labels?.[option] || option} disabled={disabled} onPress={() => onChange(option)} style={ui.segment}>
      <Text numberOfLines={1} style={[type.label, { color: option === value ? colors.onPrimary : colors.muted }]}>{labels?.[option] || option}</Text>
    </Touch>)}
  </View>;
}

/** A drag control for whole-number scores and minutes. Screen readers can step it up and down. */
export function Slider({ label, value, min, max, step = 1, onChange, disabled }: {
  label: string; value: number; min: number; max: number; step?: number; onChange: (value: number) => void; disabled?: boolean;
}) {
  const [width, setWidth] = useState(0);
  const ratio = (Math.min(max, Math.max(min, value)) - min) / (max - min);
  const position = useSharedValue(ratio);
  const held = useSharedValue(0);
  useEffect(() => { position.value = withTiming(ratio, { duration: 140 }); }, [position, ratio]);
  function set(next: number) {
    const snapped = Math.min(max, Math.max(min, Math.round(next / step) * step));
    if (snapped !== value) { tick(); onChange(snapped); }
  }
  const pan = Gesture.Pan().enabled(!disabled && width > 0).activeOffsetX([-6, 6]).failOffsetY([-14, 14])
    .onStart(() => { held.value = withSpring(1, motion.spring); })
    .onUpdate(event => { scheduleOnRN(set, min + Math.min(1, Math.max(0, event.x / width)) * (max - min)); })
    .onFinalize(() => { held.value = withSpring(0, motion.spring); });
  const tap = Gesture.Tap().enabled(!disabled && width > 0)
    .onEnd(event => { scheduleOnRN(set, min + Math.min(1, Math.max(0, event.x / width)) * (max - min)); });
  const fill = useAnimatedStyle(() => ({ width: position.value * width }));
  const thumb = useAnimatedStyle(() => ({ transform: [{ translateX: position.value * width - 14 }, { scale: 1 + held.value * .2 }] }));
  return <GestureDetector gesture={Gesture.Race(pan, tap)}>
    <View accessible accessibilityRole="adjustable" accessibilityLabel={label} accessibilityValue={{ min, max, now: value }}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={event => { if (!disabled) set(value + (event.nativeEvent.actionName === 'increment' ? step : -step)); }}
      onLayout={event => setWidth(event.nativeEvent.layout.width)} style={[ui.slider, disabled && { opacity: .45 }]}>
      <View style={ui.track} />
      <Animated.View style={[ui.track, ui.trackFill, fill]} />
      <Animated.View style={[ui.thumb, thumb]} />
    </View>
  </GestureDetector>;
}

export function Meter({ value, color = colors.primary, label }: { value: number; color?: string; label: string }) {
  const amount = Math.min(1, Math.max(0, value));
  const fill = useSharedValue(0);
  useEffect(() => { fill.value = withTiming(amount, { ...motion.settle, duration: 700 }); }, [amount, fill]);
  const style = useAnimatedStyle(() => ({ width: `${fill.value * 100}%` }));
  return <View accessible accessibilityRole="progressbar" accessibilityLabel={label} accessibilityValue={{ min: 0, max: 100, now: Math.round(amount * 100) }} style={ui.meter}>
    <Animated.View style={[ui.meterFill, { backgroundColor: color }, style]} />
  </View>;
}

export function Field({ label, hint, style, ...input }: TextInputProps & { label: string; hint?: string }) {
  const [focused, setFocused] = useState(false);
  return <View style={ui.field}>
    <Text style={type.label}>{label}</Text>
    <TextInput accessibilityLabel={label} placeholderTextColor={colors.faint} selectionColor={colors.primary} {...input}
      onFocus={event => { setFocused(true); input.onFocus?.(event); }} onBlur={event => { setFocused(false); input.onBlur?.(event); }}
      style={[ui.input, input.multiline && ui.multiline, focused && { borderColor: colors.primary }, style]} />
    {hint ? <Text style={type.small}>{hint}</Text> : null}
  </View>;
}

export function Notice({ children, tone = 'danger' }: PropsWithChildren<{ tone?: 'danger' | 'quiet' }>) {
  return <Text accessibilityLiveRegion="polite" style={[type.body, tone === 'danger' && { color: colors.danger }]}>{children}</Text>;
}

/** An empty or failed state: what happened, and the one thing to do next. */
export function Prompt({ title, detail, children }: { title: string; detail?: string; children?: ReactNode }) {
  return <View style={ui.prompt}>
    <Text accessibilityRole="header" style={type.heading}>{title}</Text>
    {detail ? <Text style={type.body}>{detail}</Text> : null}
    {children ? <View style={ui.actions}>{children}</View> : null}
  </View>;
}

export function Loading({ label = 'Loading' }: { label?: string }) {
  const glow = useSharedValue(.35);
  useEffect(() => { glow.value = withRepeat(withTiming(.9, { duration: 760 }), -1, true); }, [glow]);
  const style = useAnimatedStyle(() => ({ opacity: glow.value }));
  return <Animated.View accessible accessibilityRole="progressbar" accessibilityLabel={label} style={[{ gap: 14, paddingVertical: 12 }, style]}>
    <View style={[ui.bone, { width: '62%', height: 30 }]} /><View style={ui.bone} /><View style={[ui.bone, { height: 92, borderRadius: radius.panel }]} />
  </Animated.View>;
}

export const ui = StyleSheet.create({
  button: { minHeight: 50, paddingHorizontal: 20, borderRadius: radius.pill, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  primary: { backgroundColor: colors.primary },
  soft: { backgroundColor: colors.softStrong },
  plain: { paddingHorizontal: 0, minHeight: 44, alignSelf: 'flex-start' },
  grow: { flexGrow: 1, flexShrink: 1, flexBasis: 0, paddingHorizontal: 12 },
  iconButton: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.softStrong },
  pane: { backgroundColor: colors.glass, borderWidth: 1, borderColor: colors.glassEdge, borderRadius: radius.panel, padding: 18, gap: 12 },
  chip: { minHeight: 44, paddingHorizontal: 16, borderRadius: radius.pill, justifyContent: 'center', backgroundColor: colors.softStrong },
  chipOn: { backgroundColor: colors.primary },
  chipScroll: { marginHorizontal: -22, flexGrow: 0 },
  chipRow: { gap: 8, paddingHorizontal: 22 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  segments: { flexDirection: 'row', padding: 4, borderRadius: radius.pill, backgroundColor: colors.softStrong },
  segmentOn: { position: 'absolute', left: 4, top: 4, bottom: 4, borderRadius: radius.pill },
  segment: { flex: 1, minHeight: 44, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 },
  slider: { height: 44, justifyContent: 'center' },
  track: { position: 'absolute', left: 0, right: 0, height: 8, borderRadius: 4, backgroundColor: colors.softStrong },
  trackFill: { right: undefined, backgroundColor: colors.primary },
  thumb: { position: 'absolute', width: 28, height: 28, borderRadius: 14, backgroundColor: colors.text, borderWidth: 6, borderColor: colors.primary },
  meter: { height: 8, borderRadius: 4, overflow: 'hidden', backgroundColor: colors.softStrong },
  meterFill: { height: '100%', borderRadius: 4 },
  field: { gap: 7 },
  input: { minHeight: 52, borderRadius: radius.control, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.sunken, paddingHorizontal: 16, paddingVertical: 12, color: colors.text, fontFamily: fonts.regular, fontSize: 17 },
  multiline: { minHeight: 92, textAlignVertical: 'top' },
  prompt: { gap: 6, paddingVertical: 10 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10, marginTop: 8 },
  bone: { height: 18, borderRadius: 10, backgroundColor: colors.softStrong },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  line: { borderTopWidth: 1, borderColor: colors.glassEdge },
});

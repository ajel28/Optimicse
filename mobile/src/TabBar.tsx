import { useEffect, useState } from 'react';
import { Keyboard, Platform, StyleSheet, Text, View } from 'react-native';
import type { BottomTabBarProps } from 'expo-router/js-tabs';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { colors, gutter, motion, radius, type } from './theme';
import Icon, { type IconName } from './ui/Icon';
import Touch from './ui/Touch';

const labels: Record<string, { label: string; icon: IconName }> = {
  index: { label: 'Home', icon: 'home' },
  training: { label: 'Training', icon: 'training' },
  plan: { label: 'Plan', icon: 'plan' },
  drills: { label: 'Drills', icon: 'drills' },
  profile: { label: 'Profile', icon: 'profile' },
};

/** Android resizes the window for the keyboard, which would push the bar up over the field being edited. */
function useKeyboardOpen() {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (Platform.OS !== 'android') return;
    const shown = Keyboard.addListener('keyboardDidShow', () => setOpen(true));
    const hidden = Keyboard.addListener('keyboardDidHide', () => setOpen(false));
    return () => { shown.remove(); hidden.remove(); };
  }, []);
  return open;
}

export default function TabBar({ state, emitter, navigateToTab, insets }: BottomTabBarProps) {
  const [width, setWidth] = useState(0);
  const x = useSharedValue(state.index);
  const keyboard = useKeyboardOpen();
  useEffect(() => { x.value = withSpring(state.index, motion.spring); }, [state.index, x]);
  const cell = width / state.routes.length;
  const light = useAnimatedStyle(() => ({ transform: [{ translateX: x.value * cell }] }));
  if (keyboard) return null;
  return <View pointerEvents="box-none" style={[bar.dock, { paddingBottom: Math.max(insets.bottom, 12) }]}>
    <View pointerEvents="none" style={bar.fade} />
    <View accessibilityRole="tablist" style={bar.bar}>
      <View style={bar.items} onLayout={event => setWidth(event.nativeEvent.layout.width)}>
        {width > 0 && <Animated.View style={[bar.light, { width: cell }, light]} />}
        {state.routes.map((route, index) => {
          const item = labels[route.name];
          const active = index === state.index;
          const tint = active ? colors.text : colors.faint;
          return <Touch key={route.key} accessibilityRole="tab" accessibilityLabel={item.label} accessibilityState={{ selected: active }} style={bar.item}
            onPress={() => {
              const event = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
              if (!active && !event.defaultPrevented) navigateToTab(route.key);
            }}>
            <Icon name={item.icon} size={21} color={active ? colors.primary : tint} />
            <Text numberOfLines={1} maxFontSizeMultiplier={1.2} style={[type.label, { fontSize: 11, lineHeight: 14, color: tint }]}>{item.label}</Text>
          </Touch>;
        })}
      </View>
    </View>
  </View>;
}

const bar = StyleSheet.create({
  dock: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: gutter - 6, paddingTop: 34 },
  fade: { ...StyleSheet.absoluteFill, backgroundImage: `linear-gradient(180deg, #0c091200 0%, #0c0912d9 55%, ${colors.base} 100%)` },
  bar: { width: '100%', maxWidth: 480, alignSelf: 'center', padding: 5, borderRadius: radius.pill, backgroundColor: '#21172eee', borderWidth: 1, borderColor: colors.glassEdge, boxShadow: '0 14px 40px #05020980' },
  items: { flexDirection: 'row' },
  light: { position: 'absolute', top: 0, bottom: 0, left: 0, borderRadius: radius.pill, backgroundColor: colors.softStrong },
  item: { flex: 1, minHeight: 52, alignItems: 'center', justifyContent: 'center', gap: 2 },
});

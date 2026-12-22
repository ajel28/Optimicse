import type { PropsWithChildren } from 'react';
import { Pressable, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';
import * as Haptics from 'expo-haptics';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { motion } from '../theme';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

/** A light tick for selections. Devices without haptics ignore it. */
export function tick() {
  Haptics.selectionAsync().catch(() => {});
}
export function thud() {
  Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
}

type Props = PropsWithChildren<Omit<PressableProps, 'style' | 'children'> & { style?: StyleProp<ViewStyle>; quiet?: boolean }>;

/** Every tappable thing presses in the same way, which is most of what makes the app feel like one piece. */
export default function Touch({ children, style, quiet, onPress, disabled, ...rest }: Props) {
  const pressed = useSharedValue(0);
  const animated = useAnimatedStyle(() => ({ transform: [{ scale: 1 - pressed.value * .035 }] }));
  return <AnimatedPressable accessibilityRole="button" {...rest} disabled={disabled}
    accessibilityState={{ disabled: Boolean(disabled), ...rest.accessibilityState }}
    onPressIn={() => { pressed.value = withSpring(1, motion.spring); }}
    onPressOut={() => { pressed.value = withSpring(0, motion.spring); }}
    onPress={event => { if (!quiet) tick(); onPress?.(event); }}
    style={[style, disabled && { opacity: .45 }, animated]}>{children}</AnimatedPressable>;
}

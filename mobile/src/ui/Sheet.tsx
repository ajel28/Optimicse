import { useCallback, useEffect, useState, type PropsWithChildren } from 'react';
import { KeyboardAvoidingView, Modal, Platform, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { Gesture, GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';
import { colors, gutter, motion, radius, type } from '../theme';
import { IconButton } from './controls';

type Props = PropsWithChildren<{ open: boolean; title: string; onClose: () => void; busy?: boolean }>;

/** Forms rise over the current screen, so people keep their place. Drag the top edge down or use Close to leave. */
export default function Sheet(props: Props) {
  const [mounted, setMounted] = useState(props.open);
  if (props.open && !mounted) setMounted(true);
  const unmount = useCallback(() => setMounted(false), []);
  if (!mounted) return null;
  return <Modal transparent statusBarTranslucent navigationBarTranslucent animationType="none" onRequestClose={() => { if (!props.busy) props.onClose(); }}>
    <GestureHandlerRootView style={{ flex: 1 }}><SafeAreaProvider><Panel {...props} unmount={unmount} /></SafeAreaProvider></GestureHandlerRootView>
  </Modal>;
}

function Panel({ open, title, onClose, busy, children, unmount }: Props & { unmount: () => void }) {
  const { height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const y = useSharedValue(height);
  useEffect(() => {
    if (open) { y.set(withSpring(0, motion.spring)); return; }
    y.set(withTiming(height, { duration: 230 }));
    // A timer, not the animation callback: an interrupted animation must never leave an invisible sheet over the app.
    const timer = setTimeout(unmount, 240);
    return () => clearTimeout(timer);
  }, [open, height, unmount, y]);
  const drag = Gesture.Pan().enabled(!busy)
    .onUpdate(event => { y.set(Math.max(0, event.translationY)); })
    .onEnd(event => {
      if (event.translationY > 130 || event.velocityY > 900) scheduleOnRN(onClose);
      else y.set(withSpring(0, motion.spring));
    });
  const panel = useAnimatedStyle(() => ({ transform: [{ translateY: Math.max(0, y.value) }] }));
  const shade = useAnimatedStyle(() => ({ opacity: 1 - Math.min(1, y.value / height) }));
  return <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1, justifyContent: 'flex-end' }}>
    <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: '#07040ccc' }, shade]} />
    <Animated.View accessibilityViewIsModal style={[sheet.panel, { maxHeight: height - insets.top - 12 }, panel]}>
      <GestureDetector gesture={drag}>
        <View style={sheet.top}>
          <View style={sheet.grip} />
          <View style={sheet.heading}>
            <Text accessibilityRole="header" numberOfLines={1} style={[type.title, { flex: 1 }]}>{title}</Text>
            <IconButton icon="close" label="Close" disabled={busy} onPress={onClose} />
          </View>
        </View>
      </GestureDetector>
      <ScrollView keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets={false}
        contentContainerStyle={[sheet.content, { paddingBottom: Math.max(insets.bottom, 16) + 12 }]}>{children}</ScrollView>
    </Animated.View>
  </KeyboardAvoidingView>;
}

const sheet = StyleSheet.create({
  panel: { width: '100%', maxWidth: 640, alignSelf: 'center', flexShrink: 1, borderTopLeftRadius: radius.sheet, borderTopRightRadius: radius.sheet, backgroundColor: colors.panel, borderWidth: 1, borderBottomWidth: 0, borderColor: colors.glassEdge, overflow: 'hidden' },
  top: { paddingHorizontal: gutter, paddingTop: 10, paddingBottom: 12, gap: 12 },
  grip: { alignSelf: 'center', width: 40, height: 5, borderRadius: 3, backgroundColor: colors.border },
  heading: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  content: { paddingHorizontal: gutter, paddingTop: 6, gap: 20 },
});

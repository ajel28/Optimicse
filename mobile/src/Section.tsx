import { useCallback, type PropsWithChildren } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import Animated, { useAnimatedScrollHandler, useSharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useScene } from './Scene';
import { gutter, navClearance, type } from './theme';

type Props = PropsWithChildren<{ screen: 'index' | 'training' | 'plan' | 'drills' | 'profile'; title?: string }>;

/** One scrolling page over the shared scene. Pages have no background of their own. */
export default function Section({ screen, title, children }: Props) {
  const insets = useSafeAreaInsets();
  const { scroll, show } = useScene();
  const offset = useSharedValue(0);
  const onScroll = useAnimatedScrollHandler(event => {
    offset.set(event.contentOffset.y);
    scroll.set(event.contentOffset.y);
  });
  useFocusEffect(useCallback(() => {
    show(screen);
    scroll.set(offset.value);
  }, [offset, screen, scroll, show]));
  return <View style={{ flex: 1 }}><Animated.ScrollView onScroll={onScroll} scrollEventThrottle={16} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag"
    showsVerticalScrollIndicator={false}
    contentContainerStyle={[page.content, { paddingTop: insets.top + 18, paddingBottom: insets.bottom + navClearance }]}>
    {title && <Text accessibilityRole="header" style={[type.display, page.title]}>{title}</Text>}
    {children}
  </Animated.ScrollView>
    <View pointerEvents="none" style={[page.clock, { height: insets.top + 14 }]} />
  </View>;
}

const page = StyleSheet.create({
  // Keeps the phone's clock and battery readable while content scrolls under them.
  clock: { position: 'absolute', left: 0, right: 0, top: 0, backgroundImage: 'linear-gradient(180deg, #0c0912e6 0%, #0c091200 100%)' },
  content: { width: '100%', maxWidth: 640, alignSelf: 'center', paddingHorizontal: gutter, gap: 30, flexGrow: 1 },
  title: { paddingTop: 96 },
});

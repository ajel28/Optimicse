import { createContext, useContext, useEffect, useMemo, useState, type PropsWithChildren } from 'react';
import { Image, StyleSheet, View, useWindowDimensions } from 'react-native';
import Animated, { Extrapolation, interpolate, useAnimatedStyle, useSharedValue, withTiming, type SharedValue } from 'react-native-reanimated';
import field from '../assets/training-field.webp';
import run from '../assets/night-run.webp';
import huddle from '../assets/team-huddle.webp';
import crowd from '../assets/development-kyle.webp';
import { localDate } from '../training-api';
import { colors, motion } from './theme';

/** Daylight photos sit further back so every scene reads as the same night. */
const photos = [
  { source: field, strength: .78 }, { source: run, strength: .8 }, { source: huddle, strength: .4 }, { source: crowd, strength: .46 },
];
const photoFor: Record<string, number> = { index: 0, training: 1, plan: 2, drills: 3, profile: 1 };

type SceneValue = { scroll: SharedValue<number>; day: string; setDay: (day: string) => void; show: (screen: string) => void };
const SceneContext = createContext<SceneValue | null>(null);

/** The scroll position behind the photo, and the calendar day everyone is looking at, are shared by all tabs. */
export function useScene() {
  const value = useContext(SceneContext);
  if (!value) throw new Error('useScene must be used inside Scene.');
  return value;
}

function Photo({ index, active, scroll }: { index: number; active: boolean; scroll: SharedValue<number> }) {
  const { height } = useWindowDimensions();
  const { source, strength } = photos[index];
  const shown = useSharedValue(active ? 1 : 0);
  useEffect(() => { shown.value = withTiming(active ? 1 : 0, { ...motion.settle, duration: 620 }); }, [active, shown]);
  const style = useAnimatedStyle(() => ({
    opacity: shown.value * strength * interpolate(scroll.value, [0, 420], [1, .3], Extrapolation.CLAMP),
    transform: [
      { translateY: interpolate(scroll.value, [-200, 0, 700], [30, 0, -120], Extrapolation.CLAMP) },
      { scale: interpolate(scroll.value, [-240, 0], [1.18, 1.02], Extrapolation.CLAMP) },
    ],
  }));
  return <Animated.View style={[scene.photo, { height: height * .74 }, style]}>
    <Image source={source} resizeMode="cover" accessibilityIgnoresInvertColors style={scene.image} />
    <View style={scene.fade} />
  </Animated.View>;
}

export default function Scene({ children }: PropsWithChildren) {
  const scroll = useSharedValue(0);
  const [screen, show] = useState('index');
  const [day, setDay] = useState(localDate);
  const value = useMemo(() => ({ scroll, day, setDay, show }), [day, scroll]);
  return <SceneContext.Provider value={value}>
    <View style={{ flex: 1, backgroundColor: colors.base }}>
      <View pointerEvents="none" style={[StyleSheet.absoluteFill, { overflow: 'hidden' }]} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
        {photos.map((_, index) => <Photo key={index} index={index} active={photoFor[screen] === index} scroll={scroll} />)}
        <View style={scene.violet} />
      </View>
      {children}
    </View>
  </SceneContext.Provider>;
}

const scene = StyleSheet.create({
  photo: { position: 'absolute', left: 0, right: 0, top: 0 },
  image: { width: '100%', height: '100%' },
  fade: { ...StyleSheet.absoluteFill, backgroundImage: `linear-gradient(180deg, #0c091299 0%, #0c091233 24%, #0c0912b3 58%, ${colors.base} 97%)` },
  violet: { ...StyleSheet.absoluteFill, backgroundImage: 'linear-gradient(200deg, #7443a042 0%, #7443a000 46%)' },
});

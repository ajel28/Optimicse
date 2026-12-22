import { Suspense, lazy } from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import brandMark from './assets/brand-mark.webp';
import Section from './src/Section';
import { authReady } from './src/auth-ready';
import { colors, type } from './src/theme';
import { Loading, Prompt } from './src/ui/controls';

const NativeAccountEntry = lazy(() => import('./AccountEntry'));

function Welcome() {
  return <View style={styles.welcome}>
    <Text accessibilityRole="header" style={[type.display, styles.headline]}>Train with intent.</Text>
    <Text style={[type.body, styles.intro]}>Log your work, follow your coach’s plan, and see what to do next.</Text>
  </View>;
}

export default function Home() {
  return <Section screen="index">
    <View style={styles.brandRow}>
      <Image source={brandMark} style={styles.mark} accessibilityIgnoresInvertColors />
      <Text style={type.heading}>OptimiCSe</Text>
    </View>
    {authReady
      ? <Suspense fallback={<Loading label="Loading account" />}><NativeAccountEntry welcome={<Welcome />} /></Suspense>
      : <>
        <Welcome />
        <Prompt title="Sign-in needs the development build" detail="Open the OptimiCSe development build to sign in and see your training." />
      </>}
  </Section>;
}

const styles = StyleSheet.create({
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  mark: { width: 34, height: 34 },
  welcome: { flexGrow: 1, minHeight: 440, justifyContent: 'flex-end', gap: 14 },
  headline: { fontSize: 64, lineHeight: 61, letterSpacing: -3.4 },
  intro: { color: colors.text, fontSize: 18, lineHeight: 26, maxWidth: 320 },
});

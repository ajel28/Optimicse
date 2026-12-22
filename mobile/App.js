import { Suspense, lazy } from 'react';
import { ActivityIndicator, Image, ScrollView, StyleSheet, Text, TurboModuleRegistry, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import brandMark from './assets/brand-mark.webp';
import trainingField from './assets/training-field.webp';

const NativeAccountEntry = lazy(() => import('./AccountEntry'));
export const colors = {
  base: '#0c0912',
  panel: '#17121f',
  border: '#392c4b',
  primary: '#c7a2ff',
  text: '#f5efff',
  muted: '#d0c5df',
  success: '#a4d6bc',
};

function Welcome() {
  return <View style={styles.hero}>
    <Image source={trainingField} style={styles.heroImage} accessibilityIgnoresInvertColors />
    <View style={styles.heroShade} />
    <View style={styles.heroCopy}>
      <Text style={styles.eyebrow}>For athletes and coaches</Text>
      <Text accessibilityRole="header" style={styles.heading}>Train with intent.</Text>
      <Text style={styles.heroDescription}>Track your work, follow your plan, and find your next focus.</Text>
    </View>
  </View>;
}

export default function Home() {
  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={styles.safeArea}>
      <StatusBar style="light" />
      <ScrollView keyboardDismissMode="on-drag" keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
        <View style={styles.header}>
          <Image source={brandMark} style={styles.mark} accessibilityIgnoresInvertColors />
          <Text style={styles.brand}>OptimiCSe</Text>
        </View>

        {TurboModuleRegistry.get('A0Auth0') ? (
          <Suspense fallback={<ActivityIndicator color={colors.primary} />}>
            <NativeAccountEntry styles={styles} colors={colors} welcome={<Welcome />} />
          </Suspense>
        ) : (
          <>
            <Welcome />
            <View style={styles.statusCard}>
              <Text accessibilityRole="header" style={styles.featureTitle}>Your account</Text>
              <Text style={styles.description}>Open the OptimiCSe development build to sign in and see your training insights.</Text>
            </View>
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

export const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: colors.base },
  content: { width: '100%', maxWidth: 640, alignSelf: 'center', paddingHorizontal: 20, paddingBottom: 100 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 14 },
  mark: { width: 32, height: 32 },
  brand: { color: colors.text, fontSize: 20, fontWeight: '700' },
  hero: { minHeight: 292, justifyContent: 'flex-end', overflow: 'hidden', borderRadius: 18, borderWidth: 1, borderColor: colors.border, marginBottom: 16, backgroundColor: colors.panel },
  heroImage: { ...StyleSheet.absoluteFill, width: '100%', height: '100%' },
  heroShade: { ...StyleSheet.absoluteFill, backgroundColor: '#0d0b1382' },
  heroCopy: { padding: 20, gap: 8 },
  eyebrow: { fontSize: 13, fontWeight: '700', letterSpacing: 1.1, textTransform: 'uppercase', color: colors.primary },
  heading: { fontSize: 38, fontWeight: '700', letterSpacing: -1.2, color: colors.text },
  heroDescription: { color: colors.text, fontSize: 17, lineHeight: 24 },
  feature: { paddingVertical: 14, gap: 4, borderBottomWidth: 1, borderColor: colors.border },
  featureTitle: { color: colors.text, fontSize: 18, fontWeight: '700' },
  description: { color: colors.muted, fontSize: 15, lineHeight: 22 },
  statusCard: { padding: 16, marginTop: 20, borderRadius: 16, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.panel, gap: 5 },
  accountButton: { minHeight: 44, paddingHorizontal: 14, marginTop: 5, borderRadius: 12, justifyContent: 'center', alignItems: 'center', backgroundColor: colors.primary },
  accountButtonLabel: { color: colors.base, fontWeight: '700', fontSize: 16 },
  disabled: { opacity: 0.5 },
  choiceRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 5 },
  choice: { minHeight: 44, paddingHorizontal: 11, borderWidth: 1, borderColor: colors.border, borderRadius: 10, justifyContent: 'center' },
  selectedChoice: { borderColor: colors.primary },
  choiceText: { color: colors.text, fontSize: 15 },
  input: { minHeight: 44, color: colors.text, backgroundColor: colors.base, borderColor: colors.border, borderWidth: 1, borderRadius: 10, paddingHorizontal: 10, marginBottom: 7 },
  errorText: { color: '#f1a6a2', marginTop: 6 },
  statusRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  connected: { color: colors.success },
  retry: { minHeight: 44, alignSelf: 'flex-start', justifyContent: 'center' },
  retryLabel: { color: colors.primary, fontSize: 15, fontWeight: '700' },
});

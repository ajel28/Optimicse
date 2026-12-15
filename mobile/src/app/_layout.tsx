import { Suspense, lazy, type PropsWithChildren } from 'react';
import { ActivityIndicator, TurboModuleRegistry, View } from 'react-native';
import { NativeTabs } from 'expo-router/native-tabs';
import { authClientId, authDomain } from '../../account-api';
import { colors } from '../../App';

const SessionProvider = lazy(() => import('../SessionProvider'));
const tabs = [
  { name: 'index', label: 'Home', sf: 'house.fill', md: 'home' },
  { name: 'training', label: 'Training', sf: 'waveform.path.ecg', md: 'monitor_heart' },
  { name: 'plan', label: 'Plan', sf: 'calendar', md: 'calendar_month' },
  { name: 'drills', label: 'Drills', sf: 'scope', md: 'target' },
  { name: 'profile', label: 'Profile', sf: 'person.crop.circle', md: 'person' },
] as const;

function Session({ children }: PropsWithChildren) {
  if (!TurboModuleRegistry.get('A0Auth0') || !authDomain || !authClientId) return children;
  return <Suspense fallback={<View style={{ flex: 1, backgroundColor: colors.base, justifyContent: 'center' }}>
    <ActivityIndicator color={colors.primary} />
  </View>}>
    <SessionProvider domain={authDomain} clientId={authClientId}>{children}</SessionProvider>
  </Suspense>;
}

export default function Layout() {
  return <Session>
    <NativeTabs tintColor={colors.primary} backgroundColor={colors.panel}
      labelStyle={{ default: { color: colors.muted }, selected: { color: colors.primary } }}
      iconColor={{ default: colors.muted, selected: colors.primary }}
      disableTransparentOnScrollEdge minimizeBehavior="never">
      {tabs.map(({ name, label, sf, md }) =>
        <NativeTabs.Trigger key={name} name={name} contentStyle={{ backgroundColor: colors.base }}>
          <NativeTabs.Trigger.Icon sf={sf} md={md} />
          <NativeTabs.Trigger.Label>{label}</NativeTabs.Trigger.Label>
        </NativeTabs.Trigger>)}
    </NativeTabs>
  </Session>;
}

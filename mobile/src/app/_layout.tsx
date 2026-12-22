import { Suspense, lazy, type PropsWithChildren } from 'react';
import { StatusBar } from 'expo-status-bar';
import { Tabs } from 'expo-router/js-tabs';
import { DarkTheme, ThemeProvider } from 'expo-router/react-navigation';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { authClientId, authDomain } from '../../account-api';
import { authReady } from '../auth-ready';
import Scene from '../Scene';
import TabBar from '../TabBar';
import { colors } from '../theme';

const SessionProvider = lazy(() => import('../SessionProvider'));
// Screens are see-through: the scene behind them stays put while tabs change.
const theme = { ...DarkTheme, colors: { ...DarkTheme.colors, primary: colors.primary, background: 'transparent', card: 'transparent', text: colors.text } };

function Session({ children }: PropsWithChildren) {
  if (!authReady || !authDomain || !authClientId) return children;
  return <Suspense fallback={null}>
    <SessionProvider domain={authDomain} clientId={authClientId}>{children}</SessionProvider>
  </Suspense>;
}

export default function Layout() {
  return <GestureHandlerRootView style={{ flex: 1, backgroundColor: colors.base }}>
    <StatusBar style="light" />
    <ThemeProvider value={theme}>
      <Scene>
        <Session>
          <Tabs tabBar={props => <TabBar {...props} />}
            screenOptions={{ headerShown: false, animation: 'shift', sceneStyle: { backgroundColor: 'transparent' } }}>
            <Tabs.Screen name="index" options={{ title: 'Home' }} />
            <Tabs.Screen name="training" options={{ title: 'Training' }} />
            <Tabs.Screen name="plan" options={{ title: 'Plan' }} />
            <Tabs.Screen name="drills" options={{ title: 'Drills' }} />
            <Tabs.Screen name="profile" options={{ title: 'Profile' }} />
          </Tabs>
        </Session>
      </Scene>
    </ThemeProvider>
  </GestureHandlerRootView>;
}

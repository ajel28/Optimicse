import { lazy, Suspense } from 'react';
import { ActivityIndicator, Text, TurboModuleRegistry } from 'react-native';
import { authAudience, authClientId, authDomain } from '../../account-api';
import { colors, styles } from '../../App';
import Section from '../Section';

const PlanWorkspace = lazy(() => import('../PlanWorkspace'));

export default function Plan() {
  return <Section title="Weekly plan">
    {TurboModuleRegistry.get('A0Auth0') && authDomain && authClientId && authAudience
      ? <Suspense fallback={<ActivityIndicator color={colors.primary} />}><PlanWorkspace /></Suspense>
      : <Text style={styles.description}>Open the configured development build to view your team plan.</Text>}
  </Section>;
}

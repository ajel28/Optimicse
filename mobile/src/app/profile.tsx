import { lazy, Suspense } from 'react';
import { ActivityIndicator, Text, TurboModuleRegistry } from 'react-native';
import { authAudience, authClientId, authDomain } from '../../account-api';
import { colors, styles } from '../../App';
import Section from '../Section';

const ProfileWorkspace = lazy(() => import('../ProfileWorkspace'));

export default function Profile() {
  return <Section title="Profile">
    {TurboModuleRegistry.get('A0Auth0') && authDomain && authClientId && authAudience
      ? <Suspense fallback={<ActivityIndicator color={colors.primary} />}><ProfileWorkspace /></Suspense>
      : <Text style={styles.description}>Open the configured development build to view your profile.</Text>}
  </Section>;
}

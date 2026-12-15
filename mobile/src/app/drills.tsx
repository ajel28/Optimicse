import { lazy, Suspense } from 'react';
import { ActivityIndicator, Text, TurboModuleRegistry } from 'react-native';
import { authClientId, authDomain } from '../../account-api';
import Section from '../Section';
import { colors, styles } from '../../App';

const Library = lazy(() => import('../DrillLibrary'));
export default function Drills() {
  return TurboModuleRegistry.get('A0Auth0') && authClientId && authDomain
    ? <Suspense fallback={<ActivityIndicator color={colors.primary} />}><Library /></Suspense>
    : <Section title="Development lab"><Text style={styles.description}>Open the development build to use your saved library.</Text></Section>;
}

import { lazy, Suspense } from 'react';
import { ActivityIndicator, Text, TurboModuleRegistry } from 'react-native';
import { authClientId, authDomain } from '../account-api';
import { colors, styles } from '../App';
import Section from './Section';

const Records = lazy(() => import('./Records'));
export type WorkspaceSection = 'Training' | 'Plan';

export default function Workspace({ section }: { section: WorkspaceSection }) {
  return <Section title={section === 'Training' ? 'Training log' : 'Weekly plan'}>
    {TurboModuleRegistry.get('A0Auth0') && authDomain && authClientId ?
      <Suspense fallback={<ActivityIndicator color={colors.primary} />}>
        <Records section={section} />
      </Suspense> :
      <Text style={styles.description}>Open the development build to view your account.</Text>}
  </Section>;
}

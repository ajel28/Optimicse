import { lazy, Suspense } from 'react';
import { authReady } from '../auth-ready';
import Section from '../Section';
import { Loading, Prompt } from '../ui/controls';

const ProfileWorkspace = lazy(() => import('../ProfileWorkspace'));

export default function Profile() {
  return <Section screen="profile" title="Profile">
    {authReady ? <Suspense fallback={<Loading />}><ProfileWorkspace /></Suspense>
      : <Prompt title="Your profile needs an account" detail="Open the OptimiCSe development build to sign in." />}
  </Section>;
}

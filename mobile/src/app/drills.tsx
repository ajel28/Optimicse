import { lazy, Suspense } from 'react';
import { authReady } from '../auth-ready';
import Section from '../Section';
import { Loading, Prompt } from '../ui/controls';

const DrillLibrary = lazy(() => import('../DrillLibrary'));

export default function Drills() {
  return <Section screen="drills" title="Drills">
    {authReady ? <Suspense fallback={<Loading />}><DrillLibrary /></Suspense>
      : <Prompt title="Your drill library needs an account" detail="Open the OPTIMICSE development build to sign in." />}
  </Section>;
}

import { lazy, Suspense } from 'react';
import { authReady } from '../auth-ready';
import Section from '../Section';
import { Loading, Prompt } from '../ui/controls';

const PlanWorkspace = lazy(() => import('../PlanWorkspace'));

export default function Plan() {
  return <Section screen="plan" title="Plan">
    {authReady ? <Suspense fallback={<Loading />}><PlanWorkspace /></Suspense>
      : <Prompt title="Your plan needs an account" detail="Open the OPTIMICSE development build to sign in." />}
  </Section>;
}

import { lazy, Suspense } from 'react';
import { authReady } from '../auth-ready';
import Section from '../Section';
import { Loading, Prompt } from '../ui/controls';

const Log = lazy(() => import('../Training'));

export default function Training() {
  return <Section screen="training" title="Training">
    {authReady ? <Suspense fallback={<Loading />}><Log /></Suspense>
      : <Prompt title="Your training needs an account" detail="Open the OptimiCSe development build to sign in." />}
  </Section>;
}

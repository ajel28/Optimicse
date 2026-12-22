import test from 'node:test';
import assert from 'node:assert/strict';
import { fixture } from './helpers.js';
import configure from '../mobile/app.config.js';

test('release config rejects missing settings and simulator origins', t => {
  const env = {...process.env, OPTIMICSE_RELEASE:'1', EXPO_PUBLIC_AUTH0_DOMAIN:'example.com',
    EXPO_PUBLIC_AUTH0_AUDIENCE:'test', EXPO_PUBLIC_AUTH0_CLIENT_ID:'native'};
  const original = process.env; process.env = env; t.after(() => { process.env = original; });
  const config = () => configure({config:{}});
  for (const url of ['http://127.0.0.1:3001','https://localhost','https://example.com/path']) {
    env.EXPO_PUBLIC_API_URL = url;
    assert.throws(config, /HTTPS API origin/);
  }
  env.EXPO_PUBLIC_API_URL = 'https://example.com';
  assert.doesNotThrow(config);
  delete env.EXPO_PUBLIC_AUTH0_CLIENT_ID;
  assert.throws(config, /AUTH0_CLIENT_ID/);
});

test('retry after a lost acknowledgement preserves one session and rejects conflicting changes', async t => {
  const f = await fixture();
  t.after(f.close);
  process.env.EXPO_PUBLIC_API_URL = f.base;
  const { persistSession } = await import('../mobile/training-api.js');
  const credentials = async () => ({accessToken:'player'});
  const draft = {id:'retry-session', date:'2026-11-10', sport:'Soccer', duration:45, visibility:'private'};
  await f.request('/api/account', {method:'POST', body:{role:'player'}});
  await f.request('/api/state', {method:'PUT', body:{sessions:[]}});
  const send = globalThis.fetch;
  let writes = 0;
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    const response = await send(url, options);
    if (options?.method === 'PUT' && ++writes === 1 && response.ok) {
      await response.text();
      throw new Error('lost acknowledgement');
    }
    return response;
  });
  await assert.rejects(persistSession(credentials, draft, null), /lost acknowledgement/);
  await persistSession(credentials, draft, null);
  await assert.rejects(persistSession(credentials, {...draft, duration:60}, null), /changed on another device/);
  const {result} = await f.request('/api/state');
  assert.equal(writes, 1);
  assert.deepEqual(result.data.sessions.map(s => [s.id,s.duration]), [[draft.id,45]]);
});

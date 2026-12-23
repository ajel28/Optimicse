/** Reads and writes the signed-in account. The app writes to the same record, so every save starts from the server's copy. */
import { request } from './api.js';
import { getState, setState } from './state.js';

async function fetchAccount() {
  try {
    const { data, etag } = await request('/api/state', { withMeta: true });
    return { data: data.data, etag: etag || `"${data.updatedAt}"` };
  } catch (error) {
    if (error.status === 404) return null;
    throw error;
  }
}

const same = sub => getState().user?.sub === sub;

export async function loadAccount() {
  const sub = getState().user?.sub;
  const account = await fetchAccount();
  if (account && same(sub)) {
    // Team membership comes from the team endpoints.
    const { team, roster, sharedSessions, plans, ...own } = account.data;
    setState(own);
  }
  return Boolean(account);
}

/** Saves only the fields that `change` returns, leaving sessions and everything else the app owns alone. */
export async function saveAccount(change) {
  const sub = getState().user?.sub;
  for (let attempt = 0; ; attempt++) {
    const account = await fetchAccount();
    if (!same(sub)) throw new Error('This account changed. Please try again.');
    const patch = change(account?.data || {});
    try {
      await request('/api/state', { method: 'PUT', body: patch, headers: account ? { 'If-Match': account.etag } : {} });
      if (same(sub)) setState(patch);
      return;
    } catch (error) {
      if (attempt || error.status !== 409 || !/another device/i.test(error.message)) throw error;
    }
  }
}

/** Gives a new account its first saved record, with the name chosen at sign-up and anything only this browser holds. */
export async function createAccount({ name = '', username = '' } = {}) {
  const { profile, sessions, wellness, drills, meals, selectedSport } = getState();
  const [firstName = '', ...rest] = name.trim().split(/\s+/);
  const first = profile || { firstName, lastName: rest.join(' '), username };
  const body = { profile: first, sessions, wellness, drills, meals, selectedSport };
  try {
    await request('/api/state', { method: 'PUT', body });
  } catch (error) {
    // Someone may have taken the username since the form was checked. It can be chosen again in Profile.
    if (error.status !== 409) throw error;
    first.username = '';
    await request('/api/state', { method: 'PUT', body });
  }
  setState({ profile: first });
}

export const apiUrl = process.env.EXPO_PUBLIC_API_URL || 'http://127.0.0.1:3001';
export const authDomain = process.env.EXPO_PUBLIC_AUTH0_DOMAIN;
export const authClientId = process.env.EXPO_PUBLIC_AUTH0_CLIENT_ID;
export const authAudience = process.env.EXPO_PUBLIC_AUTH0_AUDIENCE;
export const authOptions = { customScheme: 'optimicse-auth' };

class ApiError extends Error {
  /** @param {number} status @param {string} message */
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

/**
 * @param {() => Promise<{ accessToken: string }>} getCredentials
 * @param {string} path
 * @param {{method?: string, body?: object, headers?: Record<string, string>}} [options]
 */
export async function request(getCredentials, path, { method = 'GET', body, headers } = {}) {
  const { accessToken } = await getCredentials();
  const response = await fetch(new URL(path, apiUrl).href, {
    method,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      ...(body && { 'Content-Type': 'application/json' }),
      ...headers,
    },
    ...(body && { body: JSON.stringify(body) }),
  });
  const payload = await response.json();
  if (!response.ok) throw new ApiError(response.status, payload.error || 'Could not connect to OptimiCSe.');
  return { payload, etag: response.headers.get('ETag') };
}

/** @param {Parameters<typeof request>[0]} getCredentials */
export async function loadAccount(getCredentials) {
  const { payload } = await request(getCredentials, '/api/account');
  return payload.role;
}

/** @param {Parameters<typeof request>[0]} getCredentials @param {'player' | 'coach'} role */
export async function enrollAccount(getCredentials, role) {
  const { payload } = await request(getCredentials, '/api/account', { method: 'POST', body: { role } });
  return payload.role;
}

/** Deletes the login and everything saved with it. @param {Parameters<typeof request>[0]} getCredentials */
export async function deleteAccount(getCredentials) {
  await request(getCredentials, '/api/account', { method: 'DELETE' });
}

/** @param {Parameters<typeof request>[0]} getCredentials */
export async function loadPreferences(getCredentials) {
  try {
    const { payload, etag } = await request(getCredentials, '/api/state');
    return { data: payload.data, etag };
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) return { data: {}, etag: null };
    throw error;
  }
}

/** @param {Parameters<typeof request>[0]} getCredentials */
export async function loadTeam(getCredentials) {
  const { payload } = await request(getCredentials, '/api/teams/current');
  return payload.team;
}

/**
 * @param {Parameters<typeof request>[0]} getCredentials
 * @param {{role: 'player' | 'coach', sport: string, minutes: number, teamInput: string}} input
 */
export async function completeSetup(getCredentials, { role, sport, minutes, teamInput }) {
  let team = await loadTeam(getCredentials);
  if (teamInput && !team) {
    const coach = role === 'coach';
    try {
      const { payload } = await request(getCredentials, coach ? '/api/teams' : '/api/teams/join', {
        method: 'POST',
        body: coach ? { name: teamInput, sport } : { code: teamInput },
      });
      team = payload.team;
    } catch (error) {
      if (!(error instanceof ApiError) || error.status !== 409) throw error;
      team = await loadTeam(getCredentials);
      if (!team) throw error;
    }
  }

  const { etag } = await loadPreferences(getCredentials);
  await request(getCredentials, '/api/state', {
    method: 'PUT',
    body: { selectedSport: sport, trainingGoalMinutes: minutes },
    headers: etag ? { 'If-Match': etag } : undefined,
  });
  return team;
}

/** @param {Parameters<typeof request>[0]} getCredentials */
export async function loadWeeklyPlan(getCredentials) {
  const role = await loadAccount(getCredentials);
  if (role === 'coach') {
    const team = await loadTeam(getCredentials);
    if (!team) return null;
    const { payload } = await request(getCredentials, '/api/teams/' + encodeURIComponent(team.id) + '/plan');
    return payload.plan;
  }
  if (role !== 'player') return null;
  const { payload } = await request(getCredentials, '/api/plans');
  return payload.plans[0] || null;
}

/**
 * @param {Parameters<typeof request>[0]} getCredentials
 * @param {{ id: string, date: string, duration: number, sport: string }} session
 */
export async function saveTrainingSession(getCredentials, session) {
  for (let attempt = 0; ; attempt++) {
    const { data, etag } = await loadPreferences(getCredentials);
    const sessions = data.sessions || [];
    if (sessions.some(/** @param {{ id: string }} item */ item => item.id === session.id)) return;
    if (!etag) throw new Error('Finish account setup before logging a session.');
    try {
      await request(getCredentials, '/api/state', {
        method: 'PUT', headers: { 'If-Match': etag },
        body: { sessions: [{ ...session, visibility: 'private' }, ...sessions] },
      });
      return;
    } catch (error) {
      if (!(error instanceof ApiError && error.status === 409) || attempt >= 2) throw error;
    }
  }
}

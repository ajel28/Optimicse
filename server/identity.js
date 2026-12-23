/**
 * Deletes a person's Auth0 login. Returns null when the server has no Management API credentials.
 * Getting the token is a separate first step, so a broken setup is found before any data is deleted.
 */
export function createIdentityRemoval({ domain, clientId, clientSecret, send = fetch }) {
  if (!clientId || !clientSecret) return null;
  const api = `https://${domain}/api/v2/`;
  return async () => {
    const response = await send(`https://${domain}/oauth/token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ grant_type: 'client_credentials', client_id: clientId, client_secret: clientSecret, audience: api }),
      signal: AbortSignal.timeout(10000),
    });
    if (!response.ok) throw new Error(`Auth0 token request failed (${response.status}).`);
    const { access_token: token, scope = '' } = await response.json();
    if (!token || !scope.split(' ').includes('delete:users')) throw new Error('The Auth0 application needs the delete:users permission.');
    return async sub => {
      const result = await send(`${api}users/${encodeURIComponent(sub)}`, {
        method: 'DELETE', headers: { Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(10000),
      });
      // Already gone counts as done, so a retry can finish.
      if (!result.ok && result.status !== 404) throw new Error(`Auth0 user deletion failed (${result.status}).`);
    };
  };
}

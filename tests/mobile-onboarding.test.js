import assert from 'node:assert/strict';
import test from 'node:test';
import { fixture } from './helpers.js';

test('mobile onboarding enrolls both roles and can retry without duplicating a team', async (t) => {
  const { base, close, request } = await fixture();
  t.after(close);
  process.env.EXPO_PUBLIC_API_URL = base;
  const {
    completeSetup, enrollAccount, loadAccount, loadPreferences, loadTeam,
  } = await import('../mobile/account-api.js');
  const coach = async () => ({ accessToken: 'coach' });
  const player = async () => ({ accessToken: 'player' });

  assert.equal(await loadAccount(coach), null);
  assert.equal(await enrollAccount(coach, 'coach'), 'coach');
  assert.equal(await enrollAccount(player, 'player'), 'player');
  await assert.rejects(enrollAccount(player, 'coach'), { status: 409 });
  await assert.rejects(loadAccount(async () => ({ accessToken: 'invalid' })), { status: 401 });

  const team = await completeSetup(coach, {
    role: 'coach', sport: 'Soccer', minutes: 150, teamInput: 'Development Team',
  });
  assert.match(team.joinCode, /^[A-Z0-9]{6}$/);
  const coachRetry = await completeSetup(coach, {
    role: 'coach', sport: 'Soccer', minutes: 150, teamInput: 'Development Team',
  });
  assert.equal(coachRetry.id, team.id);

  await assert.rejects(completeSetup(player, {
    role: 'player', sport: 'Soccer', minutes: 90, teamInput: '!!!!!!',
  }), { status: 400 });
  assert.deepEqual((await loadPreferences(player)).data, {});

  const joined = await completeSetup(player, {
    role: 'player', sport: 'Soccer', minutes: 90, teamInput: team.joinCode,
  });
  assert.equal(joined.id, team.id);
  assert.equal(joined.joinCode, undefined);
  assert.equal((await loadPreferences(player)).data.trainingGoalMinutes, 90);
  assert.equal((await loadPreferences(coach)).data.trainingGoalMinutes, 150);
  assert.equal((await loadTeam(player)).id, team.id);
  const roster = await request('/api/teams/current', { token: 'coach' });
  assert.equal(roster.result.roster.length, 1);
});

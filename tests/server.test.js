import test from 'node:test';
import assert from 'node:assert/strict';
import { fixture } from './helpers.js';

const session=(id,visibility='private')=>({id,date:'2026-11-10',sport:'Soccer',distance:5,duration:45,visibility});

test('account, team, state and plan boundaries',async t=>{
  const f=await fixture();t.after(f.close);const {request}=f;
  await t.test('anonymous and invalid tokens are rejected',async()=>{
    assert.equal((await request('/api/state',{token:null})).status,401);
    assert.equal((await request('/api/state',{token:'invalid'})).status,401);
  });
  for(const [token,role] of [['coach','coach'],['other','coach'],['player','player'],['player2','player']])assert.equal((await request('/api/account',{token,method:'POST',body:{role}})).status,200);
  await t.test('a saved account role cannot be changed by the browser',async()=>{
    assert.equal((await request('/api/account',{method:'POST',body:{role:'coach'}})).status,409);
    assert.equal((await request('/api/teams',{method:'POST',body:{name:'Not allowed'}})).status,403);
  });
  await t.test('session schema rejects invalid numbers without changing saved history',async()=>{
    assert.equal((await request('/api/state',{method:'PUT',body:{sessions:[{...session('bad'),distance:-1}]}})).status,400);
    assert.equal((await request('/api/state',{method:'PUT',body:{sessions:[{...session('bad'),heartAvg:210,heartMax:100}]}})).status,400);
  });
  const created=await request('/api/teams',{token:'coach',method:'POST',body:{name:'Test team',sport:'Soccer'}});
  assert.equal(created.status,200);const team=created.result.team;
  await t.test('code lookup discloses no roster, coach identity or code',async()=>{
    const lookup=await request(`/api/teams/lookup?code=${team.joinCode}`);
    assert.deepEqual(Object.keys(lookup.result.team).sort(),['hasCode','id','name','sport']);
  });
  for(const token of ['player','player2'])assert.equal((await request('/api/teams/join',{token,method:'POST',body:{code:team.joinCode,player:{sub:'forged',firstName:'Forged'}}})).status,200);
  assert.equal((await request('/api/state',{method:'PUT',body:{profile:{username:'athlete1',firstName:'Alex'},sessions:[session('private'),session('shared','shared')],meals:{targets:{calories:2500},meals:[]},settings:{optoEnabled:true},trainingGoalMinutes:180}})).status,200);
  await t.test('only the team coach sees shared sessions; private sessions stay private',async()=>{
    const list=await request(`/api/teams/${team.id}/sessions`,{token:'coach'});
    assert.deepEqual(list.result.sessions.map(s=>s.id),['shared']);
    assert.equal(list.result.sessions[0].playerSub,'player');
    assert.equal((await request(`/api/teams/${team.id}/sessions`,{token:'other'})).status,403);
    assert.equal((await request(`/api/teams/${team.id}/sessions`)).status,403);
    assert.equal((await request(`/api/teams/${team.id}`,{token:'other'})).status,403);
  });
  await t.test('stale team confirmation cannot share a session or change its default', async () => {
    const result = await request('/api/state', { method: 'PUT', body: {
      expectedTeamId: 'previous-team', sessions: [session('stale', 'shared')], defaultVisibility: 'shared'
    } });
    assert.equal(result.status, 409);
    const saved = (await request('/api/state')).result.data;
    assert.equal(saved.sessions.some(s => s.id === 'stale'), false);
  });
  await t.test('membership and another person’s data cannot be forged through state',async()=>{
    await request('/api/state',{method:'PUT',body:{team:{id:'forged'},roster:[{sub:'forged'}],sharedSessions:[session('forged')]}});
    const saved=await request('/api/state');
    assert.equal(saved.result.data.team.id,team.id);
    assert.equal(saved.result.data.roster.some(m=>m.sub==='forged'),false);
    assert.deepEqual(saved.result.data.sharedSessions,[]);
    assert.equal(saved.result.data.meals.targets.calories,2500);
  });
  const plan={id:'plan-test',type:'block',title:'Test block',startDate:'2026-11-09',activeWeek:1,sessions:{1:[{day:'mon',intensity:'moderate'},{day:'tue',intensity:'light',playerSub:'player'}],2:[],3:[],4:[]}};
  await t.test('plans are coach-owned and delivered only to intended players',async()=>{
    assert.equal((await request(`/api/teams/${team.id}/plan`,{method:'PUT',body:{plan}})).status,403);
    assert.equal((await request(`/api/teams/${team.id}/plan`,{token:'other',method:'PUT',body:{plan}})).status,403);
    assert.equal((await request(`/api/teams/${team.id}/plan`,{token:'coach',method:'PUT',body:{plan}})).status,200);
    assert.equal((await request('/api/plans')).result.plans[0].sessions[1].length,2);
    assert.equal((await request('/api/plans',{token:'player2'})).result.plans[0].sessions[1].length,1);
    assert.equal((await request('/api/state',{method:'PUT',body:{plans:[plan]}})).status,403);
  });
  await t.test('state version conflicts preserve the existing data',async()=>{
    const current=await request('/api/state');
    assert.equal((await request('/api/state',{method:'PUT',body:{selectedSport:'Track'},headers:{'If-Match':current.headers.get('etag')}})).status,200);
    assert.equal((await request('/api/state',{method:'PUT',body:{selectedSport:'Soccer'},headers:{'If-Match':current.headers.get('etag')}})).status,409);
    assert.equal((await request('/api/state')).result.data.selectedSport,'Track');
  });
  await t.test('removing a member revokes plan and session access',async()=>{
    assert.equal((await request(`/api/teams/${team.id}/players/player`,{token:'coach',method:'DELETE'})).status,200);
    assert.deepEqual((await request('/api/plans')).result.plans,[]);
    assert.equal((await request(`/api/teams/${team.id}`)).status,403);
    assert.deepEqual((await request(`/api/teams/${team.id}/sessions`,{token:'coach'})).result.sessions,[]);
  });
  await t.test('joining another team does not transfer previously shared sessions',async()=>{
    const next=(await request('/api/teams',{token:'other',method:'POST',body:{name:'Another team'}})).result.team;
    await request('/api/teams/join',{method:'POST',body:{code:next.joinCode}});
    assert.deepEqual((await request(`/api/teams/${next.id}/sessions`,{token:'other'})).result.sessions,[]);
    const own=(await request('/api/state')).result.data;
    await request('/api/state',{method:'PUT',body:{sessions:[...own.sessions,session('new-shared','shared')]}});
    assert.deepEqual((await request(`/api/teams/${next.id}/sessions`,{token:'other'})).result.sessions.map(s=>s.id),['new-shared']);
  });
  await t.test('leaving preserves only a snapshot of sessions shared with the departing team', async () => {
    const next = (await request('/api/teams/current')).result.team;
    const leave = await request('/api/teams/leave', { method: 'POST', body: { teamId: next.id } });
    assert.equal(leave.status, 200);
    const own = (await request('/api/state')).result.data;
    await request('/api/state', { method: 'PUT', body: { sessions: [
      ...own.sessions.map(s => ({ ...s, duration: 99 })), session('later', 'private')
    ] } });
    const history = (await request('/api/teams/' + next.id + '/sessions', { token: 'other' })).result.sessions;
    assert.deepEqual(history.map(s => [s.id, s.duration, s.archived]), [['new-shared', 45, true]]);
    assert.equal((await request('/api/teams/' + next.id + '/sessions', { token: 'coach' })).status, 403);
    const current = (await request('/api/teams/current', { token: 'other' })).result.team;
    assert.equal(current.departedSessions, undefined);
    assert.equal(current.roster.length, 0);
  });
  await t.test('drill progress writes require a player', async () => {
    const body = { drills: { saved: [], completed: ['first'] } };
    assert.equal((await request('/api/state', { token: 'coach', method: 'PUT', body })).status, 403);
    assert.equal((await request('/api/state', { method: 'PUT', body })).status, 200);
  });
  await t.test('private paths and source implementation cannot be downloaded',async()=>{
    for(const route of ['/server/server.js','/server/data.json','/server/private/models/latest.json','/.env','/package.json','/tests/server.test.js','/scripts/build-www.mjs','/data/training.csv','/models/model.json'])assert.equal((await request(route)).status,404,route);
  });
});

test('IP rate limit returns a calm 429 response',async t=>{
  const f=await fixture({rateLimits:{general:2}});t.after(f.close);
  await f.request('/api/health');await f.request('/api/health');
  const result=await f.request('/api/health');
  assert.equal(result.status,429);assert.ok(result.headers.get('retry-after'));
});

test('authenticated event stream announces changes without athlete data',async t=>{
  const f=await fixture();t.after(f.close);
  await f.request('/api/account',{method:'POST',body:{role:'player'}});
  const controller=new AbortController();
  const stream=await fetch(f.base+'/api/events',{headers:{Authorization:'Bearer player'},signal:controller.signal});
  assert.equal(stream.status,200);const reader=stream.body.getReader();
  const first=new TextDecoder().decode((await reader.read()).value);assert.match(first,/event: ready/);
  await f.request('/api/state',{method:'PUT',body:{sessions:[session('secret-private')]}});
  const change=new TextDecoder().decode((await reader.read()).value);
  assert.match(change,/"type":"state"/);assert.doesNotMatch(change,/secret-private|distance|profile/);
  controller.abort();
});

test('coach and player streams refresh authorized session and plan views', {timeout: 10000}, async t => {
  const f = await fixture();
  t.after(f.close);
  for (const token of ['coach', 'player']) {
    await f.request('/api/account', { token, method: 'POST', body: { role: token } });
  }
  const team = (await f.request('/api/teams', { token: 'coach', method: 'POST', body: { name: 'Live' } })).result.team;
  await f.request('/api/teams/join', { method: 'POST', body: { code: team.joinCode } });
  async function subscribe(token) {
    const controller = new AbortController();
    t.after(() => controller.abort());
    const response = await fetch(f.base + '/api/events', {
      headers: { Authorization: 'Bearer ' + token }, signal: controller.signal,
    });
    const reader = response.body.getReader();
    const read = async () => new TextDecoder().decode((await reader.read()).value);
    assert.match(await read(), /event: ready/);
    return read;
  }
  const coach = await subscribe('coach');
  await f.request('/api/state', { method: 'PUT', body: {
    sessions: [session('hidden'), session('visible', 'shared')]
  } });
  const change = await coach();
  assert.match(change, /"type":"team"/);
  assert.doesNotMatch(change, /hidden|visible/);
  const base = '/api/teams/' + team.id;
  const list = await f.request(base + '/sessions', { token: 'coach' });
  assert.deepEqual(list.result.sessions.map(s => s.id), ['visible']);
  const player = await subscribe('player');
  // A plan event acts as an ordered barrier for the coach stream.
  const saved = (await f.request('/api/state')).result.data.sessions;
  for (const sessions of [[session('private-only'), ...saved], saved]) {
    assert.equal((await f.request('/api/state', {method:'PUT', body:{sessions}})).status, 200);
    assert.match(await player(), /"type":"state"/);
  }
  const plan = { id:'live-plan', type:'block', title:'New plan', startDate:'2026-12-14', activeWeek:1,
    sessions:{1:[{day:'mon',intensity:'moderate'}],2:[],3:[],4:[]} };
  assert.equal((await f.request(base + '/plan', { token:'coach', method:'PUT', body:{plan} })).status, 200);
  assert.match(await player(), /"type":"plan"/);
  assert.match(await coach(), /"type":"plan"/);
  await f.request('/api/state', {method:'PUT', body:{sessions:[session('visible')]}});
  assert.match(await coach(), /"type":"team"/);
  assert.equal((await f.request('/api/plans')).result.plans[0].title, plan.title);
});

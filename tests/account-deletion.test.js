import test from 'node:test';
import assert from 'node:assert/strict';
import { fixture } from './helpers.js';
import { createIdentityRemoval } from '../server/identity.js';

const session=(id,visibility='private')=>({id,date:'2026-11-10',sport:'Soccer',duration:45,visibility});
const seconds=offset=>Math.floor(Date.now()/1000)+offset;

async function setup(t,removeIdentity=async()=>{}) {
  const removed=[];
  const tokens={coach:{sub:'coach',iat:seconds(-60)},player:{sub:'player',iat:seconds(-60)},mate:{sub:'mate',iat:seconds(-60)},again:{sub:'player',iat:seconds(60)}};
  const f=await fixture({verifyToken:async token=>tokens[token]||null,prepareIdentityRemoval:async()=>async sub=>{await removeIdentity(sub);removed.push(sub);}});
  t.after(f.close);
  for(const token of ['coach','player','mate'])await f.request('/api/account',{token,method:'POST',body:{role:token==='coach'?'coach':'player'}});
  const {team}=(await f.request('/api/teams',{token:'coach',method:'POST',body:{name:'Team'}})).result;
  for(const token of ['player','mate']) {
    await f.request('/api/teams/join',{token,method:'POST',body:{code:team.joinCode}});
    await f.request('/api/state',{token,method:'PUT',body:{sessions:[session(token+'-shared','shared'),session(token+'-private')]}});
  }
  const plan={title:'Block',startDate:'2026-11-09',sessions:{1:[{day:'mon',intensity:'hard'},{day:'tue',intensity:'light',playerSub:'player'},{day:'tue',intensity:'light',playerSub:'mate'}],2:[],3:[],4:[]}};
  await f.request(`/api/teams/${team.id}/plan`,{token:'coach',method:'PUT',body:{plan}});
  await f.request('/api/state',{token:'coach',method:'PUT',body:{plans:[plan]}});
  return {...f,team,removed};
}

test('deleting a player removes every trace and nobody else’s data',async t=>{
  const f=await setup(t);
  // Leaving first moves shared sessions into the team's own history, which must go too.
  await f.request('/api/teams/leave',{method:'POST',body:{teamId:f.team.id}});
  assert.equal((await f.request(`/api/teams/${f.team.id}/sessions`,{token:'coach'})).result.sessions.length,2);
  assert.equal((await f.request('/api/account',{method:'DELETE'})).status,200);
  assert.deepEqual(f.removed,['player']);
  const stored=f.storage.snapshot();
  assert.deepEqual(Object.keys(stored.player),['deletedAt']);
  assert.doesNotMatch(JSON.stringify({...stored,player:null}).replaceAll('"player":null',''),/"playerSub":"player"|player-shared|player-private|"sub":"player"/);
  const shared=(await f.request(`/api/teams/${f.team.id}/sessions`,{token:'coach'})).result.sessions;
  assert.deepEqual(shared.map(item=>item.id),['mate-shared']);
  assert.equal((await f.request('/api/plans',{token:'mate'})).result.plans[0].sessions[1].length,2);
});

test('a token from before the deletion cannot bring the account back, a new sign-in can start over',async t=>{
  const f=await setup(t);
  await f.request('/api/account',{method:'DELETE'});
  assert.equal((await f.request('/api/account',{method:'POST',body:{role:'player'}})).status,401);
  assert.equal((await f.request('/api/state',{method:'PUT',body:{sessions:[session('old')]}})).status,401);
  assert.equal((await f.request('/api/account',{token:'again'})).result.role,null);
  assert.equal((await f.request('/api/account',{token:'again',method:'POST',body:{role:'coach'}})).status,200);
  assert.equal((await f.request('/api/state',{token:'again',method:'PUT',body:{selectedSport:'Track'}})).status,200);
  assert.equal((await f.request('/api/state',{method:'PUT',body:{sessions:[session('old')]}})).status,401);
  await f.storage.purgeDeleted('2999-01-01');
  assert.equal((await f.request('/api/account',{token:'again'})).result.role,'coach');
});

test('deleting a coach removes the team but keeps the players',async t=>{
  const f=await setup(t);
  assert.equal((await f.request('/api/account',{token:'coach',method:'DELETE'})).status,200);
  assert.equal(await f.storage.getTeam(f.team.id),null);
  const mate=await f.request('/api/state',{token:'mate'});
  assert.equal(mate.result.data.team,null);
  assert.equal(mate.result.data.sessions.length,2);
});

test('deletion stops before touching data when sign-in removal is unavailable, and can be retried after a partial failure',async t=>{
  t.mock.method(console,'error',()=>{});
  const off=await fixture();t.after(off.close);
  await off.request('/api/account',{method:'POST',body:{role:'player'}});
  assert.equal((await off.request('/api/account',{method:'DELETE'})).status,503);
  assert.equal((await off.request('/api/account')).result.role,'player');
  assert.equal((await off.request('/api/account',{method:'DELETE',token:null})).status,401);
  let fail=true;
  const f=await setup(t,async()=>{if(fail)throw new Error('down');});
  assert.equal((await f.request('/api/account',{method:'DELETE'})).status,502);
  fail=false;
  assert.equal((await f.request('/api/account',{method:'DELETE'})).status,200);
  assert.deepEqual(f.removed,['player']);
});

test('the Auth0 client needs credentials and the right permission, and escapes the user ID',async()=>{
  assert.equal(createIdentityRemoval({domain:'t.auth0.com'}),null);
  const calls=[];
  const make=(scope,status=204)=>createIdentityRemoval({domain:'t.auth0.com',clientId:'id',clientSecret:'secret',send:async(url,options)=>{
    calls.push([options.method,url]);
    return url.endsWith('/oauth/token')?Response.json({access_token:'x',scope}):new Response(null,{status});
  }});
  await assert.rejects(make('read:users')(),/delete:users/);
  await (await make('delete:users')())('auth0|abc/1');
  assert.deepEqual(calls.at(-1),['DELETE','https://t.auth0.com/api/v2/users/auth0%7Cabc%2F1']);
  await (await make('delete:users',404)())('gone');
  const limited=await make('delete:users',429)();
  await assert.rejects(limited('auth0|a'),/429/);
});

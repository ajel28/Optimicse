import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fixture } from './helpers.js';
import { optoRoutes } from '../server/opto/routes.js';
import { engineer, FEATURE_NAMES } from '../server/opto/features.js';
import { predict } from '../server/opto/predict.js';
import { trainFile, approveModel } from '../server/opto/train.js';
import { loadApprovedModel } from '../server/opto/model.js';

function history(now=new Date()) {
  return Array.from({length:16},(_,i)=>{const day=new Date(now);day.setUTCDate(day.getUTCDate()-i*2);return{id:`session-${i}`,date:day.toISOString().slice(0,10),sport:'Soccer',distance:5,duration:45,speed:24,sprints:10,heartAvg:130,heartMax:170,visibility:'private'};});
}
async function enroll(f,token,role){assert.equal((await f.request('/api/account',{token,method:'POST',body:{role}})).status,200);}

test('Opto abstains on insufficient history, future logs and suspicious inputs',()=>{
  const now=new Date('2026-11-10T12:00:00Z');
  const sparse=predict({sessions:history(now).slice(0,2),now});
  assert.equal(sparse.state,'insufficient_data');assert.equal(sparse.remaining_sessions,4);
  const future=history(now).map(s=>({...s,date:'2027-01-01'}));
  assert.equal(predict({sessions:future,now}).state,'insufficient_data');
  const invalid=history(now);invalid[0].distance=-1;
  assert.equal(predict({sessions:invalid,now}).state,'check_entry');
  invalid[0]={...history(now)[0],distance:20,duration:1};
  assert.equal(predict({sessions:invalid,now}).state,'check_entry');
  const ready=predict({sessions:history(now),now});
  assert.equal(ready.state,'ready');assert.equal(ready.source,'rules');assert.equal(ready.confidence,'low');assert.match(ready.guidance,/not medical advice/);
  assert.equal(engineer(history(now),{now}).values.every(Number.isFinite),true);
  const values=FEATURE_NAMES.map(()=>0);
  const uncertain={sports:['Soccer'],model_version:'opto-test',weights:values,means:values,scales:values.map(()=>1),minimums:values.map(()=>-100000),maximums:values.map(()=>100000),bias:0};
  assert.equal(predict({sessions:history(now),now,model:uncertain}).state,'low_confidence');
  const local=engineer([{...history(now)[0],date:'2026-11-10'},{...history(now)[1],date:'2026-11-11'}],{now:new Date('2026-11-11T01:00:00Z'),timeZone:'America/New_York'});
  assert.equal(local.rows.length,1,'tomorrow must not enter a local calendar window');
});

test('Opto endpoint requires auth, role, strict input and stored own data',async t=>{
  const f=await fixture({opto:optoRoutes()});t.after(f.close);
  assert.equal((await f.request('/api/opto',{token:null})).status,401);
  await enroll(f,'player','player');await enroll(f,'coach','coach');
  assert.equal((await f.request('/api/opto',{token:'coach'})).status,403);
  assert.equal((await f.request('/api/opto/team')).status,403);
  assert.equal((await f.request('/api/opto/predict',{method:'POST',body:{sessions:history()}})).status,400);
  assert.equal((await f.request('/api/opto?playerSub=player2')).status,400);
  assert.equal((await f.request('/api/opto?sport=invalid')).status,400);
  assert.equal((await f.request('/api/opto')).result.state,'insufficient_data');
  await f.request('/api/state',{method:'PUT',body:{sessions:history(),selectedSport:'Soccer'}});
  const response=await f.request('/api/opto/predict',{method:'POST',body:{sport:'Soccer'}});
  assert.equal(response.status,200);assert.equal(response.result.state,'ready');assert.equal(response.result.source,'rules');
  assert.doesNotMatch(JSON.stringify(response.result),/weights|data_hash|feature_names|athlete_id|session-1/);
  await f.request('/api/state',{method:'PUT',body:{settings:{optoEnabled:false}}});
  assert.equal((await f.request('/api/opto')).result.state,'disabled');
  for(const route of ['/api/opto/train','/api/opto/models','/api/opto/batch'])assert.equal((await f.request(route,{method:'POST',body:{}})).status,404);
});

test('Opto enforces both per-user and per-IP prediction limits',async t=>{
  const f=await fixture({opto:optoRoutes(),rateLimits:{optoUser:2,optoIp:3}});t.after(f.close);
  await enroll(f,'player','player');await enroll(f,'player2','player');
  await f.request('/api/opto');await f.request('/api/opto');
  assert.equal((await f.request('/api/opto')).status,429);
  assert.equal((await f.request('/api/opto',{token:'player2'})).status,200);
  assert.equal((await f.request('/api/opto',{token:'player2'})).status,429);
});

test('coach Opto sees only own opted-in shared players, never private sessions',async t=>{
  const f=await fixture({opto:optoRoutes()});t.after(f.close);
  for(const [token,role] of [['player','player'],['player2','player'],['coach','coach'],['other','coach']])await enroll(f,token,role);
  const team=(await f.request('/api/teams',{token:'coach',method:'POST',body:{name:'A',sport:'Soccer'}})).result.team;
  for(const token of ['player','player2'])await f.request('/api/teams/join',{token,method:'POST',body:{code:team.joinCode}});
  await f.request('/api/state',{method:'PUT',body:{sessions:history().map((s,i)=>({...s,visibility:i===0?'shared':'private'}))}});
  await f.request('/api/state',{token:'player2',method:'PUT',body:{sessions:history().map(s=>({...s,visibility:'shared'})),settings:{optoEnabled:false}}});
  const response=await f.request('/api/opto/team',{token:'coach'});
  assert.equal(response.status,200);assert.equal(response.result.players.length,1);assert.equal(response.result.players[0].player_sub,'player');
  assert.equal(response.result.players[0].state,'insufficient_data');
  assert.equal((await f.request('/api/opto/team',{token:'other'})).status,403);
  assert.equal((await f.request('/api/opto/team?teamId=another',{token:'coach'})).status,400);
});

test('private training, evaluation, approval and startup loading work end to end',async t=>{
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'optimicse-opto-'));t.after(()=>fs.rm(dir,{recursive:true,force:true}));
  const rows=[];
  // Entirely synthetic disposable data tests the pipeline, not real-world validity.
  for(let athlete=0;athlete<8;athlete++){
    const durations=[];
    for(let i=0;i<84;i++){
      const d=new Date('2026-01-01T12:00:00Z');d.setUTCDate(d.getUTCDate()+i);
      const duration=Math.floor(i/14)%2?90:25;durations.push(duration);
      rows.push({athlete_id:`synthetic-${athlete}`,id:`${athlete}-${i}`,date:d.toISOString().slice(0,10),sport:'Soccer',duration,distance:duration/12,speed:24,heartAvg:135,heartMax:170,label:durations.slice(-7).reduce((a,b)=>a+b,0)>400?1:0});
    }
  }
  const file=path.join(dir,'training.json');await fs.writeFile(file,JSON.stringify(rows));
  const result=await trainFile(file,{privateDir:dir});
  assert.equal(result.approved,false);assert.ok(result.metrics.precision>=.55);assert.ok(result.metrics.recall>=.55);
  assert.equal(await loadApprovedModel(dir),null);
  await approveModel(result.file,{privateDir:dir});
  const model=await loadApprovedModel(dir);assert.ok(model);assert.equal(model.target,'elevated_load');assert.ok(model.data_hash);
  assert.equal((await fs.stat(path.join(dir,'models',result.file))).mode&0o777,0o600);
  const f=await fixture({opto:optoRoutes(model)});t.after(f.close);await enroll(f,'player','player');
  await f.request('/api/state',{method:'PUT',body:{sessions:history()}});
  const response=await f.request('/api/opto');assert.equal(response.status,200);assert.equal(response.result.model_version,model.model_version);
  assert.doesNotMatch(JSON.stringify(response.result),/data_hash|weights|means|synthetic-|feature_names/);
  for(const route of [`/server/private/models/${result.file}`,'/server/opto/features.js','/server/opto/train.js','/server/private/models/approved.json'])assert.equal((await f.request(route)).status,404);
  await fs.writeFile(path.join(dir,'models','approved.json'),JSON.stringify({file:'../../training.json'}));
  assert.equal(await loadApprovedModel(dir),null);
  const csv='athlete_id,date,sport,distance,duration,label\nprivate,2026-01-01,Soccer,5,45,9\n';
  const invalidFile=path.join(dir,'invalid.csv');await fs.writeFile(invalidFile,csv);
  await assert.rejects(trainFile(invalidFile,{privateDir:dir}),/labels must be 0 or 1/);
});

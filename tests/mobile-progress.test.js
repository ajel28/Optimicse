import test from 'node:test';
import assert from 'node:assert/strict';
import { fixture } from './helpers.js';
import { comparison, personalBests, reportText, trainingReport } from '../mobile/progress.js';

const today='2026-12-23'; // A Wednesday.
const s=(date,duration,extra={})=>({id:date+duration,date,sport:'Soccer',duration,...extra});

test('personal bests stay within one sport, keep the first of a tie and only call a beaten best new',()=>{
  const sessions=[s('2026-12-22',60,{speed:30,distance:5}),s('2026-12-01',60,{speed:28}),s('2026-12-20',90,{sport:'Track',speed:36}),s('2026-12-24',300)];
  const bests=Object.fromEntries(personalBests(sessions,'Soccer',today).map(best=>[best.key,best]));
  assert.deepEqual([bests.speed.text,bests.speed.date,bests.speed.isNew],['30 km/h','2026-12-22',true]);
  assert.deepEqual([bests.duration.text,bests.duration.date,bests.duration.isNew],['1 h','2026-12-01',false]);
  assert.equal(bests.distance.isNew,false);
  assert.equal(bests.sprints,undefined);
  assert.deepEqual(personalBests([],'Soccer',today),[]);
});

test('a report covers whole weeks and compares the same number of days before',()=>{
  const sessions=[s('2026-12-23',60),s('2026-11-30',100),s('2026-11-29',10),s('2026-11-25',20),s('2026-11-26',500),s('2026-11-02',5),s('2026-11-01',900)];
  const report=trainingReport(sessions,90,4,today);
  assert.equal(report.from,'2026-11-30');
  assert.deepEqual([report.sessions,report.minutes,report.goalWeeks],[2,160,1]);
  assert.equal(report.previousMinutes,25);
  assert.equal(comparison(report),'2 h 15 min more than the 4 weeks before');
  const text=reportText(report,personalBests([s('2026-12-23',60,{notes:'private'})],'Soccer',today),'Soccer');
  assert.match(text,/2 h 40 min in 2 sessions/);
  assert.doesNotMatch(text,/private/);
  assert.equal(trainingReport([],0,12,today).minutes,0);
});

test('coaches save and reuse team templates without copying one player’s plan',async t=>{
  const f=await fixture();t.after(f.close);
  process.env.EXPO_PUBLIC_API_URL=f.base;
  const {applyTemplate,loadTemplates,templateSessions,updateTemplates}=await import('../mobile/plan-templates.js');
  const coach=async()=>({accessToken:'coach'}),player=async()=>({accessToken:'player'});
  for(const token of ['coach','player']) {
    await f.request('/api/account',{token,method:'POST',body:{role:token}});
    await f.request('/api/state',{token,method:'PUT',body:{selectedSport:'Soccer'}});
  }
  const own={day:'tue',intensity:'light',playerSub:'p'};
  const plan={title:'Mine',startDate:'2026-12-21',activeWeek:2,sessions:{1:[{day:'mon',intensity:'hard'},own],2:['wed'],3:[],4:[]}};
  const template={id:'t1',name:'Build',sessions:templateSessions(plan)};
  await updateTemplates(coach,list=>[template,...list]);
  const [saved]=await loadTemplates(coach);
  assert.deepEqual(saved.sessions[1],[{day:'mon',intensity:'hard'}]);
  assert.deepEqual(saved.sessions[2],[{day:'wed',intensity:'moderate'}]);
  const next=applyTemplate({...plan,sessions:{1:[{day:'fri',intensity:'light'},own],2:[],3:[],4:[own]}},saved);
  assert.deepEqual(next.sessions[1],[{day:'mon',intensity:'hard'},own]);
  assert.deepEqual(next.sessions[4],[own]);
  assert.deepEqual([next.title,next.startDate],['Mine','2026-12-21']);
  // Saving anything else must keep the templates.
  await f.request('/api/state',{token:'coach',method:'PUT',body:{selectedSport:'Track'}});
  assert.equal((await loadTemplates(coach)).length,1);
  await assert.rejects(updateTemplates(player,()=>[template]),{status:403});
  await assert.rejects(updateTemplates(coach,()=>[{...template,sessions:{1:[own]}}]),{status:403});
  await assert.rejects(updateTemplates(coach,()=>Array.from({length:21},(_,i)=>({...template,id:'t'+i}))),{status:400});
  assert.deepEqual(await updateTemplates(coach,()=>[]),[]);
});

/** Private feature engineering. No browser module imports this code. */
import { validateSession, SPORTS } from '../schemas.js';

export const MIN_SESSIONS=6;
export const MIN_HISTORY_DAYS=28;
export const FEATURE_NAMES=['acute_load','chronic_daily_load','weekly_change','frequency','rest_days','days_since','weekly_minutes','weekly_distance','mean_speed','mean_sprints','mean_high_speed','mean_heart_rate','mean_accelerations','mean_decelerations',...SPORTS.map(sport=>`sport_${sport.toLowerCase()}`)];
const DAY=86400000;
const mean=values=>values.length?values.reduce((a,b)=>a+b,0)/values.length:0;
const midnight=value=>Date.parse(`${String(value).slice(0,10)}T00:00:00Z`);
export function engineer(rawSessions,{sport='Soccer',now=new Date(),timeZone='UTC'}={}) {
  const parts=Object.fromEntries(new Intl.DateTimeFormat('en-US',{timeZone,year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(now).map(part=>[part.type,part.value]));
  const today=midnight(`${parts.year}-${parts.month}-${parts.day}`);
  const rows=rawSessions.filter(row=>row.sport===sport).map(validateSession).filter(row=>midnight(row.date)<=today).sort((a,b)=>a.date.localeCompare(b.date));
  const age=row=>Math.floor((today-midnight(row.date))/DAY);
  const recent=rows.filter(row=>age(row)<7),previous=rows.filter(row=>age(row)>=7&&age(row)<14),chronic=rows.filter(row=>age(row)<28);
  const sum=(list,key)=>list.reduce((total,row)=>total+(row[key]||0),0);
  const acute=sum(recent,'load'),prior=sum(previous,'load'),chronicSum=sum(chronic,'load');
  const weeklyChange=prior>0?(acute-prior)/prior:null;
  const distinctDays=new Set(recent.map(row=>row.date)).size;
  const historyDays=rows.length?Math.floor((today-midnight(rows[0].date))/DAY)+1:0;
  const since=rows.length?age(rows.at(-1)):28;
  const values=[acute,chronicSum/28,weeklyChange===null?0:Math.max(-1,Math.min(5,weeklyChange)),recent.length,7-distinctDays,Math.min(since,28),sum(recent,'duration'),sum(recent,'distance'),mean(recent.map(row=>row.speed)),mean(recent.map(row=>row.sprints)),mean(recent.map(row=>row.highSpeed)),mean(recent.filter(row=>row.heartAvg>0).map(row=>row.heartAvg)),mean(recent.map(row=>row.accelerations)),mean(recent.map(row=>row.decelerations)),...SPORTS.map(name=>name===sport?1:0)];
  const entryIssue=rows.some(row=>age(row)<28&&((row.duration>0&&row.distance/(row.duration/60)>60)||row.speed>50||(row.heartAvg>0&&row.heartAvg<30)||(row.heartMax>0&&row.heartMax<30)));
  const trend=Array.from({length:8},(_,index)=>{const from=(7-index)*7,to=from+7;const list=rows.filter(row=>age(row)>=from&&age(row)<to);return{label:index===7?'This week':`${7-index}w ago`,load:Math.round(sum(list,'load')/100)*100,sessions:list.length,minutes:Math.round(sum(list,'duration')/5)*5};});
  return {values,rows,recent,historyDays,entryIssue,remainingSessions:Math.max(0,MIN_SESSIONS-rows.length),remainingDays:Math.max(0,MIN_HISTORY_DAYS-historyDays),enough:rows.length>=MIN_SESSIONS&&historyDays>=MIN_HISTORY_DAYS,acute,prior,ratio:chronicSum>0?acute*4/chronicSum:null,weeklyChange,frequency:recent.length,restDays:7-distinctDays,daysSince:since,weeklyMinutes:sum(recent,'duration'),averageMinutes:mean(recent.map(row=>row.duration).filter(Boolean)),trend};
}

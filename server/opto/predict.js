import { engineer } from './features.js';
import { probability } from './model.js';

const guidance='Training guidance, not medical advice or an injury diagnosis. Discuss persistent pain or concerns with a qualified professional.';
const round5=value=>Math.round(value/5)*5;
const message=(id,priority,insight,short_reason,suggested_action)=>({id,priority,insight,short_reason,suggested_action});
export function predict({sessions=[],sport='Soccer',enabled=true,model=null,now=new Date(),timeZone='UTC',sharedOnly=false}={}) {
  const base={state:'ready',source:model?'model':'rules',model_version:model?.model_version||'rules-v1',confidence:'low',guidance,scope:sharedOnly?'shared_only':'own',risk_level:'unknown',insights:[],trend:[]};
  if(!enabled)return{...base,state:'disabled',insight:'Opto is switched off.',short_reason:'You control Opto in Settings.',suggested_action:{label:'Open Settings',type:'settings'}};
  let f;try{f=engineer(sessions,{sport,now,timeZone});}catch{return{...base,state:'check_entry',insight:'A session needs a second look.',short_reason:'Some logged metrics are outside the supported input ranges.',suggested_action:{type:'review',label:'Review your session entries'}};}
  const common={...base,trend:f.trend,remaining_sessions:f.remainingSessions,remaining_days:f.remainingDays,history_days:f.historyDays};
  if(f.entryIssue)return{...common,state:'check_entry',risk_level:'check_entry',insight:'Check a recent entry before using these insights.',short_reason:'A speed, distance/time combination, or heart-rate entry may have the wrong units.',suggested_action:{type:'review',label:'Review your recent session metrics'}};
  if(!f.enough)return{...common,state:'insufficient_data',insight:'A little more history will help.',short_reason:`Opto needs at least six sessions across 28 calendar days. ${sharedOnly?'Only sessions shared with this team count.':'Only your own logged sessions count.'}`,suggested_action:{type:'log',label:f.remainingSessions?`Log ${f.remainingSessions} more session${f.remainingSessions===1?'':'s'}`:`Keep logging for ${f.remainingDays} more day${f.remainingDays===1?'':'s'}`}};
  const insights=[];
  const adjustment={type:'prefill',label:'Consider a shorter next session with your coach',volume_adjustment_percent:-10,...(f.averageMinutes>0?{duration_minutes:Math.max(5,round5(f.averageMinutes*.9))}:{})};
  if(f.weeklyChange!==null&&f.weeklyChange>.3)insights.push(message('volume-change',1,'Your logged week is heavier than the last one.',`Logged load rose about ${round5(f.weeklyChange*100)}% compared with the previous seven days.`,adjustment));
  if(f.frequency>=6&&f.restDays<=1)insights.push(message('frequency',2,'There is a lot of training close together.',`You logged training on ${7-f.restDays} of the last seven days. A day without a log does not necessarily mean a rest day.`,{type:'review',label:'Make room to review recovery with your coach'}));
  if(f.daysSince>=7)insights.push(message('return',2,'Your recent log has a gap.',`Your latest ${sharedOnly?'shared ':''}session was ${Math.round(f.daysSince)} days ago. Missing logs do not tell us whether you trained.`,{type:'review',label:'Check that your recent sessions are up to date'}));
  let risk=insights.some(item=>item.id==='volume-change'||item.id==='frequency')?'elevated':'steady';
  if(model){
    const supported=model.sports.includes(sport)&&f.values.every((value,index)=>{const tolerance=Math.max(1,(model.maximums[index]-model.minimums[index])*.5);return value>=model.minimums[index]-tolerance&&value<=model.maximums[index]+tolerance;});
    if(!supported)return{...common,state:'low_confidence',insight:'This pattern is outside the model’s tested range.',short_reason:'Opto will not make a prediction for a pattern it has not been evaluated on.',suggested_action:{type:'review',label:'Review the trend with your coach'}};
    const p=probability(model,f.values);
    if(p>.35&&p<.65)return{...common,state:'low_confidence',insight:'There is not a clear model signal yet.',short_reason:'The model is uncertain for this set of logged sessions.',suggested_action:{type:'log',label:'Keep logging consistently'}};
    risk=p>=.65?'elevated':'steady';
    common.confidence=sharedOnly?'low':'medium';
    if(risk==='elevated'&&!insights.length)insights.push(message('model-pattern',1,'Your logged training pattern deserves a review.','The approved model flagged the combination of logged volume and frequency. This is not a prediction of injury.',adjustment));
  }
  if(!insights.length)insights.push(message('steady',3,'Your recent logged load looks fairly steady.',f.weeklyChange===null?'There is not a complete previous week to compare.':`Logged load changed by about ${round5(f.weeklyChange*100)}% compared with the previous seven days.`,{type:'review',label:'Keep your training plan under review'}));
  const first=insights[0];
  return{...common,risk_level:risk,insight:first.insight,short_reason:first.short_reason,suggested_action:first.suggested_action,insights,summary:{weekly_load:Math.round(f.acute/100)*100,weekly_minutes:round5(f.weeklyMinutes),sessions_7days:f.frequency,weekly_change_percent:f.weeklyChange===null?null:round5(f.weeklyChange*100),load_ratio:f.ratio===null?null:Math.round(f.ratio*4)/4},coverage_note:sharedOnly?'Based only on sessions this player shared with your team; their full training and recovery are unknown.':'Based on your logged sessions, which may not include all activity.'};
}

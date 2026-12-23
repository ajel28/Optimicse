import { computeLoad } from '../js/modules/load.js';

export class HttpError extends Error { constructor(status,message) { super(message); this.status=status; } }
export function object(value, label='Input') {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new HttpError(400,`${label} must be an object.`);
  return value;
}
export function text(value,max=280,label='Value') {
  if (typeof value !== 'string' || value.length>max || /[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(value)) throw new HttpError(400,`${label} is not valid.`);
  return value;
}
export function number(value,min,max,label) {
  if (typeof value !== 'number' || !Number.isFinite(value) || value<min || value>max) throw new HttpError(400,`${label} must be between ${min} and ${max}.`);
  return value;
}
export function date(value,label='Date') {
  if (typeof value!=='string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) || !Number.isFinite(Date.parse(value)) || new Date(`${value}T12:00:00Z`).toISOString().slice(0,10)!==value) throw new HttpError(400,`${label} is not a valid calendar date.`);
  return value;
}
export const SPORTS=['Soccer','Basketball','Football','Track','Swimming','Tennis'];
export const METRICS={distance:[0,300],duration:[0,1440],speed:[0,80],sprints:[0,1000],highSpeed:[0,300000],heartAvg:[0,240],heartMax:[0,260],accelerations:[0,10000],decelerations:[0,10000]};
export function validateSession(raw) {
  object(raw,'Session');
  const out={id:text(raw.id,100,'Session ID'),date:date(String(raw.date||'').slice(0,10)),sport:text(raw.sport,40,'Sport')};
  if (!SPORTS.includes(out.sport)) throw new HttpError(400,'Choose a supported sport.');
  for (const [key,range] of Object.entries(METRICS)) out[key]=number(raw[key]??0,...range,key);
  if (out.heartMax && out.heartAvg>out.heartMax) throw new HttpError(400,'Average heart rate cannot exceed maximum heart rate.');
  if (out.highSpeed>out.distance*1000 && out.distance>0) throw new HttpError(400,'High-speed distance cannot exceed total distance.');
  out.notes=text(raw.notes??'',2000,'Notes');
  if (!['private','shared',undefined].includes(raw.visibility)) throw new HttpError(400,'Choose a session visibility.');
  out.visibility=raw.visibility||'private';
  out.load=computeLoad(out);
  return out;
}
export function validatePlan(raw,team) {
  object(raw,'Plan');
  const plan={id:text(raw.id||`plan_${team.id}`,100),type:'block',title:text(raw.title||'Training block',100),startDate:date(raw.startDate),activeWeek:number(raw.activeWeek??1,1,4,'Week'),sessions:{},createdAt:raw.createdAt||new Date().toISOString(),updatedAt:new Date().toISOString()};
  if (!Number.isInteger(plan.activeWeek)) throw new HttpError(400,'Choose a whole week.');
  object(raw.sessions,'Planned sessions');
  for(let week=1;week<=4;week++) {
    const items=raw.sessions[week]||[];
    if (!Array.isArray(items)||items.length>7*((team.roster||[]).length+1)) throw new HttpError(400,'Too many planned sessions.');
    plan.sessions[week]=items.map(item=>{
      if(typeof item==='string') item={day:item,intensity:'moderate'};
      object(item,'Planned session');
      if(!['mon','tue','wed','thu','fri','sat','sun'].includes(item.day)||!['light','moderate','hard'].includes(item.intensity)) throw new HttpError(400,'Choose a valid day and intensity.');
      if(item.playerSub && !(team.roster||[]).some(member=>member.sub===item.playerSub)) throw new HttpError(403,'That player is not on your team.');
      return {day:item.day,intensity:item.intensity,...(item.playerSub?{playerSub:item.playerSub}:{})};
    });
    const keys=plan.sessions[week].map(item=>`${item.day}:${item.playerSub||'team'}`);
    if(new Set(keys).size!==keys.length) throw new HttpError(400,'A day can have only one plan per scope.');
  }
  return plan;
}

/** Reusable four-week blocks. They hold team-wide sessions only, never one player's plan. */
export function validateTemplates(raw) {
  if(!Array.isArray(raw)||raw.length>20) throw new HttpError(400,'Keep up to 20 templates. Delete one to save another.');
  const templates=raw.map(item=>{
    object(item,'Template');
    const name=text(item.name,100,'Template name').trim();
    if(!name) throw new HttpError(400,'Give the template a name.');
    const {sessions}=validatePlan({title:name,startDate:'2026-01-05',sessions:item.sessions},{id:'template',roster:[]});
    return {id:text(item.id,100,'Template ID'),name,sessions};
  });
  if(new Set(templates.map(item=>item.id)).size!==templates.length) throw new HttpError(400,'Template IDs must be unique.');
  return templates;
}

export function validateState(body,previous={}) {
  object(body,'Saved state');
  const out={...previous};
  if(body.sessions!==undefined) {
    if(!Array.isArray(body.sessions)||body.sessions.length>10000) throw new HttpError(400,'Session history is too large.');
    out.sessions=body.sessions.map(validateSession);
    if(new Set(out.sessions.map(s=>s.id)).size!==out.sessions.length) throw new HttpError(400,'Session IDs must be unique.');
  }
  if(body.profile!==undefined) {
    if(body.profile===null) out.profile=null;
    else {
      const profile=object(body.profile,'Profile'); out.profile={};
      for(const key of ['username','firstName','lastName','dob','sport','position','height','heightUnit','weight','weightUnit','dominant','organization','sportsCoached','bio']) {
        if(profile[key]!==undefined) out.profile[key]=text(String(profile[key]),key==='bio'?280:100,key);
      }
      if(profile.photo) {
        if(typeof profile.photo!=='string'||profile.photo.length>7_000_000||!/^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(profile.photo)) throw new HttpError(400,'Choose a JPG, PNG, or WebP profile photo.');
        out.profile.photo=profile.photo;
      } else out.profile.photo='';
      if(out.profile.username && !/^[a-z0-9._-]{3,20}$/i.test(out.profile.username)) throw new HttpError(400,'Choose a valid username.');
    }
  }
  for(const key of ['drills','meals','settings']) if(body[key]!==undefined) {
    if(body[key]===null && key==='meals') {out[key]=null;continue;}
    object(body[key],key);
    if(JSON.stringify(body[key]).length>500000) throw new HttpError(400,`${key} is too large.`);
    out[key]=structuredClone(body[key]);
  }
  if(body.settings?.optoEnabled!==undefined && typeof body.settings.optoEnabled!=='boolean') throw new HttpError(400,'Opto setting must be on or off.');
  if(body.wellness!==undefined) {
    if(!Array.isArray(body.wellness)||body.wellness.length>10000) throw new HttpError(400,'Invalid wellness history.');
    out.wellness=body.wellness.map(raw=>{object(raw,'Check-in');const row={date:date(raw.date),sleep:number(raw.sleep,1,5,'Sleep'),energy:number(raw.energy,1,10,'Energy'),readiness:number(raw.readiness,1,10,'Readiness'),soreness:{}};for(const [key,v] of Object.entries(raw.soreness||{})) if(['hamstring','groin','quadriceps','knee','ankle','lowerback'].includes(key))row.soreness[key]=number(v,0,3,'Soreness');return row;});
  }
  for(const key of ['selectedSport','devMode','calendarAnchor','calendarView','defaultVisibility']) if(body[key]!=null) out[key]=text(body[key],100,key);
  if(out.defaultVisibility&&!['private','shared'].includes(out.defaultVisibility)) throw new HttpError(400,'Invalid sharing preference.');
  if(out.calendarView&&!['week','month','day'].includes(out.calendarView)) throw new HttpError(400,'Invalid calendar view.');
  if(out.calendarAnchor) date(out.calendarAnchor);
  for(const [key,min,max] of [['calendarMonth',0,11],['calendarYear',1900,2200],['trainingGoalMinutes',0,10080]]) if(body[key]!=null) out[key]=number(body[key],min,max,key);
  // Client mirrors are never authority for membership or another person's data.
  delete out.roster; delete out.team; delete out.sharedSessions;
  return out;
}

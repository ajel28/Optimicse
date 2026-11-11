/** Cached structured insights only; no training data, inference features or weights. */
import { getState } from './state.js';
import { request, ApiError } from './api.js';
const cache=new Map(),inFlight=new Map(),lastAttempt=new Map();
const MIN_INTERVAL=60000;
export class OptoWaitError extends Error{constructor(seconds){super(`Opto checks saved training about once a minute. Try again in ${seconds} seconds.`);this.name='OptoWaitError';this.seconds=seconds;}}
const zone=()=>Intl.DateTimeFormat().resolvedOptions().timeZone||'UTC';
const key=()=>{const s=getState();return`${s.user?.sub||''}:${s.user?.role||''}:${s.user?.role==='coach'?'team':s.selectedSport||'Soccer'}:${zone()}`;};
export function cachedOpto(){return cache.get(key())?.value||null;}
export function invalidateOpto(){for(const entry of cache.values())entry.stale=true;window.dispatchEvent(new CustomEvent('opto-updated',{detail:{stale:true}}));}
export function clearOptoCache(){cache.clear();inFlight.clear();}
export async function loadOpto(){const s=getState(),sub=s.user?.sub;if(!sub)throw new ApiError('Sign in to see your own training insights.',401);if(!['player','coach'].includes(s.user.role))throw new ApiError('Your account needs a role before Opto can read training.',403);if(s.settings?.optoEnabled===false)return{state:'disabled',source:'rules',model_version:'rules-v1',risk_level:'unknown',confidence:'low',insight:'Opto is switched off.',short_reason:'You control Opto in Settings.',suggested_action:{type:'settings',label:'Open Settings'},trend:[],guidance:'Training guidance, not medical advice.'};
 const id=key(),existing=cache.get(id),now=Date.now();if(existing&&now-existing.at<MIN_INTERVAL)return existing.value;if(inFlight.has(id))return inFlight.get(id);const remaining=MIN_INTERVAL-(now-(lastAttempt.get(sub)||0));if(remaining>0){if(existing)return existing.value;throw new OptoWaitError(Math.ceil(remaining/1000));}
 lastAttempt.set(sub,now);const time=encodeURIComponent(zone());const path=s.user.role==='coach'?`/api/opto/team?time_zone=${time}`:`/api/opto?sport=${encodeURIComponent(s.selectedSport||'Soccer')}&time_zone=${time}`;
 const promise=request(path).then(value=>{if(getState().user?.sub!==sub)throw new ApiError('This account changed. Open Opto again.',401);cache.set(id,{value,at:Date.now(),stale:false});window.dispatchEvent(new CustomEvent('opto-updated',{detail:{value}}));return value;}).finally(()=>inFlight.delete(id));inFlight.set(id,promise);return promise;
}

/** Authenticated invalidation stream: events contain type only, never athlete payloads. */
import { apiBase } from './config.js';
import { getState, setState } from './state.js';
import { getRoute } from './router.js';
import { request } from './api.js';
let stopController=null,reconnectTimer=null,pollTimer=null,currentSub=null,refreshing=false,queued=false;
const activeDraft=()=>{const form=document.activeElement?.closest('form');return Boolean(form&&[...form.querySelectorAll('input,textarea')].some(input=>input.type!=='date'&&input.type!=='radio'&&input.value!==input.defaultValue));};
async function refresh(type='team'){
 if(refreshing){queued=true;return;}const user=getState().user;if(!user)return;refreshing=true;
 try{
  const {refreshCurrentTeam,fetchAssignedPlans,fetchSharedSessions}=await import('./team.js');await refreshCurrentTeam();if(getState().user?.sub!==user.sub)return;
  if(user.role==='player'){
   const plans=await fetchAssignedPlans();if(getState().user?.sub!==user.sub)return;setState({teamPlans:plans},{sync:false});
   if(type==='state'&&!activeDraft()){const remote=await request('/api/state');if(getState().user?.sub===user.sub&&remote?.data?.sessions)setState({sessions:remote.data.sessions,wellness:remote.data.wellness||getState().wellness},{sync:false});}
   if(getRoute()==='tracker'){const {refreshTrackerDay,refreshTrackerStats,refreshWeeklyStrip}=await import('./renderers/tracker.js');document.querySelectorAll('.cal-cell[data-date]').forEach(cell=>refreshTrackerDay(cell.dataset.date));refreshTrackerStats();refreshWeeklyStrip();}
  }else if(user.role==='coach'&&getState().team?.id){
   if(getRoute()==='planner'){
    const pending=document.getElementById('plan-save-status')?.dataset.pending==='true';
    if(!pending&&!document.activeElement?.closest('#coach-cal-panel')&&!document.querySelector('dialog[open]')){const {hydrateRosterTiles,planForWeek,activeWeek}=await import('./renderers/planner.js');await hydrateRosterTiles();const {refreshCoachCalPanel}=await import('./renderers/coachCalendar.js');refreshCoachCalPanel(planForWeek(activeWeek()));}
    else{const sessions=await fetchSharedSessions(getState());setState({sharedSessions:sessions},{sync:false});const {rosterTileHtml}=await import('./renderers/planner.js');const container=document.getElementById('roster-tiles');if(container&&!container.contains(document.activeElement)&&!document.querySelector('dialog[open]')){const shared=new Set(sessions.map(s=>s.playerSub));const members=getState().roster.filter(m=>shared.has(m.sub));container.innerHTML=members.map(m=>rosterTileHtml(m,sessions.filter(s=>s.playerSub===m.sub))).join('')||'<p class="roster-empty">No shared sessions yet.</p>';}}
   }
  }
  if(type==='state')window.dispatchEvent(new CustomEvent('optimicse-training-changed'));
  if(getRoute()==='team'&&!activeDraft()){const {hydrateTeamPage}=await import('./renderers/team.js');await hydrateTeamPage();}
 }catch(error){const target=document.getElementById('team-status')||document.getElementById('roster-status');if(target)target.textContent=error.status===401?'Sign in again to resume live updates.':'Live updates are reconnecting. Your inputs are safe.';}
 finally{refreshing=false;if(queued){queued=false;setTimeout(()=>refresh(type),250);}}
}
async function connect(){if(stopController?.signal.aborted||!getState().user)return;const controller=stopController;try{const {getToken}=await import('./auth0.js');const token=await getToken();if(!token)return;const response=await fetch(`${apiBase()}/api/events`,{headers:{Authorization:`Bearer ${token}`,Accept:'text/event-stream'},signal:controller.signal});if(!response.ok||!response.body)throw Error('Stream unavailable');const reader=response.body.getReader(),decoder=new TextDecoder();let buffer='';while(!controller.signal.aborted){const {done,value}=await reader.read();if(done)break;buffer+=decoder.decode(value,{stream:true}).replaceAll('\r\n','\n');let boundary;while((boundary=buffer.indexOf('\n\n'))>=0){const event=buffer.slice(0,boundary);buffer=buffer.slice(boundary+2);const data=event.split('\n').filter(line=>line.startsWith('data:')).map(line=>line.slice(5).trim()).join('\n');if(data){try{const message=JSON.parse(data);if(['state','team','plan'].includes(message.type))refresh(message.type);}catch{/* Ignore heartbeat/unknown stream messages. */}}}}}catch{/* Bounded polling keeps updates available when a proxy buffers SSE. */}finally{if(!controller.signal.aborted)reconnectTimer=setTimeout(connect,5000);}}
export function startLiveUpdates(){const sub=getState().user?.sub;if(!sub){stopLiveUpdates();return;}if(sub===currentSub)return;stopLiveUpdates();currentSub=sub;stopController=new AbortController();refresh();connect();pollTimer=setInterval(()=>{if(document.visibilityState==='visible')refresh();},15000);}
export function stopLiveUpdates(){stopController?.abort();stopController=null;currentSub=null;clearTimeout(reconnectTimer);clearInterval(pollTimer);}
export const refreshLiveData=refresh;

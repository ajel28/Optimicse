/** Authoritative team operations through the shared authenticated API. */
import { request } from './api.js';
import { getState, setState } from './state.js';
const CODE_RE=/^[A-Z0-9]{6}$/;
export const validateJoinCode=code=>CODE_RE.test(String(code||'').toUpperCase());
export const isOnTeam=state=>Boolean(state.team?.id);
export const memberName=(member,index=0)=>[member.firstName,member.lastName].filter(Boolean).join(' ')||member.username||`Player ${index+1}`;
export const teamDisplayName=team=>team?.name||'Your team';
export async function refreshCurrentTeam(){const sub=getState().user?.sub;const result=await request('/api/teams/current');if(getState().user?.sub!==sub)throw Error('This account changed. Please try again.');setState({team:result.team||null,roster:result.roster||[]});return result;}
export async function createTeam(state,{name,sport,accentColor}){if(state.user?.role!=='coach')throw Error('Only coaches can create a team.');await request('/api/teams',{method:'POST',body:{name,sport,accentColor}});return(await refreshCurrentTeam()).team;}
export async function regenerateJoinCode(state){if(state.user?.role!=='coach'||!isOnTeam(state))throw Error('Only your coach can change this code.');const result=await request(`/api/teams/${encodeURIComponent(state.team.id)}/code`,{method:'PUT'});setState({team:{...getState().team,joinCode:result.joinCode}});return result.joinCode;}
export async function joinTeam(state,code){if(state.user?.role!=='player')throw Error('Only players can join a team.');if(!validateJoinCode(code))throw Error('Use the six-character code from your coach.');const p=state.profile||{};await request('/api/teams/join',{method:'POST',body:{code:String(code).toUpperCase(),player:{username:p.username||state.user.username||'',firstName:p.firstName||state.user.name||'',lastName:p.lastName||'',photo:p.photo||'',position:p.position||''}}});return(await refreshCurrentTeam()).team;}
export async function leaveTeam(state){if(!isOnTeam(state))return;await request('/api/teams/leave',{method:'POST',body:{teamId:state.team.id}});setState({team:null,roster:[],sharedSessions:[]});}
export async function removePlayer(state,playerSub){if(state.user?.role!=='coach'||!isOnTeam(state))throw Error('Only your coach can remove players.');await request(`/api/teams/${encodeURIComponent(state.team.id)}/players/${encodeURIComponent(playerSub)}`,{method:'DELETE'});await refreshCurrentTeam();setState({sharedSessions:(getState().sharedSessions||[]).filter(s=>s.playerSub!==playerSub)});}
export async function fetchSharedSessions(state){if(state.user?.role!=='coach'||!isOnTeam(state))return[];const result=await request(`/api/teams/${encodeURIComponent(state.team.id)}/sessions`);return Array.isArray(result.sessions)?result.sessions:[];}
export async function fetchTeamPlan(state=getState()){if(state.user?.role!=='coach'||!isOnTeam(state))return null;return(await request(`/api/teams/${encodeURIComponent(state.team.id)}/plan`)).plan||null;}
export async function fetchAssignedPlans(){const result=await request('/api/plans');return result.plans||[];}

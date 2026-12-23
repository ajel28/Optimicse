/** Disposable localhost-only QA app. Never imported by the production launcher. */
import express from 'express';
import fs from 'node:fs/promises';
import { createApp } from '../server/app.js';
import { memoryStorage } from '../server/storage.js';
import { computeLoad } from '../js/modules/load.js';
import { optoRoutes } from '../server/opto/routes.js';

const ymd=d=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
const today=new Date();today.setHours(12,0,0,0);
const dayAgo=n=>{const d=new Date(today);d.setDate(d.getDate()-n);return ymd(d);};
const start=new Date(today);start.setDate(start.getDate()-((start.getDay()+6)%7));
const team={id:'qa-team',name:'Northside training',sport:'Soccer',coachSub:'qa-coach',joinCode:'TRAIN8',createdAt:today.toISOString(),roster:[{sub:'qa-player',firstName:'Alex',lastName:'Morgan',username:'alexqa',position:'Midfielder'},{sub:'qa-player2',firstName:'Jamie',lastName:'Lee',username:'jamieqa',position:'Defender'}]};
team.plan={id:'qa-plan',type:'block',title:'A steady training week',startDate:ymd(start),activeWeek:1,createdAt:today.toISOString(),sessions:{1:[{day:'mon',intensity:'moderate'},{day:'wed',intensity:'light'},{day:'fri',intensity:'moderate',playerSub:'qa-player'}],2:[{day:'tue',intensity:'hard'},{day:'thu',intensity:'light'},{day:'sat',intensity:'moderate',playerSub:'qa-player2'}],3:[{day:'mon',intensity:'moderate'},{day:'wed',intensity:'hard'}],4:[]}};
const sessions=[0,2,4,7,9,11,14,16,18,21,23,25,28,30,32].map((ago,i)=>{
 const session={id:`qa-${i}`,date:dayAgo(ago),sport:'Soccer',distance:5+(i%4),duration:40+(i%4)*10,speed:22+(i%4),sprints:8+(i%4)*2,highSpeed:200,heartAvg:135,heartMax:170,accelerations:15,decelerations:12,notes:'Disposable QA session',visibility:i%3?'shared':'private',sharedWithTeamId:team.id};session.load=computeLoad(session);return session;
});
const record=(role,firstName,extra={})=>({role,updatedAt:today.toISOString(),data:{profile:{firstName,username:firstName.toLowerCase()+'qa',height:177.8,heightUnit:'ft',weight:70,weightUnit:'kg',sport:'Soccer'},sessions:[],plans:[],drills:{saved:[],completed:[],focus:[],levels:[]},wellness:[],selectedSport:'Soccer',devMode:'Soccer',settings:{optoEnabled:true},defaultVisibility:'private',trainingGoalMinutes:180,...extra}});
const storage=memoryStorage({'qa-coach':record('coach','Sam',{plans:[team.plan]}),'qa-player':record('player','Alex',{sessions,wellness:[{date:dayAgo(0),sleep:4,energy:7,readiness:8,soreness:{hamstring:2}}],meals:{targets:{calories:2500,protein:150,carbs:300,fat:60},meals:[{slot:'Breakfast',items:[{name:'Oats and berries',calories:420,protein:16,carbs:68,fat:9}]},{slot:'Lunch',items:[{name:'Chicken rice bowl',calories:640,protein:45,carbs:72,fat:16}]}]}}),'qa-player2':record('player','Jamie'),teams:{[team.id]:team}});
const identities={'qa-coach':{sub:'qa-coach',role:'coach'},'qa-player':{sub:'qa-player',role:'player'},'qa-player2':{sub:'qa-player2',role:'player'}};
const preview=express();
preview.get('/',async(req,res)=>{
 const origin=`http://${req.get('host')}`;
 let html=await fs.readFile(new URL('../index.html',import.meta.url),'utf8');
 html=html.replace('<head>','<head><script type="importmap">'+JSON.stringify({imports:{[origin+'/js/modules/auth0.js']:origin+'/qa-auth.js'}})+'</script>');
 res.type('html').send(html);
});
preview.get('/qa-auth.js',(req,res)=>res.type('application/javascript').send(`
 import {getState,setState,switchUser} from '/js/modules/state.js';
 const kind=new URLSearchParams(location.search).get('qaRole')||'player';
 const sub=kind==='coach'?'qa-coach':kind==='player2'?'qa-player2':'qa-player';
 export function getAuthError(){return "";}
 export async function getToken(){return sub;}
 export async function initAuth(){if(kind==='none'){switchUser(null);return;}switchUser({sub,role:kind==='coach'?'coach':'player',name:kind==='coach'?'Sam':'Alex',email:sub+'@example.test'});const {startLiveUpdates}=await import('/js/modules/live.js');await startLiveUpdates();}
 export async function syncUser(){} export async function logout(){switchUser(null);location.href='/';}
 export function isConfigured(){return true;} export async function isAuthenticated(){return true;}
 export async function getUser(){return getState().user;} export function saveUserMeta(){}
 export async function loginWithRedirect(){throw new Error('Real sign-in is disabled in disposable QA preview.');}
 export async function signupWithCredentials(){throw new Error('Real account creation is disabled in QA preview.');}
 `));
preview.use(createApp({storage,verifyToken:async token=>identities[token]||null,prepareIdentityRemoval:async()=>async()=>{},opto:optoRoutes(),config:{auth0:{domain:'qa.invalid',clientId:'qa-only',audience:'qa-only'}}}));
preview.listen(4173,'127.0.0.1',()=>console.log('Disposable QA preview: http://localhost:4173/?qaRole=player#/training (or ?qaRole=coach#/plan)'));

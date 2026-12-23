import { isDeepStrictEqual } from 'node:util';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { randomBytes, randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { HttpError, object, text, validateState, validatePlan, validateTemplates } from './schemas.js';

const WEBROOT=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const DEFAULT_SITE_URL='https://optimicse.onrender.com';
const CODE_CHARS='ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const asyncRoute=fn=>(req,res,next)=>Promise.resolve(fn(req,res,next)).catch(next);
const memberOf=(team,sub)=>team?.coachSub===sub||(team?.roster||[]).some(member=>member.sub===sub);
const monday=value=>{const d=new Date(value||Date.now());d.setUTCHours(12,0,0,0);d.setUTCDate(d.getUTCDate()-((d.getUTCDay()+6)%7));return d.toISOString().slice(0,10);};

// SITE_URL is the public address, as an origin: https://example.com
export function parseSiteUrl(value) {
  if(!value?.trim())return '';
  let url;
  try{url=new URL(value.trim());}catch{/* reported below */}
  if(url?.protocol!=='https:'||url.href!==`${url.origin}/`)throw new Error('SITE_URL must be an https address with no path, such as https://optimicse.com.');
  return url.origin;
}

export function createApp({storage,verifyToken,config={},opto=null,rateLimits={},prepareIdentityRemoval=null}) {
  const app=express();
  app.disable('x-powered-by');
  if(config.trustProxy) app.set('trust proxy',config.trustProxy);
  const allowedOrigins=new Set(config.allowedOrigins||[]);
  app.use((req,res,next)=>{
    res.set({'X-Content-Type-Options':'nosniff','Referrer-Policy':'strict-origin-when-cross-origin','Cross-Origin-Resource-Policy':'same-origin'});
    const origin=req.headers.origin;
    if(origin&&allowedOrigins.has(origin)) {res.set('Access-Control-Allow-Origin',origin);res.vary('Origin');res.set('Access-Control-Allow-Headers','Authorization,Content-Type,If-Match');res.set('Access-Control-Allow-Methods','GET,POST,PUT,DELETE,OPTIONS');}
    if(req.method==='OPTIONS') return allowedOrigins.has(origin)?res.sendStatus(204):res.sendStatus(403);
    next();
  });
  app.use(express.json({limit:'15mb',strict:true}));
  app.use('/api',(req,res,next)=>{res.set('Cache-Control','no-store');next();});
  const buckets=new Map();
  function limit(key,max,windowMs) {
    const now=Date.now();
    if(buckets.size>10000) for(const [id,b] of buckets) if(b.until<=now) buckets.delete(id);
    if(buckets.size>12000 && !buckets.has(key)) throw new HttpError(429,'Please try again shortly.');
    const bucket=buckets.get(key);
    if(!bucket||bucket.until<=now){buckets.set(key,{count:1,until:now+windowMs});return;}
    if(bucket.count>=max) throw new HttpError(429,'Please take a moment before trying again.');
    bucket.count++;
  }
  app.use('/api',asyncRoute(async(req,res,next)=>{limit(`ip:${req.ip}`,rateLimits.general??300,60000);next();}));
  const auth=asyncRoute(async(req,res,next)=>{
    const header=req.headers.authorization||'';
    const identity=header.startsWith('Bearer ')?await verifyToken(header.slice(7)):null;
    if(!identity||typeof identity.sub!=='string'||!identity.sub||identity.sub.length>200) throw new HttpError(401,'Sign in to continue.');
    req.identity=identity;req.sub=identity.sub;next();
  });
  let queue=Promise.resolve();
  const serialized=fn=>{const result=queue.then(fn);queue=result.catch(()=>{});return result;};
  // An access token outlives the account it was issued for. A deleted account's old tokens must not
  // write its data back, including writes that were already waiting in this queue.
  async function assertActive(req) {
    const deletedAt=(await storage.get(req.sub))?.deletedAt;
    if(deletedAt&&!((req.identity.iat||0)*1000>Date.parse(deletedAt)))throw new HttpError(401,'This account was deleted. Sign in again to start a new one.');
  }
  const change=(req,fn)=>serialized(async()=>{await assertActive(req);return fn();});
  const currentTeam=async sub=>(await storage.listTeams()).find(team=>memberOf(team,sub))||null;
  const ownedTeam=async sub=>(await storage.listTeams()).find(team=>team.coachSub===sub)||null;
  async function roleFor(req) {
    const record=await storage.get(req.sub);
    if(record?.role) return record.role;
    const claim=req.identity.role;
    if(['player','coach'].includes(claim)) return claim;
    return (await ownedTeam(req.sub))?'coach':null;
  }
  const requireRole=role=>asyncRoute(async(req,res,next)=>{if(await roleFor(req)!==role)throw new HttpError(403,`This action requires a ${role} account.`);next();});
  async function teamFor(req,id,coachOnly=false) {
    const team=await storage.getTeam(id);
    if(!team) throw new HttpError(404,'Team not found.');
    if(!memberOf(team,req.sub)||(coachOnly&&team.coachSub!==req.sub))throw new HttpError(403,'This account cannot access that team.');
    return team;
  }
  function safeTeam(team,sub) {
    if(!team) return null;
    const {joinCode,plan,departedSessions,...rest}=team;
    return {...rest,...(team.coachSub===sub?{joinCode}:{hasCode:true})};
  }
  async function sharedByMember(team, sub) {
    return visibleSessions(team, sub, (await storage.get(sub))?.data);
  }
  function visibleSessions(team, sub, data) {
    return (data?.sessions || [])
      .filter(s => s.visibility === 'shared' && (s.sharedWithTeamId || data.team?.id) === team.id)
      .map(s => ({ ...s, playerSub: sub }));
  }
  function mergeSessionHistory(older, newer) {
    const sessions = new Map();
    for (const session of [...older, ...newer]) {
      sessions.set(JSON.stringify([session.playerSub, session.id]), session);
    }
    return [...sessions.values()];
  }
  const listeners=new Map();
  function notify(sub,type) {for(const response of listeners.get(sub)||[])response.write(`event: change\ndata: ${JSON.stringify({type})}\n\n`);}
  function notifyTeam(team,type='team') {for(const sub of new Set([team.coachSub,...(team.roster||[]).map(m=>m.sub)]))notify(sub,type);}
  async function newCode() {
    for(let attempt=0;attempt<20;attempt++){
      const code=[...randomBytes(6)].map(value=>CODE_CHARS[value%CODE_CHARS.length]).join('');
      if(!(await storage.listTeams()).some(team=>team.joinCode===code))return code;
    }
    throw new HttpError(503,'Couldn’t create a join code. Try again.');
  }
  async function findCode(value) {
    const code=String(value||'').trim().toUpperCase();
    if(!/^[A-Z0-9]{6}$/.test(code))throw new HttpError(400,'Use the six-character team code.');
    const team=(await storage.listTeams()).find(team=>team.joinCode===code);
    if(!team)throw new HttpError(404,'No team found for that code.');
    return team;
  }
  app.get('/api/health',(req,res)=>res.json({ok:true,storage:storage.kind}));
  app.get('/api/config',(req,res)=>res.json({auth0:config.auth0||{},features:{opto:Boolean(opto),accountDeletion:Boolean(prepareIdentityRemoval)}}));
  app.get('/api/account',auth,asyncRoute(async(req,res)=>res.json({role:await roleFor(req)})));
  app.post('/api/account',auth,asyncRoute(async(req,res)=>change(req,async()=>{
    const role=req.body?.role;
    if(!['player','coach'].includes(role))throw new HttpError(400,'Choose player or coach.');
    const old=await storage.get(req.sub);
    const existing=await roleFor(req);
    if(existing&&existing!==role)throw new HttpError(409,'Your account role is already set.');
    await storage.put(req.sub,{...(old||{}),role:existing||role,updatedAt:old?.updatedAt||new Date().toISOString(),data:old?.data||{}});
    res.json({role:existing||role});
  })));

  app.delete('/api/account',auth,asyncRoute(async(req,res)=>{
    limit(`delete-account:${req.sub}`,rateLimits.deleteAccount??5,600000);
    // Without access to the sign-in service we could only delete half the account, so delete nothing.
    if(!prepareIdentityRemoval)throw new HttpError(503,'Account deletion isn’t available right now. Nothing was deleted.');
    let removeIdentity;
    try{removeIdentity=await prepareIdentityRemoval();}
    catch(error){console.error('Account deletion could not start:',error.message);throw new HttpError(503,'Account deletion isn’t available right now. Nothing was deleted. Try again later.');}
    await serialized(()=>deleteAccountData(req.sub));
    for(const response of listeners.get(req.sub)||[])response.end();
    try{await removeIdentity(req.sub);}
    catch(error){console.error('Sign-in deletion failed:',error.message);throw new HttpError(502,'Your training data was deleted, but your sign-in wasn’t. Try again to finish.');}
    res.json({ok:true});
  }));
  /** Safe to repeat: a retry after a failure finds less to remove. */
  async function deleteAccountData(sub) {
    for(const team of await storage.listTeams()) {
      if(team.coachSub===sub){await storage.removeTeam(team.id);notifyTeam(team);continue;}
      // A coach's own record can hold copies of plans written for this player.
      const coach=await storage.get(team.coachSub);
      if(JSON.stringify(coach?.data?.plans||[]).includes(JSON.stringify(sub))) {
        for(const plan of coach.data.plans)for(const [week,items] of Object.entries(plan.sessions||{}))plan.sessions[week]=items.filter(item=>item.playerSub!==sub);
        await storage.put(team.coachSub,coach);
      }
      const roster=(team.roster||[]).filter(member=>member.sub!==sub);
      const departed=(team.departedSessions||[]).filter(session=>session.playerSub!==sub);
      let changed=roster.length!==(team.roster||[]).length||departed.length!==(team.departedSessions||[]).length;
      for(const [week,items] of Object.entries(team.plan?.sessions||{})) {
        const kept=items.filter(item=>item.playerSub!==sub);
        if(kept.length!==items.length){team.plan.sessions[week]=kept;changed=true;}
      }
      if(!changed)continue;
      team.roster=roster;
      if(team.departedSessions)team.departedSessions=departed;
      await storage.putTeam(team);notifyTeam(team);
    }
    // Only the deletion time stays, for as long as an old access token could still be used.
    await storage.put(sub,{deletedAt:new Date().toISOString()});
    await storage.purgeDeleted(new Date(Date.now()-30*86400000).toISOString());
  }

  app.get('/api/username/:username',asyncRoute(async(req,res)=>{
    limit(`username:${req.ip}`,60,60000);
    const name=String(req.params.username).trim().toLowerCase();
    if(!/^[a-z0-9._-]{3,20}$/.test(name))return res.json({valid:false,available:false});
    // Legacy public lookup is a hint; uniqueness is authoritatively checked on save.
    let taken=false;
    const all=await allRecords();
    for(const record of all)if(record.data?.profile?.username?.toLowerCase()===name)taken=true;
    res.json({valid:true,available:!taken});
  }));
  async function allRecords() {
    // Storage implementations deliberately expose only this private server operation.
    return storage.listRecords?await storage.listRecords():Object.values(storage.snapshot?.()||{}).filter(value=>value?.data);
  }
  app.get('/api/state',auth,asyncRoute(async(req,res)=>{
    const record=await storage.get(req.sub);
    if(!record?.data||!Object.keys(record.data).length)throw new HttpError(404,'No saved data yet.');
    const team=await currentTeam(req.sub);
    res.set('ETag',`"${record.updatedAt}"`);
    res.json({...record,data:{...record.data,team:safeTeam(team,req.sub),roster:team?.roster||[],sharedSessions:[]}});
  }));
  app.put('/api/state',auth,asyncRoute(async(req,res)=>change(req,async()=>{
    const old=await storage.get(req.sub);
    const version=req.headers['if-match'];
    if(version&&(old?.updatedAt||old?.deletedAt)&&version!==`"${old.updatedAt}"`)throw new HttpError(409,'Your saved data changed on another device. Refresh before saving.');
    const body=object(req.body,'Saved state');
    const data=validateState(body,old?.data||{});
    const membership=await currentTeam(req.sub);
    if (body.expectedTeamId !== undefined && body.expectedTeamId !== membership?.id)
      throw new HttpError(409, 'Team membership changed. Review your sharing setting.');
    if(body.sessions)for(const session of data.sessions){
      const previous=old?.data?.sessions?.find(item=>item.id===session.id);
      if(session.visibility==='shared') {
        const priorTeam=previous?.visibility==='shared'?(previous.sharedWithTeamId||old?.data?.team?.id):null;
        if(priorTeam||membership?.id)session.sharedWithTeamId=priorTeam||membership.id;
      }
    }
    const role=await roleFor(req);
    if (role === 'coach' && body.drills !== undefined) {
      const progress = old?.data?.drills || { saved: [], completed: [] };
      for (const key of ['saved', 'completed']) {
        if (body.drills?.[key] !== undefined && JSON.stringify(body.drills[key]) !== JSON.stringify(progress[key] || []))
          throw new HttpError(403, 'Drill progress is for players only.');
      }
      data.drills = progress;
    }
    if(body.templates!==undefined) {
      if(role!=='coach')throw new HttpError(403,'Only coaches can save training templates.');
      data.templates=validateTemplates(body.templates);
    }
    if(body.plans?.length) {
      if(role!=='coach')throw new HttpError(403,'Only coaches can save training plans.');
      if(!Array.isArray(body.plans)||body.plans.length>100)throw new HttpError(400,'Invalid plans.');
      const team=await currentTeam(req.sub);
      data.plans=body.plans.map(plan=>validatePlan({...plan,startDate:plan.startDate||monday(plan.createdAt)},{id:team?.id||'personal',roster:team?.roster||[]}));
    } else if(body.plans) data.plans=[];
    const username=data.profile?.username?.trim().toLowerCase();
    if(username){
      for(const record of await allRecords())if(record!==old&&record.ownerSub!==req.sub&&record.data?.profile?.username?.toLowerCase()===username) {
        const own=old?.data?.profile?.username?.toLowerCase();
        if(own!==username)throw new HttpError(409,'That username is already taken.');
      }
      data.profile.username=username;
    }
    const updatedAt=new Date(Math.max(Date.now(),Date.parse(old?.updatedAt||0)+1||0)).toISOString();
    await storage.put(req.sub,{role:role||old?.role||null,ownerSub:req.sub,updatedAt,...(old?.deletedAt&&{deletedAt:old.deletedAt}),data});
    notify(req.sub,'state');
    const member = membership?.roster?.find(entry => entry.sub === req.sub);
    if (member) {
      let rosterChanged = false;
      if (body.profile && data.profile) {
        for (const key of ['username', 'firstName', 'lastName', 'photo', 'position']) {
          const value = data.profile[key] || '';
          if ((member[key] || '') !== value) {
            member[key] = value;
            rosterChanged = true;
          }
        }
        if (rosterChanged) await storage.putTeam(membership);
      }
      const sharedChanged = body.sessions && !isDeepStrictEqual(
        visibleSessions(membership, req.sub, old?.data),
        visibleSessions(membership, req.sub, data)
      );
      if (rosterChanged || sharedChanged) notify(membership.coachSub, 'team');
    }
    res.json({ok:true,updatedAt});
  })));
  app.get('/api/teams/current',auth,asyncRoute(async(req,res)=>{const team=await currentTeam(req.sub);res.json({team:safeTeam(team,req.sub),roster:team?.roster||[]});}));
  app.get('/api/teams/lookup',auth,asyncRoute(async(req,res)=>{
    limit(`lookup:${req.sub}`,30,60000);const team=await findCode(req.query.code);
    res.json({team:{id:team.id,name:team.name,sport:team.sport,hasCode:true}});
  }));
  app.post('/api/teams',auth,requireRole('coach'),asyncRoute(async(req,res)=>change(req,async()=>{
    object(req.body);if(await currentTeam(req.sub))throw new HttpError(409,'Your account already has a team.');
    const name=text(req.body.name,80,'Team name').trim();if(!name)throw new HttpError(400,'Enter a team name.');
    const sport=text(req.body.sport||'Soccer',40,'Sport');
    const accentColor=typeof req.body.accentColor==='string'&&/^#[0-9a-f]{6}$/i.test(req.body.accentColor)?req.body.accentColor:null;
    const now=new Date().toISOString();const team={id:`team_${randomUUID()}`,name,sport,accentColor,joinCode:await newCode(),coachSub:req.sub,createdAt:now,updatedAt:now,roster:[]};
    await storage.putTeam(team);notify(req.sub,'team');res.json({team:safeTeam(team,req.sub)});
  })));
  app.post('/api/teams/join',auth,requireRole('player'),asyncRoute(async(req,res)=>change(req,async()=>{
    if(await currentTeam(req.sub))throw new HttpError(409,'Leave your current team before joining another.');
    const team=await findCode(req.body?.code);const record=await storage.get(req.sub);const p=record?.data?.profile||{};
    // Use the authenticated player's stored profile rather than a caller-supplied identity.
    team.roster=[...(team.roster||[]),{sub:req.sub,username:p.username||'',firstName:p.firstName||'',lastName:p.lastName||'',photo:p.photo||'',position:p.position||'',joinedAt:new Date().toISOString()}];
    team.updatedAt=new Date().toISOString();await storage.putTeam(team);notifyTeam(team);res.json({team:safeTeam(team,req.sub),roster:team.roster});
  })));
  app.post('/api/teams/leave',auth,requireRole('player'),asyncRoute(async(req,res)=>change(req,async()=>{
    const team=await teamFor(req,String(req.body?.teamId||''));
    const member = team.roster.find(m => m.sub === req.sub);
    const playerName = [member.firstName, member.lastName].filter(Boolean).join(' ') || member.username || 'Former player';
    const history = (await sharedByMember(team, req.sub)).map(s => ({ ...s, playerName, archived: true }));
    team.departedSessions = mergeSessionHistory(team.departedSessions || [], history);
    team.roster=team.roster.filter(member=>member.sub!==req.sub);
    if(team.plan)for(const items of Object.values(team.plan.sessions||{}))for(let i=items.length-1;i>=0;i--)if(items[i].playerSub===req.sub)items.splice(i,1);
    await storage.putTeam(team);notifyTeam(team);notify(req.sub,'team');res.json({ok:true});
  })));
  app.delete('/api/teams/:teamId/players/:playerSub',auth,requireRole('coach'),asyncRoute(async(req,res)=>change(req,async()=>{
    const team=await teamFor(req,req.params.teamId,true);const sub=req.params.playerSub;
    if(sub===req.sub)throw new HttpError(400,'You cannot remove the team coach.');
    team.roster=(team.roster||[]).filter(member=>member.sub!==sub);
    if(team.plan)for(const items of Object.values(team.plan.sessions||{}))for(let i=items.length-1;i>=0;i--)if(items[i].playerSub===sub)items.splice(i,1);
    await storage.putTeam(team);notifyTeam(team);notify(sub,'team');res.json({ok:true,roster:team.roster});
  })));
  app.put('/api/teams/:teamId/code',auth,requireRole('coach'),asyncRoute(async(req,res)=>change(req,async()=>{
    const team=await teamFor(req,req.params.teamId,true);team.joinCode=await newCode();team.updatedAt=new Date().toISOString();await storage.putTeam(team);notifyTeam(team);res.json({ok:true,joinCode:team.joinCode});
  })));
  app.get('/api/teams/:teamId/sessions',auth,requireRole('coach'),asyncRoute(async(req,res)=>{
    const team=await teamFor(req,req.params.teamId,true);const sessions=[];
    for (const member of team.roster || []) sessions.push(...await sharedByMember(team, member.sub));
    res.json({sessions: mergeSessionHistory(team.departedSessions || [], sessions)});
  }));
  app.get('/api/teams/:teamId/plan',auth,requireRole('coach'),asyncRoute(async(req,res)=>{const team=await teamFor(req,req.params.teamId,true);res.json({plan:team.plan||null});}));
  app.put('/api/teams/:teamId/plan',auth,requireRole('coach'),asyncRoute(async(req,res)=>change(req,async()=>{
    const team=await teamFor(req,req.params.teamId,true);team.plan=validatePlan(req.body?.plan,team);team.updatedAt=new Date().toISOString();await storage.putTeam(team);notifyTeam(team,'plan');res.json({plan:team.plan});
  })));
  app.get('/api/plans',auth,requireRole('player'),asyncRoute(async(req,res)=>{
    const team=await currentTeam(req.sub);if(!team?.plan)return res.json({plans:[]});
    const plan=structuredClone(team.plan);for(const [week,items] of Object.entries(plan.sessions))plan.sessions[week]=items.filter(item=>!item.playerSub||item.playerSub===req.sub).map(({playerSub,...item})=>item);
    res.json({plans:[{...plan,teamName:team.name}]});
  }));
  app.get('/api/teams/:id',auth,asyncRoute(async(req,res)=>{const team=await teamFor(req,req.params.id);res.json({team:safeTeam(team,req.sub)});}));

  app.get('/api/events',auth,(req,res,next)=>{
    const active=listeners.get(req.sub)||new Set();
    if(active.size>=4)return next(new HttpError(429,'Too many live connections.'));
    res.set({'Content-Type':'text/event-stream','Connection':'keep-alive','X-Accel-Buffering':'no'});res.flushHeaders();
    active.add(res);listeners.set(req.sub,active);res.write('event: ready\ndata: {}\n\n');
    const heartbeat=setInterval(()=>res.write(': heartbeat\n\n'),20000);
    // A stream cannot outlive its access token. Client reconnect obtains a fresh token.
    const lifetime=Math.min(15*60000,req.identity.exp?Math.max(1000,req.identity.exp*1000-Date.now()):15*60000);
    const expiry=setTimeout(()=>res.end(),lifetime);
    req.on('close',()=>{clearInterval(heartbeat);clearTimeout(expiry);active.delete(res);if(!active.size)listeners.delete(req.sub);});
  });

  if(opto)opto({app,auth,requireRole,storage,teamFor,currentTeam,limit,asyncRoute,rateLimits});
  app.use('/api',(req,res)=>res.status(404).json({error:'Endpoint not found.'}));

  // Explicit public surfaces. Data, models, source training code, .env, tests and
  // dependency trees remain inaccessible even if someone guesses a filename.
  for(const dir of ['assets','css','js'])app.use(`/${dir}`,express.static(path.join(WEBROOT,dir),{dotfiles:'deny',index:false,fallthrough:false}));
  const publicFiles=new Set(['index.html','styles.css','login.html','manifest.webmanifest','sw.js']);
  const siteUrl=config.siteUrl||'';
  // Link previews need absolute addresses, so index.html names the default one.
  const homePage=siteUrl?fs.readFileSync(path.join(WEBROOT,'index.html'),'utf8').replaceAll(DEFAULT_SITE_URL,siteUrl):null;
  const sendHome=res=>homePage?res.set('Cache-Control','public, max-age=0').type('html').send(homePage):res.sendFile(path.join(WEBROOT,'index.html'));
  // Once the site has its own domain, pages opened at the hosting address move there. The API stays
  // available at both, a sign-in that is already returning (it carries `state`) finishes where it
  // started, and background fetches such as the service worker's are left alone. Temporary (302), so
  // clearing SITE_URL undoes it.
  const movesToSite=req=>siteUrl&&/\.onrender\.com$/i.test(req.headers.host||'')&&!('state' in req.query)&&['navigate',undefined].includes(req.headers['sec-fetch-mode']);
  app.get('*',(req,res)=>{
    const file=req.path.slice(1);
    const isPage=!path.extname(req.path)||['index.html','login.html'].includes(file);
    if(isPage&&movesToSite(req))return res.vary('Sec-Fetch-Mode').redirect(302,siteUrl+req.originalUrl);
    if(file==='index.html')return sendHome(res);
    if(publicFiles.has(file))return res.sendFile(path.join(WEBROOT,file));
    if(req.path==='/'||(!path.extname(req.path)&&!/^\/(?:server|backend|data|models|private|tests|scripts|docs|node_modules|www|\.git|\.env)(?:\/|$)/.test(req.path)))return sendHome(res);
    res.status(404).send('Not found');
  });
  app.use((error,req,res,next)=>{
    if(res.headersSent)return next(error);
    const status=error.status||400;
    if(status===429)res.set('Retry-After','60');
    // Never echo parser errors, stack traces, private paths, JWTs or request bodies.
    res.status(status>=400&&status<600?status:500).json({error:error instanceof HttpError?error.message:status===413?'This upload is too large.':status===404?'Not found.':status>=500?'Couldn’t complete that request. Try again.':'Check your input and try again.'});
  });
  app.locals.close=()=>{for(const responses of listeners.values())for(const res of responses)res.end();listeners.clear();};
  return app;
}

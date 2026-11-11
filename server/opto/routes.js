import { HttpError, object, SPORTS } from '../schemas.js';
import { predict } from './predict.js';

export function optoRoutes(model=null) {
  return ({app,auth,requireRole,storage,currentTeam,limit,asyncRoute,rateLimits})=>{
    const timezone=input=>{const value=input||'UTC';if(typeof value!=='string'||value.length>100)throw new HttpError(400,'Choose a valid time zone.');try{new Intl.DateTimeFormat('en-US',{timeZone:value}).format();}catch{throw new HttpError(400,'Choose a valid time zone.');}return value;};
    const throttle=asyncRoute(async(req,res,next)=>{limit(`opto-user:${req.sub}`,rateLimits.optoUser??20,600000);limit(`opto-ip:${req.ip}`,rateLimits.optoIp??60,600000);next();});
    const own=asyncRoute(async(req,res)=>{
      const body=req.method==='POST'?object(req.body||{}):req.query;
      if(Object.keys(body).some(key=>!['sport','time_zone'].includes(key)))throw new HttpError(400,'Opto accepts only your selected sport and time zone; it reads your own saved sessions.');
      const record=await storage.get(req.sub);const data=record?.data||{};const sport=body.sport||data.selectedSport||'Soccer';
      if(!SPORTS.includes(sport))throw new HttpError(400,'Choose a supported sport.');
      res.json(predict({sessions:data.sessions||[],sport,timeZone:timezone(body.time_zone),enabled:data.settings?.optoEnabled!==false,model}));
    });
    app.get('/api/opto',auth,requireRole('player'),throttle,own);
    app.post('/api/opto/predict',auth,requireRole('player'),throttle,own);
    app.get('/api/opto/team',auth,requireRole('coach'),throttle,asyncRoute(async(req,res)=>{
      if(Object.keys(req.query).some(key=>key!=='time_zone'))throw new HttpError(400,'Opto uses only your own team.');
      const timeZone=timezone(req.query.time_zone);
      const team=await currentTeam(req.sub);
      if(!team||team.coachSub!==req.sub)throw new HttpError(403,'Create your team before viewing its Opto summary.');
      const players=[];
      for(const member of team.roster||[]){
        const record=await storage.get(member.sub);const data=record?.data||{};
        if(data.settings?.optoEnabled===false)continue;
        const shared=(data.sessions||[]).filter(session=>session.visibility==='shared'&&(session.sharedWithTeamId||data.team?.id)===team.id);
        if(!shared.length)continue;
        const result=predict({sessions:shared,sport:team.sport||'Soccer',timeZone,model,sharedOnly:true});
        players.push({player_sub:member.sub,name:[member.firstName,member.lastName].filter(Boolean).join(' ')||member.username||'Team member',state:result.state,risk_level:result.risk_level,confidence:result.confidence,insight:result.insight,short_reason:result.short_reason});
      }
      res.json({state:'ready',source:model?'model':'rules',model_version:model?.model_version||'rules-v1',team_name:team.name,summary:{shared_players:players.length,elevated:players.filter(p=>p.risk_level==='elevated').length,insufficient:players.filter(p=>p.state==='insufficient_data').length},players:players.sort((a,b)=>(a.risk_level==='elevated'?-1:1)-(b.risk_level==='elevated'?-1:1)),guidance:'Shared sessions only; missing private training makes this an incomplete view. Training guidance, not medical advice.'});
    }));
  };
}

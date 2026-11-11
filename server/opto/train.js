/** Admin-only, offline tabular baseline. Never reads live user_state records. */
import fs from 'node:fs/promises';
import path from 'node:path';
import { createHash, randomUUID } from 'node:crypto';
import { engineer, FEATURE_NAMES } from './features.js';
import { defaultPrivateDir, probability, sigmoid, validateModel } from './model.js';
import { METRICS, validateSession } from '../schemas.js';

function csvRows(input) {
  const rows=[];let row=[],cell='',quoted=false;
  for(let index=0;index<input.length;index++){
    const c=input[index];
    if(c==='"'){if(quoted&&input[index+1]==='"'){cell+='"';index++;}else quoted=!quoted;}
    else if(c===','&&!quoted){row.push(cell);cell='';}
    else if(c==='\n'&&!quoted){row.push(cell.replace(/\r$/,''));if(row.some(Boolean))rows.push(row);row=[];cell='';}
    else cell+=c;
  }
  if(quoted)throw Error('CSV contains an unclosed quoted field.');
  if(cell||row.length){row.push(cell.replace(/\r$/,''));rows.push(row);}
  const header=rows.shift()?.map(value=>value.replace(/^\uFEFF/,'').trim());
  if(!header?.includes('athlete_id')||!header.includes('label'))throw Error('CSV needs athlete_id, date, sport, metrics and label columns.');
  if(new Set(header).size!==header.length)throw Error('CSV headers must be unique.');
  return rows.map(values=>{if(values.length!==header.length)throw Error('CSV columns are inconsistent.');return Object.fromEntries(header.map((key,index)=>[key,values[index]]));});
}
export function evaluate(model,rows) {
  let tp=0,tn=0,fp=0,fn=0,brier=0,loss=0;
  const predictions=rows.map(row=>{const p=probability(model,row.values),label=row.label;const yes=p>=.5;if(yes&&label)tp++;else if(yes)fp++;else if(label)fn++;else tn++;brier+=(p-label)**2;loss-=label*Math.log(Math.max(p,1e-12))+(1-label)*Math.log(Math.max(1-p,1e-12));return{p,label};}).sort((a,b)=>a.p-b.p);
  let ranks=0;for(let i=0;i<predictions.length;){let end=i+1;while(end<predictions.length&&predictions[end].p===predictions[i].p)end++;const rank=(i+1+end)/2;for(let j=i;j<end;j++)if(predictions[j].label)ranks+=rank;i=end;}
  const positives=tp+fn,negatives=tn+fp,n=rows.length,precision=tp/(tp+fp||1),recall=tp/(positives||1);
  return{samples:n,positives,negatives,accuracy:(tp+tn)/n,precision,recall,f1:2*precision*recall/(precision+recall||1),balanced_accuracy:(recall+tn/(negatives||1))/2,roc_auc:positives&&negatives?(ranks-positives*(positives+1)/2)/(positives*negatives):null,brier_score:brier/n,log_loss:loss/n,confusion:{tp,tn,fp,fn}};
}
export function trainRows(input) {
  if(!Array.isArray(input)||input.length>20000)throw Error('Use an array of at most 20,000 curated rows.');
  const groups=new Map();
  input.forEach((raw,index)=>{
    if(typeof raw.athlete_id!=='string'||!raw.athlete_id.trim()||raw.athlete_id.length>120)throw Error('Each row needs a private athlete_id.');
    const metrics=Object.fromEntries(Object.keys(METRICS).map(key=>[key,raw[key]===''||raw[key]==null?0:Number(raw[key])]));
    const session=validateSession({id:String(raw.id||index),date:raw.date,sport:raw.sport,...metrics,visibility:'private'});
    const label=raw.label===''||raw.label==null?null:Number(raw.label);
    if(label!==null&&label!==0&&label!==1)throw Error('Curated labels must be 0 or 1 for elevated logged load.');
    const key=`${raw.athlete_id}\u0000${session.sport}`;
    if(!groups.has(key))groups.set(key,[]);
    groups.get(key).push({...session,label,athlete:raw.athlete_id});
  });
  const examples=[];
  for(const rows of groups.values()){
    rows.sort((a,b)=>a.date.localeCompare(b.date));
    const dates=[...new Set(rows.map(row=>row.date))];
    for(const day of dates){
      const current=rows.filter(row=>row.date===day),labels=new Set(current.filter(row=>row.label!==null).map(row=>row.label));
      if(labels.size>1)throw Error('One athlete/sport/day has conflicting labels.');
      if(!labels.size)continue;
      const now=new Date(`${day}T12:00:00Z`),cutoff=new Date(now.getTime()-55*86400000).toISOString().slice(0,10);
      const f=engineer(rows.filter(row=>row.date<=day&&row.date>=cutoff),{sport:current[0].sport,now});
      if(f.enough&&!f.entryIssue)examples.push({values:f.values,label:[...labels][0],athlete:current[0].athlete,sport:current[0].sport});
    }
  }
  const athletes=[...new Set(examples.map(row=>row.athlete))].sort((a,b)=>createHash('sha256').update(a).digest('hex').localeCompare(createHash('sha256').update(b).digest('hex')));
  if(athletes.length<5||examples.length<60)throw Error('Training needs at least 60 eligible labeled athlete-days from at least five athletes, after the six-session/28-day history gate.');
  const heldout=new Set(athletes.slice(0,Math.max(1,Math.ceil(athletes.length*.2))));
  const validation=examples.filter(row=>heldout.has(row.athlete)),training=examples.filter(row=>!heldout.has(row.athlete));
  for(const rows of [training,validation])if(rows.filter(row=>row.label===1).length<5||rows.filter(row=>row.label===0).length<5)throw Error('Training and held-out athletes each need at least five examples of both labels.');
  const means=FEATURE_NAMES.map((_,i)=>training.reduce((sum,row)=>sum+row.values[i],0)/training.length);
  const scales=means.map((mean,i)=>Math.sqrt(training.reduce((sum,row)=>sum+(row.values[i]-mean)**2,0)/training.length)||1);
  const minimums=means.map((_,i)=>Math.min(...training.map(row=>row.values[i]))),maximums=means.map((_,i)=>Math.max(...training.map(row=>row.values[i])));
  const x=training.map(row=>row.values.map((value,i)=>(value-means[i])/scales[i]));
  const positive=training.filter(row=>row.label).length,negative=training.length-positive;
  const weights=means.map(()=>0);let bias=0;
  // L2-regularized, class-balanced logistic regression; training normalization only.
  for(let epoch=0;epoch<1800;epoch++){
    const gradient=weights.map(()=>0);let biasGradient=0;
    for(let i=0;i<training.length;i++){
      const factor=training.length/(2*(training[i].label?positive:negative));
      const error=(sigmoid(bias+weights.reduce((sum,w,j)=>sum+w*x[i][j],0))-training[i].label)*factor;
      biasGradient+=error;for(let j=0;j<weights.length;j++)gradient[j]+=error*x[i][j];
    }
    bias-=.08*biasGradient/training.length;
    for(let j=0;j<weights.length;j++)weights[j]-=.08*(gradient[j]/training.length+.02*weights[j]);
  }
  const model={schema_version:1,target:'elevated_load',model_version:`opto-${randomUUID()}`,trained_at:new Date().toISOString(),feature_names:FEATURE_NAMES,means,scales,minimums,maximums,weights,bias,sports:[...new Set(training.map(row=>row.sport))],method:'L2 logistic regression, athlete-held-out validation',metrics:{}};
  model.metrics=evaluate(model,validation);
  model.evaluation={training_samples:training.length,validation_athletes:heldout.size,training_athletes:athletes.length-heldout.size,majority_baseline_accuracy:Math.max(validation.filter(row=>row.label).length,validation.filter(row=>!row.label).length)/validation.length,by_sport:Object.fromEntries(model.sports.map(sport=>{const rows=validation.filter(row=>row.sport===sport);return[sport,rows.length>=10?evaluate(model,rows):{samples:rows.length,status:'insufficient_validation'}];})),confidence_note:'Internal probabilities are not clinically calibrated. Public confidence is categorical and never high.'};
  return validateModel(model);
}
export async function approveModel(file,{privateDir=defaultPrivateDir}={}) {
  if(!/^opto-[a-zA-Z0-9-]+\.json$/.test(file))throw Error('Approve a versioned model filename from the private models directory.');
  const directory=path.join(privateDir,'models');const model=validateModel(JSON.parse(await fs.readFile(path.join(directory,file),'utf8')));
  if(model.metrics.precision<.55||model.metrics.recall<.55||model.metrics.brier_score>.25)throw Error('This baseline did not meet the minimum evaluation gate. Review the private report and improve the dataset/model before approval.');
  const temp=path.join(directory,'approved.tmp');await fs.writeFile(temp,JSON.stringify({file,approved_at:new Date().toISOString()}),{mode:0o600});await fs.rename(temp,path.join(directory,'approved.json'));
  return model.model_version;
}
export async function trainFile(file,{privateDir=defaultPrivateDir,approve=false}={}) {
  if((await fs.stat(file)).size>40000000)throw Error('Dataset exceeds the 40 MB baseline limit.');
  const bytes=await fs.readFile(file);const input=path.extname(file).toLowerCase()==='.csv'?csvRows(bytes.toString('utf8')):JSON.parse(bytes.toString('utf8'));
  const model=trainRows(input);model.data_hash=createHash('sha256').update(bytes).digest('hex');
  const directory=path.join(privateDir,'models');await fs.mkdir(directory,{recursive:true,mode:0o700});await fs.chmod(directory,0o700);
  const name=`${model.model_version}.json`;await fs.writeFile(path.join(directory,name),JSON.stringify(model,null,2),{mode:0o600});
  await fs.writeFile(path.join(directory,`${model.model_version}.evaluation.json`),JSON.stringify({model_version:model.model_version,trained_at:model.trained_at,data_hash:model.data_hash,metrics:model.metrics,evaluation:model.evaluation},null,2),{mode:0o600});
  if(approve)await approveModel(name,{privateDir});
  return{file:name,approved:approve,metrics:model.metrics};
}

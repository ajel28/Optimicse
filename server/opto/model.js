import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { FEATURE_NAMES } from './features.js';

export const defaultPrivateDir=process.env.OPTO_PRIVATE_DIR||path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../private');
export const sigmoid=value=>1/(1+Math.exp(-Math.max(-40,Math.min(40,value))));
export function probability(model,values) {return sigmoid(model.bias+model.weights.reduce((total,weight,index)=>total+weight*(values[index]-model.means[index])/model.scales[index],0));}
export function validateModel(model) {
  if(model?.schema_version!==1||model.target!=='elevated_load'||JSON.stringify(model.feature_names)!==JSON.stringify(FEATURE_NAMES)||!/^opto-[a-zA-Z0-9-]+$/.test(model.model_version||''))throw Error('Invalid model artifact.');
  for(const key of ['weights','means','scales','minimums','maximums'])if(!Array.isArray(model[key])||model[key].length!==FEATURE_NAMES.length||model[key].some(value=>!Number.isFinite(value)))throw Error('Invalid model artifact.');
  if(model.scales.some(value=>value<=0)||!Number.isFinite(model.bias)||!Array.isArray(model.sports)||!model.sports.length)throw Error('Invalid model artifact.');
  if(!model.metrics||!Number.isFinite(model.metrics.precision)||!Number.isFinite(model.metrics.recall))throw Error('Model evaluation is missing.');
  return model;
}
// Called once at startup. No request can select a model, file, or training row.
export async function loadApprovedModel(privateDir=defaultPrivateDir) {
  try {
    const pointer=JSON.parse(await fs.readFile(path.join(privateDir,'models','approved.json'),'utf8'));
    if(!/^opto-[a-zA-Z0-9-]+\.json$/.test(pointer.file||''))return null;
    const file=path.join(privateDir,'models',pointer.file);
    if((await fs.stat(file)).size>1000000)return null;
    return validateModel(JSON.parse(await fs.readFile(file,'utf8')));
  } catch {return null;}
}

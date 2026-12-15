import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createTokenVerifier } from './auth.js';
import { createApp } from './app.js';
import { createStorage } from './storage.js';
import { loadApprovedModel } from './opto/model.js';
import { optoRoutes } from './opto/routes.js';

const root=path.dirname(fileURLToPath(import.meta.url));
const domain=process.env.AUTH0_DOMAIN||'dev-q0ifv2kkqu2dra0z.us.auth0.com';
const audience=process.env.AUTH0_AUDIENCE||'https://optimicse.com/api';
const verifyToken=createTokenVerifier({domain,audience});
const storage=await createStorage({databaseUrl:process.env.DATABASE_URL||'',databaseSchema:process.env.DATABASE_SCHEMA||'',dataFile:process.env.DATA_FILE||path.join(root,'data.json')});
const model=await loadApprovedModel();
const app=createApp({storage,verifyToken,opto:optoRoutes(model),config:{
  auth0:{domain,clientId:process.env.AUTH0_CLIENT_ID||'5LJ4kV7yH3ah3XtnZ3stcnUgzdXboSGt',audience},
  allowedOrigins:(process.env.ALLOWED_ORIGINS||'').split(',').map(value=>value.trim()).filter(Boolean),
  trustProxy:Number(process.env.TRUST_PROXY_HOPS)||false,
}});
const server=app.listen(Number(process.env.PORT)||3000,process.env.HOST||'127.0.0.1',()=>console.log(`OPTIMICSE running on port ${Number(process.env.PORT)||3000} (${storage.kind} storage)`));
for(const signal of ['SIGINT','SIGTERM'])process.on(signal,async()=>{app.locals.close();server.close();await storage.close();process.exit(0);});

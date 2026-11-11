import { createApp } from '../server/app.js';
import { memoryStorage } from '../server/storage.js';

export async function fixture(options={}) {
  const storage=memoryStorage();
  const identities={coach:{sub:'coach'},player:{sub:'player'},other:{sub:'other'},player2:{sub:'player2'}};
  const app=createApp({storage,verifyToken:async token=>identities[token]||null,...options});
  const server=await new Promise(resolve=>{const s=app.listen(0,'127.0.0.1',()=>resolve(s));});
  const base=`http://127.0.0.1:${server.address().port}`;
  async function request(route,{token='player',method='GET',body,headers={}}={}) {
    const response=await fetch(base+route,{method,headers:{...(token?{Authorization:`Bearer ${token}`} :{}),...(body!==undefined?{'Content-Type':'application/json'}:{}),...headers},...(body!==undefined?{body:JSON.stringify(body)}:{})});
    const result=await response.json().catch(()=>null);
    return {status:response.status,result,headers:response.headers};
  }
  const close=async()=>{app.locals.close();server.closeAllConnections();await new Promise(resolve=>server.close(resolve));};
  return {app,storage,server,base,request,close};
}

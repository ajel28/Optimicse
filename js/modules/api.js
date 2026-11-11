/** One authenticated, same-origin/native-aware API boundary. Never embeds secrets. */
import { apiBase } from './config.js';
export class ApiError extends Error { constructor(message,status=0){super(message);this.name='ApiError';this.status=status;} }
export async function request(path,{method='GET',body,auth=true,signal,headers={},withMeta=false,keepalive=false}={}){
 const stateModule=auth?await import('./state.js'):null;const expectedSub=stateModule?.getState().user?.sub;
 const token=auth?await (await import('./auth0.js')).getToken():null;
 if(auth&&stateModule.getState().user?.sub!==expectedSub)throw new ApiError('This account changed. Please try again.',401);
 if(auth&&!token)throw new ApiError('Sign in to continue.',401);
 const controller=new AbortController();const timer=setTimeout(()=>controller.abort(),15000);
 const abort=()=>controller.abort();signal?.addEventListener('abort',abort,{once:true});
 try {const response=await fetch(`${apiBase()}${path}`,{method,headers:{Accept:'application/json',...(body!==undefined?{'Content-Type':'application/json'}:{}),...(token?{Authorization:`Bearer ${token}`} :{}),...headers},...(body!==undefined?{body:JSON.stringify(body)}:{}),signal:controller.signal,keepalive});const payload=await response.json().catch(()=>null);if(!response.ok)throw new ApiError(payload?.error||({401:'Sign in to continue.',403:'This account cannot access that.',429:'Please take a moment before trying again.'}[response.status]||'Couldn’t save that. Please try again.'),response.status);return withMeta?{data:payload,etag:response.headers.get("ETag"),status:response.status}:payload;}catch(error){if(error instanceof ApiError)throw error;throw new ApiError(error.name==='AbortError'?'This is taking longer than usual. Try again.':'Couldn’t connect. Your inputs are still here.');}finally{clearTimeout(timer);signal?.removeEventListener('abort',abort);}
}

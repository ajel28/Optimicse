/* Cache only an explicit set of public static assets. Never API/auth/personal requests. */
importScripts('/js/precache.js');
const CACHE=`optimicse-shell-${self.OPTIMICSE_SHELL_VERSION||'initial'}`;
const STATIC=new Set(self.OPTIMICSE_SHELL||['/','/index.html','/styles.css']);
self.addEventListener('install',event=>{event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll([...STATIC])).then(()=>self.skipWaiting()));});
self.addEventListener('activate',event=>{event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(key=>key.startsWith('optimicse-shell-')&&key!==CACHE).map(key=>caches.delete(key)))).then(()=>self.clients.claim()));});
self.addEventListener('fetch',event=>{
 const request=event.request,url=new URL(request.url);
 if(request.method!=='GET'||url.origin!==self.location.origin||request.headers.has('Authorization')||url.pathname.startsWith('/api/')||url.search||/^\/(?:auth|login|callback|logout)(?:\/|$|\.html$)/i.test(url.pathname))return;
 if(request.mode==='navigate'){
  event.respondWith(fetch(request).then(response=>response).catch(()=>caches.match('/index.html')));return;
 }
 if(!STATIC.has(url.pathname))return;
 event.respondWith(caches.match(url.pathname).then(cached=>cached||fetch(request).then(response=>{if(response.ok&&response.type==='basic'){const copy=response.clone();caches.open(CACHE).then(cache=>cache.put(url.pathname,copy));}return response;})));
});

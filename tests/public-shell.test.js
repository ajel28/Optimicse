import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import vm from 'node:vm';
import path from 'node:path';

test('a new public shell activates only after its offline assets finish caching',async()=>{
  const handlers={};let finishCaching,installed,activated=false;
  const cached=new Promise(resolve=>{finishCaching=resolve;});
  const scope={OPTIMICSE_SHELL:['/index.html'],addEventListener:(type,handler)=>{handlers[type]=handler;},skipWaiting:async()=>{activated=true;}};
  vm.runInNewContext(await fs.readFile('sw.js','utf8'),{self:scope,importScripts(){},caches:{open:async()=>({addAll:()=>cached})},Set});
  handlers.install({waitUntil:promise=>{installed=promise;}});
  await Promise.resolve();
  assert.equal(activated,false);
  finishCaching();await installed;
  assert.equal(activated,true);
});

test('offline worker caches public modules but never API, auth callbacks or authenticated requests',async()=>{
  const handlers={};const assets=['/index.html','/styles.css','/js/modules/auth0.js','/assets/vendor/auth0-spa-js.js'];
  const cached={cached:true};
  const scope={location:{origin:'https://app.example.test'},OPTIMICSE_SHELL:assets,OPTIMICSE_SHELL_VERSION:'test',addEventListener:(type,handler)=>{handlers[type]=handler;},clients:{claim:async()=>{}}};
  const cache={match:async()=>cached,open:async()=>({addAll:async()=>{},put:async()=>{}}),keys:async()=>[],delete:async()=>true};
  vm.runInNewContext(await fs.readFile('sw.js','utf8'),{self:scope,importScripts:()=>{},caches:cache,fetch:async()=>{throw Error('offline');},URL,Set});
  function request(url,options={}) {let response;handlers.fetch({request:{url:`https://app.example.test${url}`,method:'GET',headers:new Headers(),mode:'cors',...options},respondWith:value=>{response=value;}});return response;}
  assert.equal(request('/api/opto'),undefined);
  assert.equal(request('/api/state'),undefined);
  assert.equal(request('/index.html?code=secret&state=callback'),undefined);
  assert.equal(request('/callback'),undefined);
  assert.equal(request('/login.html'),undefined);
  assert.equal(request('/styles.css',{headers:new Headers({Authorization:'Bearer secret'})}),undefined);
  assert.equal(request('/styles.css',{method:'POST'}),undefined);
  assert.equal(await request('/js/modules/auth0.js'),cached);
  assert.equal(await request('/assets/vendor/auth0-spa-js.js'),cached);
  assert.equal(await request('/tracker',{mode:'navigate'}),cached);
});

test('public offline allowlist excludes all private server/data/model sources',async()=>{
  const scope={};vm.runInNewContext(await fs.readFile('js/precache.js','utf8'),{self:scope});
  assert.ok(scope.OPTIMICSE_SHELL.length>10);
  for(const file of scope.OPTIMICSE_SHELL) {
    assert.match(file,/^\/(?:$|index\.html$|styles\.css$|manifest\.webmanifest$|css\/|js\/|assets\/)/);
    assert.doesNotMatch(file,/\.map$|\.env|\/server\/|\/private\/|\/models\/|\/tests\//);
    if(file!=='/')await fs.access(path.join('.',file.slice(1)));
  }
});

test('component CSS has no literal palette, dimensions or composed shadows outside tokens',async()=>{
  for(const file of await fs.readdir('css')) {
    if(!file.endsWith('.css')||file==='variables.css')continue;
    const source=(await fs.readFile(`css/${file}`,'utf8')).replace(/\/\*[\s\S]*?\*\//g,'').replace(/@media[^{}]*/g,'');
    assert.doesNotMatch(source,/#[0-9a-f]{3,8}\b|rgba?\(|hsla?\(|\d+(?:\.\d+)?px\b/i,file);
    for(const match of source.matchAll(/box-shadow\s*:\s*([^;}]*)/g))assert.match(match[1],/^(?:none|var\(--[\w-]+\))\s*$/,`${file}: ${match[0]}`);
  }
});

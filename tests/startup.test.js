import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import vm from 'node:vm';

const source=(await fs.readFile('js/main.js','utf8')).replace(/^import .*;\s*$/gm,'');

for(const initialHash of ['', '#/tracker', '#/team', '#/about', '#/profile']) {
  test(`document launch opens Home instead of restored route ${initialHash || '(empty)'}`,async()=>{
    const location={pathname:'/',search:'?qaRole=coach',hash:initialHash,port:'4173',protocol:'http:'};
    const listeners=new Map();
    const rendered=[];
    let finishAuth;
    const authReady=new Promise(resolve=>{finishAuth=resolve;});
    const history={state:{retained:true},replaceState(state,title,url){
      this.state=state;
      const next=new URL(url,'https://app.example.test');
      location.hash=next.hash;
      location.search=next.search;
    }};
    const window={history,location,addEventListener:(type,fn)=>listeners.set(type,fn)};
    vm.runInNewContext(source,{
      URLSearchParams,window,location,navigator:{},document:{getElementById:()=>null,querySelector:()=>null},
      loadState(){},initSyncFeedback(){},initTheme(){},initNavigationMotion(){},
      initAuth:()=>authReady,route:()=>rendered.push(location.hash),
    });
    assert.equal(location.hash,'#/');
    assert.equal(location.search,'?qaRole=coach');
    assert.equal(history.state.retained,true);
    assert.deepEqual(rendered,['#/'],'Home renders even while authentication is unresolved');
    assert.equal(listeners.has('hashchange'),true);
    finishAuth();
    await new Promise(resolve=>setImmediate(resolve));
    assert.deepEqual(rendered,['#/','#/']);
    location.hash='#/team';
    listeners.get('hashchange')();
    assert.deepEqual(rendered,['#/','#/','#/team'],'in-app and history navigation stay available');
  });
}

test('launch normalization preserves sign-in callback parameters for Auth0',async()=>{
  const location={pathname:'/',search:'?code=callback-code&state=callback-state',hash:'#/tracker',port:'',protocol:'https:'};
  let receivedSearch;
  let renders=0;
  const window={history:{state:null,replaceState(state,title,url){location.hash=new URL(url,'https://app.example.test').hash;}},addEventListener(){}};
  vm.runInNewContext(source,{
    URLSearchParams,window,location,navigator:{},document:{getElementById:()=>null,querySelector:selector=>selector==='#app form'?{}:null},
    loadState(){},initSyncFeedback(){},initTheme(){},initNavigationMotion(){},route(){renders++;},
    async initAuth(){receivedSearch=location.search;},
  });
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(receivedSearch,'?code=callback-code&state=callback-state');
  assert.equal(location.hash,'#/auth');
  assert.equal(renders,2,'callback completion refreshes the account screen even with its hidden signup form');
});

test('failed sign-in initialization leaves Home and navigation usable',async()=>{
  const location={pathname:'/',search:'',hash:'',port:'4173',protocol:'http:'};
  const listeners=new Map(),rendered=[];
  const window={history:{state:null,replaceState(state,title,url){location.hash=new URL(url,'https://app.example.test').hash;}},addEventListener:(type,fn)=>listeners.set(type,fn)};
  vm.runInNewContext(source,{
    URLSearchParams,window,location,navigator:{},document:{getElementById:()=>null,querySelector:()=>null},console:{warn(){}},
    loadState(){},initSyncFeedback(){},initTheme(){},initNavigationMotion(){},route:()=>rendered.push(location.hash),
    async initAuth(){throw new Error('Session check failed');},
  });
  assert.deepEqual(rendered,['#/']);
  await new Promise(resolve=>setImmediate(resolve));
  location.hash='#/about';listeners.get('hashchange')();
  assert.equal(rendered.at(-1),'#/about');
});

for(const hash of ['#/auth','#/auth?role=coach']) {
  test(`intentional sign-in entry ${hash} survives a document load`,()=>{
    const location={pathname:'/',search:'',hash,port:'4173',protocol:'http:'};
    const window={history:{state:null,replaceState(state,title,url){location.hash=new URL(url,'https://app.example.test').hash;}},addEventListener(){}};
    vm.runInNewContext(source,{
      URLSearchParams,window,location,navigator:{},document:{getElementById:()=>null,querySelector:()=>null},
      loadState(){},initSyncFeedback(){},initTheme(){},initNavigationMotion(){},route(){},
      initAuth:()=>new Promise(()=>{}),
    });
    assert.equal(location.hash,hash);
  });
}

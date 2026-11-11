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
      window,location,navigator:{},document:{getElementById:()=>null},
      loadState(){},initSyncFeedback(){},initTheme(){},initNavigationMotion(){},
      initAuth:()=>authReady,route:()=>rendered.push(location.hash),
    });
    assert.equal(location.hash,'#/');
    assert.equal(location.search,'?qaRole=coach');
    assert.equal(history.state.retained,true);
    assert.deepEqual(rendered,[],'wait for authentication before routing');
    assert.equal(listeners.has('hashchange'),false);
    finishAuth();
    await new Promise(resolve=>setImmediate(resolve));
    assert.deepEqual(rendered,['#/']);
    location.hash='#/team';
    listeners.get('hashchange')();
    assert.deepEqual(rendered,['#/','#/team'],'in-app and history navigation stay available');
  });
}

test('launch normalization preserves sign-in callback parameters for Auth0',async()=>{
  const location={pathname:'/',search:'?code=callback-code&state=callback-state',hash:'#/tracker',port:'',protocol:'https:'};
  let receivedSearch;
  const window={history:{state:null,replaceState(state,title,url){location.hash=new URL(url,'https://app.example.test').hash;}},addEventListener(){}};
  vm.runInNewContext(source,{
    window,location,navigator:{},document:{getElementById:()=>null},
    loadState(){},initSyncFeedback(){},initTheme(){},initNavigationMotion(){},route(){},
    async initAuth(){receivedSearch=location.search;},
  });
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(receivedSearch,'?code=callback-code&state=callback-state');
  assert.equal(location.hash,'#/');
});

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import vm from 'node:vm';

const source=(await fs.readFile('js/modules/auth0.js','utf8'))
  .replace(/^import .*;\s*$/gm,'')
  .replace(/^export /gm,'')
  .replace(/import\((["'])(.*?)\1\)/g,'importModule("$2")')
  +'\nglobalThis.authApi={initAuth,getAuthError};';

for(const search of ['?error=access_denied&error_description=Service+not+found&state=transaction','?code=failed-code&state=transaction']) {
  test('provider callback failure stays on sign-in and exposes a safe message',async()=>{
    const location={origin:'https://app.example.test',search,hash:'#/auth'};
    const replaced=[];let handled=false;
    const context=vm.createContext({
      URLSearchParams,navigator:{onLine:true},document:{title:'OPTIMICSE'},
      window:{location,history:{replaceState(state,title,url){replaced.push(url);}}},console:{warn(){},error(){}},
      getState:()=>({user:null}),setState(){},switchUser(){},
      async importModule(path){
        if(path==='/assets/vendor/auth0-spa-js.js')return {createAuth0Client:async()=>({
          async handleRedirectCallback(){handled=true;throw new Error('Provider rejected authorization');},
        })};
        if(path==='./api.js')return {request:async()=>({auth0:{audience:'https://optimicse.com/api'}})};
        throw new Error(`Unexpected import: ${path}`);
      },
    });
    vm.runInContext(source,context);
    await context.authApi.initAuth();
    assert.equal(handled,true);
    assert.equal(replaced.at(-1),'/#/auth');
    assert.match(context.authApi.getAuthError(),/sign-in is temporarily unavailable/i);
    assert.doesNotMatch(context.authApi.getAuthError(),/failed-code|transaction|Service not found/);
  });
}

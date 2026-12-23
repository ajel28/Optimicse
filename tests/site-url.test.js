import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { parseSiteUrl } from '../server/app.js';
import { fixture } from './helpers.js';

const OLD='optimicse.onrender.com';
const NEW='optimicse.com';
// fetch() does not allow setting Host, so these requests use node:http.
const get=(f,path,host,headers={})=>new Promise((resolve,reject)=>{
  http.get({host:'127.0.0.1',port:f.server.address().port,path,agent:false,headers:{Host:host,...headers}},res=>{
    let body='';res.setEncoding('utf8');res.on('data',chunk=>{body+=chunk;});res.on('end',()=>resolve({status:res.statusCode,headers:res.headers,body}));
  }).on('error',reject);
});

test('without SITE_URL the current address serves the site unchanged',async t=>{
  const f=await fixture();t.after(f.close);
  const page=await get(f,'/',OLD);
  assert.equal(page.status,200);
  assert.match(page.body,/property="og:image" content="https:\/\/optimicse\.onrender\.com\/assets\/share\.jpg"/);
});

test('with SITE_URL the new address serves the site and names itself in link previews',async t=>{
  const f=await fixture({config:{siteUrl:'https://optimicse.com'}});t.after(f.close);
  for(const path of ['/','/index.html','/?code=abc&state=xyz']){
    const page=await get(f,path,NEW);
    assert.equal(page.status,200,path);
    assert.match(page.headers['content-type'],/text\/html/);
    assert.match(page.body,/property="og:url" content="https:\/\/optimicse\.com\/"/);
    assert.match(page.body,/property="og:image" content="https:\/\/optimicse\.com\/assets\/share\.jpg"/);
    assert.doesNotMatch(page.body,/onrender\.com/);
  }
});

test('with SITE_URL pages at the old address move, and everything that must stay does',async t=>{
  const f=await fixture({config:{siteUrl:'https://optimicse.com'}});t.after(f.close);
  for(const [path,target] of [['/','https://optimicse.com/'],['/?ref=a','https://optimicse.com/?ref=a'],['/index.html','https://optimicse.com/index.html'],['/login.html','https://optimicse.com/login.html']]){
    const moved=await get(f,path,OLD,{'Sec-Fetch-Mode':'navigate'});
    assert.equal(moved.status,302,path);assert.equal(moved.headers.location,target);
  }
  assert.equal((await get(f,'/',OLD)).status,302,'link crawlers send no Sec-Fetch-Mode');
  assert.equal((await get(f,'/?code=abc&state=xyz',OLD,{'Sec-Fetch-Mode':'navigate'})).status,200,'a returning sign-in finishes');
  assert.equal((await get(f,'/',OLD,{'Sec-Fetch-Mode':'cors'})).status,200,'the service worker can still fill its cache');
  for(const path of ['/api/health','/sw.js','/styles.css','/assets/share.jpg'])assert.equal((await get(f,path,OLD)).status,200,path);
  assert.equal((await get(f,'/api/state',OLD)).status,401,'apps built for the old address keep working');
});

test('SITE_URL must be a plain https origin',()=>{
  assert.equal(parseSiteUrl(undefined),'');
  assert.equal(parseSiteUrl(''),'');
  assert.equal(parseSiteUrl('https://optimicse.com'),'https://optimicse.com');
  assert.equal(parseSiteUrl(' https://optimicse.com/ '),'https://optimicse.com');
  for(const value of ['optimicse.com','http://optimicse.com','https://optimicse.com/app','https://optimicse.com/?a=1'])assert.throws(()=>parseSiteUrl(value),/SITE_URL/);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createStorage } from '../server/storage.js';

test('legacy JSON records round-trip without dropping existing account data',async t=>{
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'optimicse-storage-'));t.after(()=>fs.rm(dir,{recursive:true,force:true}));
  const file=path.join(dir,'data.json');
  const legacy={player:{updatedAt:'2026-11-10T12:00:00Z',data:{profile:{firstName:'Alex'},sessions:[],meals:{targets:{calories:2400}},customLegacyField:{keep:true}}},teams:{test:{id:'test',coachSub:'coach',roster:[]}}};
  await fs.writeFile(file,JSON.stringify(legacy));
  const store=await createStorage({dataFile:file});
  assert.deepEqual(await store.get('player'),legacy.player);
  const record=await store.get('player');record.role='player';await store.put('player',record);await store.close();
  const reopened=await createStorage({dataFile:file});
  assert.deepEqual((await reopened.get('player')).data.customLegacyField,{keep:true});
  assert.deepEqual(await reopened.getTeam('test'),legacy.teams.test);
  assert.equal((await fs.stat(file)).mode&0o777,0o600);
});

test('corrupt saved data fails closed instead of resetting accounts',async t=>{
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'optimicse-corrupt-'));t.after(()=>fs.rm(dir,{recursive:true,force:true}));
  const file=path.join(dir,'data.json');await fs.writeFile(file,'corrupt');
  await assert.rejects(createStorage({dataFile:file}),/Restore the data file/);
  assert.equal(await fs.readFile(file,'utf8'),'corrupt');
});

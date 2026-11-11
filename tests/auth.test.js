import test from 'node:test';
import assert from 'node:assert/strict';
import { generateKeyPair, exportJWK, createLocalJWKSet, SignJWT } from 'jose';
import { createTokenVerifier } from '../server/auth.js';

test('real JWT verification checks signature, issuer, audience and expiry',async()=>{
  const {privateKey,publicKey}=await generateKeyPair('RS256');
  const jwk={...await exportJWK(publicKey),kid:'test-key',alg:'RS256'};
  const verify=createTokenVerifier({domain:'tenant.example.test',audience:'https://optimicse.com/api',keySet:createLocalJWKSet({keys:[jwk]})});
  const sign=({issuer='https://tenant.example.test/',audience='https://optimicse.com/api',expiry='5m',sub='player'}={})=>new SignJWT({'https://optimicse.com/role':'player'}).setProtectedHeader({alg:'RS256',kid:'test-key'}).setIssuer(issuer).setAudience(audience).setSubject(sub).setIssuedAt().setExpirationTime(expiry).sign(privateKey);
  assert.equal((await verify(await sign())).sub,'player');
  assert.equal(await verify(await sign({audience:'another-api'})),null);
  assert.equal(await verify(await sign({issuer:'https://wrong.example.test/'})),null);
  assert.equal(await verify(await sign({expiry:'-1m'})),null);
  assert.equal(await verify(await sign({sub:''})),null);
  const signed=await sign();assert.equal(await verify(signed.slice(0,-8)+'tampered'),null);
  assert.equal(await verify('not-a-token'),null);
});

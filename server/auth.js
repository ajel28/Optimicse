import { createRemoteJWKSet, jwtVerify } from 'jose';

export function createTokenVerifier({domain,audience,keySet}) {
  if(!/^[a-z0-9.-]+$/i.test(domain)||!audience)throw new Error('Configure the Auth0 domain and API audience.');
  const keys=keySet||createRemoteJWKSet(new URL(`https://${domain}/.well-known/jwks.json`));
  return async token=>{
    try {
      const {payload}=await jwtVerify(token,keys,{issuer:`https://${domain}/`,audience,algorithms:['RS256']});
      if(typeof payload.sub!=='string'||!payload.sub||!Number.isFinite(payload.exp))return null;
      if(payload.iat&&payload.iat>Date.now()/1000+60)return null;
      return {sub:payload.sub,exp:payload.exp,iat:payload.iat,role:payload['https://optimicse.com/role']};
    } catch { return null; }
  };
}

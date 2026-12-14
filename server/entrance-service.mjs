import {resolveVerifiedIdentity} from './identity-map.mjs';
import {register} from './registration.mjs';
import {resolveActor} from './session.mjs';
import {canAccess} from './access.mjs';
// Dependencies must be supplied by the independent server, never by request JSON.
export function createEntranceService({db,verifyProvider}){
 const verify=token=>resolveVerifiedIdentity(db,verifyProvider,token);
 return {
 async register(token,kind,profile){
  const identity=await verify(token);
  if(!identity)throw Error('Unauthorized');
  if(profile?.email?.trim().toLowerCase()!==identity.email.toLowerCase())throw Error('Verified email required');
  return register(db,identity,kind,profile);
 },
 async signIn(token,kind,serverSession){
  if(!['professional','employer'].includes(kind))throw Error('Invalid entrance');
  const actor=await resolveActor(db,verify,token,serverSession);
  if(!actor||actor.kind!==kind)throw Error('Unauthorized');
  return {status:actor.status,kind:actor.kind,access:canAccess(actor)};
 }
 };
}

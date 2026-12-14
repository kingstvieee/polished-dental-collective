import {randomUUID} from 'node:crypto';
// Run with a dedicated database connection. Provider identity is verified server-side.
export async function resolveVerifiedIdentity(db,verifyProvider,token){
 if(!token)return null;
 const identity=await verifyProvider(token);
 if(identity?.provider!=='google'||typeof identity.subject!=='string'||!identity.subject||typeof identity.email!=='string'||!identity.email)return null;
 const {rows}=await db.query(
 'INSERT INTO provider_identities(provider,subject,member_id) VALUES($1,$2,$3) ON CONFLICT(provider,subject) DO UPDATE SET subject=EXCLUDED.subject RETURNING member_id',
 [identity.provider,identity.subject,randomUUID()]);
 if(!rows[0]?.member_id)throw Error('Identity mapping unavailable');
 return {id:rows[0].member_id,email:identity.email};
}

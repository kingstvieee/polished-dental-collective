import {test} from 'node:test';
import assert from 'node:assert/strict';
import {resolveVerifiedIdentity} from './identity-map.mjs';
test('verified provider identity maps to stable internal UUID',async()=>{
 const records=new Map();
 const db={query:async(sql,[provider,subject,id])=>{const k=provider+':'+subject;if(!records.has(k))records.set(k,id);return {rows:[{member_id:records.get(k)}]}}};
 const verify=async()=>({provider:'google',subject:'subject-1',email:'test@example.invalid'});
 const a=await resolveVerifiedIdentity(db,verify,'token'),b=await resolveVerifiedIdentity(db,verify,'token');
 assert.match(a.id,/^[0-9a-f-]{36}$/);assert.equal(a.id,b.id);
});
test('missing or invalid identity never queries database',async()=>{
 const db={query:async()=>{throw Error('unexpected query')}};
 assert.equal(await resolveVerifiedIdentity(db,async()=>null,'token'),null);
 assert.equal(await resolveVerifiedIdentity(db,async()=>({provider:'google',subject:'x'}),'token'),null);
 assert.equal(await resolveVerifiedIdentity(db,async()=>{throw Error('unexpected verify')},''),null);
});

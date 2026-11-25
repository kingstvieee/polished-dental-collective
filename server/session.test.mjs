import {test} from 'node:test';import assert from 'node:assert/strict';import {resolveActor} from './session.mjs';import {canAccess} from './access.mjs';
test('rotated key cannot unlock employer',async()=>{const actor=await resolveActor({query:async()=>({rows:[{id:'a',kind:'employer',status:'approved',key_version:2}]})},async()=>({id:'a'}),'token',{memberId:'a',keyVersion:1,verified:true});assert.equal(canAccess(actor),false)});
test('missing identity denied',async()=>assert.equal(await resolveActor(null,async()=>null,'token',null),null));

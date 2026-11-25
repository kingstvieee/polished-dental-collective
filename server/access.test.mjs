import {test} from 'node:test';import assert from 'node:assert/strict';import {canAccess,canReview,canReadCredential,canDiscover} from './access.mjs';import {canPublish,packages} from './packages.mjs';
test('pending and revoked denied',()=>{for(const status of ['pending','revoked','declined','moreInformation'])assert.equal(canAccess({status,kind:'professional'}),false)});
test('employer needs key',()=>{assert.equal(canAccess({status:'approved',kind:'employer'}),false);assert.equal(canAccess({status:'approved',kind:'employer',keyVerified:true}),true)});
test('owner only',()=>assert.equal(canReview({role:'employer'}),false));
test('credential privacy',()=>assert.equal(canReadCredential({id:1},{applicantId:2}),false));
test('consent required',()=>assert.equal(canDiscover({kind:'employer',status:'approved',keyVerified:true},{kind:'professional',status:'approved',discoverable:false}),false));
test('credits and approval required',()=>{assert.equal(canPublish({kind:'employer',status:'pending',keyVerified:true},3),false);assert.equal(packages.signature.cents,30000)});

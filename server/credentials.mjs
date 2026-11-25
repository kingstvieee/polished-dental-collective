import {randomBytes,createCipheriv,createDecipheriv} from 'node:crypto';
import {canReadCredential} from './access.mjs';
export function encryptCredential(bytes,key){if(!Buffer.isBuffer(bytes)||bytes.length===0||bytes.length>10*1024*1024||key.length!==32)throw Error('Invalid document or key');const iv=randomBytes(12);const cipher=createCipheriv('aes-256-gcm',key,iv);const body=Buffer.concat([cipher.update(bytes),cipher.final()]);return Buffer.concat([iv,cipher.getAuthTag(),body])}
export function decryptCredential(actor,record,bytes,key){if(!canReadCredential(actor,record))throw Error('Forbidden');const cipher=createDecipheriv('aes-256-gcm',key,bytes.subarray(0,12));cipher.setAuthTag(bytes.subarray(12,28));return Buffer.concat([cipher.update(bytes.subarray(28)),cipher.final()])}

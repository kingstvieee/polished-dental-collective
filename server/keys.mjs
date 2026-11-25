import {randomBytes,scryptSync,timingSafeEqual} from 'node:crypto';
export function issueKey(){const key=randomBytes(24).toString('base64url');const salt=randomBytes(16).toString('hex');return {key,hash:salt+':'+scryptSync(key,salt,64).toString('hex')}}
export function verifyKey(key,hash){if(typeof key!=='string'||key.length>128||typeof hash!=='string'||!/^([a-f0-9]{32}):([a-f0-9]{128})$/.test(hash))return false;const [salt,digest]=hash.split(':');return timingSafeEqual(scryptSync(key,salt,64),Buffer.from(digest,'hex'))}

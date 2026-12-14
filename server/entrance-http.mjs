import {createEntranceService} from './entrance-service.mjs';
import {resolveVerifiedIdentity} from './identity-map.mjs';
import {verifyKey} from './keys.mjs';
export function entranceHandler({withDb,verifyProvider}){
 const routes={'/entrance/register':['professional',true],'/entrance/request-key':['employer',true],'/entrance/professional-signin':['professional',false],'/entrance/employer-signin':['employer',false]};
 return async(req,res)=>{
 const reply=(status,data)=>{res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify(data))};
 const route=routes[req.url];if(req.method!=='POST'||!route)return reply(404,{error:'Not found'});
 const token=/^Bearer ([^\s]+)$/.exec(req.headers.authorization||'')?.[1];if(!token)return reply(401,{error:'Unauthorized'});
 try{
 let raw='';for await(const chunk of req){raw+=chunk;if(raw.length>16384)return reply(413,{error:'Too large'})}
 const body=JSON.parse(raw||'{}');const [kind,registration]=route;
 const result=await withDb(async db=>{
 const service=createEntranceService({db,verifyProvider});
 if(registration)return service.register(token,kind,body.profile);
 let session=null;
 if(kind==='employer'){
 const identity=await resolveVerifiedIdentity(db,verifyProvider,token);
 if(!identity)throw Error('Unauthorized');
 const {rows}=await db.query('SELECT key_hash,key_version FROM members WHERE id=$1 AND kind=$2 AND status=$3',[identity.id,kind,'approved']);
 const m=rows[0];if(m&&verifyKey(body.key,m.key_hash))session={memberId:identity.id,keyVersion:m.key_version,verified:true};
 }
 return service.signIn(token,kind,session);
 });return reply(200,result);
 }catch{return reply(403,{error:'Request denied'})}
 };
}

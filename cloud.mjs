import {createCipheriv,createDecipheriv,randomBytes} from 'node:crypto';
export const cloud=process.env.LUMO_CLOUD==='1';
export const publicOrigin=cloud&&process.env.RAILWAY_PUBLIC_DOMAIN?'https://'+process.env.RAILWAY_PUBLIC_DOMAIN:'';
export function cloudKey(){
 const k=Buffer.from(process.env.LUMO_ENCRYPTION_KEY||'','base64');
 if(k.length!==32)throw Error('LUMO_ENCRYPTION_KEY must contain 32 bytes in base64');
 return k
}
export function seal(value){
 const iv=randomBytes(12),c=createCipheriv('aes-256-gcm',cloudKey(),iv);
 const data=Buffer.concat([c.update(value,'utf8'),c.final()]);
 return Buffer.concat([iv,c.getAuthTag(),data])
}
export function unseal(value){
 const b=Buffer.from(value),c=createDecipheriv('aes-256-gcm',cloudKey(),b.subarray(0,12));c.setAuthTag(b.subarray(12,28));
 return Buffer.concat([c.update(b.subarray(28)),c.final()]).toString('utf8')
}

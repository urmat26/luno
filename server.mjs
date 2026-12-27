import {cloud,publicOrigin,cloudKey} from './cloud.mjs';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {accounts,fail} from './accounts.mjs';
import {createStore} from './store.mjs';
const root=path.dirname(fileURLToPath(import.meta.url));
const dir=process.env.DATA_DIR||path.join(root,'data');fs.mkdirSync(dir,{recursive:true});
const port=Number(process.env.PORT||process.env.LUMO_PORT||3037); if(cloud)cloudKey();
const files={'/':'lumo.html','/app.js':'app.js','/account.js':'account.js','/style.css':'style.css','/logo.svg':'logo.svg'};
const db=accounts(dir),running=new Map();
function stop(id){running.get(id)?.stop();running.delete(id)}
function store(shop){
 if(!running.has(shop.id))running.set(shop.id,createStore(path.join(dir,shop.filename),db.open(shop)));
 return running.get(shop.id)
}
async function body(req){
 const parts=[];let size=0;
 for await(const chunk of req){size+=chunk.length;if(size>16384)fail(413,'Слишком длинное значение.');parts.push(chunk)}
 try{return JSON.parse(Buffer.concat(parts).toString())}catch{fail(400,'Проверьте данные.')}
}
const server=http.createServer(async(req,res)=>{
 const send=(status,v,m='application/json')=>{res.writeHead(status,{'Content-Type':m+'; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','X-Frame-Options':'DENY','Referrer-Policy':'no-referrer','Content-Security-Policy':"default-src 'self'; img-src 'self' data: https://*.wbcontent.net https://*.wbbasket.ru; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'; object-src 'none'"});res.end(m==='application/json'?JSON.stringify(v):v)};
 try{
 if(!(cloud?publicOrigin&&req.headers.host===new URL(publicOrigin).host:['127.0.0.1:'+port,'localhost:'+port].includes(req.headers.host)))return send(403,{});
 const url=new URL(req.url,'http://localhost').pathname;
 if(req.method==='GET'&&Object.hasOwn(files,url)){
 const file=files[url];return send(200,fs.readFileSync(path.join(root,file)),{html:'text/html',js:'text/javascript',css:'text/css',svg:'image/svg+xml'}[file.split('.').pop()])}
 if(!url.startsWith('/api/'))return send(404,{});
 const post=req.method==='POST';
 if(post&&(req.headers.origin!==(cloud?publicOrigin:'http://'+req.headers.host)||req.headers['x-requested-with']!=='lumo'||!req.headers['content-type']?.startsWith('application/json')))return send(403,{});
 if(post&&['/api/login','/api/register'].includes(url))return send(200,await db.auth(req,res,await body(req),url==='/api/register'));
 const s=db.session(req);
 if(!s)return send(401,{error:'Войдите в Lumo.'});
 if(req.method==='GET'&&url==='/api/me')return send(200,{login:s.login,shops:db.list(s.user),shop:s.shop,nonce:s.nonce});
 if(req.headers['x-lumo-tab']!==s.nonce)return send(409,{reload:true,error:'Кабинет изменился. Откройте его заново.'});
 if(post&&url==='/api/logout'){db.logout(req,res);return send(200,{})}
 if(post&&url==='/api/connect'){let v=await db.attach(s,await body(req));stop(v.shop);return send(200,v)}
 if(post&&['/api/select','/api/disconnect'].includes(url)){
 const b=await body(req);
 if(!Number.isSafeInteger(b.id))return send(400,{});
 if(url==='/api/select')return send(200,db.select(s,b.id));
 const out=db.remove(s,b.id);stop(b.id);return send(200,out)
 }
 const shop=db.get(s.user,s.shop);
 if(!shop)return send(403,{error:'Сначала подключите магазин.'});
 if(req.method==='GET'&&url==='/api/economics'){
  const shops=db.list(s.user).map(({id,label})=>{
   try{return {id,label,...store(db.get(s.user,id)).economics()}}
   catch{return {id,label,error:'Не удалось прочитать отчёт'}}
  });
  return send(200,{active:shop.id,shops})
 }
 return await store(shop).serve(req,url,send)
 }catch(err){if(!res.headersSent)send(err.status||500,{error:err.status?err.message:'Не удалось выполнить запрос. Повторите попытку.'})}
});
server.listen(port,cloud?'0.0.0.0':'127.0.0.1',()=>console.log('Lumo http://127.0.0.1:'+port));


import {cloud,seal,unseal} from './cloud.mjs';
import {DatabaseSync} from 'node:sqlite';
import {randomBytes,createHash,scrypt,timingSafeEqual} from 'node:crypto';
import {promisify} from 'node:util';
import {spawnSync} from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
const hash=x=>createHash('sha256').update(x).digest('hex');
const random=()=>randomBytes(32).toString('hex');
const derive=(password,salt)=>promisify(scrypt)(password,salt,64,{N:65536,r:8,p:2,maxmem:96*1024*1024});
export function fail(status,message){throw Object.assign(new Error(message),{status})}
function protect(value,encode){
 if(cloud)return encode?seal(value):unseal(value);
 const cmd="Add-Type -AssemblyName System.Security; $ErrorActionPreference='Stop'; $v=[Convert]::FromBase64String([Console]::ReadLine()); [Console]::Write([Convert]::ToBase64String([Security.Cryptography.ProtectedData]::"+(encode?'Protect':'Unprotect')+"($v,$null,'CurrentUser')))";
 const result=spawnSync(path.join(process.env.SystemRoot,'System32','WindowsPowerShell','v1.0','powershell.exe'),['-NoProfile','-NonInteractive','-Command',cmd],{input:Buffer.from(value).toString('base64')+'\n',windowsHide:true,encoding:'utf8',timeout:15000});
 if(result.status!==0||!result.stdout)fail(500,'Windows не удалось защитить или прочитать токен. Войдите под прежним пользователем Windows.');
 return Buffer.from(result.stdout,'base64')
}
export async function identify(token){
 let r;
 try{r=await fetch('https://common-api.wildberries.ru/api/v1/seller-info',{headers:{Authorization:token},redirect:'error',signal:AbortSignal.timeout(15000)})}
 catch{fail(502,'Нет связи с Wildberries. Повторите попытку позже.')}
 if(!r.ok)fail(422,r.status===429?'Лимит WB. Повторите через минуту.':r.status===401||r.status===403?'WB отклонил токен. Проверьте его срок и права.':'Не удалось подтвердить магазин в WB. Попробуйте позже.');
 const j=await r.json();
 if(!j.sid||typeof j.sid!=='string')fail(422,'WB не вернул идентификатор продавца.');
 return {seller:hash(j.sid),name:j.tradeMark||j.name||'Магазин WB'}
}
export function accounts(dir,verify=identify){
 const db=new DatabaseSync(path.join(dir,'accounts.sqlite'));
 db.exec(`PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000;
 CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY, login TEXT UNIQUE NOT NULL, salt TEXT NOT NULL, digest BLOB NOT NULL);
 CREATE TABLE IF NOT EXISTS shops(id INTEGER PRIMARY KEY, owner INTEGER NOT NULL REFERENCES users, seller TEXT NOT NULL, label TEXT NOT NULL, secret BLOB, filename TEXT UNIQUE NOT NULL, UNIQUE(owner,seller));
 CREATE TABLE IF NOT EXISTS sessions(id TEXT PRIMARY KEY, user INTEGER REFERENCES users, expires INTEGER, shop INTEGER, nonce TEXT NOT NULL);
 CREATE TRIGGER IF NOT EXISTS max_shops BEFORE INSERT ON shops WHEN (SELECT count(*) FROM shops WHERE owner=NEW.owner AND secret IS NOT NULL)>=5 BEGIN SELECT RAISE(ABORT,'limit'); END;`);
 const run=(q,...a)=>db.prepare(q).run(...a),one=(q,...a)=>db.prepare(q).get(...a);
 const legacy=path.join(dir,'legacy.sha256'),previous=fs.existsSync(legacy)?fs.readFileSync(legacy,'utf8').trim():null;
 const get=(uid,id)=>one('SELECT * FROM shops WHERE id=? AND owner=? AND secret IS NOT NULL',id,uid);
 const list=uid=>db.prepare('SELECT id,label FROM shops WHERE owner=? AND secret IS NOT NULL ORDER BY id').all(uid);
 const cookie=req=>hash(req.headers.cookie?.match(/(?:^|; *)lumo_sid=([a-f0-9]{64})(?:;|$)/)?.[1]||'');
 const session=req=>one('SELECT s.*,u.login FROM sessions s JOIN users u ON u.id=s.user WHERE s.id=? AND expires>?',cookie(req),Date.now());
 const failures=new Map();let deriving=0;
 async function auth(req,res,b,signup){
 const login=String(b.login||'').trim().normalize('NFKC').toLowerCase(),pass=b.password;
 if(!/^[\p{L}\p{N}_.@+-]{3,60}$/u.test(login)||typeof pass!=='string'||pass.length<8||pass.length>256||!pass.trim())fail(400,'Логин от 3 до 60 символов без пробелов. Пароль от 8 до 256 символов.');
 const now=Date.now();for(const [k,x] of failures)if(now>x.until)failures.delete(k);
 const f=failures.get(login)||{n:0,until:now+60000};if(f.n>=6||deriving>=3)fail(429,'Много попыток входа. Подождите минуту.');
 failures.set(login,f);f.n++;
 let user=one('SELECT * FROM users WHERE login=?',login);const salt=user?.salt||random();
 deriving++;let digest;try{digest=await derive(pass,salt)}finally{deriving--}
 if(signup){
 if(!run('INSERT OR IGNORE INTO users(login,salt,digest) VALUES(?,?,?)',login,salt,digest).changes)fail(409,'Этот логин уже занят. Войдите или выберите другой.');
 user=one('SELECT id FROM users WHERE login=?',login)
 }else if(!user||!timingSafeEqual(user.digest,digest))fail(401,'Неверный логин или пароль.');
 failures.delete(login);
 const sid=random(),shop=list(user.id)[0]?.id??null;
 run('DELETE FROM sessions WHERE id=? OR expires<=?',cookie(req),now);
 run('INSERT INTO sessions VALUES(?,?,?,?,?)',hash(sid),user.id,now+12*3600000,shop,random());
 res.setHeader('Set-Cookie','lumo_sid='+sid+'; HttpOnly; SameSite=Strict; Path=/api; Max-Age=43200'+(cloud?'; Secure':''));
 return {shop}
 }
 function select(s,id){
 if(id!=null&&!get(s.user,id))fail(404,'Магазин недоступен.');
 run('UPDATE sessions SET shop=?,nonce=? WHERE id=?',id,random(),s.id);
 return {shop:id}
 }
 async function attach(s,b){
 const token=typeof b.token==='string'?b.token.trim().replace(/^Bearer +/i,''):'';
 if(!/^[!-~]{16,8192}$/.test(token))fail(400,'Вставьте токен Wildberries целиком.');
 const {seller,name}=await verify(token);
 if(!one('SELECT id FROM sessions WHERE id=? AND nonce=? AND expires>?',s.id,s.nonce,Date.now()))fail(409,'Войдите заново.');
 let old=one('SELECT * FROM shops WHERE owner=? AND seller=?',s.user,seller);
 if(b.id!=null&&(!old||old.id!==b.id||!old.secret))fail(409,'Этот токен принадлежит другому магазину. Для него выберите «Добавить магазин».');
 if(!b.id&&old?.secret)fail(409,'Магазин уже подключён. Для замены токена выберите его в списке.');
 if(!old?.secret&&list(s.user).length>=5)fail(409,'Подключено 5 магазинов. Сначала отключите один из них.');
 const label=String(b.label||'').trim().slice(0,70)||old?.label||String(name).slice(0,70);
 const encrypted=protect(token,true);
 if(old)run('UPDATE shops SET label=?,secret=? WHERE id=?',label,encrypted,old.id);
 else{
 const migrate=!cloud&&previous===seller&&!one("SELECT id FROM shops WHERE filename='orders.sqlite'");
 const file=migrate?'orders.sqlite':'shop-'+random()+'.sqlite';
 run('INSERT INTO shops(owner,seller,label,secret,filename) VALUES(?,?,?,?,?)',s.user,seller,label,encrypted,file);
 old=one('SELECT id FROM shops WHERE owner=? AND seller=?',s.user,seller)
 }
 return select(s,old.id)
 }
 function remove(s,id){
 if(!get(s.user,id))fail(404,'Магазин недоступен.');
 run('UPDATE shops SET secret=NULL WHERE id=? AND owner=?',id,s.user);
 run('UPDATE sessions SET shop=NULL,nonce=? WHERE shop=? AND user=?',random(),id,s.user);
 return {shop:null}
 }
 function logout(req,res){run('DELETE FROM sessions WHERE id=?',cookie(req));res.setHeader('Set-Cookie','lumo_sid=; HttpOnly; SameSite=Strict; Path=/api; Max-Age=0')}
 return {auth,session,list,select,attach,remove,logout,get,open:shop=>(cloud?unseal(shop.secret):protect(shop.secret,false).toString('utf8'))}
}


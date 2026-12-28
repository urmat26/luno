import {promotion} from './promotion.mjs';
import {DatabaseSync} from 'node:sqlite';
import {trialReport} from './trial.mjs';
import {profitReport} from './profit.mjs';
export function createStore(filename,token){
const db=new DatabaseSync(filename);
db.exec('CREATE TABLE IF NOT EXISTS orders(id TEXT PRIMARY KEY, data TEXT NOT NULL, delivery_seen TEXT); CREATE TABLE IF NOT EXISTS meta(key TEXT PRIMARY KEY,value TEXT)');
const cutoff=Date.parse(process.env.ORDERS_SINCE||'2026-12-27T00:00:00+03:00');

let stopped=false; const controller=new AbortController();
const meta=db.prepare('INSERT OR REPLACE INTO meta VALUES(?,?)');
let busy=false,lastError='';
async function wb(url,body){const r=await fetch('https://marketplace-api.wildberries.ru'+url,{method:body?'POST':'GET',redirect:'error',headers:{Authorization:token,'Content-Type':'application/json'},body:body?JSON.stringify(body):undefined,signal:timeout(20000)});if(!r.ok)throw Error('WB API: HTTP '+r.status);return r.json()}
async function enrich(rows){
 const ids=[...new Set(rows.map(x=>x.nmId))].filter(id=>Number.isSafeInteger(id)&&!card(id));
 if(!ids.length)return;
 const json=async url=>{let r=await fetch(url,{signal:timeout(8000)});if(!r.ok)throw Error();return r.json()};
 const hosts=(await json('https://cdn.wbbasket.ru/api/v3/upstreams')).recommend.mediabasket_route_map[0].hosts;
 await Promise.all(Array.from({length:5},async()=>{while(!stopped&&ids.length){
 const id=ids.pop(),vol=Math.floor(id/100000),h=hosts.find(x=>vol>=x.vol_range_from&&vol<=x.vol_range_to)?.host;
 if(!/^basket-\d+\.(wbcontent\.net|wbbasket\.ru)$/.test(h))continue;
 const base='https://'+h+'/vol'+vol+'/part'+Math.floor(id/1000)+'/'+id+'/';
 try{let c=await json(base+'info/ru/card.json');meta.run('card'+id,JSON.stringify({title:c.imt_name||c.subj_name,photo:base+'images/c246x328/1.webp'}))}catch{}
 }}))
}
function value(k){return JSON.parse(db.prepare('SELECT value FROM meta WHERE key=?').get(k)?.value||'null')}
async function profitConfig(){
 const manual=value('profitConfig');if(manual?.rubPerKgs)return {...manual,source:'manual'};
 const cached=value('nbkrRate');if(cached&&Date.now()-cached.fetched<21600000)return cached;
 try{
  const res=await fetch('https://www.nbkr.kg/XML/daily.xml',{redirect:'error',signal:timeout(8000)});
  if(!res.ok)throw Error();
  const xml=await res.text(),block=xml.match(/<Currency ISOCode="RUB">([\s\S]*?)<\/Currency>/)?.[1];
  const nominal=Number(block?.match(/<Nominal>([\d.,]+)<\/Nominal>/)?.[1]?.replace(',','.'));
  const valueRub=Number(block?.match(/<Value>([\d.,]+)<\/Value>/)?.[1]?.replace(',','.'));
  const date=xml.match(/<CurrencyRates[^>]*Date="([^"]+)"/)?.[1];
  if(!(nominal>0&&valueRub>0&&date))throw Error();
  const out={rubPerKgs:nominal/valueRub,source:'НБКР',date,fetched:Date.now()};
  meta.run('nbkrRate',JSON.stringify(out));return out
 }catch{return cached?{...cached,stale:true}:{}}
}
function card(id){return value('card'+id)}
let state=value('manifestV2')||{orders:[]};
async function sync(){
 if(stopped||busy||!token)return;busy=true;
 try{
 const supplies=new Map();let cursor=0;
 do{let j=await wb('/api/v3/supplies?limit=1000&next='+cursor);
 for(let s of j.supplies)if(s.done&&Date.parse(s.closedAt)>=cutoff)supplies.set(s.id,s.closedAt);
 if(!j.supplies.length||!j.next||cursor===j.next)break;cursor=j.next;await new Promise(r=>setTimeout(r,250))
 }while(true);
 const end=Math.floor(Date.now()/1000),start=end-29*86400;let next=0;
 const items=new Map(state.orders.map(o=>[o.id,o]));
 do{const page=await wb('/api/v3/orders?'+new URLSearchParams({limit:1000,next,dateFrom:start,dateTo:end}));
 for(const {id,nmId,article,supplyId} of page.orders)if(supplies.has(supplyId))items.set(id,{id,nmId,article,supplyId,departed:supplies.get(supplyId)});else items.delete(id);
 if(!page.orders.length||!page.next||next===page.next)break;next=page.next;await new Promise(r=>setTimeout(r,250))
 }while(true);
 const ids=[...items.keys()],rows=[];
 for(let i=0;i<ids.length;i+=1000){
 await new Promise(r=>setTimeout(r,250));
 const r=await wb('/api/v3/orders/status',{orders:ids.slice(i,i+1000)});
  const statuses=new Map(r.orders.map(s=>[s.id,s]));
 for(const id of ids.slice(i,i+1000)){
 const s=statuses.get(id)||{},status=s.wbStatus||'unknown';
 let stage='other';
 if(['canceled_by_client','declined_by_client'].includes(status))stage='refused';
 else if(s.supplierStatus==='complete'){
 if(status==='sorted')stage='sorted';
 if(['waiting','postponed_delivery','delivering_by_carrier','sent_to_carrier','accepted_by_carrier'].includes(status))stage='delivery';
 }
 rows.push({...items.get(id),stage,status});
 }
 }
 state={orders:rows.sort((a,b)=>Date.parse(b.departed)-Date.parse(a.departed)||b.id-a.id),lastSync:new Date().toISOString()};
 meta.run('manifestV2',JSON.stringify(state));lastError='';await enrich(rows).catch(()=>{})
 }catch(e){lastError=e.message.startsWith('WB API')?e.message:'Ошибка синхронизации с WB'}finally{busy=false}
}


const wait=async ms=>{if(stopped)throw Error();await new Promise(r=>setTimeout(r,ms));if(stopped)throw Error()};
const day=(d=0)=>new Date(Date.now()+10800000-d*86400000).toISOString().slice(0,10);
const pending=new Set(),errors={},retryAfter={};
async function getWB(host,path,body){
 const r=await fetch('https://'+host+'.wildberries.ru'+path,{method:body?'POST':'GET',redirect:'error',headers:{Authorization:token,'Content-Type':'application/json'},body:body?(host==='finance-api'?JSON.stringify(body).replace(/\"rrdId\":\"(\d+)\"/,'\"rrdId\":$1'):JSON.stringify(body)):undefined,signal:timeout(45000)});
 if(r.status===204)return [];
 if(!r.ok)throw Object.assign(Error('WB '+r.status),{retry:Number(r.headers.get('X-Ratelimit-Retry')||r.headers.get('Retry-After'))||0});
 if(host==='finance-api')return JSON.parse((await r.text()).replace(/("rrdId"\s*:\s*)(\d+)/g,'$1"$2"'));
 return r.json()
}
async function collect(k,minutes,fn){
 const cached=value(k);
 const upgrade=(k==='finance'&&cached?.version!==5)||(k==='sales'&&cached?.version!==2);
 if(stopped||!token||pending.has(k)||Date.now()<(retryAfter[k]||0)||(!upgrade&&Date.now()-(cached?.time||0)<minutes*60000))return;
 pending.add(k);
 try{const data=await fn();meta.run(k,JSON.stringify({...data,time:Date.now()}));delete errors[k]}
 catch(e){errors[k]=/^WB \d+$/.test(e.message)?e.message:'Проверьте связь с WB';if(e.message==='WB 429')retryAfter[k]=Date.now()+Math.max(60,e.retry||120)*1000;if(k==='finance'&&e.message==='WB 403')retryAfter[k]=Date.now()+12*3600000}
 finally{pending.delete(k)}
}
function refreshData(){
 return Promise.all([
 collect('promotion',180,async()=>{
  const load=offset=>promotion(path=>getWB('advert-api',path),wait,(i=0)=>day(offset+i));
  const latest=await load(0);
  let old=value('promotion');
  for(const offset of [30,60]){
   if(old?.start<=day(89)&&old.end>=day(30)){
    latest.rows.push(...old.rows.filter(r=>r.date>=day(89)&&r.date<latest.start));latest.start=day(89);break
   }
   meta.run('promotion',JSON.stringify({...latest,time:Date.now()}));
   await wait(21000);
   const previous=await load(offset);latest.rows.push(...previous.rows);latest.start=previous.start;
  }
  return latest
 }),
 collect('prices',20,async()=>{
 const list={};for(let offset=0;;offset+=1000){
 const {data}=await getWB('discounts-prices-api','/api/v2/list/goods/filter?limit=1000&offset='+offset);
 for(const p of data.listGoods)list[p.nmID]={article:p.vendorCode,currency:p.currencyIsoCode4217,discount:p.discount,club:p.clubDiscount,sizes:p.sizes.map(s=>[s.techSizeName,s.price,s.discountedPrice,s.clubDiscountedPrice])};
 if(data.listGoods.length<1000)break;await wait(700)}
 return {list}
 }),
 collect('funnel',120,async()=>{
 const list={},start=day(29),end=day();let currency;
 for(let offset=0;;offset+=1000){
 const {data}=await getWB('seller-analytics-api','/api/analytics/v3/sales-funnel/products',{selectedPeriod:{start,end},pastPeriod:{start:day(59),end:day(30)},limit:1000,offset});
 currency=data.currency;
 for(const {product:p,statistic:s} of data.products){
 const a=s.selected;
 list[p.nmId]={article:p.vendorCode,title:p.title,brand:p.brandName,mp:p.stocks?.mp,wb:p.stocks?.wb,views:a.openCount,carts:a.cartCount,orders:a.orderCount,ordered:a.orderSum,bought:a.buyoutCount,buySum:a.buyoutSum,canceled:a.cancelCount,prev:s.past?.orderCount,wish:a.addToWishlist}
 }
 if(data.products.length<1000)break;await wait(21000)}
 return {list,currency,start,end}
 }),
 collect('sales',10,async()=>{
 const list=new Map();let cursor=day(90);
 for(;;){
 const a=await getWB('statistics-api','/api/v1/supplier/sales?dateFrom='+encodeURIComponent(cursor));
 if(!Array.isArray(a))throw Error();
 for(const s of a)if(['S','R'].includes(s.saleID?.[0]))list.set(s.saleID,{date:s.date.slice(0,10),stamp:s.date,id:s.nmId,article:s.supplierArticle,srid:s.srid||'',saleId:s.saleID,buyer:s.finishedPrice>0?s.finishedPrice:null,sign:s.saleID[0]==='S'?1:-1,sum:Math.abs(s.priceWithDisc),pay:Math.abs(s.forPay)});
 if(a.length<80000)break;
 if(cursor===a.at(-1).lastChangeDate)throw Error();cursor=a.at(-1).lastChangeDate;await wait(61000)}
 return {list:[...list.values()],version:2}
 }),
 collect('finance',60,async()=>{
 const start=day(89),end=day(),rows=[],details=[],dates=new Set();let cursor='0',count=0;
 for(;;){
 const page=await getWB('finance-api','/api/finance/v1/sales-reports/detailed',{dateFrom:start,dateTo:end,period:'daily',limit:100000,rrdId:cursor});
 if(!Array.isArray(page))throw Error();
 for(const r of page){
 count++;
 const date=String(r.rrDate||'').slice(0,10);
 const logistics=Number(r.deliveryService||0),storage=Number(r.paidStorage||0);
 if(!/^\d{4}-\d\d-\d\d$/.test(date)||!Number.isFinite(logistics)||!Number.isFinite(storage))throw Error();
 dates.add(date);
 const commission=r.vw==null||r.vwNds==null?null:Number(r.vw)+Number(r.vwNds);
 const sign=r.docTypeName==='Продажа'?1:r.docTypeName==='Возврат'?-1:0;
 const number=v=>v==null||v===''?null:Number.isFinite(Number(v))?Number(v):null;
 const fee=commission==null||!sign?null:sign*Math.abs(commission);
 details.push({id:Number(r.nmId)||0,srid:r.srid||'',date,stamp:r.saleDt||'',sign,
   article:r.vendorCode||'',title:r.title||'',currency:r.currency||'',
   logistics:number(r.deliveryService),transport:number(r.rebillLogisticCost),storage:number(r.paidStorage),
   commission:fee,acquiring:sign&&number(r.acquiringFee)!=null?sign*Math.abs(number(r.acquiringFee)):null,
   retail:number(r.retailAmount),pay:number(r.forPay),quantity:number(r.quantity),
   penalty:number(r.penalty),acceptance:number(r.paidAcceptance),adBill:/WB\s+Продвижение/i.test(r.bonusTypeName||""),deduction:number(r.deduction),
   additional:number(r.additionalPayment),cashback:number(r.cashbackAmount),
   cashbackCommission:number(r.cashbackCommissionChange),schedule:number(r.paymentSchedule)});
 if(commission!=null&&!Number.isFinite(commission))throw Error();
 if(logistics||storage||sign&&commission!=null)rows.push({date,id:Number(r.nmId)||0,logistics,storage,commission:sign&&commission!=null?sign*Math.abs(commission):null,sign,currency:r.currency||'RUB'})
 }
 if(!page.length)break;
 const next=String(page.at(-1).rrdId);
 if(!/^\d+$/.test(next)||BigInt(next)<=BigInt(cursor))throw Error();
 cursor=next;await wait(61000)
 }
 return {rows,details,start,end,count,dates:[...dates],version:5}
 }),
 collect('media',360,async()=>({list:(await (await fetch('https://cdn.wbbasket.ru/api/v3/upstreams',{signal:timeout(9000)})).json()).recommend.mediabasket_route_map[0].hosts.filter(h=>/^basket-\d+\.(wbcontent\.net|wbbasket\.ru)$/.test(h.host))}))
 ])
}
db.exec('PRAGMA busy_timeout=5000');

function timeout(ms){return AbortSignal.any([controller.signal,AbortSignal.timeout(ms)])}
const intervals=[setInterval(sync,120000),setInterval(refreshData,300000)];
sync();refreshData();
return {
 economics(){
  const sales=value('sales');
  return {finance:value('finance'),financeError:errors.finance||'',sales:sales?.list,time:sales?.time,settings:value('inputs')||{costs:{},ads:{}},error:errors.sales||''}
 },
 stop(){stopped=true;controller.abort();intervals.forEach(clearInterval);const close=setInterval(()=>{if(!pending.size&&!busy){clearInterval(close);db.close()}},500);close.unref()},async serve(req,pathName,send){
if(req.method==='GET'){
 if(pathName==='/api/profit'){
  const q=new URL(req.url,'http://localhost').searchParams,from=q.get('from'),to=q.get('to');
  if(!/^\d{4}-\d\d-\d\d$/.test(from||'')||!/^\d{4}-\d\d-\d\d$/.test(to||'')||from>to||Date.parse(to)-Date.parse(from)>89*86400000||!Number.isFinite(Date.parse(from))||!Number.isFinite(Date.parse(to)))return send(400,{});
  return send(200,profitReport(value('finance'),value('inputs')||{},await profitConfig(),from,to,errors.finance||'',value('promotion'),errors.promotion))
 }
 if(pathName==='/api/trial')return send(200,trialReport(value('sales'),value('finance'),errors));
if(pathName==='/api/state'){
 const times=Object.fromEntries(['funnel','media','prices','sales','finance','promotion'].map(k=>[k,db.prepare("SELECT json_extract(value,'$.time') t FROM meta WHERE key=?").get(k)?.t]));
 return send(200,{today:day(),times,errors:{...errors,ship:lastError},pending:[...pending],busy,orders:state.orders.map(o=>({...o,...card(o.nmId)})),sync:state.lastSync,settings:value('inputs')||{costs:{},ads:{}}})
 }
 if(/^\/api\/(prices|media|sales|funnel|finance)$/.test(pathName))return send(200,value(pathName.slice(5))||{});
 }
 if(req.method==='POST'&&req.headers['x-requested-with']==='lumo'){
 if(pathName==='/api/profit-config'){
  let raw='';for await(const part of req){raw+=part;if(raw.length>1024)return send(413,{})}
  const cfg=JSON.parse(raw),rate=cfg.rubPerKgs;
  if(rate!==null&&(!Number.isFinite(rate)||rate<=0||rate>1000))return send(400,{});
  const out={rubPerKgs:rate};meta.run('profitConfig',JSON.stringify(out));return send(200,out)
 }
 if(pathName==='/api/sync'){if(!busy&&Date.now()-Date.parse(state.lastSync||'2000')>30000)sync();refreshData();return send(202,{})}
 if(pathName==='/api/inputs'){
 let raw='';for await(const part of req){raw+=part;if(raw.length>2000000)return send(413,{})}
 const {type,values}=JSON.parse(raw),s=value('inputs')||{costs:{},ads:{}};
 if(type==='unit')s.unit??={};
 if(!['costs','ads','unit'].includes(type))return send(400,{});
 for(const [id,v] of Object.entries(values)){
 if(type==='costs'?!/^\d{1,14}$/.test(id):!/^\d{4}-\d\d-\d\d_\d{4}-\d\d-\d\d$/.test(id))return send(400,{});
 if(v===null)delete s[type][id];
 else{
 if(type==='unit'&&Array.isArray(v)&&(v[2]>100||v[5]>100))return send(400,{});
 if(!Array.isArray(v)||!(type==='unit'?[6,7,8].includes(v.length):v.length===(type==='costs'?4:9))||v.some((n,i)=>!(type!=='costs'&&n===null)&&(!Number.isFinite(n)||(n<0&&!(type==='ads'&&i===8))||Math.abs(n)>1e12)))return send(400,{});
 s[type][id]=v
 }}
 meta.run('inputs',JSON.stringify(s));return send(200,s)
 }}
 send(404,{})
}}}

const metrics=['logistics','transport','storage','commission','acquiring'];
const day=x=>typeof x==='string'&&/^\d{4}-\d\d-\d\d/.test(x)?x.slice(0,10):'';
function week(d){
 if(!day(d))return '';
 const t=new Date(d+'T00:00:00Z');t.setUTCDate(t.getUTCDate()-(t.getUTCDay()+6)%7);
 return t.toISOString().slice(0,10)
}
function stamp(x){
 if(typeof x!=='string'||!day(x))return '';
 if(!/[T ]\d\d:\d\d/.test(x))return day(x);
 if(!/(Z|[+-]\d\d:\d\d)$/.test(x))return x.replace(' ','T').slice(0,19);
 const d=new Date(x);if(!Number.isFinite(d.getTime()))return '';
 return new Date(d.getTime()+10800000).toISOString().slice(0,19)
}
const money=n=>n==null||!Number.isFinite(n)?null:Math.round(n*100);
function add(row,k,c,kind){
 if(c==null)return;
 const a=row.costs[k]??={c:0,kind};a.c+=c;
 if(a.kind!==kind)a.kind='estimated'
}
function distribute(c,targets,k,kind){
 if(!targets.length)return false;
 const sign=Math.sign(c)||1,abs=Math.abs(c),base=Math.floor(abs/targets.length),extra=abs%targets.length;
 targets.forEach((r,i)=>add(r,k,sign*(base+(i<extra?1:0)),kind));return true
}
export function trialReport(sales,finance,errors={}){
 const detail=finance?.version===3?finance.details:null;
 const currencySet=new Set((detail||[]).map(r=>r.currency).filter(Boolean));
 const currency=currencySet.size===1?[...currencySet][0]:null;
 const rows=[],byKey=new Map(),bySrid=new Map(),unidentified=new Set();
 const insert=(r)=>{
  const i=rows.length;r.key=i;r.costs={};rows.push(r);
  if(r.srid){const k=r.id+'|'+r.srid+'|'+r.sign;const a=byKey.get(k)||[];a.push(r);byKey.set(k,a);
   const sk=r.id+'|'+r.srid,b=bySrid.get(sk)||[];b.push(r);bySrid.set(sk,b)}
 };
 for(const s of sales?.list||[]){
  if(!s.id||!s.sign)continue;
  if(!s.srid)unidentified.add(s.id+'|'+s.date+'|'+s.sign);
  insert({id:s.id,article:s.article||'',title:'',srid:s.srid||'',sign:s.sign,
   stamp:stamp(s.stamp||s.date),date:day(s.date),buyer:s.buyer>0?s.buyer:null,
   seller:s.sum>0?s.sum:null,source:'Статистика WB'})
 }
 const financeOnly=new Set();
 for(const f of sales?.version===2||!sales?.list?.length?detail||[]:[]){
  if(!f.id||!f.srid||!f.sign)continue;
  const key=f.id+'|'+f.srid+'|'+f.sign;
  if(unidentified.has(f.id+'|'+(day(f.stamp)||f.date)+'|'+f.sign))continue;
  if(byKey.has(key)||financeOnly.has(key))continue;
  financeOnly.add(key);
  const ts=day(f.stamp)||f.date;
  insert({id:f.id,article:f.article||'',title:f.title||'',srid:f.srid,sign:f.sign,
   stamp:ts,date:day(ts),buyer:null,seller:f.retail==null?null:Math.abs(f.retail),
   source:'Финансовый отчёт WB'})
 }
 const pools=[];
 for(const f of currencySet.size>1||sales?.list?.length&&sales?.version!==2?[]:detail||[]){
  const key=f.srid&&f.id&&f.sign?f.id+'|'+f.srid+'|'+f.sign:'';
  const matches=key?byKey.get(key):f.srid&&f.id?bySrid.get(f.id+'|'+f.srid):null;
  for(const k of metrics){
   const c=money(f[k]);if(c==null)continue;
   if(matches?.length===1){add(matches[0],k,c,'direct');continue}
   if(c!==0)pools.push({id:f.id,date:f.date,sign:k==='commission'||k==='acquiring'?f.sign:0,k,c})
  }
 }
 // Group candidate sales by item and calendar week/month. Store-wide allocation
 // is used only for storage without an item identifier.
 const indexes=new Map();
 for(const r of rows){
  if(!r.date)continue;
  for(const id of [r.id,0])for(const sign of [r.sign])for(const [period,key] of [['w',week(r.date)],['m',r.date.slice(0,7)]]){
   const k=[id,sign,period,key].join('|');const a=indexes.get(k)||[];a.push(r);indexes.set(k,a)
  }
 }
 let unallocated=0;
 for(const p of pools){
  if(!day(p.date)){unallocated++;continue}
  const sign=p.sign||1;
  const ids=p.id?[p.id]:p.k==='storage'?[0]:[];
  let candidates,kind='week';
  for(const id of ids){
   candidates=indexes.get([id,sign,'w',week(p.date)].join('|'));
   if(!candidates?.length){candidates=indexes.get([id,sign,'m',p.date.slice(0,7)].join('|'));kind='month'}
   if(candidates?.length)break
  }
  if(p.k==='commission'||p.k==='acquiring')candidates=(candidates||[]).filter(r=>r.costs[p.k]?.kind!=='direct');
  if(!distribute(p.c,candidates||[],p.k,kind))unallocated++
 }
 const result=rows.map(({srid,...r})=>({...r,costs:Object.fromEntries(Object.entries(r.costs).map(([k,v])=>[k,{value:v.c/100,kind:v.kind}]))}));
 return {rows:result,currency,mixedCurrency:currencySet.size>1,financeReady:!!detail,salesReady:sales?.version===2,
  financeTime:finance?.time,salesTime:sales?.time,start:finance?.start,end:finance?.end,
  unallocated,errors:{finance:errors.finance||'',sales:errors.sales||''}}
}

const cash=v=>v==null||!Number.isFinite(Number(v))?0:Math.round(Number(v)*100);
const day=s=>typeof s==='string'?s.slice(0,10):'';
const monday=s=>{const d=new Date(s+'T00:00:00Z');d.setUTCDate(d.getUTCDate()-(d.getUTCDay()+6)%7);return d.toISOString().slice(0,10)};
const fields=['revenue','pay','commission','acquiring','logistics','storage','other','adSpend','adBill'];
function blank(id,article='',title=''){return {id,article,title,sales:0,returns:0,...Object.fromEntries(fields.map(k=>[k,0])),allocated:false}}
function spread(amount,targets,key){
 if(!amount||!targets.length)return false;
 const weights=targets.map(r=>Math.max(0,r.revenue)),total=weights.reduce((a,b)=>a+b,0);
 if(!total)return false;
 const sign=Math.sign(amount),abs=Math.abs(amount);
 const denominator=BigInt(total);
 const parts=weights.map((w,i)=>{const n=BigInt(abs)*BigInt(w);return {i,n:Number(n/denominator),rem:n%denominator}});
 let left=abs-parts.reduce((a,p)=>a+p.n,0);
 parts.sort((a,b)=>a.rem===b.rem?a.i-b.i:a.rem>b.rem?-1:1);
 for(let i=0;i<left;i++)parts[i%parts.length].n++;
 for(const p of parts)if(p.n){targets[p.i][key]+=sign*p.n;targets[p.i].allocated=true}
 return true
}
function calculate(details,settings,cfg,currency,from,to,complete){
 const map=new Map(),common=blank(0);
 for(const f of details){
  if(day(f.date)<from||day(f.date)>to)continue;
  const id=Number(f.id)||0;
  let r=id?(map.get(id)||blank(id,f.article,f.title)):common;
  if(id)map.set(id,r);
  if(f.sign&&id){
   const qty=Number.isFinite(f.quantity)&&f.quantity>0?f.quantity:1;
   if((f.retail||f.pay||f.quantity)>0){if(f.sign>0)r.sales+=qty;else r.returns+=qty}
   r.revenue+=f.sign*Math.abs(cash(f.retail));r.pay+=f.sign*Math.abs(cash(f.pay));
  }else if(f.sign&&f.pay)common.pay+=f.sign*Math.abs(cash(f.pay));
  r.commission+=cash(f.commission);r.acquiring+=cash(f.acquiring);
  r.logistics+=cash(f.logistics)+cash(f.transport);r.storage+=cash(f.storage);
  // WB records deductions and additional payments with their accounting signs.
  r.adSpend+=cash(f.adSpend);r.adBill+=f.adBill?cash(f.deduction):0;
  r.other+=cash(f.penalty)+cash(f.acceptance)+(f.adBill?0:cash(f.deduction))+cash(f.additional)+cash(f.schedule);
  if(f.sign)r.other+=f.sign*(cash(f.cashback)+cash(f.cashbackCommission));
 }
 const rows=[...map.values()];
 for(const k of fields){if(k!=="adBill"&&spread(common[k],rows,k))common[k]=0}
 const rate=cfg.rubPerKgs>0?cfg.rubPerKgs:null;
 const convertRub=v=>v===0?0:currency==='RUB'?v:currency==='KGS'&&rate?v/rate:null;
 for(const r of rows){
  const c=settings.costs?.[r.id],net=r.sales-r.returns;
  const rubPart=c?convertRub(c[0]):null;
  const somPart=c?(currency==='KGS'?c[1]:currency==='RUB'&&rate?c[1]*rate:c[1]===0?0:null):null;
  r.unitCost=c&&rubPart!=null&&somPart!=null?rubPart+somPart:null;
  r.purchase=net===0?0:r.unitCost==null?null:Math.round(r.unitCost*100*net);
  const fulfillment=convertRub(80);
  r.fulfillment=r.sales===0?0:fulfillment==null?null:Math.round(fulfillment*100*r.sales);
  r.profit=r.purchase==null||r.fulfillment==null?null:r.pay-r.logistics-r.storage-r.other-r.adSpend-r.purchase-r.fulfillment;
  r.perUnit=r.profit!=null&&net>0?Math.round(r.profit/net):null;
  r.net=net;r.margin=r.profit!=null&&r.revenue>0?r.profit/r.revenue*100:null;
 }
 const totals=blank(0);
 totals.penalties=0;totals.deductions=0;
 for(const f of details)if(day(f.date)>=from&&day(f.date)<=to){totals.penalties+=cash(f.penalty);totals.deductions+=cash(f.deduction)}
 for(const r of [...rows,common]){
  for(const k of fields)totals[k]+=r[k];
  totals.sales+=r.sales;totals.returns+=r.returns
 }
 const nullableSum=k=>rows.some(r=>r[k]==null)?null:rows.reduce((s,r)=>s+r[k],0);
 totals.purchase=nullableSum('purchase');totals.fulfillment=nullableSum('fulfillment');
 totals.profit=totals.purchase==null||totals.fulfillment==null?null:
  totals.pay-totals.logistics-totals.storage-totals.other-totals.adSpend-totals.purchase-totals.fulfillment;
 totals.net=totals.sales-totals.returns;
 totals.perUnit=totals.profit!=null&&totals.net>0?Math.round(totals.profit/totals.net):null;
 totals.margin=totals.profit!=null&&totals.revenue>0?totals.profit/totals.revenue*100:null;
 totals.allocated=rows.some(r=>r.allocated);
 const unpack=r=>Object.fromEntries(Object.entries(r).map(([k,v])=>[k,typeof v==='number'&&!['id','sales','returns','net','margin','unitCost'].includes(k)?v/100:v]));
 return {rows:rows.map(unpack),totals:unpack(totals),unallocated:fields.some(k=>k!=="adBill"&&common[k]!==0),complete}
}
export function profitReport(finance,settings,cfg,from,to,error='',ads,adError=''){
 settings??={};cfg??={};
 let details=finance?.version>=3?finance.details:null;
 const currencies=new Set((details||[]).map(r=>r.currency).filter(Boolean));
 const currency=currencies.size===1?[...currencies][0]:null;
 if(!details||!currency||from<finance.start||to>finance.end)return {
  ready:false,currency,error,reason:!details?'Ожидаем финансовую детализацию WB.':!currency?'Валюта отчёта не определена или валют несколько.':'Выберите даты в пределах загруженных 90 дней.',config:cfg};
 if(!['KGS','RUB'].includes(currency))return {ready:false,currency,reason:'Для валюты отчёта пока нет пересчёта.',config:cfg};
 if(!details.some(r=>r.date>=from&&r.date<=to))return {ready:false,currency,reason:'В финансовой детализации WB нет строк за выбранный период.',config:cfg};
 if(finance.version<5)return {ready:false,reason:'Обновляем детализацию WB для отделения рекламных списаний.',error,config:cfg};
 const complete=finance.version>=4;
 const adReady=!!(finance.version>=5&&ads?.start<=from&&ads.end>=to&&ads.rows.every(x=>x.currency===currency));
 if(adReady)details=details.concat(ads.rows);
 const result=calculate(details,settings,cfg,currency,from,to,complete);
 const weeks=new Map();
 for(const f of details){if(f.date<from||f.date>to)continue;const w=monday(f.date);if(!weeks.has(w))weeks.set(w,[]);weeks.get(w).push(f)}
 const series=[...weeks].sort(([a],[b])=>a.localeCompare(b)).map(([week,rs])=>{
  const t=calculate(rs,settings,cfg,currency,from,to,complete).totals;
  return {week,revenue:t.revenue,profit:t.profit}
 });
 if(!adReady){
  for(const row of [...result.rows,result.totals])row.profit=row.perUnit=row.margin=row.adSpend=null;
  for(const point of series)point.profit=null;
 }
 return {ready:true,adReady,adError,adTime:ads?.time,currency,complete,error,config:cfg,time:finance.time,from,to,...result,series}
}

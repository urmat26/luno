export async function promotion(get,wait,day){
 const catalog=await get('/adv/v1/promotion/count');
 if(!Array.isArray(catalog.adverts)&&catalog.all!==0)throw Error('catalog');
 const ids=[...new Set((catalog.adverts||[]).filter(c=>[7,9,11].includes(c.status)).flatMap(c=>c.advert_list.map(a=>a.advertId)))];
 const rows=[],start=day(29),end=day();
 for(let i=0;i<ids.length;i+=50){
  if(i)await wait(21000);
  const list=await get('/adv/v3/fullstats?ids='+ids.slice(i,i+50).join(',')+'&beginDate='+start+'&endDate='+end);
  if(list===null)continue; if(!Array.isArray(list))throw Error('stats');
  for(const camp of list){
   let sum=0;
   for(const d of camp.days||[])for(const app of d.apps||[])for(const n of app.nms||[]){
    if(!Number(n.sum))continue;
    if(!n.nmId||!camp.currency||!Number.isFinite(+n.sum))throw Error('item');
    sum+=+n.sum;
    rows.push({date:d.date.slice(0,10),currency:camp.currency,id:n.nmId,adSpend:+n.sum});
   }
   if(Math.abs(sum-Number(camp.sum))>1)throw Error('unmatched');
  }
 }
 return {rows,start,end}
}


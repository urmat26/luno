'use strict';
const $=id=>document.getElementById(id), e=x=>String(x??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const shapes={home:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',sales:'M3 3v18h18M6 15l5-6 4 3 6-8M16 4h5v5',funnel:'M2 4h20l-8 9v6l-4 2v-8z',goods:'M3 7l9-5 9 5v10l-9 5-9-5zM3 7l9 5 9-5M12 12v10M7 5l9 5',ship:'M2 17V5h12v12H8M14 9h4l4 5v3h-2M14 17h2M8 17a2 2 0 1 1-4 0 2 2 0 1 1 4 0M20 17a2 2 0 1 1-4 0 2 2 0 1 1 4 0',cost:'M5 2h14v20H5zM8 6h8M8 11h1m3 0h1m3 0h.1M8 15h1m3 0h1m3 0h.1M8 19h1m3 0h4',ads:'M3 9l17-6v16L3 13ZM6 14l2 7h4l-2-6',settings:'M12 3a9 9 0 1 0 .1 0M12 11v6M12 7v1',refresh:'M3 11a9 9 0 0 1 16-5l2 3M21 3v6h-6M21 13a9 9 0 0 1-16 5l-2-3M3 21v-6h6',money:'M3 5h18v14H3zM9 12a3 3 0 1 0 6 0 3 3 0 1 0-6 0M6 12h.1M18 12h.1',back:'M3 9h11a6 6 0 0 1 0 12H9M9 3L3 9l6 6'};
const icon=k=>'<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="'+shapes[k]+'"/></svg>';
shapes.units='M3 20V8h4v12zM10 20V3h4v17zM17 20V12h4v8z';
shapes.trial='M5 3h14v18H5zM8 8h8M8 12h8M8 16h5';
shapes.profit=shapes.money;shapes.finance=shapes.trial;
const pages={home:'Обзор',finance:'Фин. отчёт',profit:'Прибыль',sales:'Продажи',funnel:'Воронка',goods:'Цены и остатки',ship:'Отправления',units:'Юнит-экономика',cost:'Себестоимость',trial:'Пробный отчёт',ads:'Реклама',settings:'Данные и расчёты'};
const num=(n,d=0)=>n==null||!Number.isFinite(n)?'—':n.toLocaleString('ru-RU',{maximumFractionDigits:d}),rub=n=>n==null?'—':num(n,2)+' ₽',pct=(x,y)=>x!=null&&y>0?num(x*100/y,1)+'%':'—',sum=(a,k)=>a.reduce((s,x)=>s+(x[k]||0),0),date=(x,full=false)=>x?new Date(x).toLocaleString('ru-RU',{timeZone:'Europe/Moscow',day:'2-digit',month:'short',...(full?{hour:'2-digit',minute:'2-digit'}:{})}):'—';
let data={},cache={},items={},all=[],sales=[],period=30,end='',start='',page='home',filter='',q='',sort='',supply='',single=false,pg=0,visible=[],exportRows=[],headers=[],lastRender='',inflight=false,chartKey='net',orderList=[],limit=30;
const shift=(s,n)=>new Date(Date.parse(s)+n*86400000).toISOString().slice(0,10);
const tile=(l,v,h,k='goods',active=false,act='')=>'<'+(act?'button data-filter="'+act+'"':'div')+' class="tile '+(active?'primary':'')+'"><div class="metric">'+l+icon(k)+'</div><strong>'+v+'</strong><small>'+h+'</small></'+(act?'button':'div')+'>';
const cards=(...a)=>'<div class="cards">'+a.join('')+'</div>',section=(t,b,action='')=>'<section><div class="row"><h2>'+t+'</h2>'+action+'</div>'+b+'</section>',link=(k,t)=>'<a href="#'+k+'" class="link">'+t+'</a>',notice=t=>'<div class="notice info">'+t+'</div>',empty=t=>'<div class="empty">'+t+'</div>',pill=(t,c='')=>'<span class="pill '+c+'">'+e(t)+'</span>';
const options=(id,a,v)=>'<select aria-label="'+({filter:'Фильтр',sort:'Сортировка',supply:'Поставка'}[id]||'Выбор')+'" id="'+id+'">'+a.map(([x,t])=>'<option value="'+e(x)+'" '+(x===v?'selected':'')+'>'+e(t)+'</option>').join('')+'</select>';
const field=(id,label,v='',step='any')=>'<label>'+label+'<input type="number" name="'+id+'" min="0" max="1000000000000" step="'+step+'" value="'+e(v??'')+'" placeholder="—"></label>';
function toast(t){$('toast').textContent=t;clearTimeout(toast.timer);toast.timer=setTimeout(()=>$('toast').textContent='',3400)}
const api=window.lumoApi;
function picture(id){let v=Math.floor(id/100000),h=cache.media?.list.find(x=>x.vol_range_from<=v&&x.vol_range_to>=v);return h?'https://'+h.host+'/vol'+v+'/part'+Math.floor(id/1000)+'/'+id+'/images/c246x328/1.webp':''}
function product(p,extra=''){let url=p.photo||picture(p.id);return '<div class="item">'+(url?'<img loading="lazy" src="'+e(url)+'" alt="">':'<span class="photo">WB</span>')+'<div><b>'+e(p.title||p.article||'Товар WB')+'</b><small>WB '+p.id+' · '+e(p.article)+'</small>'+extra+'</div></div>'}
document.addEventListener('error',ev=>{if(ev.target.tagName==='IMG')ev.target.outerHTML='<span class="photo">WB</span>'},true);
function build(){
 items={};const get=id=>items[id]??={id:+id,count:0,returned:0,net:0,pay:0,gross:0,refund:0};
 for(const [k,p] of Object.entries(cache.prices?.list||{}))Object.assign(get(k),p);
 for(const [k,p] of Object.entries(cache.funnel?.list||{}))Object.assign(get(k),p);
 for(const o of data.orders){const p=get(o.nmId);p.photo=o.photo;p.title||=o.title;p.article||=o.article}
 sales=cache.sales?.list||[];
 for(const o of sales){let p=get(o.id);p.article||=o.article;if(o.date>=start&&o.date<=end)add(p,o)}
 all=Object.values(items);
 for(const p of all){
 const c=data.settings.costs[p.id];p.cost=c?c[0]+c[1]*c[2]:null;p.extra=c?.[3]||0;
 p.units=p.count-p.returned;p.margin=p.cost==null?null:p.pay-p.units*p.cost;
 p.stock=p.mp==null&&p.wb==null?null:(p.mp||0)+(p.wb||0);
 p.days=p.orders>0&&p.stock!=null?30*p.stock/p.orders:null;
 p.price=p.sizes?.[0]?.[2]
 }
 orderList=data.orders.map(o=>({...o,p:items[o.nmId]}))
}
function add(a,o){if(o.sign>0){a.count++;a.gross+=o.sum}else{a.returned++;a.refund+=o.sum}a.net+=o.sign*o.sum;a.pay+=o.sign*o.pay}
function series(from,to){
 const m={};for(let d=from;d<=to;d=shift(d,1))m[d]={date:d,count:0,returned:0,gross:0,refund:0,net:0,pay:0};
 sales.forEach(o=>{if(m[o.date])add(m[o.date],o)});return Object.values(m)
}
function compare(a,b){return b>0?'<span class="'+(a>=b?'up':'down')+'">'+(a>b?'+':'')+num((a-b)/b*100,1)+'%</span> к прошлому': 'Нет базы сравнения'}
function chart(a){
 let vals=a.map(x=>x[chartKey]),min=Math.min(0,...vals),max=Math.max(1,...vals),w=innerWidth<620?440:680,h=244,L=65,R=w-18;
 const x=i=>L+(R-L)*(i+.5)/a.length,y=n=>h-31-(h-51)*(n-min)/(max-min);
 let svg='<svg role="img" aria-label="Динамика по дням" viewBox="0 0 '+w+' '+h+'"><defs><linearGradient id="fill" x2="0" y2="1"><stop stop-color="#12b78a" stop-opacity=".26"/><stop offset="1" stop-color="#12b78a" stop-opacity=".01"/></linearGradient></defs>';
 for(let i=0;i<5;i++){let v=min+(max-min)*i/4;svg+='<path stroke="#e4ebea" stroke-dasharray="4 4" d="M'+L+' '+y(v)+'H'+R+'"/><text x="0" y="'+(y(v)+4)+'">'+(Math.abs(v)>=1000?num(v/1000,1)+' тыс.':num(v,1))+'</text>'}
 let pts=vals.map((v,i)=>x(i)+','+y(v)).join(' ');
 svg+='<polygon points="'+x(0)+','+y(0)+' '+pts+' '+x(a.length-1)+','+y(0)+'" fill="url(#fill)"/><polyline points="'+pts+'" stroke-width="3" stroke-linejoin="round" stroke="#00866b" fill="none"/>';
 vals.forEach((v,i)=>{if(i%Math.ceil(a.length/(w<600?4:6))===0)svg+='<text x="'+x(i)+'" text-anchor="middle" y="238">'+a[i].date.slice(5).split('-').reverse().join('.')+'</text>';
 const tip=date(a[i].date)+' · '+(chartKey==='count'?num(v)+' шт.':rub(v));
 svg+='<circle cx="'+x(i)+'" cy="'+y(v)+'" r="'+(a.length<35?3:1.5)+'" fill="#00866b"/><rect data-tip="'+tip+'" fill="transparent" x="'+(x(i)-(R-L)/a.length/2)+'" y="0" width="'+(R-L)/a.length+'" height="220"><title>'+tip+'</title></rect>'});
 return '<div class="chart">'+svg+'</svg><div class="hover" hidden></div></div>'
}
function funnel(){
 if(!cache.funnel)return empty('WB формирует отчёт по всем карточкам. Данные появятся после загрузки последней страницы.');
 const steps=[['Открытия','views'],['В корзину','carts'],['Заказы','orders'],['Выкупы','bought']];
 return '<small>'+date(cache.funnel.start)+' — '+date(cache.funnel.end)+' · по дате заказа</small>'+steps.map(([l,k],i)=>{
 const n=sum(all,k),prev=i?sum(all,steps[i-1][1]):n;return '<div class="step"><div class="row"><span>'+l+'</span><b>'+num(n)+'</b></div><div class="track"><div style="width:'+Math.min(100,100*n/(prev||1))+'%"></div></div><small>'+(i?pct(n,prev)+' от предыдущего этапа':'Все открытия карточек')+'</small></div>'}).join('')
}
function overview(){
 const a=series(start,end),n=a.length,prev=series(shift(start,-n),shift(start,-1)),v=k=>sum(a,k),hint=k=>shift(start,-n)>=shift(data.today,-89)?compare(v(k),sum(prev,k)):'За выбранные даты';
 const hot=all.filter(p=>p.count).sort((a,b)=>b.net-a.net);
 const head=cards(tile('Продажи − возвраты',rub(v('net')),hint('net'),'money',true),tile('Продано, шт.',num(v('count')),hint('count'),'goods'),tile('Возвраты, шт.',v('returned'),rub(v('refund'))+' возвращено','back'),tile('К перечислению ≈',rub(v('pay')),'До прочих удержаний','sales'));
 const graphic=section('Динамика продаж',chart(a)+'<small>Сравнение с предыдущим периодом той же длины. Последний день может быть неполным.</small>',options('metric',[['net','Продажи, ₽'],['count','Продано, шт.'],['pay','К перечислению, ₽']],chartKey));
 if(page==='sales'){
 headers=['Дата','Продано, шт.','Продажи, ₽','Возвраты, шт.','Возвраты, ₽','После возвратов, ₽','К перечислению ≈, ₽'];
 exportRows=a.slice().reverse().map(t=>[t.date,t.count,t.gross,t.returned,t.refund,t.net,t.pay]);
 return head+graphic+section('По дням',table(headers,exportRows.map(r=>tr(r.map((x,i)=>i?num(x,2):date(x))))),csvBtn())
 }
 const top=hot.slice(0,6).map(p=>'<div class="row compact" data-id="'+p.id+'" style="cursor:pointer">'+product(p)+'<div><b>'+rub(p.net)+'</b><small>'+p.count+' шт.</small></div></div>').join('');
 const low=all.filter(p=>p.days!=null&&p.days<7).length,leaks=all.filter(p=>p.views>=100&&!p.orders).length;
 const task=(k,l,count)=>'<a class="row compact" href="#'+k+'"><span>'+l+'</span>'+pill(count)+'</a>';
 return head+'<div class="split">'+graphic+section('Воронка за 30 дней',funnel(),link('funnel','Подробнее'))+'</div><div class="split gap">'+section('Лидеры продаж',top||empty('Пока нет продаж'),link('goods','Каталог'))+section('Что проверить',task('ship','Отправления в пути',orderList.filter(o=>active(o)).length)+task('units','Юнит-экономика','Все магазины')+task('cost','Нет себестоимости у проданных',hot.filter(p=>p.cost==null).length)+(cache.funnel?task('goods/low','Запаса меньше чем на неделю',low)+task('funnel/leak','100+ открытий без заказов',leaks):'')+notice('Нажмите на товар, чтобы проверить цену и расходы. Себестоимость можно указать в ₽ и сомах.'))+'</div>'
}
const active=o=>['delivery','sorted'].includes(o.stage),status=o=>({sorted:'Отсортировано',refused:'Отказ',delivery:'В доставке'}[o.stage]||{sold:'Выкуплено',ready_for_pickup:'В ПВЗ',defect:'Брак',canceled:'Отменено'}[o.status]||o.status);
function csvBtn(){return '<button class="primary" id="csv" '+(!exportRows.length?'disabled':'')+'>CSV · '+num(exportRows.length)+'</button>'}
function table(h,rows){return '<div class="scroll"><table><thead><tr>'+h.map(x=>'<th>'+e(x)+'</th>').join('')+'</tr></thead><tbody>'+rows.join('')+'</tbody></table>'+(!rows.length?empty('Нет данных для этого отбора'):'')+'</div>'}
function tr(c,id=''){return '<tr '+(id?'data-id="'+id+'" tabindex="0"':'')+'>'+c.map(x=>'<td>'+x+'</td>').join('')+'</tr>'}
function search(p){return !q||[p.title,p.id,p.article,p.brand].join(' ').toLowerCase().includes(q.trim().toLowerCase())}
function list(title,controls,rows,renderer){
 visible=rows;const max=Math.max(1,Math.ceil(rows.length/limit));pg=Math.min(max-1,Math.max(0,pg));
 return section(title,'<div class="tools"><input id="q" type="search" placeholder="Поиск по названию или артикулу" value="'+e(q)+'">'+controls+'</div>'+table(headers,rows.slice(pg*limit,(pg+1)*limit).map(renderer))+'<div class="row pager"><small>Страница '+(pg+1)+' из '+max+' · '+num(rows.length)+' строк</small><div class="flex"><button id="prev" '+(!pg?'disabled':'')+'>Назад</button><button id="next" '+(pg+1>=max?'disabled':'')+'>Далее</button></div></div>',csvBtn())
}
function catalog(){
 const cost=page==='cost',fn=page==='funnel',sold=all.filter(p=>p.count||p.returned),known=sold.filter(p=>p.cost!=null);
 let base=fn?all.filter(p=>p.views!=null):cost?all:all.filter(p=>p.sizes||p.stock>0),head='',choices=[],cols=[];
 const price=n=>n==null?'—':num(n,2);
 if(fn){
 const moneyUnit=cache.funnel?.currency==='KGS'?' сом':' '+(cache.funnel?.currency||'');
 head=(cache.funnel?cards(tile('Заказано',num(sum(all,'ordered'))+moneyUnit,num(sum(all,'orders'))+' шт.','goods',true),tile('Выкуплено',num(sum(all,'buySum'))+moneyUnit,num(sum(all,'bought'))+' шт.','money'),tile('Отмены',num(sum(all,'canceled')),'По дате заказа','back'),tile('Избранное',num(sum(all,'wish')),'Добавлений','sales')):'')+section('Путь покупателя',funnel())+notice('Карточки отсортированы по заказам. Фильтр «Без заказов» показывает товары со 100 и более открытиями. Проверьте фото, описание и цену перед увеличением рекламы.');
 choices=[['leak','Без заказов · 100+ открытий'],['fall','Заказов стало меньше']];
 cols=[['Открытия',p=>p.views],['Корзины',p=>p.carts],['В корзину, %',p=>pct(p.carts,p.views)],['Заказы',p=>p.orders],['Прошлые 30 дн.',p=>p.prev],['В заказ, %',p=>pct(p.orders,p.carts)],['Выкупы',p=>p.bought],['Отмены',p=>p.canceled],['В избранное',p=>p.wish]]
 }else if(cost){
 const profit=sum(known,'margin'),gross=sum(known,'net');
 head=cards(tile('Вклад до расходов WB',known.length?rub(profit):'—','До логистики, хранения и фулфилмента','money',true),tile('Маржа вклада',known.length?pct(profit,gross):'—','От продаж после возвратов','sales'),tile('Заполнено',known.length+' / '+sold.length,'Артикулов с операциями'),tile('Без расчёта',sold.length-known.length,'Нужна себестоимость','cost'))+notice('Выберите товар и внесите себестоимость единицы. Расчёт предварительный. Вклад здесь равен выплате WB за вычетом закупки. Логистика, хранение, фулфилмент, реклама и налоги учитываются отдельно. Откройте товар для расчёта на единицу. Один норматив применяется ко всему выбранному периоду.');
 choices=[['missing','Не заполнено'],['filled','Заполнено'],['negative','Отрицательный вклад'],['any','Весь каталог']];
 cols=[['Продано',p=>p.count],['Возвраты',p=>p.returned],['Выплата ≈, ₽',p=>p.pay],['Себест., ₽/шт.',p=>p.cost],['Вклад ≈, ₽',p=>p.margin],['Маржа',p=>p.margin==null?'—':pct(p.margin,p.net)]];
 }else{
 head=cards(tile('В прайсе',num(all.filter(p=>p.sizes).length),'Карточек WB','goods',true),tile('Со скидкой',num(all.filter(p=>p.discount>0).length),'Скидка продавца','money'),tile('Меньше 7 дней',cache.funnel?num(all.filter(p=>p.days!=null&&p.days<7).length):'—','По заказам за 30 дней','sales'),tile('Нет остатков',cache.funnel?num(all.filter(p=>p.stock===0).length):'—','На складах WB и продавца','ship'));
 choices=[['low','Менее 7 дней'],['empty','Нулевой остаток'],['discount','Со скидкой'],['sold','С продажами']];
 cols=[['Цена, ₽',p=>p.sizes?.[0]?.[1]],['Скидка, %',p=>p.discount],['После скидки, ₽',p=>p.price],['WB Клуб, ₽',p=>p.sizes?.[0]?.[3]],['Склад продавца',p=>p.mp],['Склад WB',p=>p.wb],['Запас, дней',p=>p.days]];
 head+='<small>Цена первого размера. Все размеры открываются по нажатию. Цены доступны только для просмотра.</small>'
 }
 const check={leak:p=>p.views>=100&&!p.orders,fall:p=>p.orders<p.prev,low:p=>p.days!=null&&p.days<7,empty:p=>p.stock===0,discount:p=>p.discount>0,sold:p=>p.count,missing:p=>p.cost==null,filled:p=>p.cost!=null,negative:p=>p.margin<0};
 let rows=base.filter(p=>search(p)&&(!check[filter]||check[filter](p))&&(!cost||q||filter==='any'||filter==='filled'||p.count||p.returned));
 let key=sort||(fn?'orders':'count');
 rows.sort((a,b)=>key==='days'?(a.days??1e9)-(b.days??1e9):(b[key]||0)-(a[key]||0));
 headers=['Товар',...cols.map(c=>c[0])];
 exportRows=rows.map(p=>[p.title||p.article,p.id,p.article,...cols.map(c=>c[1](p))]);
 const controls=(cost?'<button id="bulk">Вставить из Excel</button>':'')+options('filter',[['',cost?'С операциями':'Все товары'],...choices],filter)+options('sort',fn?[['orders','По заказам'],['views','По открытиям'],['bought','По выкупам']]:[['count','По продажам'],['net','По выручке'],['price','По цене'],['days','По запасу']],key);
 return head+'<div class="gap">'+list(cost?'Экономика товаров':fn?'Эффективность карточек':'Ассортимент',controls,rows,p=>tr([product(p),...cols.map(c=>{let v=c[1](p);return typeof v==='string'?e(v):price(v)}),'<button class="link" data-id="'+p.id+'">'+(cost?'Изменить':'Открыть')+'</button>'],p.id))+'</div>'
}
function shipments(){
 let base=orderList.filter(o=>!supply||o.supplyId===supply);
 const f=k=>base.filter(o=>k==='all'||(k==='active'?active(o):k===o.stage));
 const head=cards(...[['all','Вся поставка','Все задания','goods'],['active','В пути','Включая сортировку','ship'],['sorted','Отсортировано','В составе «В пути»','sales'],['refused','Отказы','Исключены из пути','back']].map(([k,t,h,i])=>tile(t,f(k).length,h,i,filter===k,k)));
 let a=f(filter).filter(o=>search(o.p)||String(o.id).includes(q)||o.supplyId.includes(q));
 const g=new Map();for(let o of a){let id=single?o.id:[o.nmId,o.supplyId,o.status].join('/');if(!g.has(id))g.set(id,[]);g.get(id).push(o)}
 const rows=[...g.values()];if(!single)rows.sort((a,b)=>b.length-a.length);
 headers=['Товар','Кол-во','Статус','Передано, МСК','Поставка','Задания'];
 exportRows=a.map(o=>[o.p.title,o.nmId,o.article,1,status(o),date(o.departed,true),o.supplyId,o.id]);
 return head+'<div class="tags">'+['delivery','other'].map((k,i)=>'<button data-filter="'+k+'" class="'+(filter===k?'primary':'')+'">'+['В доставке','Другие статусы'][i]+' · '+f(k).length+'</button>').join('')+'</div>'+list('Отправления FBS',options('supply',[['','Все поставки'],...[...new Set(orderList.map(o=>o.supplyId))].map(k=>[k,k])],supply)+'<button id="mode">'+(single?'По товарам':'По заданиям')+'</button>',rows,g=>{
 const o=g[0];return tr([product(o.p),g.length,pill(status(o),o.stage==='refused'?'bad':active(o)?'':'neutral'),date(o.departed,true),e(o.supplyId),'<details><summary>'+o.id+(g.length>1?' +'+(g.length-1):'')+'</summary>'+g.slice(1).map(x=>x.id).join('<br>')+'</details>'],o.nmId)
 })+notice('Время передачи — закрытие поставки в WB. Для сверки с Excel выберите «Вся поставка». Одна строка CSV соответствует одному заданию.')
}
function ads(){
 const key=start+'_'+end,a=data.settings.ads[key]||[],[spend,views,clicks,orders,revenue,acq,clients,cohort,contribution]=a;
 const ratio=(x,y)=>x!=null&&y>0?rub(x/y):'—';
 return cards(tile('CAC',ratio(acq,clients),'За нового клиента','ads',true),tile('LTV за период',ratio(contribution,cohort),'Вклад на клиента когорты','sales'),tile('ДРР',pct(spend,revenue),'Доля рекламных расходов','money'),tile('ROAS',spend>0&&revenue!=null?num(revenue/spend,2)+'×':'—','Выручка / расходы','sales'))+
 section('Рекламная кампания','<p class="muted">Введите итог за выбранные даты вручную. Для каждого диапазона хранится отдельный расчёт. Данные из разных периодов не суммируются.</p><form id="adsForm"><div class="forms">'+['Расход на рекламу, ₽','Показы','Клики','Заказы из рекламы','Выручка из рекламы, ₽','Расход на привлечение, ₽','Новые клиенты','Клиенты исходной когорты','Суммарный вклад когорты, ₽'].map((t,i)=>field('a'+i,t,a[i],[1,2,3,6,7].includes(i)?1:'any').replace('min="0"',i===8?'min="-1000000000000"':'min="0"')).join('')+'</div><button class="primary">Сохранить и рассчитать</button></form>'+notice('Для CAC нужны уникальные новые покупатели. Для LTV возьмите одну группу клиентов и весь её вклад до расходов на привлечение за срок наблюдения. Это наблюдаемый LTV, без прогноза. WB не передаёт здесь идентификаторы повторных покупателей. Незаполненные пары оставьте пустыми.'))+
 '<div class="gap">'+cards(tile('CTR',pct(clicks,views),'Доля кликов'),tile('CPC',ratio(spend,clicks),'Цена клика'),tile('CPO',ratio(spend,orders),'Цена заказа'),tile('LTV / CAC',acq>0&&clients>0&&cohort>0&&contribution!=null?num(contribution/cohort/(acq/clients),2)+'×':'—','Для одной когорты'))+'</div>'
}
function parseCosts(raw){
 const values={},bad=[],seen=new Set();
 raw.split(/\r?\n/).forEach((line,i)=>{
 if(!line.trim())return;
 const a=line.split(/[;\t]/).map(x=>x.trim().replace(/\s/g,'').replace(',','.'));
 if(i===0&&/артикул|nmid/i.test(a[0]))return;
 const id=a.shift(),v=[0,1,2,3].map(j=>Number(a[j]||0));
 let err= !/^\d+$/.test(id)||!items[id]?'Артикул WB не найден':seen.has(id)?'Артикул повторяется':a.length>4?'Лишние столбцы':!a[0]&&!a[1]?'Нет стоимости':v.some(x=>!Number.isFinite(x)||x<0||x>1e12)?'Проверьте числа':v[1]&&!v[2]?'Нет курса сома':'';
 if(err)bad.push('Строка '+(i+1)+' · '+err);
 else{seen.add(id);values[id]=v}
 });
 return {values,bad}
}
function bulk(){
 dialog('Вставить из Excel','<p>Скопируйте пять столбцов в указанном порядке. Для закупок только в рублях достаточно первых двух.</p><small>Артикул WB · ₽ за шт. · сом за шт. · ₽ за 1 сом · фулфилмент ₽ за продажу</small><textarea id="paste" aria-label="Строки себестоимости" placeholder="Вставьте строки из Excel. Пустые суммы равны нулю."></textarea><div id="preview"></div><button id="apply" class="primary" disabled>Сохранить</button>');
 let current={};
 $('paste').oninput=()=>{
 const {values,bad}=parseCosts($('paste').value);current=values;const pairs=Object.entries(values),replace=pairs.filter(([id])=>data.settings.costs[id]).length;
 $('preview').innerHTML=bad.length?'<div class="notice">'+bad.slice(0,6).join('<br>')+'</div>':'<p>Строк для сохранения · '+pairs.length+'. Будет заменено · '+replace+'.</p>'+pairs.slice(0,5).map(([id,[r,k,fx,x]])=>'<small>WB '+id+' · '+rub(r+k*fx)+' + расходы '+rub(x)+'</small>').join('');
 $('apply').disabled=!!bad.length||!pairs.length;
 };
 $('apply').onclick=async()=>{
 if(Object.keys(current).some(k=>data.settings.costs[k])&&!confirm('Заменить прежние значения для совпавших артикулов?'))return;
 $('apply').disabled=true;
 try{data.settings=await api('inputs',{type:'costs',values:current});if(unitData){unitData.shops.find(t=>t.id===unitData.active).settings=data.settings} $('modal').close();build();render();toast('Сохранено артикулов · '+Object.keys(current).length)}
 catch{$('apply').disabled=false;alert('Не удалось сохранить данные')}
 }
}


// Unit economics uses signed operations, with source amounts rounded to kopecks.
let unitData=null, unitScope='all',unitLoading=false,unitError='',unitLoadedAt=0;
const perUnit=(v,n)=>v!=null&&n>0?v/n:null;
function unitModel(shop,from,to){
 const cfg=shop.settings||{},range=from+'_'+to;
 const a=[...(cfg.unit?.[range]||Array(6).fill(null))];a[7]??=80;
 a[4]??=cfg.ads?.[range]?.[0]??null;
 const [ship,back,tax,other,ads,target,storage,fulfillment=80]=a;
 const lines=new Map();
 for(const o of shop.sales||[]){
 if(o.date<from||o.date>to)continue;
 const t=lines.get(o.id)||{shop:shop.label,shopId:shop.id,id:o.id,article:o.article,count:0,returns:0,rev:0,pay:0};
 if(o.sign===1)t.count++;else t.returns++;
 t.rev+=Math.round(o.sum*100)*o.sign;t.pay+=Math.round(o.pay*100)*o.sign;
 lines.set(o.id,t)
 }
 const rows=[...lines.values()];
 const units=sum(rows,'count')-sum(rows,'returns'),sales=sum(rows,'count'),ret=sum(rows,'returns'),revenue=sum(rows,'rev')/100;
 const f=shop.finance, financialRows=(f?.rows||[]).filter(r=>r.date>=from&&r.date<=to);
 const auto=!!f?.time&&f.start<=from&&f.end>=to&&f.count>0&&f.dates?.some(d=>d>=from&&d<=to)&&!shop.financeError&&financialRows.every(r=>r.currency==='RUB');
 const ready=!!shop.time&&rows.length>0&&(auto||((!sales||ship!=null)&&(!ret||back!=null)&&storage!=null))&&[tax,other,ads].every(x=>x!=null);
 const assigned=new Map();let commonLog=0,commonStore=0;
 for(const r of financialRows){if(lines.has(r.id)){const v=assigned.get(r.id)||[0,0];v[0]+=r.logistics;v[1]+=r.storage;assigned.set(r.id,v)}else{commonLog+=r.logistics;commonStore+=r.storage}}
 const allocation=sum(rows.map(r=>({base:Math.max(0,r.rev)})),'base');
 for(const t of rows){
 const share=allocation>0?Math.max(t.rev,0)/allocation:(t.count+t.returns)/(sales+ret);
 t.rev/=100;t.pay/=100;t.units=t.count-t.returns;
 const c=cfg.costs?.[t.id];
 t.cost=c?c[0]+c[1]*c[2]:null;
 t.variable=c?t.cost*t.units:null;
 t.contribution=c?t.pay-t.variable:null;
 const actual=assigned.get(t.id)||[0,0];
 t.logistics=auto?actual[0]+share*commonLog:(ship==null&&back==null?null:(ship||0)*t.count+(back||0)*t.returns);
 t.storage=auto?actual[1]+share*commonStore:storage==null?null:share*storage;
 t.fulfillment=(c?.[3]>0?c[3]:fulfillment)*t.count;
 t.overhead=ready?t.logistics+t.storage+t.fulfillment+share*(other+ads+Math.max(0,revenue)*tax/100):null;
 t.result=c&&ready?t.contribution-t.overhead:null;
 t.before=perUnit(t.pay,t.units);t.price=perUnit(t.rev,t.units);
 t.limit=ready&&target!=null?perUnit(t.pay-t.overhead-t.rev*target/100,t.units):null;
 t.unitProfit=perUnit(t.result,t.units)
 }
 return {id:shop.id,label:shop.label,time:shop.time,error:shop.error,rows,inputs:a,ready,auto,financeError:shop.financeError,units,ret,sales}
}
function unitSum(rows){
 const n=sum(rows,'count'),ret=sum(rows,'returns'),units=n-ret,rev=sum(rows,'rev'),pay=sum(rows,'pay');
 const filled=rows.filter(t=>t.cost!=null).length,complete=rows.length>0&&filled===rows.length;
 const contribution=complete?sum(rows,'contribution'):null;
 const result=complete&&rows.every(t=>t.result!=null)?sum(rows,'result'):null;
 return {n,ret,units,rev,pay,fulfillment:sum(rows,'fulfillment'),logistics:rows.every(t=>t.logistics!=null)?sum(rows,'logistics'):null,storage:rows.every(t=>t.storage!=null)?sum(rows,'storage'):null,price:perUnit(rev,units),before:perUnit(pay,units),diff:rev-pay,filled,contribution,result,unitProfit:perUnit(result,units),margin:pct(result,rev),returnRate:pct(ret,n)}
}
async function readUnits(){
 if(unitLoading)return;
 unitLoading=true;unitError='';
 try{unitData=await api('economics');unitLoadedAt=Date.now()}
 catch{unitError='Не удалось получить данные магазинов. Повторите обновление.'}
 finally{unitLoading=false;if(page==='units'&&!$('modal').open)render()}
}
function unitReport(){
 if(!unitData)return empty(unitError||'Собираем отчёты подключённых магазинов…');
 const group=unitData.shops.map(s=>unitModel(s,start,end));
 if(unitScope!=='all'&&!group.some(s=>String(s.id)===unitScope))unitScope='all';
 const chosen=group.filter(s=>unitScope==='all'||String(s.id)===unitScope);
 const rows=chosen.flatMap(s=>s.rows),stats=unitSum(rows);
 const missing=chosen.filter(s=>!s.time||s.error);
 const choose='<div class="tags unitSwitch">'+[['all','Все магазины'],...group.map(s=>[String(s.id),s.label])].map(([k,t])=>'<button class="'+(unitScope===k?'primary':'')+'" data-unitshop="'+k+'">'+e(t)+'</button>').join('')+'</div>';
 const warnings=(unitError?'<div class="notice">'+e(unitError)+'</div>':'')+(missing.length?'<div class="notice">Нет свежих данных · '+missing.map(s=>e(s.label)).join(', ')+'. Показаны только доступные операции.</div>':'')+chosen.filter(s=>s.financeError).map(s=>'<div class="notice">'+e(s.label)+' · Финансовый API: '+e(s.financeError)+'. Проверьте категорию «Финансы» у токена. Можно указать расходы вручную.</div>').join('');
 if(!rows.length)return choose+warnings+empty('В этом периоде нет загруженных продаж и возвратов.');
 const kpis=cards(tile('От WB на единицу ≈',rub(stats.before),'До закупки и расходов','money',true),tile('Цена за единицу',rub(stats.price),'С учётом возвратов','goods'),tile('Продажи − возвраты',num(stats.units),num(stats.n)+' продаж − '+num(stats.ret)+' возвратов','ship'),tile('Результат на единицу',rub(stats.unitProfit),stats.result==null?'Заполните расходы':'Маржа · '+stats.margin,'sales'));
 const summary=(label,v,time,total=false)=>tr(['<b>'+e(label)+'</b>'+(time?'<small>Обновлено '+date(time,true)+'</small>':''),num(v.n),num(v.ret),num(v.units),rub(v.rev),rub(v.pay),'<b>'+rub(v.before)+'</b>',rub(v.contribution),rub(v.result),v.margin]);
 const grid=section('Сравнение магазинов',table(['Магазин','Продажи','Возвраты','Итого, шт.','Выручка','Выплата ≈','WB / шт.','Вклад','Результат ≈','Маржа'],[...chosen.filter(s=>s.time).map(s=>summary(s.label,unitSum(s.rows),s.time)),...(chosen.length>1?[summary(missing.length?'По доступным данным':'Всего',stats)]:[])]));
 const breakRow=(l,v)=>'<div class="row compact"><span>'+l+'</span><b>'+v+'</b></div>';
 const detailBox=section('На одну единицу',breakRow('Выручка после возвратов',rub(stats.price))+breakRow('Разница с выплатой WB',rub(perUnit(stats.diff,stats.units)))+breakRow('Остаётся до расходов',rub(stats.before))+breakRow('Закупка и расходы на товар',stats.contribution==null?'—':rub(perUnit(stats.pay-stats.contribution,stats.units)))+breakRow('Логистика',rub(perUnit(stats.logistics,stats.units)))+breakRow('Хранение',rub(perUnit(stats.storage,stats.units)))+breakRow('Фулфилмент',rub(perUnit(stats.fulfillment,stats.units)))+breakRow('Остальные расходы',stats.result==null?'—':rub(perUnit(stats.contribution-stats.result,stats.units)))+breakRow('Расчётный результат',rub(stats.unitProfit)));
 const config=section('Данные для расчёта','<p>Себестоимость заполнена для '+stats.filled+' из '+rows.length+' позиций.</p><div class="track"><div style="width:'+100*stats.filled/rows.length+'%"></div></div>'+chosen.map(s=>'<div class="compact"><b>'+e(s.label)+'</b><small>'+(!s.time?'Нет отчёта':!s.rows.length?'Нет операций':s.auto?'Логистика и хранение из отчёта WB':s.ready?'Расходы введены вручную':'Проверьте финансовый отчёт и расходы')+'</small><button class="link" data-plan="'+s.id+'">'+(s.id===unitData.active?'Расходы и цель':'Перейти в магазин')+'</button></div>').join('')+link('cost','Себестоимость текущего магазина'));
 const formulas='<details class="gap unitNotes"><summary>Как считать прибыль и допустимую цену закупки</summary><p>Единицы = продажи минус возвраты по датам операций. Возврат может относиться к более раннему заказу. Если единиц ноль или меньше, среднее не рассчитывается. Общая сумма делится на общее количество единиц.</p><p>Выплата ≈ сумма forPay с поправкой на возвраты. Разница между выручкой и выплатой не является точной комиссией. Повторно комиссию не вычитаем.</p><p>Вклад = выплата − себестоимость × оставшиеся единицы. Предполагаем, что возвращённый товар можно снова продать.</p><p>Результат = вклад − логистика (включая возвраты) − хранение − фулфилмент × продажи − налог по введённой ставке − реклама − прочие расходы. Маржа = результат / выручка после возвратов. Фулфилмент по умолчанию 80 ₽ за продажу, его можно изменить в расходах периода. Норматив фулфилмента в карточке товара заменяет общий норматив, если он больше нуля. Логистику и хранение берём из детализации WB по дате операции. Суммы без артикула распределяем по долям положительной выручки. Налог оценивается от положительной выручки магазина, рекламу, налог и общие расходы распределяем по долям положительной выручки артикулов. Если её нет, используем доли операций.</p><p>Предел закупки = (выплата − известные расходы без закупки − целевая маржа × выручка) / единицы. Отрицательный предел означает, что цель недостижима даже при нулевой цене закупки. Оценка не заменяет финансовый отчёт WB.</p></details>';
 const filtered=rows.filter(t=>search(t)&&(!filter||filter==='missing'&&t.cost==null||filter==='loss'&&t.result!=null&&t.result<0||filter==='returns'&&t.returns>0));
 filtered.sort((a,b)=>sort==='lowpay'?(a.before??Infinity)-(b.before??Infinity):sort==='returns'?b.returns-a.returns:b.rev-a.rev);
 headers=['Товар','Магазин','Продано','Возвраты','Итого','Цена / шт.','WB / шт. ≈','Себест. / шт.','Вклад','Логистика','Хранение','Фулфилмент','Результат / шт.','Маржа','Предел закупки'];
 exportRows=filtered.map(t=>[t.article,t.id,t.shop,t.count,t.returns,t.units,t.price,t.before,t.cost,t.contribution,t.logistics,t.storage,t.fulfillment,t.unitProfit,pct(t.result,t.rev),t.limit]);
 const controls=options('filter',[['','Все позиции'],['missing','Без себестоимости'],['loss','Убыточные'],['returns','С возвратами']],filter)+options('sort',[['','По выручке'],['lowpay','По выплате ↑'],['returns','По возвратам']],sort);
 return choose+warnings+kpis+grid+'<div class="split gap unitBoxes">'+detailBox+config+'</div>'+formulas+'<div class="gap">'+list('По артикулам',controls,filtered,t=>tr([t.shopId===unitData.active?product(items[t.id]||t):'<b>'+e(t.article)+'</b><small>WB '+t.id+'</small>',e(t.shop),t.count,t.returns,t.units,rub(t.price),rub(t.before),rub(t.cost),rub(t.contribution),rub(t.logistics),rub(t.storage),rub(t.fulfillment),rub(t.unitProfit),pct(t.result,t.rev),rub(t.limit)],t.shopId===unitData.active?t.id:''))+'</div>'
}
async function planShop(id){
 const shop=unitData.shops.find(s=>s.id===id);
 if(id!==unitData.active){try{await api('select',{id});location.reload()}catch{toast('Повторите вход в кабинет')}return}
 const a=unitModel(shop,start,end).inputs;
 dialog('Расходы · '+e(shop.label),'<p>'+date(start)+' — '+date(end)+' · только для этого периода</p><form id="plan"><div class="forms">'+['Доставка за продажу, ₽','Обратно за возврат, ₽','Налог от выручки, %','Другие расходы периода без фулфилмента, ₽','Реклама за период, ₽','Целевая маржа, %','Хранение за период, ₽','Фулфилмент за продажу, ₽'].map((l,i)=>field('n'+i,l,a[i]).replace('max="1000000000000"',i===2||i===5?'max="100"':'max="1000000000000"')).join('')+'</div><small>При наличии финансового отчёта WB логистика и хранение берутся автоматически. Ручные значения используются при его отсутствии. Укажите 0, если расходов нет. Пустое поле означает, что сумма пока неизвестна. Не дублируйте расходы из себестоимости. Поле рекламы берётся из раздела «Реклама», пока вы не укажете сумму здесь. Для предела закупки заполните цель.</small><button class="primary gap">Сохранить расчёт</button></form>');
 $('plan').onsubmit=async ev=>{ev.preventDefault();const a=[...new FormData(ev.target).values()].map(v=>v===''?null:+v);await save('unit',start+'_'+end,a)}
}


function settings(){
 const times={...data.times,ship:data.sync};
 return section('Источники данных',table(['Источник','Последнее обновление','Состояние'],[['ship','Поставки FBS'],['sales','Продажи и возвраты'],['finance','Финансовый отчёт WB'],['prices','Цены и скидки'],['funnel','Воронка и остатки'],['media','Фотографии']].map(([k,l])=>tr([l,date(times[k],true),pill(data.errors[k]||((k==='ship'?data.busy:data.pending.includes(k))?'Обновление':times[k]?'Данные получены':'Ожидание'),data.errors[k]?'bad':'')]))))+section('Как читать показатели',[
 ['Продажи','Используется дата операции WB. Выручка после возвратов равна сумме продаж со скидкой за вычетом возвратов периода. Возврат может относиться к более ранней продаже.'],
 ['Выплата WB','Предварительное значение forPay за вычетом возвратов. WB может уточнять суммы. Для окончательной сверки нужен финансовый отчёт.'],
 ['Себестоимость','Расход в рублях + расход в сомах × рублей за 1 сом. Вклад = выплата WB − себестоимость проданных за вычетом возвращённых единиц − допрасходы на каждую продажу. Возврат предполагает восстановление товара на складе. Маржа вклада = вклад / продажи за вычетом возвратов. Это оценка до налогов и рекламы.'],
 ['Воронка','Отдельный 30-дневный отчёт по дате заказа. Выкупы по нему могут отличаться от продаж за те же дни. Предыдущий период — 30 дней до начала воронки.'],
 ['Запас','Остатки WB и продавца делятся на среднее число заказов за 30 дней. При отсутствии заказов прогноз не рассчитывается.'],
 ['Доступ','Личный локальный кабинет. Токен используется только на сервере. Цены и данные в Wildberries не изменяются. Стоимость и реклама хранятся в локальной базе.']
 ].map(([t,s])=>'<div class="compact"><h3>'+t+'</h3><small>'+s+'</small></div>').join(''))
}
function dialog(title,body){
 const m=$('modal');m.innerHTML='<div class="row"><h2>'+title+'</h2><button id="close" aria-label="Закрыть">×</button></div>'+body;$('close').onclick=()=>m.close();m.showModal()
}
function detail(id){
 const p=items[id],c=data.settings.costs[id]||[],a=orderList.filter(o=>o.nmId===p.id);
 dialog('Карточка товара',product(p)+'<p><a target="_blank" rel="noreferrer" href="https://www.wildberries.ru/catalog/'+p.id+'/detail.aspx">Открыть на Wildberries ↗</a></p>'+
 (p.sizes?table(['Размер','Цена','Со скидкой','WB Клуб'],p.sizes.map(v=>tr([e(v[0]),...v.slice(1).map(rub)]))):'')+
 '<div class="gap"><small>Остаток · '+num(p.stock)+' шт. &nbsp; Продано · '+p.count+' шт. за '+date(start)+' — '+date(end)+'</small></div>'+
 (a.length?'<details class="gap"><summary>Задания FBS · '+a.length+'</summary>'+a.map(o=>'<small>№ '+o.id+' · '+e(status(o))+' · '+date(o.departed,true)+'</small>').join('')+'</details>':'')+
 '<div id="cardEconomics" class="gap"><p>Загружаем расходы WB…</p></div><form id="costForm"><h3 class="gap">Себестоимость единицы</h3><small>Расходы в двух валютах складываются. Если это одна закупка, заполните только одну валюту.</small><div class="forms">'+['Стоимость, ₽','Стоимость, сом','Курс · ₽ за 1 сом','Фулфилмент за продажу, ₽ (0 = общий норматив)'].map((t,i)=>field('c'+i,t,c[i])).join('')+'</div><div class="notice info" id="calc"></div><div class="row"><button class="primary">Сохранить</button>'+(c.length?'<button type="button" id="remove">Убрать норматив</button>':'')+'</div></form>');
 const form=$('costForm'),vals=()=>[...new FormData(form).values()].map(Number);
 form.insertAdjacentHTML('afterend','<div id="estimate" class="gap">'+section('Проверить одну единицу по текущей цене','<small>Оценка по выбранному размеру. Ставку комиссии и расходы можно поправить вручную.</small><div class="forms"><label>Размер<select name="size">'+(p.sizes||[]).map((v,i)=>'<option value="'+i+'">'+e(v[0])+'</option>').join('')+'</select></label>'+['Цена со скидкой, ₽','Комиссия WB, %','Логистика, ₽','Хранение, ₽','Фулфилмент, ₽'].map((l,i)=>field('est'+i,l,[p.price??'', '', '', '',80][i])).join('')+'</div><div id="estimateResult" class="notice info"></div><small>До налогов, рекламы и общих расходов. Цена WB Клуб может отличаться от суммы продавца.</small>')+'</div>');
 const estimate=$('estimate'),input=n=>estimate.querySelector('[name="est'+n+'"]');if(c[3]>0)input(4).value=c[3];
 const drawEstimate=()=>{
 const [price,rate,log,storage,ful]=Array.from({length:5},(_,i)=>input(i).value===''?null:Number(input(i).value));
 const [r,k,fx]=vals(),hasCost=!!(form.c0.value||form.c1.value)&&(!k||!!fx);
 const valid=[price,rate,log,storage,ful].every(x=>x!=null&&Number.isFinite(x)&&x>=0)&&rate<=100&&hasCost;
 const fee=price!=null&&rate!=null?price*rate/100:null;
 const profit=valid?price-fee-log-storage-ful-r-k*fx:null;
 $('estimateResult').innerHTML=profit==null?'Укажите себестоимость и все расходы для оценки.':'<b>'+(profit<0?'Убыток':'Остаток')+' на единицу · '+rub(Math.abs(profit))+'</b><small>Комиссия по введённой ставке · '+rub(fee)+'</small>';
 };
 estimate.oninput=drawEstimate;
 estimate.querySelector('[name="size"]').onchange=ev=>{input(0).value=p.sizes?.[+ev.target.value]?.[2]??'';drawEstimate()};
 drawEstimate();
 let econ=null;
 const drawEconomics=()=>{
 if(!econ||!$('cardEconomics'))return;
 const {row,commission,fulfillment,ready,full}=econ;
 if(!row||row.units<=0){$('cardEconomics').innerHTML=notice('За выбранный период нет положительного числа продаж за вычетом возвратов. Расчёт на единицу недоступен.');return}
 const [r,k,fx,extra]=vals(),hasCost=!!(form.c0.value||form.c1.value)&&(!k||!!fx);
 const pay=row.pay/row.units,log=row.logistics==null?null:row.logistics/row.units,storage=row.storage==null?null:row.storage/row.units;
 const result=hasCost&&ready&&log!=null&&storage!=null?pay-r-k*fx-log-storage-(extra>0?extra:econ.defaultFulfillment)*row.count/row.units-(full?econ.adjustment:0):null;
 const line=(name,v)=>'<div class="row compact"><span>'+name+'</span><b>'+v+'</b></div>';
 $('cardEconomics').innerHTML=section('Экономика одной единицы', '<small>Среднее по артикулу за '+date(start)+' — '+date(end)+' с учётом возвратов. Суммы в ₽.</small>'+
 line('Цена продажи в среднем',rub(row.rev/row.units))+line('Вознаграждение WB с НДС',rub(commission))+line('Выплата WB после комиссии',rub(pay))+
 line('Логистика на единицу',rub(log))+line('Хранение на единицу',rub(storage))+line('Фулфилмент на единицу',rub(fulfillment))+
 line('Закупка на единицу',hasCost?rub(r+k*fx):'—')+line('Фулфилмент за продажу',rub(extra>0?extra:econ.defaultFulfillment))+
 line('Вклад за период до логистики и хранения',hasCost?rub(row.pay-(r+k*fx)*row.units):'—')+
 '<small>Вклад за период — выплата WB за продажи с учётом возвратов минус закупка. Из него ещё вычитаются логистика, хранение и фулфилмент.</small>'+
 '<div class="notice '+(result!=null&&result<0?'':'info')+'"><b>'+(result==null?'Прибыль пока не рассчитана':result<0?'Убыток на единицу · '+rub(-result):'Остаток на единицу · '+rub(result))+'</b><small>'+(result==null?'Заполните себестоимость и проверьте доступ к финансовому отчёту WB.':full?'После всех введённых расходов периода.':'После известных расходов, до налогов, рекламы и общих расходов периода.')+'</small></div>'+
 '<small>Комиссия уже учтена в выплате WB и повторно не вычитается. Данные комиссии берутся из финансового отчёта WB. Хранение без артикула распределяется по доле выручки. Фулфилмент считается на каждую продажу.</small>');
 };
 const loadEconomics=async()=>{
 try{
 const response=await api('economics'),shop=response.shops.find(x=>x.id===response.active);
 if(!$('cardEconomics')||!form.isConnected)return;
 const model=unitModel(shop,start,end),row=model.rows.find(x=>x.id===+id);
 const fin=shop.finance,rr=(fin?.rows||[]).filter(x=>x.date>=start&&x.date<=end&&x.id===+id&&x.sign);
 const commission=model.auto&&row?.units>0&&rr.length&&rr.every(x=>x.commission!=null)?sum(rr,'commission')/row.units:null;
 const fulfillment=row&&row.units>0?row.fulfillment/row.units:0;
 const a=model.inputs,full=[a[2],a[3],a[4]].every(x=>x!=null)&&!!row&&model.ready;
 let adjustment=0;
 if(full){adjustment=(row.overhead-row.logistics-row.storage-row.fulfillment)/row.units}
 econ={row,commission,fulfillment,defaultFulfillment:model.inputs[7],ready:model.auto||model.ready,full,adjustment};drawEconomics();
 if(row?.units>0){
 const defaults=[null,commission!=null&&row.rev>0?100*commission*row.units/row.rev:null,row.logistics==null?null:row.logistics/row.units,row.storage==null?null:row.storage/row.units,(data.settings.costs[id]?.[3]>0?data.settings.costs[id][3]:model.inputs[7])];
 for(let i=1;i<5;i++)if(defaults[i]!=null&&(!input(i).value||i===4&&input(i).value==='80'))input(i).value=Math.max(0,Math.round(defaults[i]*100)/100);
 drawEstimate()
 }
 }catch{if($('cardEconomics'))$('cardEconomics').innerHTML=notice('Не удалось загрузить финансовый отчёт WB.')}
 };
 loadEconomics();
 form.oninput=ev=>{if(ev?.target===form.c3)input(4).value=+form.c3.value>0?+form.c3.value:(econ?.defaultFulfillment??80);drawEconomics();drawEstimate();if(!form.c0.value&&!form.c1.value){$('calc').textContent='Себестоимость не заполнена. Вклад пока не рассчитан.';return}let [r,k,fx]=vals(),cost=r+k*fx;$('calc').textContent=k&&!fx?'Введите курс покупки сома.':'Себестоимость · '+rub(cost)+' / шт. Закупка за период · '+rub(p.units*cost)};
 form.oninput();
 form.onsubmit=async ev=>{ev.preventDefault();let v=vals();if((v[1]&&!v[2])||(!form.c0.value&&!form.c1.value)){ $('calc').textContent='Укажите стоимость и курс для расходов в сомах.';return}await save('costs',id,v)};
 if($('remove'))$('remove').onclick=()=>{if(confirm('Убрать себестоимость этого артикула?'))save('costs',id,null)}
}
async function save(type,id,v){
 try{data.settings=await api('inputs',{type,values:{[id]:v}});if(unitData){unitData.shops.find(t=>t.id===unitData.active).settings=data.settings} $('modal').close();build();render();toast('Изменения сохранены')}catch{alert('Не удалось сохранить изменения. Проверьте подключение.')}
}
function dates(){
 let lo=shift(data.today,-89);
 dialog('Период продаж','<form id="range"><div class="forms"><label>С<input type="date" name="from" required min="'+lo+'" max="'+data.today+'" value="'+start+'"></label><label>По<input type="date" name="until" required min="'+lo+'" max="'+data.today+'" value="'+end+'"></label></div><button class="primary">Применить</button></form>');
 $('range').onsubmit=ev=>{ev.preventDefault();let f=ev.target;if(f.from.value>f.until.value)return alert('Проверьте порядок дат');start=f.from.value;end=f.until.value;period=0;$('modal').close();pg=0;build();render()}
}
let profitData=null,profitKey='',profitLoading=false,profitAt=0,profitError='',selectedProfitId=null;
const currentProfitKey=()=>(data.times?.promotion||'')+'_'+start+'_'+end+'_'+(data.times?.finance||'')+'_'+JSON.stringify(data.settings?.costs||{});
async function readProfit(){
 if(profitLoading||!start||!end)return;
 const key=currentProfitKey();profitLoading=true;profitError='';
 try{profitData=await api('profit?'+new URLSearchParams({from:start,to:end}));profitKey=key}
 catch{profitError='Не удалось загрузить расчёт прибыли.';profitKey=key}
 finally{profitLoading=false;profitAt=Date.now();if(['profit','finance'].includes(page)&&!$('modal').open)render()}
}
function profitChart(series,fmt){
 if(!series.length)return empty('Нет данных по неделям.');
 const values=series.flatMap(r=>[r.revenue,r.profit]).filter(x=>x!=null);
 if(!values.length)return empty('Нет данных для графика.');
 const lo=Math.min(0,...values),hi=Math.max(1,...values),w=560,h=180,p=18;
 const x=i=>p+(w-2*p)*(series.length===1?.5:i/(series.length-1));
 const y=v=>h-p-(h-2*p)*(v-lo)/(hi-lo);
 const line=(k,color)=>{
  let parts=[],part=[];
  series.forEach((r,i)=>{if(r[k]==null){if(part.length)parts.push(part);part=[]}else part.push([x(i),y(r[k])])});
  if(part.length)parts.push(part);
  return parts.map(a=>'<polyline fill="none" stroke="'+color+'" stroke-width="3" stroke-linejoin="round" points="'+a.map(v=>v.join(',')).join(' ')+'"/>'+a.map(v=>'<circle cx="'+v[0]+'" cy="'+v[1]+'" r="3" fill="'+color+'"/>').join('')).join('')
 };
 return '<svg class="profitChart" role="img" aria-label="Выручка и расчётная прибыль по неделям" viewBox="0 0 '+w+' '+h+'">'+
 Array.from({length:4},(_,i)=>'<path d="M'+p+' '+(p+i*(h-2*p)/3)+' H'+(w-p)+'" stroke="#ffffff22" stroke-dasharray="4 5"/>').join('')+
 line('revenue','#83a5ff')+line('profit','#b9ed67')+'</svg><div class="profitDates"><span>'+date(series[0].week)+'</span><span>'+date(series.at(-1).week)+'</span></div>';
}
const bankEntries=new Map();
let reportLink;
function financeSummary(d,fmt){
 const t=d.totals,key=[start,end,d.currency].join('/');
 const payout=Math.round((t.pay-t.logistics-t.storage-t.other-t.adBill)*100)/100;
 if(reportLink?.date===start&&end===shift(start,6)&&d.currency==='KGS'&&reportLink.total===payout){
  bankEntries.set(key,reportLink.received);reportLink=null;
 }
 const received=bankEntries.get(key);
 const sold=d.rows.filter(r=>r.net>0),known=sold.filter(r=>r.profit!=null);
 const knownProfit=known.reduce((a,r)=>a+r.profit,0);
 const diff=received==null?null:Math.round((payout-received)*100)/100;
 const steps=[['Выручка после возвратов',t.revenue],['Комиссия WB',-t.commission],['Эквайринг',-t.acquiring]];
 const adj=Math.round((t.pay-t.revenue+t.commission+t.acquiring)*100)/100;
 if(adj)steps.push(['Разница до выплаты за товар',adj]);
 steps.push(['К перечислению за товар',t.pay],['Логистика и перевозка',-t.logistics],['Хранение',-t.storage]);
 if(d.complete){
  steps.push(['Реклама · списано WB',-t.adBill],['Остальные удержания',t.adBill-t.deductions],['Штрафы',-t.penalties]);
  const rest=Math.round((t.other+t.adBill-t.deductions-t.penalties)*100)/100;
  if(rest)steps.push(['Другие операции WB',-rest]);
 }
 steps.push(['К оплате по детализации WB',payout],['Возвращаем списание для расчёта прибыли',t.adBill],['Реклама по артикулам',d.adReady?-t.adSpend:null],['Фулфилмент · 80 ₽ × '+num(t.sales),t.fulfillment==null?null:-t.fulfillment],['Закупка',t.purchase==null?null:-t.purchase],['Прибыль до налогов и внешней рекламы',t.profit]);
 return '<div class="finWeek"><button data-week="-7">← Неделя</button><b>'+date(start)+' — '+date(end)+'</b><button data-week="7" '+(shift(start,7)>data.today?'disabled':'')+'>Неделя →</button></div>'+
 (!d.complete?notice('Предварительный расчёт. Детализация удержаний ещё загружается.'):'')+
 cards(tile('Выручка',fmt(t.revenue),num(t.net)+' шт. после возвратов','sales'),tile('К оплате WB',fmt(payout),'Расчёт по операциям','money',true),tile('На счёт',fmt(received),'По введённой сумме','money'),tile('Разница',fmt(diff),'К оплате минус поступление','back'))+
 '<div class="finGrid">'+section('От выручки до прибыли',table(['Операция',e(d.currency)],steps.map(([k,v])=>tr([k,'<b>'+fmt(v)+'</b>']))))+
 section('Сверка с банком','<form id="bankForm">'+field('received','Поступило на счёт, '+e(d.currency),received,'0.01')+'<button class="primary gap">Сверить</button></form><p>Сумма хранится до перезагрузки страницы. Поступления могут относиться к другим неделям. Разница не является расходом.</p>'+
 '<h2>Прибыль по товарам</h2><strong>'+(known.length?fmt(knownProfit):'—')+'</strong><p>По '+known.length+' из '+sold.length+' артикулов с положительными продажами после возвратов. Расходы товаров без продаж входят только в общий итог.</p><button class="link" data-finitems>Смотреть все товары ↓</button>')+'</div>';
}
function profitView(){
 if(profitKey!==currentProfitKey()||profitLoading)return empty('Загружаем финансовый расчёт…');
 if(profitError)return empty(profitError);
 const d=profitData;if(!d?.ready)return notice(e(d?.reason||'Финансовая детализация ещё не загружена.')+(d?.error?' · '+e(d.error):''));
 const fmt=n=>n==null?'—':num(n,2)+' '+(d.currency==='KGS'?'сом':d.currency==='RUB'?'₽':e(d.currency));
 const t=d.totals;
 const parts=[['Закупка',t.purchase,'#6782e9'],['Логистика',t.logistics,'#ef9853'],['WB и эквайринг',t.commission+t.acquiring,'#9877dd'],['Хранение',t.storage,'#d3a735'],['Фулфилмент',t.fulfillment,'#54a99a'],['Реклама WB',t.adSpend,'#dc6780'],['Другие удержания',t.other,'#c7748f'],['Разница выплат',t.revenue-t.pay-t.commission-t.acquiring,'#a3aabd'],['Прибыль',t.profit,'#20996c']];
 const positive=parts.reduce((s,p)=>s+Math.max(0,p[1]||0),0);
 const bar=t.profit==null||parts.some(p=>p[1]<0)?'':'<div class="profitBar">'+parts.filter(p=>p[1]>0).map(p=>'<i style="width:'+100*p[1]/positive+'%;background:'+p[2]+'"></i>').join('')+'</div>';
 const hero='<div class="profitHero"><div class="profitHeroMain"><small>'+(d.complete?'Расчётная прибыль':'До прочих удержаний')+'</small><strong>'+fmt(t.profit)+'</strong><div class="profitLegend"><span>● Прибыль</span><span>● Выручка</span></div>'+profitChart(d.series,fmt)+'<small>Выручка</small><b>'+fmt(t.revenue)+'</b></div>'+
 '<div class="profitBreak"><h2>Куда ушла выручка</h2>'+bar+'<div class="profitParts">'+parts.map(([l,v,c])=>'<div><i style="background:'+c+'"></i><span>'+l+'</span><b>'+fmt(v)+'</b></div>').join('')+'</div></div></div>';
 const metrics=cards(tile('К перечислению за товар',fmt(t.pay),'До логистики и удержаний','money'),tile('Маржа',pct(t.profit,t.revenue),'Прибыль / выручка','sales'),tile('Продано',num(t.sales)+' шт.','По финансовому отчёту','goods'),tile('Возвраты',num(t.returns)+' шт.','За выбранный период','back'));
 const warnings=(d.adReady&&d.adError?notice('Реклама WB · '+e(d.adError)+'. Показана последняя загруженная статистика.'):'')+(!d.complete?notice('Детализация прочих удержаний ещё обновляется. Прибыль пока предварительная.'):'')+
 (d.config?.rubPerKgs==null&&d.currency==='KGS'?notice('Для фулфилмента 80 ₽ нужен курс рубля к сому. <button data-profit-rate class="link">Указать курс</button>'):'')+
 (d.config?.source==='НБКР'?notice('Курс НБКР на '+e(d.config.date)+' · '+num(d.config.rubPerKgs,5)+' ₽ за 1 сом. Пересчёт ориентировочный. <button data-profit-rate class="link">Изменить</button>'):'')+
 (t.purchase==null?notice('Заполните себестоимость товаров в таблице. Итоговая прибыль появится после заполнения.'):'')+
 (d.unallocated?notice('Есть удержания без артикула, которые невозможно распределить без продаж. Они учтены в общем итоге.'):'')+
 (d.error?notice('Последняя ошибка WB: '+e(d.error)):'');
 const allRows=d.rows.map(r=>({...r,title:r.title||items[r.id]?.title||'',article:r.article||items[r.id]?.article||''})).sort((a,b)=>(b.profit??-Infinity)-(a.profit??-Infinity)||b.revenue-a.revenue);
 const selected=allRows.find(r=>r.id===selectedProfitId)||allRows[0];
 if(selected)selectedProfitId=selected.id;
 const rows=allRows.filter(search);
 const payable=r=>!d.adReady?null:Math.round((r.pay-r.logistics-r.storage-r.other-r.adSpend)*100)/100;
 headers=['Товар','Продано','Возвраты','Выручка','Комиссия WB','Эквайринг','Логистика','Хранение','Фулфилмент','Закупка','Другие удержания','Реклама WB','После рекламы WB','Прибыль','На единицу'];
 exportRows=rows.map(r=>[r.article,r.id,r.title,r.sales,r.returns,r.revenue,r.commission,r.acquiring,r.logistics,r.storage,r.fulfillment,r.purchase,r.other,r.adSpend,payable(r),r.profit,r.perUnit,d.currency]);
 const tableView=list('Прибыль по артикулам', '<button data-profit-rate class="link">Курс валют</button>',rows,r=>tr([
  product(items[r.id]||r)+(r.allocated?'<small>Часть расходов, кроме рекламы, распределена</small>':''),
  num(r.sales),num(r.returns),fmt(r.revenue),fmt(r.commission),fmt(r.acquiring),fmt(r.logistics),fmt(r.storage),fmt(r.fulfillment),
  '<button class="link" data-profitcost="'+r.id+'">'+(r.purchase==null?'Указать':fmt(r.purchase))+'</button>',fmt(r.other),fmt(r.adSpend),fmt(payable(r)),
   '<b>'+fmt(r.profit)+'</b>','<button class="link" data-profitselect="'+r.id+'">'+fmt(r.perUnit)+' · Карточка</button>'
 ]));
 const promo=d.adReady?'<div class="gap">'+section('Реклама WB по товарам',table(['Товар','Расход','Прибыль'],allRows.filter(r=>r.adSpend).sort((a,b)=>b.adSpend-a.adSpend).map(r=>tr([product({...items[r.id],...r}),fmt(r.adSpend),'<button class="link" data-profitselect="'+r.id+'">'+fmt(r.profit)+'</button>'])))+'<p>По статистике кампаний · '+fmt(t.adSpend)+' · Списано WB · '+fmt(t.adBill)+' · Разница · '+fmt(Math.round((t.adBill-t.adSpend)*100)/100)+'</p><small>В прибыли учтены расходы по артикулам в дни показов. Списание с баланса учитывается только при сверке выплаты. Данные на '+date(d.adTime,true)+' МСК.</small>')+'</div>':notice('Расходы по артикулам ещё не получены или не загружены все даты периода. Прибыль скрыта до получения данных.'+(d.adError?' '+e(d.adError):''));
 return (page==='finance'?financeSummary(d,fmt)+promo:'')+(selected?profitPanel(selected,d,fmt):'')+(page==='profit'?promo:'')+hero+metrics+warnings+'<details class="gap unitNotes"><summary>Как считается прибыль</summary><p>К перечислению за товар уже учитывает комиссию и эквайринг. Из выплаты вычитаются логистика, хранение, прочие удержания WB, закупка и фулфилмент 80 ₽ за каждую продажу.</p><p>Закупка рассчитывается по введённой стоимости и количеству продаж за вычетом возвратов. Предполагается, что возврат можно продать снова. Реклама списывается по статистике каждого артикула. Остальные расходы без артикула распределяются пропорционально положительной выручке.</p><p>Расчёт не включает налоги и внешнюю рекламу. Сверка с фактическим банковским выводом требует учёта всех корректировок WB.</p></details><div class="gap">'+tableView+'</div>';
}
function profitPanel(r,d,fmt){
 const per=v=>r.net>0&&v!=null?v/r.net:null;
 const entries=[['Выручка',r.revenue],['Комиссия WB',r.commission],['Эквайринг',r.acquiring],['Выплата за товар',r.pay],['Логистика и перевозка',r.logistics],['Хранение',r.storage],['Фулфилмент',r.fulfillment],['Закупка',r.purchase],['Другие удержания WB',r.other],['Реклама WB',r.adSpend],['После рекламы WB',r.adSpend==null?null:r.pay-r.logistics-r.storage-r.other-r.adSpend],['Прибыль',r.profit]];
 return '<section class="profitPanel" id="profitPanel"><div class="row"><h2>Карточка прибыли товара</h2><button class="link" data-profitcost="'+r.id+'">Изменить закупку</button></div>'+
  '<div class="profitPanelHead">'+product({...items[r.id],...r})+'<div class="profitHighlight"><small>Прибыль на единицу</small><strong>'+fmt(r.perUnit)+'</strong><small>За период · '+fmt(r.profit)+'</small></div></div>'+
  table(['Статья','За период','На единицу'],entries.map(([k,v])=>tr([k==='Прибыль'?'<b>Прибыль</b>':k,fmt(v),fmt(per(v))])))+
  '<small>Продано '+num(r.sales)+' шт. · Возвраты '+num(r.returns)+' шт. Комиссия и эквайринг уже учтены в выплате. Фулфилмент 80 ₽ за продажу.</small>'+
  (r.allocated?notice('Часть расходов, кроме рекламы, распределена по выручке.'): '')+
  (d.adReady&&r.profit==null?notice('Для расчёта прибыли укажите закупку и, при необходимости, курс валют.'): '')+'</section>';
}
function profitRate(){
 dialog('Курс рубля к сому','<form id="rateForm"><p>Сколько рублей стоит 1 сом? Курс нужен для перевода фулфилмента 80 ₽ и рублёвой закупки в валюту отчёта.</p>'+field('rate','₽ за 1 сом',profitData?.config?.rubPerKgs)+'<button class="primary gap">Сохранить курс</button><p id="rateError"></p></form>');
 $('rateForm').onsubmit=async ev=>{ev.preventDefault();const rate=+$('rateForm').rate.value;if(!(rate>0&&rate<=1000)){$('rateError').textContent='Введите положительный курс.';return}
 try{await api('profit-config',{rubPerKgs:rate});$('modal').close();profitKey='';await readProfit();toast('Курс сохранён')}catch{$('rateError').textContent='Не удалось сохранить курс.'}};
}
function profitDetail(id){
 const r=profitData?.rows.find(x=>x.id===id);if(!r)return;
 const currency=profitData.currency,fmt=n=>n==null?'—':num(n,2)+' '+(currency==='KGS'?'сом':currency==='RUB'?'₽':e(currency));
 const per=n=>r.net>0&&n!=null?n/r.net:null;
 const entries=[['Выручка',r.revenue],['Комиссия WB',r.commission],['Эквайринг',r.acquiring],['Выплата за товар',r.pay],['Логистика',r.logistics],['Хранение',r.storage],['Фулфилмент',r.fulfillment],['Закупка',r.purchase],['Другие удержания WB',r.other],['Реклама WB',r.adSpend],['После рекламы WB',r.adSpend==null?null:r.pay-r.logistics-r.storage-r.other-r.adSpend],['Прибыль',r.profit]];
 dialog('На единицу · WB '+id,'<p>'+e(r.title||items[id]?.title||'')+'</p><small>Среднее за период по '+num(r.net)+' шт. после возвратов. Фулфилмент начисляется за каждую продажу.</small>'+
  table(['Статья','За период','На единицу'],entries.map(([k,v])=>tr([k,fmt(v),fmt(per(v))])))+
  (r.allocated?notice('Часть расходов, кроме рекламы, распределена между артикулами по выручке.'): '')+
  '<small>Комиссия и эквайринг уже учтены в выплате за товар. Налоги и внешняя реклама в расчёт не входят.</small>');
}
function profitCost(id){
 const r=profitData?.rows.find(x=>x.id===id),c=data.settings.costs[id]||[];
 dialog('Закупка · WB '+id,'<form id="profitCostForm"><p>'+e(r?.title||items[id]?.title||'')+'</p><div class="forms">'+field('r','Закупка за единицу, ₽',c[0])+field('s','Закупка за единицу, сом',c[1])+'</div><small>Если закупка в одной валюте, второе поле оставьте пустым.</small><button class="primary gap">Сохранить</button><p id="costError"></p></form>');
 $('profitCostForm').onsubmit=async ev=>{ev.preventDefault();const f=ev.target,rv=+f.r.value,sv=+f.s.value,rate=profitData?.config?.rubPerKgs||c[2]||0;
 if(!f.r.value&&!f.s.value||sv&&!rate){$('costError').textContent='Укажите стоимость и курс для суммы в сомах.';return}
 try{data.settings=await api('inputs',{type:'costs',values:{[id]:[rv,sv,rate,c[3]||0]}});$('modal').close();profitKey='';await readProfit();toast('Закупка сохранена')}catch{$('costError').textContent='Не удалось сохранить закупку.'}};
}
let trialData=null,trialLoading=false,trialLoadedAt=0,trialError='',trialMode='sales';
async function readTrial(){
 if(trialLoading)return;
 trialLoading=true;trialError='';
 try{trialData=await api('trial')}
 catch{trialError='Не удалось загрузить пробный отчёт.'}
 finally{trialLoading=false;trialLoadedAt=Date.now();if(page==='trial'&&!$('modal').open)render()}
}
function trialView(){
 if(!trialData)return empty(trialError||'Загружаем пробный отчёт WB…');
 const d=trialData,currency=d.currency,amount=n=>n==null||d.mixedCurrency?'—':num(n,2)+(currency?' '+currency:'');
 const rows=d.rows.filter(r=>r.date>=start&&r.date<=end).map(r=>({...r,title:r.title||items[r.id]?.title||'',article:r.article||items[r.id]?.article||''}));
 const sold=rows.filter(r=>r.sign===1),selected=rows.filter(r=>(trialMode==='all'||r.sign===(trialMode==='returns'?-1:1))&&search(r));
 const average=(a,get)=>{const v=a.map(get).filter(x=>x!=null&&Number.isFinite(x));return v.length?v.reduce((s,x)=>s+x,0)/v.length:null};
 const cost=(r,k)=>r.costs[k]?.value??null;
 const showCost=(r,k)=>{const v=r.costs[k];return v?amount(v.value)+'<small>'+({direct:'По ID заказа',week:'Среднее за неделю',month:'Среднее за месяц',estimated:'Сумма и распределение'}[v.kind]||'Оценка')+'</small>':'—'};
 const grouped=new Map();
 for(const r of sold.filter(search)){const a=grouped.get(r.id)||[];a.push(r);grouped.set(r.id,a)}
 const summary=[...grouped.values()].sort((a,b)=>b.length-a.length);
 const warnings=(!d.financeReady?notice('Детализация WB ещё не загружена. Расходы пока недоступны. Проверьте категорию «Финансы» и повторите обновление.'):'')+
 (!d.salesReady?notice('Обновляем статистику продаж для времени и цены покупателя.'):'')+
 (d.errors.finance||d.errors.sales?notice('Ошибки WB: '+e([d.errors.finance,d.errors.sales].filter(Boolean).join(' · '))):'')+
 (d.mixedCurrency?notice('В отчёте несколько валют. Денежные значения скрыты до разделения валют.'):'')+
 (!currency?notice('Валюта финансового отчёта не определена. Суммы без обозначения валюты.'):'')+
 (d.unallocated?notice('Не удалось распределить строк расходов · '+num(d.unallocated)+'. Они не включены в средние.'):'');
 const tiles=cards(tile('Продажи',num(sold.length),'По выбранным датам','sales',true),tile('Средняя цена покупателя',amount(average(sold,r=>r.buyer)),'Только известные цены','money'),tile('Возвраты',num(rows.length-sold.length),'Отдельные операции','back'),tile('Артикулы',num(grouped.size),'С продажами','goods'));
 const summaryTable=section('Средние по товарам',table(['Товар','Продаж','Цена покупателя','Цена продавца','Логистика','Перевозка и обработка','Хранение','Комиссия WB'],summary.slice(0,100).map(a=>tr([
  product(items[a[0].id]||a[0]),num(a.length),amount(average(a,r=>r.buyer)),amount(average(a,r=>r.seller)),
  ...['logistics','transport','storage','commission'].map(k=>{const n=a.filter(r=>cost(r,k)!=null).length;return amount(average(a,r=>cost(r,k)))+'<small>'+n+' из '+a.length+' операций</small>'})
 ])))+'<small>Среднее арифметическое по известным значениям выбранного периода. Показаны первые 100 артикулов по числу продаж.</small>');
 headers=['Дата и время МСК','Товар','Операция','Цена покупателя','Цена продавца','Логистика','Перевозка и обработка','Хранение','Комиссия WB','Эквайринг','Источник'];
 exportRows=selected.map(r=>[r.stamp,r.id,r.article,r.title,r.sign===1?'Продажа':'Возврат',r.buyer,r.seller,...['logistics','transport','storage','commission','acquiring'].map(k=>cost(r,k)),currency||'']);
 selected.sort((a,b)=>b.stamp.localeCompare(a.stamp));
 const controls=options('trialMode',[['sales','Продажи'],['returns','Возвраты'],['all','Все операции']],trialMode);
 const detailList=list('Операции поштучно',controls,selected,r=>tr([
  '<b>'+e(r.stamp?r.stamp.replace('T',' ').replace(/:..$/,''):'—')+'</b><small>'+e(r.source)+'</small>',
  product(items[r.id]||r),r.sign===1?'Продажа':'Возврат',amount(r.buyer),amount(r.seller),
  ...['logistics','transport','storage','commission','acquiring'].map(k=>showCost(r,k))
 ]));
 return warnings+tiles+notice('По ID заказа — связь по srid и артикулу WB. При отсутствии связи расходы распределяются поровну по продажам артикула за неделю, затем за месяц. Хранение без артикула распределяется по продажам магазина. Логистика включает доставку покупателю. Перевозка и обработка — отдельное возмещение затрат WB. Пробный расчёт не меняет юнит-экономику.')+
 '<div class="gap">'+summaryTable+'</div><div class="gap">'+detailList+'</div>';
}
function render(){
 headers=[];exportRows=[];
 $('heading').textContent=pages[page];document.title=pages[page]+' · Lumo';
 $('nav').innerHTML=Object.entries(pages).map(([k,t],i)=>(i===0?'<label>МАГАЗИН</label>':k==='units'?'<label>ЭКОНОМИКА</label>':'')+'<a href="#'+k+'" class="'+(page===k?'active':'')+'">'+icon(k)+t+'</a>').join('');
 $('eyebrow').textContent=page==='ship'?'С 27 ДЕКАБРЯ 2026 · МСК':page==='funnel'?'ПО ДАТЕ ЗАКАЗА · 30 ДНЕЙ':page==='goods'?'ТЕКУЩИЙ ПРАЙС · ОСТАТКИ WB':page==='settings'?'СИСТЕМА':'ПО ДАТЕ ОПЕРАЦИИ · МСК';
 $('actions').innerHTML=['settings','ship','funnel','goods'].includes(page)?'':'<div class="tabs">'+[7,14,30,90].map(n=>'<button data-period="'+n+'" class="'+(period===n?'selected':'')+'">'+n+' дн.</button>').join('')+'</div><button id="dates">'+date(start)+' — '+date(end)+'</button>';
 const errors=Object.entries(data.errors).filter(([k,v])=>v).map(([k,v])=>({promotion:'Реклама WB',finance:'Финансы',funnel:'Воронка',prices:'Прайс',sales:'Продажи',ship:'Поставки',media:'Фото'}[k]+' · '+v));
 $('warning').textContent=errors.length?errors.join(' / ')+'. Показаны последние доступные данные.':'';
 $('view').innerHTML=(!cache.sales&&['home','sales','cost'].includes(page))?empty('Ожидаем статистику продаж WB'):({home:overview,finance:profitView,profit:profitView,units:unitReport,sales:overview,goods:catalog,cost:catalog,trial:trialView,funnel:catalog,ads,ship:shipments,settings})[page]();
 if(['profit','finance'].includes(page)&&!profitLoading&&(profitKey!==currentProfitKey()||Date.now()-profitAt>120000))readProfit();
 if(page==='trial'&&!trialLoading&&Date.now()-trialLoadedAt>120000)readTrial();
 if($('bankForm'))$('bankForm').onsubmit=ev=>{ev.preventDefault();const v=ev.target.elements.received.value,k=[start,end,profitData.currency].join('/');if(v==='')bankEntries.delete(k);else bankEntries.set(k,+v);render()};
 if($('trialMode'))$('trialMode').onchange=ev=>{trialMode=ev.target.value;pg=0;render()};
 if(page==='units'&&!unitLoading&&!unitError&&Date.now()-unitLoadedAt>60000)readUnits();
 if($('q'))$('q').oninput=ev=>{q=ev.target.value;let pos=ev.target.selectionStart;pg=0;render();$('q').focus({preventScroll:true});$('q').setSelectionRange(pos,pos)};
 if($('adsForm'))$('adsForm').onsubmit=ev=>{ev.preventDefault();let a=[...new FormData(ev.target).values()].map(x=>x===''?null:+x);if(a.every(x=>x===null))return toast('Заполните хотя бы одно поле');save('ads',start+'_'+end,a)};
 if($('csv'))$('csv').onclick=download;
}
function download(){
 let h=['profit','finance'].includes(page)?['Артикул продавца','WB','Название','Продано','Возвраты','Выручка','Комиссия WB','Эквайринг','Логистика','Хранение','Фулфилмент','Закупка','Другие удержания','Реклама WB','После рекламы WB','Прибыль','На единицу','Валюта']:page==='trial'?['Дата МСК','WB','Артикул','Название','Операция','Цена покупателя','Цена продавца','Логистика','Перевозка и обработка','Хранение','Комиссия WB','Эквайринг','Валюта']:page==='ship'?['Товар','WB','Артикул продавца','Шт.','Статус','МСК','Поставка','Задание']:page==='units'?['Артикул продавца','WB',...headers.slice(1)]:page==='sales'?headers:['Товар','WB','Артикул продавца',...headers.slice(1)];
 let csv=[h,...exportRows].map(r=>r.map(x=>'"'+(typeof x==='number'?String(Math.round(x*100)/100).replace('.',','):String(x??'').replace(/^[\s]*[=+@-]/,"'$&")).replaceAll('"','""')+'"').join(';')).join('\r\n');
 let a=document.createElement('a');a.download='Lumo-'+page+'-'+data.today+'.csv';a.href=URL.createObjectURL(new Blob(['\ufeff'+csv],{type:'text/csv;charset=utf-8'}));a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)
}
function lastWeek(){end=shift(data.today,-((new Date(data.today).getUTCDay()+6)%7)-1);start=shift(end,-6)}
function route(){
 let [k,f]=location.hash.slice(1).split('/');page=Object.hasOwn(pages,k)?k:'home';filter=page==='ship'?'active':(['low','leak'].includes(f)?f:'');pg=0;q=sort=supply='';single=false;
 if(page==='finance'){
  const [,week,total,received]=location.hash.slice(1).split('/');
  start=/^\d{4}-\d\d-\d\d$/.test(week)&&Number.isFinite(Date.parse(week))?week:'';
  end=start?shift(start,6):'';period=0;
  if(start&&Number.isFinite(+total)&&Number.isFinite(+received))reportLink={date:start,total:+total,received:+received};
  if(data.today&&!start)lastWeek()
 }
 if(data.today){build();render()}window.scrollTo(0,0)
}
onhashchange=route;
document.addEventListener('change',ev=>{const t=ev.target;if(t.id==='sort')sort=t.value;else if(t.id==='filter')filter=t.value;else if(t.id==='supply')supply=t.value;else if(t.id==='metric')chartKey=t.value;else return;pg=0;render()});
document.addEventListener('click',ev=>{
 if(ev.target.closest('details,dialog,a'))return;
 const el=ev.target.closest('button,[data-id]');if(!el)return;
 const d=el.dataset;
 if('finitems' in d){$('q')?.closest('section')?.scrollIntoView();return}
 if(d.week){const next=shift(start,+d.week);if(next<shift(data.today,-89)||next>data.today)return toast('За пределами доступного периода');start=next;end=shift(start,6)>data.today?data.today:shift(start,6);period=0;pg=0;build();render();return}
 if('profitRate' in d)return profitRate();
 if(d.profitselect){selectedProfitId=+d.profitselect;render();$('profitPanel')?.scrollIntoView({behavior:'smooth',block:'start'});return}
 if(d.profitdetail)return profitDetail(+d.profitdetail);
 if(d.profitcost)return profitCost(+d.profitcost);
 if(d.plan)return planShop(+d.plan);
 if(d.unitshop){unitScope=d.unitshop;pg=0;q=filter=sort='';render();return}
 if(d.id)return detail(d.id);
 if(d.period){period=+d.period;end=data.today;start=shift(end,1-period);build();pg=0}
 else if(d.filter){filter=d.filter;pg=0}
 else if(el.id==='bulk')return bulk();else if(el.id==='dates')return dates();
 else if(el.id==='mode'){single=!single;pg=0}
 else if(el.id==='prev')pg--;else if(el.id==='next')pg++;else return;
 render()
});
document.addEventListener('keydown',ev=>{if(ev.key==='Enter'&&ev.target.matches('tr[data-id]'))detail(ev.target.dataset.id)});
document.addEventListener('pointermove',ev=>{const tip=document.querySelector('.hover');if(!tip)return;let t=ev.target.dataset.tip;tip.hidden=!t;if(t){tip.textContent=t;let b=tip.parentElement.getBoundingClientRect();tip.style.left=Math.max(0,Math.min(b.width-tip.offsetWidth,ev.clientX-b.left))+'px'}});
async function load(force=false){
 if(inflight)return;inflight=true;
 try{
 if(force){await api('sync',{});if(page==='units')await readUnits();if(page==='trial')await readTrial();if(['profit','finance'].includes(page))await readProfit();toast('Запрошено обновление. Отчёты учитывают лимиты WB.')}
 let s=await api('state');
 const key=JSON.stringify([s.today,s.sync,s.times,s.errors,s.pending,s.settings]);
 $('stamp').innerHTML='<span class="dot"></span>WB · '+(s.busy?'синхронизация':date(s.sync,true))+'<small>Отправления · МСК</small>';
 if(page==='units'&&!unitLoading&&!$('modal').open&&!document.activeElement?.matches('input,select')&&Date.now()-unitLoadedAt>120000)readUnits();
 if(!force&&key===lastRender){warning.textContent=warning.textContent.startsWith('Не удалось обновить')?'':warning.textContent;return}
 if($('modal').open||document.activeElement?.matches('input,select')||($('adsForm')&&page==='ads'&&lastRender))return;
 await Promise.all(Object.keys(s.times).map(async k=>{if(k!=='promotion'&&k!=='finance'&&s.times[k]&&cache[k]?.time!==s.times[k])cache[k]=await api(k)}));
 data=s;if(page==="finance"&&!end)lastWeek();if(!end||period){end=s.today;start=shift(end,1-period)}
 lastRender=key;build();render()
 }catch(err){console.error(err);$('warning').textContent='Не удалось обновить кабинет. Проверьте локальный сервер.'}finally{inflight=false}
}
$('refresh').innerHTML=icon('refresh')+'Обновить';$('refresh').onclick=()=>load(true);
route();load();setInterval(()=>load(),15000);




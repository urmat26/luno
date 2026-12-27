'use strict';
(()=>{
const el=id=>document.getElementById(id),gate=el('gate');
const escape=x=>String(x).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const mark='<div class="brand"><img src="/logo.svg" alt="">lumo</div>';
let me,channel=new BroadcastChannel('lumo-account'),mode='login';
function conceal(){
 document.body.className='locked';
 el('modal').close();el('view').replaceChildren();gate.replaceChildren()
}
function reset(){conceal();history.replaceState(null,'','/');location.reload()}
channel.onmessage=reset;
function reload(){channel.postMessage('changed');reset()}
window.addEventListener('pageshow',ev=>{if(ev.persisted)reset()});
async function call(k,input){
 const headers={'X-Requested-With':'lumo','Content-Type':'application/json','X-Lumo-Tab':me?.nonce||''};
 const r=await fetch('/api/'+k,{headers,method:input?'POST':'GET',body:input?JSON.stringify(input):undefined});
 const x=await r.json();
 if(x.reload||(r.status===401&&me)){reset();throw Error('Сеанс завершён.')}
 if(!r.ok)throw Error(x.error||'Запрос не выполнен. Повторите попытку.');
 return x
}
window.lumoApi=call;
const signOut=async()=>{try{await call('logout',{});reload()}catch{alert('Сервер недоступен. Повторите выход после подключения.')}};
function bind(form,k,extra={}){
 form.onsubmit=async ev=>{
 ev.preventDefault();const b=form.querySelector('button[type=submit]'),err=el('authError'),input=Object.fromEntries(new FormData(form));
 err.textContent='';
 if(k==='register'&&input.password!==input.repeat){err.textContent='Пароли не совпадают.';return}
 delete input.repeat;b.disabled=true;let old=b.textContent;b.textContent=k==='connect'?'Проверяем токен в WB…':'Подождите…';
 try{await call(k,{...input,...extra});form.reset();reload()}
 catch(ex){err.textContent=ex instanceof TypeError?'Сервер недоступен. Попробуйте ещё раз.':ex.message;b.disabled=false;b.textContent=old}
 }
}
function login(register=false){
 mode=register?'register':'login';
 document.title=(register?'Регистрация':'Вход')+' · Lumo';
 gate.innerHTML='<div class="welcome"><div class="pitch">'+mark+'<div class="pitch-copy"><span>АНАЛИТИКА WILDBERRIES</span><h1>Пять магазинов.<br>Один кабинет.</h1><p>Следите за продажами, остатками и прибылью каждого магазина в одном месте.</p></div><div class="sun" aria-hidden="true">'+Array.from({length:16},(_,i)=>'<i style="transform:rotate('+22.5*i+'deg)"></i>').join('')+'</div><div class="local">Lumo &nbsp; · &nbsp; Личная версия для Windows</div></div><div class="signin"><div class="tabs"><button id="login" class="'+(!register?'selected':'')+'">Вход</button><button id="register" class="'+(register?'selected':'')+'">Регистрация</button></div><h1>'+(register?'Создайте кабинет':'Вход в Lumo')+'</h1><p>'+(register?'Придумайте логин и пароль. Токен WB понадобится на следующем шаге.':'Введите логин и пароль от кабинета Lumo.')+'</p><form method="post" id="credentials"><label>Логин<input required name="login" autocomplete="username" minlength="3" maxlength="60" placeholder="Ваш логин"></label><label>Пароль<input required type="password" name="password" autocomplete="'+(register?'new-password':'current-password')+'" minlength="8" maxlength="256" placeholder="Минимум 8 символов"></label>'+(register?'<label>Повторите пароль<input required type="password" name="repeat" autocomplete="new-password" placeholder="Пароль ещё раз"></label>':'')+'<div id="authError" role="alert"></div><button type="submit" class="primary">'+(register?'Создать кабинет':'Войти')+'</button></form><small>'+(register?'Сохраните пароль в надёжном месте. Восстановления по почте пока нет.':'Впервые здесь? <button class="link" id="first">Зарегистрироваться</button>')+'</small></div></div>';
 el('login').onclick=()=>login();el('register').onclick=()=>login(true);if(el('first'))el('first').onclick=()=>login(true);bind(el('credentials'),mode)
}
function shops(edit,adding=false){
 document.body.className='locked';document.title='Магазины · Lumo';
 const count=me.shops.length;
 gate.innerHTML='<section class="manage"><div class="row">'+mark+'<div class="flex"><b>'+escape(me.login)+'</b><button id="leave">Выйти</button></div></div><div class="row gap"><h1>Магазины WB</h1><span class="pill">'+count+' из 5</span></div><div id="myshops"></div><div id="connect"></div><div id="authError" role="alert"></div></section>';
 el('leave').onclick=signOut;
 const box=el('myshops');
 for(const shop of me.shops){
 const row=document.createElement('div');row.className='storeline';
 row.innerHTML='<button class="storeTitle"><span>WB</span><div>'+escape(shop.label)+'<small>'+(me.shop===shop.id?'Текущий магазин':'Открыть кабинет')+'</small></div></button><div class="flex"><button class="link">Обновить токен</button><button class="link danger">Отключить</button></div>';
 let [pick,change,disconnect]=row.querySelectorAll('button');
 pick.onclick=async()=>{try{if(me.shop!==shop.id){await call('select',{id:shop.id});reload()}else reset()}catch(ex){el('authError').textContent=ex.message}};
 change.onclick=()=>shops(shop);
 disconnect.onclick=async()=>{if(!confirm('Отключить «'+shop.label+'»? Токен будет удалён. Ваши данные сохранятся до повторного подключения этого магазина.'))return;
 try{await call('disconnect',{id:shop.id});reload()}catch(ex){el('authError').textContent=ex.message}};
 box.append(row)
 }
 if(!count||edit||adding){
 el('connect').innerHTML='<form id="newShop" method="post" autocomplete="off"><h2>'+(edit?'Замена токена':count?'Новый магазин':'Подключите первый магазин')+'</h2><p>Вставьте токен из настроек WB Partners. Для отчётов нужны права чтения разделов «Маркетплейс», «Статистика», «Аналитика», «Цены и скидки».</p><label>Название магазина<input name="label" maxlength="70" value="'+escape(edit?.label||'')+'" placeholder="Можно оставить название из WB"></label><label>Токен WB API<input required name="token" type="password" autocomplete="off" maxlength="8192" spellcheck="false" placeholder="Вставьте токен"></label><small>Проверим магазин через WB и сохраним токен в зашифрованном виде на этом компьютере.</small><div class="flex gap"><button class="primary" type="submit">'+(edit?'Сохранить токен':'Подключить магазин')+'</button>'+(count?'<button type="button" id="cancel">Отмена</button>':'')+'</div></form>';
 if(count)el('cancel').onclick=()=>shops();bind(el('newShop'),'connect',edit?{id:edit.id}:{})
 }else if(count<5){el('connect').innerHTML='<button class="primary gap" id="add">+ Добавить магазин</button>';el('add').onclick=()=>shops(null,true)}
 else el('connect').innerHTML='<p>Подключено пять магазинов. Чтобы добавить новый, отключите один из них.</p>'
}
async function start(){
 let r=await fetch('/api/me');if(r.status===401)return login();if(!r.ok)throw Error();
 me=await r.json();
 const active=me.shops.find(x=>x.id===me.shop);
 if(!active||location.hash==='#shops'){setInterval(async()=>{try{const r=await fetch('/api/me');if(r.status===401||(r.ok&&(await r.json()).nonce!==me.nonce))reset()}catch{}},30000);return shops()}
 el('storeName').textContent=active.label;el('shopCount').textContent=me.shops.length+'/5';
 el('switcher').title=active.label+' · '+me.login+' · Мои магазины';
 el('switcher').onclick=()=>location.assign('/?account=1#shops');
 el('leaveApp').onclick=signOut;
 const script=document.createElement('script');script.src='/app.js';script.onload=()=>{document.body.className='';gate.replaceChildren()};document.head.appendChild(script)
}
start().catch(()=>{gate.textContent='Не удалось подключиться к Lumo. Обновите страницу.'});
})();


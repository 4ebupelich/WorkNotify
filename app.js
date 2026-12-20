const $=q=>document.querySelector(q), screenBox=$('section'),out=$('#exit'),msg=$('#status')
let token='',version=0
function show(html){
 version++
 screenBox.innerHTML=html
 msg.textContent=''
 out.hidden=!token
 window.scrollTo(0,0)
}
function notify(text,ok=false){msg.className=ok?'ok':'';msg.textContent=text}
async function api(url,data={}){
 const r=await fetch('/'+url,{method:'POST',headers:{'Content-Type':'application/json',Authorization:token},body:JSON.stringify(data)})
 const res=await r.json()
 if(r.status===401&&token)login()
 if(!r.ok)throw Error(res.error)
 return res
}
function action(el,fn,event='onclick'){
 el[event]=async e=>{
  e.preventDefault()
  const b=el.querySelector('button')||el
  if(b.disabled)return
  b.disabled=true
  try{await fn()}catch(err){notify(err instanceof TypeError?'Проверьте соединение с сервером':err.message)}
  finally{b.disabled=false}
 }
}
function login(){
 token=''
 show(`<div class="hero"><small>РАБОЧАЯ ПОЧТА</small><h1>Вход в команду</h1><p>Все объявления и личные сообщения в одном месте.</p></div>
 <form><label>Электронная почта<input type="email" name="email" placeholder="name@work.test" required autocomplete="username"></label>
 <label>Пароль<input type="password" name="password" required autocomplete="current-password"></label><button>Войти</button></form>
 <div class="note"><b>Учебный стенд</b><br>Сотрудник &nbsp; anna@work.test · Anna2026!<br>Администратор &nbsp; admin@work.test · Admin2026!</div>`)
 action($('form'),async()=>{
  token=(await api('login',Object.fromEntries(new FormData($('form'))))).token
  await home()
 },'onsubmit')
}
action(out,async()=>{await api('logout');login()})
function date(ms){return new Date(ms).toLocaleString('ru-RU',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'})}
async function home(){
 const v=version
 const {u,items,count,staff}=await api('list')
 if(v!==version)return
 if(staff)return compose(staff)
 show(`<div class="hero row" style="margin:5px 0 20px"><div><small>СОТРУДНИК · ${u.name}</small><h1>Уведомления</h1><p>Непрочитанные</p></div><b class="num">${count}</b></div>
 <div class="row"><b>Входящие</b><button class="link">Обновить</button></div><div id="items"></div>`)
 action($('section button'),home)
 if(!items.length)$('#items').textContent='Сообщений пока нет'
 for(const m of items){
  const b=document.createElement('button')
  b.className=m.seen?'item':'item new'
  b.innerHTML=`<div class="row"><small>${m.scope}</small><small>${date(m.sent)}</small></div><strong></strong><span></span>`
  b.querySelector('strong').textContent=m.title
  b.querySelector('span').textContent=m.body
  action(b,async()=>{
   const v=version
   await api('read',{id:m.id})
   if(v!==version)return
   show(`<button class="link">← Входящие</button><article><div class="hero"><small>${m.scope} · ${date(m.sent)}</small><h1></h1></div><p></p><div class="note">✓ Прочитано</div></article>`)
   $('h1').textContent=m.title
   $('article p').textContent=m.body
   action($('section button'),home)
  })
  $('#items').append(b)
 }
}
function compose(staff){
 show(`<small>АДМИНИСТРАТОР</small><h1>Новое сообщение</h1><p>Выберите, кто получит уведомление.</p>
 <form><label>Получатель<select name="to"><option value="0">Все сотрудники</option></select></label>
 <label>Тема<input name="title" maxlength="80" placeholder="О чём сообщение?" required></label>
 <label>Текст<textarea name="body" maxlength="500" required placeholder="До 500 символов"></textarea></label>
 <button>Отправить</button></form>`)
 for(const u of staff)$('select').add(new Option(u.name,u.id))
 action($('form'),async()=>{
  const f=$('form'),d=Object.fromEntries(new FormData(f))
  const v=version
  await api('send',{...d,to:Number(d.to)})
  if(v!==version)return
  notify('Отправлено · '+$('select').selectedOptions[0].textContent,true)
  f.reset()
 },'onsubmit')
}
login()

'use strict'
const {DatabaseSync}=require('node:sqlite')
const {randomBytes,scryptSync,timingSafeEqual,createHash}=require('node:crypto')
const {readFileSync}=require('node:fs')
const path=require('node:path')
const random=()=>randomBytes(32).toString('hex')
const digest=t=>createHash('sha256').update(t).digest('hex')
function app(file=path.join(__dirname,'work.sqlite')){
 const db=new DatabaseSync(file)
 const sql=q=>db.prepare(q)
 db.exec(`PRAGMA foreign_keys=ON;
 CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY,name TEXT,email TEXT UNIQUE,role TEXT,salt TEXT,secret TEXT);
 CREATE TABLE IF NOT EXISTS sessions(hash TEXT PRIMARY KEY,uid INTEGER REFERENCES users,created INTEGER,expires INTEGER);
 CREATE TABLE IF NOT EXISTS messages(id INTEGER PRIMARY KEY,title TEXT,body TEXT,sent INTEGER,scope TEXT);
 CREATE TABLE IF NOT EXISTS deliveries(mid INTEGER REFERENCES messages,uid INTEGER REFERENCES users,seen INTEGER DEFAULT 0,opened INTEGER,PRIMARY KEY(mid,uid));`)
 function transaction(fn){
  db.exec('BEGIN')
  try{fn();db.exec('COMMIT')}catch(e){db.exec('ROLLBACK');throw e}
 }
 function send(title,body,to,sent=Date.now(),seen=0){
  const mid=sql('INSERT INTO messages VALUES(NULL,?,?,?,?)').run(title,body,sent,to?'Личное':'Для всех').lastInsertRowid
  for(const u of sql("SELECT id FROM users WHERE role='staff' AND (?=0 OR id=?)").all(to,to))
   sql('INSERT INTO deliveries VALUES(?,?,?,?)').run(mid,u.id,seen,seen?sent+5000:null)
 }
 if(!sql('SELECT id FROM users').get())transaction(()=>{
  for(const [name,login,pass] of [['Администратор','admin','Admin2026!'],['Анна','anna','Anna2026!'],['Марк','mark','Mark2026!']]){
   const salt=random()
   sql('INSERT INTO users VALUES(NULL,?,?,?,?,?)').run(name,login+'@work.test',login==='admin'?'admin':'staff',salt,scryptSync(pass,salt,64).toString('hex'))
  }
  const seed=[
   ['Встреча команды','Собираемся в понедельник в 10:00 в переговорной на втором этаже. Подготовьте по одному вопросу для обсуждения.',0],
   ['График дежурств','Ваша следующая смена начнётся во вторник в 09:00. Подтвердите время у руководителя смены.',2],
   ['Обновление портала','Сегодня с 20:00 до 20:30 портал будет недоступен. Сохраните изменения до начала работ.',0],
   ['Материалы семинара','Презентация и примеры доступны в общей папке отдела.',0],
   ['Проверка оборудования','Перед началом смены проверьте заряд рабочих планшетов.',3],
   ['Новый порядок заявок','В заявках в службу поддержки указывайте номер рабочего места.',0],
   ['Открыта запись на обучение','Записаться на вводный курс можно у координатора отдела.',0]]
  seed.forEach(([a,b,c],i)=>send(a,b,c,Date.now()-60000*[7,42,110,310,620,1480,2930][i],+(i>2)))
 })
 const server=require('node:http').createServer(async(req,res)=>{
  res.setHeader('Cache-Control','no-store')
  res.setHeader('Content-Security-Policy',"default-src 'self'; style-src 'unsafe-inline'; script-src 'self'; frame-ancestors 'none'")
  function reply(status,obj){res.writeHead(status,{'Content-Type':'application/json; charset=utf-8'});res.end(JSON.stringify(obj))}
  try{
   if(req.method==='GET' && ['/','/app.js'].includes(req.url)){
    res.setHeader('Content-Type',req.url==='/'?'text/html; charset=utf-8':'text/javascript; charset=utf-8')
    return res.end(readFileSync(path.join(__dirname,req.url==='/'?'index.html':'app.js')))
   }
   if(req.method!=='POST'||req.headers['content-type']!=='application/json')return reply(404,{error:'Нет маршрута'})
   let raw='';req.setEncoding('utf8')
   for await(const part of req){raw+=part;if(raw.length>8192)return reply(413,{error:'Слишком большой запрос'})}
   const data=JSON.parse(raw), now=Date.now()
   const field=k=>typeof data?.[k]==='string'?data[k].trim():''
   if(req.url==='/login'){
    const u=sql('SELECT * FROM users WHERE email=?').get(field('email').toLowerCase())
    const key=scryptSync(typeof data?.password==='string'?data.password:'',u?.salt||random(),64)
    if(!u||!timingSafeEqual(key,Buffer.from(u.secret,'hex')))return reply(401,{error:'Проверьте почту и пароль'})
    const token=random()
    sql('DELETE FROM sessions WHERE expires<=?').run(now)
    sql('INSERT INTO sessions VALUES(?,?,?,?)').run(digest(token),u.id,now,now+3600000)
    return reply(200,{token})
   }
   const hash=digest(req.headers.authorization||'')
   const u=sql('SELECT id,name,role FROM users JOIN sessions ON uid=id WHERE hash=? AND expires>?').get(hash,now)
   if(!u)return reply(401,{error:'Войдите в систему'})
   if(req.url==='/logout'){sql('DELETE FROM sessions WHERE hash=?').run(hash);return reply(200,{ok:true})}
   if(req.url==='/list'){
    if(u.role==='admin')return reply(200,{u,staff:sql("SELECT id,name FROM users WHERE role='staff'").all()})
    const items=sql('SELECT id,title,body,sent,scope,seen FROM messages JOIN deliveries ON mid=id WHERE uid=? ORDER BY sent DESC,id DESC').all(u.id)
    return reply(200,{u,items,count:items.filter(i=>!i.seen).length})
   }
   if(req.url==='/read'){
    if(!Number.isSafeInteger(data.id)||data.id<1)return reply(400,{error:'Неверный номер'})
    const result=sql('UPDATE deliveries SET seen=1,opened=COALESCE(opened,?) WHERE mid=? AND uid=?').run(now,data.id,u.id)
    return result.changes?reply(200,{ok:true}):reply(404,{error:'Нет сообщения'})
   }
   if(req.url==='/send'){
    if(u.role!=='admin')return reply(403,{error:'Только для администратора'})
    const title=field('title'),body=field('body'),to=data.to
    if(!title||!body||title.length>80||body.length>500)return reply(400,{error:'Проверьте тему и текст'})
    if(!Number.isSafeInteger(to)||(to!==0&&!sql("SELECT id FROM users WHERE id=? AND role='staff'").get(to)))return reply(400,{error:'Выберите получателя'})
    transaction(()=>send(title,body,to))
    return reply(200,{ok:true})
   }
   reply(404,{error:'Нет маршрута'})
  }catch(e){reply(e instanceof SyntaxError?400:500,{error:'Ошибка запроса'})}
 })
 server.on('close',()=>db.close())
 return server
}
module.exports=app
if(require.main===module)app().listen(4255,'127.0.0.1',()=>console.log('WorkNotify   http://127.0.0.1:4255   Ctrl+C to stop'))


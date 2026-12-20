const assert=require('node:assert/strict')
const app=require('./server')
const fs=require('node:fs'),path=require('node:path')
const dir=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'wn-'))
const file=path.join(dir,'test.sqlite')
let server,url
async function start(){
 server=app(file)
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
 url='http://127.0.0.1:'+server.address().port
}
async function request(action,token='',data={},expected=200){
 const r=process.argv.includes('--http')?await fetch(url+'/'+action,{method:'POST',headers:{Authorization:token,'Content-Type':'application/json'},body:JSON.stringify(data)}):await require('./local')(server,'/'+action,'POST',{authorization:token,'content-type':'application/json'},JSON.stringify(data))
 assert.equal(r.status,expected,action+' '+r.status+' expected '+expected)
 return r.json()
}
const auth=async(login,password,code)=>(await request('login','',{email:login+'@work.test',password},code)).token
async function run(){
 await start()
 await auth('anna','wrong',401)
 const admin=await auth('admin','Admin2026!'),mark=await auth('mark','Mark2026!')
 const times=[],rates=[]
 for(let i=0;i<3;i++){
  const t=performance.now()
  const anna=await auth('anna','Anna2026!')
  times.push(+(performance.now()-t).toFixed(2))
  const title='Объявление '+i
  await request('send',admin,{to:0,title,body:'Общий сбор'})
  let received=0
  for(const user of [anna,mark])if((await request('list',user)).items.some(m=>m.title===title))received++
  rates.push(100*received/2)
  assert.equal(received,2)
  await request('logout',anna)
  await request('list',anna,{},401)
 }
 const anna=await auth('anna','Anna2026!')
 const personal={title:'Смена',body:'Начало в 10',to:2}
 await request('send',anna,personal,403)
 await request('send',admin,personal)
 const before=await request('list',anna)
 const m=before.items.find(m=>m.title===personal.title)
 assert.ok(m)
 assert.ok(!(await request('list',mark)).items.some(i=>i.id===m.id))
 await request('read',mark,{id:m.id},404)
 await request('read',anna,{id:m.id})
 await request('read',anna,{id:m.id})
 assert.equal((await request('list',anna)).count,before.count-1)
 await request('send',admin,{...personal,title:'   '},400)
 await request('send',admin,{...personal,title:'Я'.repeat(80)})
 await request('send',admin,{...personal,title:'Я'.repeat(81)},400)
 await new Promise(r=>server.close(r))
 await start()
 assert.equal((await request('list',anna)).items.find(i=>i.id===m.id).seen,1)
 console.log('PASS delivery, rights, session, reading, limits, restart')
 console.log({times,rates})
 await request('read',anna,{id:[m.id]},400)
 console.log('PASS invalid ID rejected')
}
run().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>server.close(()=>{fs.unlinkSync(file);fs.rmdirSync(dir)}))


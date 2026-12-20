// In-process adapter for testing the same HTTP handler without a TCP connection.
const {Readable}=require('node:stream')
module.exports=function local(server,url,method,headers,body){
 return new Promise((resolve,reject)=>{
  const req=Object.assign(Readable.from(body?[body]:[]),{url,method,headers})
  const res={status:200,headers:{},setHeader(k,v){this.headers[k]=v},writeHead(s,h){this.status=s;Object.assign(this.headers,h)},end(body){resolve({status:this.status,headers:this.headers,body,json:()=>JSON.parse(body)})}}
  server.listeners('request')[0](req,res).catch(reject)
 })
}

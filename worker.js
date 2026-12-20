import { DurableObject } from 'cloudflare:workers'
const reply=(obj,status=200)=>Response.json(obj,{status,headers:{'Cache-Control':'no-store'}})
const phases=['waiting','question','suspense','answer']
const number=n=>Number.isInteger(n)&&n>0&&n<=99999
const actions=['stage','open','back','answer','volume','relayPass','relayFail','relayToggle']
function cleanState(s){
 if(!s||!number(s.n)||!phases.includes(s.phase)||!Array.isArray(s.used)||s.used.length>2000||!s.used.every(number))throw new TypeError()
 return {n:s.n,phase:s.phase,used:s.used,volume:String(Math.min(100,Math.max(0,+s.volume||0))),locked:!!s.locked,blocked:!!s.blocked,
 clock:/^(\d{1,3}초|시간 종료|실패)$/.test(s.clock)?s.clock:undefined,
 toggle:['타이머 시작','타이머 계속','타이머 다시 시작','일시정지'].includes(s.toggle)?s.toggle:undefined}
}

export default {
 async fetch(req, env, ctx) {
  if(new URL(req.url).pathname!=='/control')return reply({},404)
  if(req.method!=='POST'||req.headers.get('x-pair')!=='1'||req.headers.get('origin')!==new URL(req.url).origin)return reply({},403)
  if(!req.body||Number(req.headers.get('content-length'))>24000)return reply({},413)
  const reader=req.body.getReader(), buf=new Uint8Array(24000)
  let count=0,data
  while(true){
   const {done,value}=await reader.read()
   if(done)break
   if(count+value.length>buf.length){reader.cancel();return reply({},413)}
   buf.set(value,count);count+=value.length
  }
  try{data=JSON.parse(new TextDecoder().decode(buf.subarray(0,count)))}catch{return reply({},400)}
  if(!data||typeof data.act!=='string')return reply({},400)
  for(let attempt=0;attempt<4;attempt++){
   if(data.act==='create')data.code=String(100000+crypto.getRandomValues(new Uint32Array(1))[0]%900000)
   if(typeof data.code!=='string'||!/^\d{6}$/.test(data.code))return reply({},400)
   const room=ctx.exports.Room.getByName(data.code)
   const response=await room.fetch('https://room/control',{method:'POST',body:JSON.stringify(data)})
   if(data.act!=='create'||response.status!==409)return response
  }
  return reply({},503)
 }
}
export class Room extends DurableObject {
 async alarm(){
  const room=await this.ctx.storage.get('room')
  if(room&&room.until<=Date.now())await this.ctx.storage.deleteAll()
  else if(room)await this.ctx.storage.setAlarm(room.until)
 }
 async fetch(req){
  const data=await req.json()
  return this.ctx.blockConcurrencyWhile(async()=>{
   try{return await this.control(data)}catch(e){if(e instanceof TypeError)return reply({},400);throw e}
  })
 }
 async control({act,code,key,digest,cmd,state,ack}){
 const now=Date.now(),rand=()=>crypto.getRandomValues(new Uint32Array(1))[0]
 const db=this.ctx.storage, r=await db.get('room')
 if(act==='create'){
  if(typeof digest!=='string'||!/^[0-9a-f]{64}$/.test(digest))return reply({},400)
  if(r&&r.until>now)return reply({},409)
  const data={code,host:crypto.randomUUID(),digest,until:now+180000,seq:0}
  await db.setAlarm(data.until)
  await db.put('room',data)
  return reply({code,key:data.host})
 }
 if(!r||r.until<=now||r.code!==code)return reply({},404)
 const save=async output=>{
  if(act==='approve')await db.setAlarm(r.until)
  await db.put('room',r)
  return reply(output)
 }
 if(act==='join'&&!r.phone){
  r.phone=crypto.randomUUID();r.pin=String(1000+rand()%9000)
  return save({key:r.phone,pin:r.pin})
 }
 const host=key===r.host
 if(!key||(!host&&key!==r.phone))return reply({},403)
 if(act==='end'){
  await db.deleteAll();await db.deleteAlarm();return reply({})
 }
 if(host){
  if(act==='approve'&&r.phone&&!r.state){
   r.until=now+14400000;r.state=cleanState(state)
   return save({approved:true})
  }
  if(act==='host'){
   if(r.state&&state){
    r.state=cleanState(state)
    if(r.cmd?.seq===ack)delete r.cmd
    return save({cmd:r.cmd,age:r.cmd?now-r.cmd.at:0})
   }
   return reply({pin:r.pin,cmd:r.cmd,age:r.cmd?now-r.cmd.at:0})
  }
 }else{
  if(act==='phone')return reply(r.state?{state:r.state,digest:r.digest,seq:r.seq,busy:!!r.cmd}:{})
  if(act==='send'&&r.state&&actions.includes(cmd?.action)&&number(cmd.n)&&number(cmd.current)&&phases.includes(cmd.phase)){
   if(r.cmd||cmd.seq!==r.seq+1)return reply({busy:true})
   r.cmd={action:cmd.action,n:cmd.n,current:cmd.current,phase:cmd.phase,value:Number(cmd.value)||0,seq:++r.seq,at:now}
   return save({sent:true})
  }
 }
 return reply({},400)
}
}

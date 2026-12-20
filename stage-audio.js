// Start audio on the presenting device while the teacher is touching it.
// Subsequent remote events schedule audio on that already-running context.
window.stageFX=(()=>{
 const Ctx=window.AudioContext||window.webkitAudioContext
 let context,clips=[]
 function unlock(){
  if(!Ctx)return
  try{
   if(!context||context.state==='closed'){
    try{if(navigator.audioSession)navigator.audioSession.type='playback'}catch{}
    context=new Ctx()
   }
   if(context.state!=='running')context.resume().catch(()=>{})
   if(!context.primed){
    const source=context.createBufferSource()
    source.buffer=context.createBuffer(1,1,context.sampleRate)
    source.connect(context.destination);source.start(0);context.primed=true
   }
   for(const clip of clips)clip.load().catch(()=>{})
  }catch{}
 }
 class Clip extends EventTarget {
  constructor(src,vol){super();this.src=src;this.volume=vol;this.version=0;this.position=0;clips.push(this)}
  get volume(){return this.level}
  set volume(v){this.level=v;if(this.node)this.node.gain.value=v}
  get duration(){return this.buffer?.duration||NaN}
  get currentTime(){return this.source?Math.max(0,context.currentTime-this.startTime):this.position}
  set currentTime(t){this.position=Math.max(0,Number(t)||0)}
  load(){
   if(!this.pending)this.pending=fetch(this.src).then(r=>{if(!r.ok)throw Error('audio');return r.arrayBuffer()})
    .then(data=>context.decodeAudioData(data)).then(b=>this.buffer=b)
    .catch(e=>{this.pending=null;throw e})
   return this.pending
  }
  pause(){
   this.version++
   if(this.source){
    this.position=this.currentTime;this.source.onended=null
    try{this.source.stop()}catch{}
    this.source.disconnect();this.node.disconnect();this.source=this.node=null
   }
  }
  async play(){
   const offset=this.position
   this.pause()
   const v=this.version
   if(!context||context.state!=='running')unlock()
   if(!context)throw new DOMException('Audio disabled','NotAllowedError')
   if(context.state!=='running'){
    await Promise.race([context.resume(),new Promise(done=>setTimeout(done,1200))])
   }
   if(context.state!=='running')throw new DOMException('Touch to enable','NotAllowedError')
   const buffer=await this.load()
   if(v!==this.version)throw new DOMException('Cancelled','AbortError')
   const src=this.source=context.createBufferSource(),gain=this.node=context.createGain()
   gain.gain.value=this.level;src.buffer=buffer;src.loop=!!this.loop
   src.connect(gain);gain.connect(context.destination)
   const start=offset>=buffer.duration?0:offset
   this.startTime=context.currentTime-start
   src.onended=()=>{
    if(this.source!==src)return
    src.disconnect();gain.disconnect();this.source=this.node=null;this.position=0
    this.dispatchEvent(new Event('ended'))
   }
   src.start(0,start)
  }
 }
 function init(){
  clips=[]
  if(!Ctx)return
  for(const event of ['pointerup','touchend','keydown','click']){
   document.addEventListener(event,()=>{if(!context||context.state!=='running')unlock()},{capture:true,passive:true})
  }
  document.addEventListener('visibilitychange',()=>{
   if(!document.hidden&&context&&context.state!=='running')context.resume().catch(()=>{})
  })
 }
 return {init,unlock,create:Ctx?(src,v)=>new Clip(src,v):null}
})()

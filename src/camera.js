// S01 · Request hand values first. Ask for direct camera only on explicit
// fallback. A declined request never starts another source.
import {detailSolver} from '../motion/src/motion/expressions.js'
import {Tracker} from '../motion/src/capture/tracker.js'

export function hubOrigin(origin){
  try{
    const u=new URL(origin)
    return (['https://oncea.day','https://dev.oncea.day'].includes(u.origin)||
      ['https:','http:'].includes(u.protocol)&&['localhost','127.0.0.1','[::1]'].includes(u.hostname))?u.origin:undefined
  }catch{return undefined}
}
export class HandSource {
  constructor(engine,lite,report){
    this.engine=engine;this.lite=lite;this.report=report;this.run=0
  }
  async start(origin){
    this.stop()
    if(window===parent)return this.direct()
    if(!origin)return this.report('unavailable')
    this.origin=origin
    const request=this.request=crypto.randomUUID()
    this.report('request')
    this.listener=e=>{
      const m=e.data
      if(e.source!==parent||e.origin!==origin||m?.version!==1||m.rift!=='motion'||m.request!==request)return
      if(m.op==='unavailable')return this.fallback()
      if(m.op!=='connect'||e.ports.length!==1||this.port)return
      clearTimeout(this.timer)
      const port=this.port=e.ports[0]
      port.onmessage=({data:v})=>{
        if(port!==this.port)return
        if(v?.type==='started'&&v.scopes?.includes('hands')){
          this.shared=true;this.report('shared')
        }else if(v?.type==='frame'&&this.shared){
          this.engine.read(v.hands,v.time,performance.now())
          port.postMessage({type:'ack',time:v.time})
        }else if(v?.type==='end'){this.stop();this.report('manual')}
      }
    }
    addEventListener('message',this.listener)
    this.timer=setTimeout(()=>this.fallback(),6500)
    parent.postMessage({rift:'motion',version:1,op:'request',kind:'hands',wants:['hands'],request},origin)
  }
  fallback(){
    this.stop()
    this.report('fallback')
  }
  async direct(){
    this.stop()
    const run=this.run
    this.report('starting')
    try{
      const stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:'user',width:{ideal:this.lite?512:760},frameRate:{ideal:25}},audio:false})
      if(run!==this.run){stream.getTracks().forEach(t=>t.stop());return}
      this.stream=stream
      stream.getVideoTracks()[0].addEventListener('ended',()=>{if(this.run===run){this.stop();this.report('manual')}},{once:true})
      const video=this.video=document.createElement('video')
      video.muted=true;video.playsInline=true;video.srcObject=stream
      const tracker=this.tracker=new Tracker(this.lite,'hands')
      await Promise.all([tracker.ready,video.play()])
      if(this.run!==run)return
      const solve=detailSolver('hands'),start=performance.now()
      this.report('local')
      let prev=-1,due=0
      const interval=1000/(this.lite?15:24)
      const next=async()=>{
        if(run!==this.run)return
        const now=performance.now()
        if(video.readyState>=2&&prev!==video.currentTime&&now>=due){
          due=Math.max(due+interval,now+interval*.82)
          prev=video.currentTime
          const time=(now-start)/1000
          try{
            const data=await tracker.frame(video,time)
            if(run!==this.run)return
            const row=solve.map({...data,aspect:video.videoWidth/video.videoHeight},time)?.row
            if(row)this.engine.read(row.slice(1),time,performance.now(),video.videoWidth/video.videoHeight)
          }catch{if(run===this.run){this.stop();this.report('unavailable')}return}
        }
        this.frame=requestAnimationFrame(next)
      }
      next()
    }catch{
      if(this.run===run){this.stop();this.report('unavailable')}
    }
  }
  stop(){
    this.run++
    clearTimeout(this.timer);cancelAnimationFrame(this.frame)
    if(this.listener)removeEventListener('message',this.listener)
    if(this.port){this.port.postMessage({type:'stop'});this.port.close()}
    else if(this.request)parent.postMessage({rift:'motion',version:1,op:'cancel',request:this.request},this.origin)
    this.tracker?.close();this.stream?.getTracks().forEach(t=>t.stop())
    if(this.video)this.video.srcObject=null
    this.video=this.tracker=this.stream=this.listener=this.port=this.request=null
    this.shared=false
    this.engine.reset()
  }
}

// The wind and impacts are synthesized. Dog cues are small local CC0 clips.
// Nothing here opens an input device.
import {LocationSound} from './foley.js'
import {voiceStudy} from './vocal.js'
import {rng,clamp,mix} from './land.js'
export class Sound {
  constructor(){
    this.muted=false;this.noiseSeed=rng(1979)
  }
  start(){
    if(this.ctx){if(this.ctx.state==='suspended')this.ctx.resume().catch(()=>{});return}
    try{
      const c=this.ctx=new AudioContext()
      this.out=c.createGain();this.out.gain.value=this.muted?0:.72
      this.out.connect(c.destination)
      this.noise=c.createBuffer(1,c.sampleRate*3,c.sampleRate)
      const a=this.noise.getChannelData(0)
      for(let i=0;i<a.length;i++)a[i]=this.noiseSeed()*2-1
      this.place=new LocationSound(c,this.out)
      this.wind=this.air(310,1.1)
      this.rustle=this.air(2900,.56)
      this.surf=this.air(234,.74)
      this.foam=this.air(2100,.64)
      this.banks=new Map()
      const load=async(key,file)=>{
        try{
          const response=await fetch(new URL('../audio/'+file+'.mp3',import.meta.url))
          if(response.ok)this.banks.set(key,await c.decodeAudioData(await response.arrayBuffer()))
        }catch{/* A first pull still has the synthesized fallback offline. */}
      }
      for(let i=0;i<3;i++)load('growl'+i,'pull-'+i)
      load('ruff0','ruff')
    }catch{this.ctx=null}
  }
  mute(on){
    this.muted=on
    if(this.ctx)this.out.gain.setTargetAtTime(on?0:.72,this.ctx.currentTime,.028)
  }
  duck(active){
    if(this.ctx&&!this.muted)this.out.gain.setTargetAtTime(active?.29:.72,this.ctx.currentTime,.08)
  }
  stop(){this.ctx?.suspend().catch(()=>{})}
  air(hz,q){
    const c=this.ctx,s=c.createBufferSource(),f=c.createBiquadFilter(),v=c.createGain()
    s.loop=true;s.buffer=this.noise;f.type='bandpass';f.frequency.value=hz;f.Q.value=q;v.gain.value=0
    s.connect(f).connect(v).connect(this.out);s.start(0,this.noiseSeed()*2)
    return v.gain
  }
  puff(hz,loud,duration,delay=0,q=1.3,pan=0){
    if(!this.ctx||this.muted)return
    const c=this.ctx,t=c.currentTime+delay
    const s=c.createBufferSource(),v=c.createGain(),f=c.createBiquadFilter(),p=c.createStereoPanner()
    s.buffer=this.noise;s.loop=true;f.type='bandpass';f.frequency.value=hz;f.Q.value=q;p.pan.value=clamp(pan,-1,1)
    v.gain.setValueAtTime(0,t);v.gain.linearRampToValueAtTime(loud,t+duration*.12)
    v.gain.exponentialRampToValueAtTime(.0001,t+duration)
    s.connect(f).connect(v).connect(p).connect(this.out);s.start(t,this.noiseSeed()*2);s.stop(t+duration+.04)
  }
  vocal(kind,volume,variant=0,pitch=1){
    const ctx=this.ctx
    if(!ctx||this.muted)return
    const key=kind+variant
    if(!this.banks.has(key)){
      const samples=voiceStudy(24000,kind,variant)
      const buffer=ctx.createBuffer(1,samples.length,24000)
      buffer.copyToChannel(samples,0)
      this.banks.set(key,buffer)
    }
    const source=ctx.createBufferSource(),gain=ctx.createGain()
    source.buffer=this.banks.get(key)
    source.playbackRate.value=pitch
    gain.gain.value=volume
    source.connect(gain).connect(this.out);source.start()
    return {source,gain:gain.gain,end:ctx.currentTime+source.buffer.duration/pitch}
  }
  launch(){
    this.puff(1190,.063,.79)
    this.puff(435,.108,.43)
  }
  boom(side,soft){
    // Distant, small thump followed by a scatter of crackle.
    const level=soft?.17:1
    if(!this.muted)this.place?.play('echo',.183*level,.76+.33*this.noiseSeed(),side*.6)
    this.puff(97,.86*level,1.23,0,1.68,side*.6)
    this.puff(171,.39*level,.81,.028,1.16,side*.6)
    this.puff(322,.114*level,1.21,.24,.83,side*.22)
    if(!soft)for(let i=0;i<6;i++)this.puff(1520+this.noiseSeed()*1650,.052,.062,this.noiseSeed()*.68+.16,1.69,side)
  }
  bark({volume=.38,pitch=1}={}){this.vocal('ruff',volume,0,pitch)}
  tug(hold,strength){
    const ctx=this.ctx
    if(!ctx)return
    if(!hold){
      if(this.growl){
        this.growl.gain.setTargetAtTime(0,ctx.currentTime,.036)
        this.growl.source.stop(ctx.currentTime+.13)
        this.growl=null
      }
      return
    }
    if(!this.growl||ctx.currentTime>=this.growl.end+.087){
      this.growlIndex=((this.growlIndex||0)+1)%3
      this.growl=this.vocal('growl',.16,this.growlIndex)
    }
    this.growl?.gain.setTargetAtTime(.16+.27*strength,ctx.currentTime,.084)
    this.growl?.source.playbackRate.setTargetAtTime(.99+.09*strength,ctx.currentTime,.076)
  }
  tick(dt,g){
    if(!this.ctx||!this.wind||this.ctx.state!=='running')return
    this.place?.tick(g)
    this.tug(g.tug?.active&&g.tug.age>.16&&g.dog.brace?.k>.38,g.dog.brace?.amount||0)
    const t=this.ctx.currentTime
    if(g.beach){
      const u=clamp(g.shore.age*.59)
      const swell=.5+.5*Math.cos(g.tidePhase+.57)
      this.surf.setTargetAtTime(u*(.057+.121*swell),t,.426)
      this.foam.setTargetAtTime(u*(.011+g.wash*.06+.018*swell),t,.23)
    }else if(this.onShore){
      this.surf.setTargetAtTime(0,t,.17)
      this.foam.setTargetAtTime(0,t,.15)
    }
    this.onShore=g.beach
    const air=g.creative?Math.min(1.82,1.9*g.wind.force):1
    this.wind.setTargetAtTime((g.beach?0:air)*(1-(g.silence||0))*(.045+.014*Math.sin(g.time*.72)),t,.24)
    this.rustle.setTargetAtTime(g.beach?0:g.land.tall(...g.pos)*(.008*air+.044*Math.min(1,g.brushSpeed||0)),t,.08)
  }
}

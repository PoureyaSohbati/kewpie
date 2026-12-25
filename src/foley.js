// Location sound stays local and behind the same mute, microphone duck
// and suspension as the synthetic transients. All incoming levels are linear.
import {footIndex} from './footfalls.js'
import {Birdsong} from './birdsong.js'
import {distance,bearing,mix,rng,smooth,clamp} from './land.js'
const loops=['field','breath','sea']
const oneShots=['birds','echo','sweep','crunch-0','crunch-1','crunch-2','turf-0','turf-1','turf-2']
export class LocationSound{
  constructor(ctx,out){
    this.ctx=ctx;this.out=out
    this.buffers=new Map()
    this.layers=new Map()
    this.birds=new Birdsong()
    this.random=rng(997)
    this.lastStep=0;this.lastSweep=-4;this.paw=0;this.walk=0
    this.ready=Promise.all([...loops,...oneShots].map(name=>this.decode(name)))
  }
  async decode(name){
    try{
      const res=await fetch(new URL('../audio/'+name+'.mp3',import.meta.url))
      if(!res.ok)return
      const sound=await this.ctx.decodeAudioData(await res.arrayBuffer())
      this.buffers.set(name,sound)
    }catch{/* Filtered wind and foot impacts still work without this file. */}
  }
  play(id,volume,rate=1,pan=0,loop=false,offset=0,duration){
    const c=this.ctx,buffer=this.buffers.get(id)
    if(!buffer||c.state!=='running')return
    const source=c.createBufferSource(),level=c.createGain(),panner=c.createStereoPanner()
    source.buffer=buffer;source.playbackRate.value=rate;source.loop=loop
    level.gain.value=volume
    panner.pan.value=clamp(pan,-1,1)
    source.connect(level).connect(panner).connect(this.out)
    if(duration==null)source.start()
    else source.start(0,offset,duration)
    return {gain:level.gain,pan:panner.pan,rate:source.playbackRate,source}
  }
  layer(id,volume,rate,pan,tau){
    let a=this.layers.get(id)
    if(!a&&volume>.0003){
      a=this.play(id,0,rate,pan,true)
      if(a)this.layers.set(id,a)
    }
    if(!a)return
    if(volume<.0001&&a.gain.value<.00016){
      a.source.stop()
      this.layers.delete(id)
      return
    }
    const t=this.ctx.currentTime
    a.gain.setTargetAtTime(volume,t,tau)
    a.pan.setTargetAtTime(pan,t,.12);a.rate.setTargetAtTime(rate,t,.28)
  }
  step(snow,beach,side,dog,level){
    const r=this.random()
    const n=dog?++this.paw:++this.walk
    const rate=(dog?1.52:beach?.78:.96)+.18*r
    this.play((snow?'crunch-':'turf-')+n%3,level*(snow?.248:.114)*(.78+.3*r),rate,side)
  }
  tick(g){
    const dog=g.dog,pose=dog.pose,sea=g.beach
    const audible=1-(g.silence||0)
    const t=this.ctx.currentTime
    const dist=distance(g.pos,dog.pos),pan=Math.sin(bearing(g.pos,dog.pos)-g.yaw)
    const presence=dog.visible&&!g.skyOnly?audible*smooth(10,.76,dist)/(1+.119*dist*dist):0
    const pant=smooth(.43,.66,pose.jaw)*(dog.carry||dog.overlay?.id==='bark'?0:1)
    this.layer('breath',.151*presence*pant,.796+.201*dog.pace,pan,.106)
    this.layer('field',sea?0:audible*(.163-.094*g.night),.849+.072*Math.sin(g.time*.21),-.14,.21)
    this.birds?.tick(g,this)
    const tide=sea?clamp(g.shore.age*.56)*(.13+.163*(.5+.5*Math.cos(g.tidePhase+.5))+.053*g.wash):0
    this.layer('sea',tide,.93,-.18*Math.sin(g.yaw),.44)
    const sweep=g.section==='S01'||g.section==='S02'?clamp((g.brushSpeed||0)*1.3)*g.land.tall(...g.pos):0
    if(sweep>.22&&t>this.lastSweep+.512){
      this.play('sweep',.39*sweep,.84+.27*this.random(),g.brushX||0);this.lastSweep=t
    }
    const step=footIndex(g)
    if(step>0&&step!==this.lastStep){
      const guided=g.section==='S02'
      this.step(!guided&&!sea&&g.land.snow(...g.gait.contact)>.4,sea,step%2?.18:-.18,false,audible*(guided?.57:sea?.64:1))
    }
    this.lastStep=step
    // One sound for each paw that lands: four beats at a walk, two at a
    // trot, and the roll of a gallop.
    const paw=dog.landings??Math.floor(dog.stride*2)
    if(presence>.002&&dog.pace>.14&&pose.lift<.022&&this.lastPaw!==paw){
      const snow=!sea&&g.land.snow(...dog.pos)>.4
      this.step(snow,sea,pan,true,.68*presence)
      if(dog.race>.3)this.play(snow?'crunch-1':'turf-2',.034*presence,1.963,pan)
    }
    if(this.up&&pose.lift<.011&&presence>.009){
      this.step(!sea&&g.land.snow(...dog.pos)>.4,sea,pan,true,1.46*presence)
    }
    this.lastPaw=paw;this.up=pose.lift>.011
  }
}

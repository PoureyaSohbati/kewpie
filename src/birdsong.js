// A few birds trading short phrases between patches of cover at dusk.
// One compressed file has eight 1.12 s slots, cut by tools/meadow-birds.py.
import {bearing,clamp,rng,smooth} from './land.js'

export const callSeconds=1.12
const perches=[[11,-19],[31,2],[-2,-13],[42,-24]]
export function meadowLevel(g){
  if(g.beach||g.skyOnly||!g.playing||!g.ready||g.section>='S08')return 0
  return (1-(g.silence||0))*smooth(41,63,g.land.radius(...g.pos))*smooth(.56,.14,g.night)
}

export class Birdsong{
  constructor(){
    // Keep the shuffle independent of Kewpie’s footsteps and barks.
    this.random=rng(1443)
    this.last=-1
    this.perch=0
  }
  tick(g,place){
    const time=place.ctx.currentTime,level=meadowLevel(g)
    if(this.active){
      const {sound,end,volume,spot}=this.active
      if(time>=end)this.active=null
      else if(!level){
        sound.gain.setTargetAtTime(0,time,.021)
        sound.source.stop(time+.12)
        this.active=null
      }else{
        sound.gain.setTargetAtTime(volume*level,time,.05)
        sound.pan.setTargetAtTime(.64*Math.sin(bearing(g.pos,spot)-g.yaw),time,.07)
      }
    }
    if(!level){this.next=null;return}
    if(this.next==null)this.next=time+.77
    if(time<this.next||!place.buffers.has('birds'))return
    const r=this.random
    // Alternate the crisp calls with the softer replies, rotating perches.
    const index=this.last<0?0:(this.last+1+2*Math.floor(4*r()))%8
    this.perch=(this.perch+1+Math.floor(3*r()))%perches.length
    const spot=perches[this.perch]
    const volume=(index%2?.195:.127)*(.82+.31*r())
    const rate=.91+.166*r()
    const side=.64*Math.sin(bearing(g.pos,spot)-g.yaw)
    const sound=place.play('birds',volume*level,rate,clamp(side,-1,1),false,index*callSeconds,callSeconds)
    if(!sound)return
    this.active={sound,spot,end:time+callSeconds/rate,volume}
    this.last=index
    this.next=time+(index%2?5.1+5.5*r():2.2+2.8*r())
  }
}

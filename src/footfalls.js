// One gait for camera, arms, sounds and marks. Positions are in metres.
// Read the distance left AFTER sliding and collisions. Looking around and
// leaning on an obstacle must never produce steps of their own.
import {clamp,damp,mix,smooth} from './land.js'

export function advanceFeet(g,next,metres,dt){
  const {walkMps,runMps}=g.config
  // Skip a position correction (or a fade when motion is toggled mid-path).
  // Neither represents distance covered on foot.
  if(metres>runMps*dt+.01)metres=0
  const s=g.gait??={phase:0,weight:0,run:0,forward:1,right:0}
  const speed=dt>0?Math.min(metres/dt,runMps):0
  const run=smooth(walkMps,runMps,speed)
  const assisted=g.section==='S02'
  const blend=damp(dt,.115)
  if(metres>0){
    const x=(next[0]-g.pos[0])/metres,z=(next[1]-g.pos[1])/metres
    const sn=Math.sin(g.yaw),cs=Math.cos(g.yaw),k=s.moving?blend:1
    s.forward=mix(s.forward,sn*x-cs*z,k)
    s.right=mix(s.right,cs*x+sn*z,k)
  }
  s.moving=speed>.02
  // Short steps when feathering the stick. At ordinary speed a step
  // spans 68 cm. A run covers more ground per step at a faster cadence.
  const length=mix(.68,1.22,run)*mix(.46,1,smooth(0,.91,speed/walkMps))*(1-.19*Math.abs(s.right))
  const before=Math.floor(s.phase)
  s.phase+=metres/length
  const step=Math.floor(s.phase)
  if(step!==before){
    // Interpolate the actual plant within this frame. A sideways step or
    // backpedal still leaves the toes and boot tread facing mostly forward.
    const back=(s.phase-step)*length/metres
    s.contact=[mix(next[0],g.pos[0],back),mix(next[1],g.pos[1],back)]
    s.bearing=g.yaw+.47*s.right
    const snow=!assisted&&!g.beach&&g.land.snow(...s.contact)>.4
    g.fx.sound.puff(snow?1240:350,snow?.084:assisted?.054:.095,snow?.24:.16)
    if(snow)g.fx.sound.puff(3400,.048,.21,.018)
  }
  s.run=mix(s.run,run,blend)
  const weight=clamp(speed/walkMps)**.64*smooth(.035,.21,speed)*(assisted?.64:1)*(1-.24*(g.crouch||0))
  s.weight=g.quiet?0:mix(s.weight,weight,damp(dt,weight>s.weight?.123:.079))
  if(s.weight<.0001)s.weight=0
  const v=(s.phase%2)*Math.PI
  const lateral=-Math.sin(v-.085),contact=Math.cos(2*v-.33)
  const a=s.weight,r=s.run
  // Weight settles just after the heel lands. The head crosses the
  // supporting foot as the other knee comes forward. Keep the horizon calm.
  s.lift=a*(-(.021+.01*r)*contact+.003*Math.sin(4*v-.62))
  const surge=-a*(.009+.003*r)*Math.sin(2*v-.43)
  s.lateral=a*(.023-.008*r)*lateral+surge*s.right
  s.surge=surge*s.forward
  s.roll=-.00235*a*lateral
  s.nod=-.0026*a*Math.sin(2*v+.092)
  s.swing=a*Math.cos(v-.18)
}
export function footIndex(g){return Math.floor(g.gait?.phase||0)}
export function walkingMotion(g){
  if((!g.walking&&g.section!=='S02')||g.quiet||g.skyOnly||!g.gait?.weight)return null
  return g.gait
}

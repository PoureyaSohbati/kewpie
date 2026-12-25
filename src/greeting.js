import {along,between,bearing,distance,clamp,smooth,mix,damp,wrap,ramp} from './land.js'

import {jumpEnd} from './jump.js'

// S03 · Scent, recognition, gallop, the short airborne bound and a brake.
export function arrival(g,dt){
  const d=g.dog,t=g.elapsed
  d.visible=true
  if(t<3){
    d.pos=g.land.sighting.slice()
    d.targetYaw=bearing(d.pos,g.pos)+.92*(1-smooth(.46,1.94,t))
  }else{
    if(d.id==='watch')d.do('runIn')
    const u=clamp((t-3)/4.91)
    const f=u<.14?.5*u*u/.14/.84:u<.82?(u-.07)/.84:1-.5*(1-u)**2/.18/.84
    const home=along(g.pos,g.land.yaw,1.41)
    const next=between(g.land.sighting,home,f)
    d.move(along(next,g.land.yaw+Math.PI/2,.36*Math.sin(Math.PI*f)),dt)
    if(t>7.66)d.face(g.pos)
    if(t>8.17){
      d.do('listen')
      g.goto('S04')
      g.fx.welcome()
    }
  }
  track(g,dt)
}
export function track(g,dt){
  if(!g.auto)return
  const d=g.dog,dist=distance(g.pos,d.pos)
  const yaw=bearing(g.pos,d.pos)
  const follows=d.id==='jump'&&!g.quiet
  const rise=follows?(.61+.213*smooth(1.41,1.04,dist))*ramp(.015,.441,.577,1.105,d.age):0
  const height=g.height(...d.pos)-g.height(...g.pos)+.53-(d.pose.down||0)*.19+rise
  let tilt=Math.atan2(height-g.eyeHeight,Math.max(.42,dist-.19))
  if(g.quiet&&(g.section==='S03'||g.section==='S04'))tilt=Math.max(-.584,tilt)
  g.pitch=mix(g.pitch,tilt,damp(dt,g.quiet?.3:.14))
  g.yaw+=wrap(yaw-g.yaw)*damp(dt,.24)
}
export function interact(g,id){
  const d=g.dog
  if(id==='pet'){
    if(distance(g.pos,d.pos)>1.95||d.id==='jump'||d.carry)return false
    if(!d.do('pet'))return false
    g.fx.sound.puff(740,.052,.76)
    g.auto=true
    g.stroke=0
  }else if(id==='tilt')d.do('tilt')
  else if(id==='stay'){
    g.stay=true;d.do(id)
  }else if(['sit','down','jump','come','letsGo'].includes(id)){
    if(id==='come'||id==='letsGo'){
      g.stay=false
      if(distance(g.pos,d.pos)<1.25)d.do('listen')
      else d.do('come')
    }else{
      if(id==='jump'){
        g.auto=true
        g.stroke=3
      }
      d.do(id)
    }
  }else return false
  g.idle=0
  return true
}
export function greeting(g,dt){
  const d=g.dog
  if(d.id==='come'){
    const home=along(g.pos,bearing(g.pos,d.pos),1.04)
    if(d.chase(home,3.2,dt))d.do('listen')
  }
  if(d.id==='jump'&&d.age>=jumpEnd)d.do(g.stay?'stay':'listen')
  if(d.id!=='come')d.face(g.pos)
  if(d.id==='jump'||d.overlay)g.idle=0
  else g.idle+=dt
  track(g,dt)
  g.poseHeight=mix(g.poseHeight,g.config.eyeHeight-.46*ramp(0,.51,1.23,1.76,g.stroke),damp(dt,.09))
}

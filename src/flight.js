// S05 and S09 use one flight planner. No scripted hit switches.
// All candidate contacts are sampled on the descending half of the arc.
import {along,bearing,clamp,between,distance,mix,wrap} from './land.js'

export function projectile(g,kind,source,side,force,aim){
  const ring=kind==='ring',land=g.land
  const launch=ring?land.yaw:g.yaw
  let yaw=launch+clamp(wrap(g.yaw-launch)+aim,ring?-.55:-1.12,ring?.43:1.12)
  const reach=ring?mix(4.2,11,force):mix(3.2,9.2,force)
  let target=g.pos,length=0
  for(let trial=0;trial<8;trial++){
    for(let i=.35;i<=reach;i+=.18){
      const p=along(g.pos,yaw,i)
      if(!land.clear(g.pos,p,.34)||distance(land.slide(p,.33),p)>.1||ring&&land.tall(...p)>.48)break
      target=p;length=i
    }
    if(length>1.45)break
    yaw+=.58*(trial%2?-(trial+1):trial+1)
  }
  if(length<1.45)return
  const height=ring?1.19:1.48+.46*force
  const seconds=ring?1.38+.134*length:1.12+.094*length
  const y1=g.height(...target)+(ring?.075:.052)
  const xz=[source[0],source[2]]
  const at=t=>{
    const f=clamp(t/seconds)
    const p=between(xz,target,f)
    const y=mix(source[1],y1,f)+4*height*f*(1-f)
    return [p[0],y,p[1]]
  }
  const shot={kind,source,target,seconds,yaw,at,t:0,hit:null}
  const dog=g.dog, reaction=ring?.1:.12
  if(g.stay||!dog.visible)return shot
  for(let f=.61;f<.94;f+=.006){
    const time=seconds*f,q=at(time),here=[q[0],q[2]],h=q[1]-g.height(...here)
    if(h>1.29||h<.74)continue
    const facing=bearing(dog.pos,here),goal=along(here,facing,-.23)
    const turn=Math.abs(wrap(facing-dog.yaw))
    const travel=distance(dog.pos,goal)
    const gather=.34
    const plantAt=time-gather
    if(plantAt<reaction+turn*.063+travel/6.85||!land.clear(dog.pos,goal,.33))continue
    if(h<1.17&&h>1.06){
      shot.hit={time,plantAt,goal,facing}
      break
    }
  }
  return shot
}
export function advanceShot(g,shot,dt){
  const d=g.dog,goal=shot.hit?.goal||shot.target
  shot.t+=dt
  const t=shot.t,hit=shot.hit
  if(t>.11&&d.visible&&!g.stay&&(hit||g.land.clear(d.pos,goal,.24))){
    const pace=hit?clamp(distance(d.pos,goal)/Math.max(.01,hit.plantAt-t),3.4,7.1):5.7
    if(distance(d.pos,goal)>.036)d.chase(goal,pace,dt,.023)
    else if(hit)d.targetYaw=hit.facing
    if(hit&&t>=hit.time-.48&&distance(d.pos,goal)<.64)d.leap=t-hit.time+(shot.kind==='snow'?.026:0)
  }
  const p=shot.at(t)
  const ground=g.height(p[0],p[2])
  if(p[1]<=ground+.035||t>=shot.seconds)return {p:[p[0],ground+.061,p[2]],ground:true}
  // Check the segment swept by the object against the last rendered mouth.
  // Corresponding pose times are a single simulation step apart.
  if(hit&&t>=hit.time-.14&&t<=hit.time+.125&&d.leap!=null){
    const prev=shot.at(t-dt)
    const a=g.muzzle
    if(a){
      let dot=0,den=0
      for(let j=0;j<3;j++){dot+=(a[j]-prev[j])*(p[j]-prev[j]);den+=(p[j]-prev[j])**2}
      const k=clamp(dot/(den||1))
      const sep=Math.hypot(...p.map((v,i)=>a[i]-mix(prev[i],v,k)))
      if(sep<=(shot.kind==='ring'?.213:.154))return {p:a.slice(),catch:true}
    }
  }
  return {p}
}

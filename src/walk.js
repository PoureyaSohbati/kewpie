// S07–S10 · The walk stays voluntary. Each wait belongs to an occluding
// bank. The moment there is line of sight, Kewpie steps out to greet you.
import {distance,along,bearing,between,clamp,smooth,mix,wrap,damp} from './land.js'
import {routeTo} from './paths.js'
import {jumpEnd} from './jump.js'

function leg(g,mode,clip){
  const w=g.walk
  w.mode=mode;w.time=0;w.route=null;w.routeTime=-1
  if(clip)g.dog.do(clip)
}
export function beginWalk(g,at=3.02){
  // She can finish the last handoff at the player's feet instead of the path.
  const rejoin=g.fetch==='done'&&distance(g.dog.pos,g.land.at(at))>.28
  g.walking=true;g.auto=false;g.stay=false;g.fetch=null
  g.item=null;g.shot=null
  g.walk={mode:rejoin?'rejoin':'lead',s:at,peak:at,index:g.land.stops.filter(d=>d<at).length,
    time:0,stray:0,routeTime:-1,waited:new Set(),reunions:0}
  if(g.levelAfterSploot)g.walk.rise={from:g.pitch,steps:g.steps||0}
  g.dog.carry=null;g.dog.do('letsGo')
  g.goto('S07')
}
export function walkReview(g,id,bend){
  const l=g.land
  const s=clamp(bend,1,3)===bend?l.stops[bend-1]-15:
    l.chapters?.[id]??(id==='S08'?72:id==='S09'?76.2:id==='S10'?99.8:id==='S11'?l.end:3.05)
  g.ready=true;g.handsDown=1;g.dog.visible=true
  g.pos=l.at(s);g.yaw=bearing(g.pos,l.at(s+2.5));g.pitch=-.22
  if(id==='S10'||id==='S11')g.yaw=bearing(g.pos,l.tree)
  if(l.pass&&!bend){
    g.pitch=l.places.find(p=>Math.hypot(p.x-g.pos[0],p.z-g.pos[1])<.11)?.pitch??-.09
    if(id==='S07')g.yaw=bearing(g.pos,l.tree)
    g.gaze=null;g.silence=0;g.skyOnly=false;g.skyBlend=0
  }
  const lead=l.pass&&id==='S07'&&!bend?3.38:1.92
  g.dog.pos=id==='S11'?along(g.pos,g.yaw+.216,2.62):l.at(s+lead)
  g.dog.yaw=g.dog.targetYaw=g.yaw
  beginWalk(g,s+lead)
  g.night=l.nightAt?.(...g.pos)??smooth(66,9,l.radius(...g.pos))
  if(l.pass)g.targetNight=g.night
  g.revealed=s>=l.reveal-3
  if(l.pass?l.snow(...g.pos)>.25:s>l.reveal)g.goto('S08')
  if(id==='S10'||id==='S11'){
    g.night=g.targetNight=1;g.pitch=l.firstHill?(id==='S10'?.18:-.15):l.pass?-.15:id==='S10'?.47:-.41
    if(l.festive&&id==='S11'){
      g.pitch=-.047
      g.dog.pos=along(along(l.tree,g.yaw,-1.74),g.yaw-Math.PI/2,1.08)
    }
    if(id==='S11')g.summit()
  }
  if(id==='S09'){
    g.dog.pos=along(g.pos,g.yaw-.18,2.28)
    g.dog.yaw=g.dog.targetYaw=bearing(g.dog.pos,g.pos)
    leg(g,'beside','listen')
    g.walk.time=-3
  }
}
export function navigate(g,target,speed,dt,limit=.16,w=g.walk){
  const d=g.dog
  if(distance(d.pos,target)<limit)return true
  if(!w.route||w.time>=w.routeTime||distance(w.destination,target)>1.65){
    w.destination=target.slice()
    w.route=routeTo(g.land,d.pos,target)
    w.routeTime=w.time+.72
  }
  const next=w.route[0]
  if(!next)return false
  const tolerance=w.route.length===1?Math.min(.087,limit*.5):.087
  if(d.chase(next,speed,dt,tolerance))w.route.shift()
  return distance(d.pos,target)<limit
}
export function resumeLead(g){
  const w=g.walk,l=g.land
  g.stay=false
  const near=l.near(...g.pos)
  w.s=clamp(near.s+2.2,3.02,l.stops[w.index]??l.end)
  leg(g,'rejoin','letsGo')
}
export function walkCommand(g,id){
  const d=g.dog,w=g.walk
  if(id==='tilt')return d.do(id)
  if(id==='letsGo'){
    resumeLead(g)
    return true
  }
  if(id==='come'){
    g.stay=false;leg(g,'back','come')
    return true
  }
  if(id==='pet'){
    if(distance(d.pos,g.pos)>2.02||!d.do('pet'))return false
    g.stroke=0;g.fx.sound.puff(970,.065,.68)
    return true
  }
  if(['stay','sit','down','jump'].includes(id)){
    if(id==='stay')g.stay=true
    w.calledAt=g.pos.slice()
    leg(g,'trick',id)
    return true
  }
  return false
}
export function walkStep(g,dt){
  const {land:l,dog:d,walk:w}=g,near=l.near(...g.pos)
  // Restore a forward view over the first few walking steps, once.
  // Never turn toward a landmark, override vertical input or move at rest.
  if(w.rise&&g.levelAfterSploot){
    const metres=(g.steps||0)-w.rise.steps
    const k=smooth(.04,2.91,metres)
    if(!g.quiet)g.pitch=mix(w.rise.from,Math.max(w.rise.from,l.pass?.035:-.148),k)
    if(k>=1||g.quiet)g.levelAfterSploot=false
  }
  const dist=distance(d.pos,g.pos),toTree=l.radius(...g.pos)
  w.time+=dt
  const limit=l.stops[w.index]??l.end
  const hidden=!l.clear(d.pos,g.pos,-.23,l.banks)
  w.hidden=hidden
  if(!g.revealed&&((near.s>=l.reveal-5&&near.d<6)||toTree<40))g.revealed=true
  const stage=l.nightAt?.(...g.pos)??smooth(66,9,toTree)
  g.targetNight=Math.max(g.targetNight||0,stage)
  g.night=mix(g.night,g.targetNight,damp(dt,1.43))
  if(g.section==='S07'&&g.revealed&&l.snow(...g.pos)>.25)g.goto('S08')
  if(g.snow)return
  if(w.mode==='trick'){
    d.face(g.pos)
    if(d.id==='jump'){
      if(d.age<jumpEnd)return
      if(g.stay)d.do('stay')
      else return resumeLead(g)
    }
    if(g.stay){
      if(w.time>1.4&&dist<1.46&&distance(g.pos,w.calledAt)>.96)resumeLead(g)
    }else if(w.time>3.31)resumeLead(g)
    return
  }
  if(d.overlay?.id==='pet')return
  if(g.section==='S10'||g.section==='S11')return
  if(toTree<=(l.pass||l.firstHill?5.17:8.94)&&w.mode!=='trick'&&!g.stay){g.summit();return}
  const straying=near.d>5.65||near.s+6.8<w.peak
  w.stray=straying?w.stray+dt:0
  if(near.d<3.9)w.peak=Math.max(w.peak,near.s)
  if(w.stray>1.18&&dist>4&&w.mode!=='back'&&w.mode!=='beside')leg(g,'back','come')
  if(w.mode==='back'){
    const target=along(g.pos,bearing(g.pos,d.pos),1.15)
    if(navigate(g,target,5.4,dt,.31)||dist<1.42)leg(g,'beside','listen')
    return
  }
  if(w.mode==='beside'){
    d.face(g.pos)
    if(dist>2.8)leg(g,'back','come')
    else if(w.time>2.8&&near.d<4.9){w.peak=near.s;w.stray=0;resumeLead(g)}
    return
  }
  if(w.mode==='rejoin'){
    // A loose arrival tolerance would snap her the last paw-length when
    // lead starts sampling the trail directly, especially at high frame rates.
    if(navigate(g,l.at(w.s),4.2,dt,.004))leg(g,'lead','letsGo')
    return
  }
  if(w.mode==='lead'){
    // She trots along the visible stretches, then dashes round the screen.
    const chaseBend=limit-w.s<13
    let pace=g.speed>2.6?6.85:chaseBend?4.59:mix(4.72,1.45,smooth(4.4,11,dist))
    if(l.pass&&w.index===0&&w.s<l.station(3)){
      // A short, visible trot across the lookout before the first dash.
      // Keep the lead when someone is already running up the path.
      const trot=Math.max(1.11,g.speed+.54)
      pace=mix(Math.min(trot,pace),pace,smooth(l.station(2),l.station(3),w.s))
    }
    w.s=Math.min(limit,w.s+pace*dt)
    d.move(l.at(w.s),dt)
    if(w.s>=limit){
      if(w.index===l.stops.length)leg(g,'summit','sniff')
      else if(hidden){
        w.waited.add(w.index)
        leg(g,'wait','wait')
      }else leg(g,'greet','come')
    }
  }else if(w.mode==='wait'){
    d.face(l.at(w.s-2))
    if(!hidden)leg(g,'greet','come')
  }else if(w.mode==='greet'){
    // Step *towards* Michelle on reveal. Do not pause in the open.
    const back=l.at(Math.max(limit-3,limit-w.time*1.32))
    const found=dist<2.69||near.s>limit+.39&&near.d<3.9
    if(found){
      w.reunions++;w.index++
      w.s=l.near(...d.pos).s
      leg(g,'lead','letsGo')
    }else if(hidden){
      w.waited.add(w.index)
      leg(g,'wait','wait')
    }else if(distance(d.pos,back)>.2)d.chase(back,1.76,dt)
    else{
      const t=w.time*1.53
      const sniff=along(l.at(limit-2.29+.63*Math.cos(t)),bearing(l.at(limit-2),l.at(limit-1))+1.57,.47*Math.sin(t))
      d.chase(sniff,1.16,dt,.03)
      d.face(g.pos)
    }
  }else if(w.mode==='summit'){
    const target=along(l.tree,bearing(l.tree,l.at(l.end))+.23*Math.sin(w.time*.8),l.festive?2.16+.16*Math.sin(w.time):l.pass||l.firstHill?1.33+.21*Math.sin(w.time):6.64+.62*Math.sin(w.time))
    d.chase(target,1.63,dt)
    if(toTree<=(l.pass||l.firstHill?5.12:8.78)&&dist<6)g.summit()
  }
}

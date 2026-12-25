// S11–S13 · Change the ground only when it is fully hidden. Rebase the
// horizontal world so the first downward glance faces the open Pacific.
import {along,bearing,clamp,distance,mix,smooth,damp,wrap} from './land.js'
import {launch,displayStep} from './display.js'
import {tide} from './tide.js'

function change(g,stage,clip){
  const s=g.shore
  s.stage=stage;s.t=0
  if(clip)g.dog.do(clip)
  g.fx.hint('')
}
export function ashore(g,review=false){
  if(g.beach)return
  g.skyYaw=review?0:g.yaw
  g.yaw=0
  if(review)g.pitch=-.135
  g.pos=[0,0]
  g.velocity=[0,0];g.speed=0;g.steps=0;g.gait=null;g.goal=null;g.points=null
  g.item=g.shot=g.grasp=g.gaze=g.walk=null
  g.walking=true;g.beach=true;g.night=1;g.silence=1;g.auto=!review
  g.ready=true;g.handsDown=1;g.stay=false
  g.skyOnly=!review;g.skyBlend=0
  const d=g.dog
  d.visible=true;d.pos=[-.38,-1.59];d.carry=null
  d.yaw=d.targetYaw=.06
  d.do('gaze')
  g.shore={age:0,stage:'stars',t:0,gift:g.config.giftAt.slice(),count:0,open:0}
  tide(g)
  g.goto('S12')
  g.fx.shore?.()
}
export function shoreReview(g,id,option){
  ashore(g,true)
  if(id==='S12'&&!option)return
  const d=g.dog,s=g.shore
  g.pitch=-.61
  d.pos=along(g.pos,-.056,1.36)
  d.yaw=d.targetYaw=bearing(d.pos,g.pos)
  d.carry='gift'
  change(g,'offer','offerGift')
  for(let i=0;i<12;i++)d.end(.05,g)
  s.t=1.4
  if(id==='S12')return
  take(g)
  change(g,'note','sit')
  s.open=1;s.t=2
  g.fx.note?.(g.card.text)
  if(id==='S14'||option==='button'){
    change(g,'ready','lean')
    g.pitch=.135;s.t=1;g.fx.note?.('')
  }
}
export const facingOcean=g=>Math.abs(wrap(g.yaw))<.19&&g.pitch>.042&&g.pitch<.32
export function shoreLabel(g){
  const s=g.shore
  switch(s.stage){
    case 'stars':return s.t>4.8?'Look down':''
    case 'water':
    case 'scent':
    case 'bite':
    case 'return':return !g.auto&&s.age>2.3?'Watch Kewpie':''
    case 'offer':return s.t>.48?(giftInSight(g)?'Take gift':'Look at Kewpie'):''
    case 'wrapped':return 'Open gift'
    case 'note':return s.t>.51?'Take button':''
    case 'ready':return facingOcean(g)?'Press button':'Face the sea'
    case 'rest':return s.count<2?'Play again':''
    default:return ''
  }
}
function giftInSight(g){
  const aim=Math.abs(wrap(bearing(g.pos,g.dog.pos)-g.yaw))
  return aim<clamp((g.frameWidth||.48)*.56,.17,.44)&&g.pitch<-.38+.24*g.crouch&&g.pitch>-1.27
}
function take(g){
  const s=g.shore
  if(distance(g.dog.pos,g.pos)>1.96)return
  g.auto=false;g.goal=null;g.velocity=[0,0];g.speed=0
  g.walking=false
  g.dog.carry=null
  s.release=g.time
  s.reopened=false
  g.goto('S13')
  change(g,'take','sit')
  g.fx.sound.puff(1540,.082,.62)
}
function lift(g){
  change(g,'lift')
  g.fx.sound.puff(1140,.079,.29)
}
export function shoreAction(g){
  const s=g.shore
  if(!shoreLabel(g))return
  if(s.stage==='stars'||['water','scent','bite','return'].includes(s.stage)){
    g.auto=true
    return
  }
  if(s.stage==='offer'){
    if(giftInSight(g))take(g)
    else g.auto=true
  }
  else if(s.stage==='wrapped'){
    change(g,'open')
    g.fx.sound.puff(730,.108,.39);g.fx.sound.puff(2100,.06,.32,.32)
  }else if(s.stage==='note')lift(g)
  else if(s.stage==='ready'){
    if(!facingOcean(g)){
      change(g,'ocean')
      g.auto=true
    }else{
      change(g,'push')
      s.reopened=false
    }
  }else if(s.stage==='rest'&&s.count<2){
    change(g,'again')
    g.walking=false;g.goal=null
    s.reopened=false
  }
}
export function shoreGesture(g,{id,side}){
  const s=g.shore
  if(id==='open'){s.reopened=true;return}
  const pick=['grip','pinch'].includes(id)
  if(s.stage==='offer'&&pick)shoreAction(g)
  else if(s.stage==='wrapped'&&(pick||id==='press'))shoreAction(g)
  else if(s.stage==='note'&&pick&&s.t>.66)shoreAction(g)
  else if(s.stage==='ready'&&s.t>.33&&(id==='press'||(id==='pinch'&&s.reopened))){
    s.reopened=false
    shoreAction(g)
  }
}
function follow(g,dt){
  const d=g.dog,at=d.pos
  const k=damp(dt,g.quiet?.58:.273)
  const angle=bearing(g.pos,at)
  g.yaw+=clamp(wrap(angle-g.yaw)*k,-dt*1.48,dt*1.48)
  g.pitch=mix(g.pitch,Math.atan2(.415-g.eyeHeight,Math.max(.85,distance(at,g.pos)-.23)),k)
}
function discover(g,dt){
  const s=g.shore,d=g.dog,t=s.t
  if(s.stage==='water'){
    const target=along(g.pos,-clamp((g.frameWidth||.65)*.42,.112,.31),2.41)
    target[1]=clamp(target[1],-2.31,7.86)
    d.chase(target,1.63,dt,.16)
    if(t>1.36)d.face(g.pos)
    if(t>3.23){
      change(g,'scent','findGift')
      const angle=bearing([1,-1],s.gift)
      s.path=[[.36,-1.68],[.84,-.72],[2.09,-.39],[2.93,.86],along(s.gift,angle,-.46)]
    }
  }else if(s.stage==='scent'){
    if(d.chase(s.path[0],t<1.7?1.56:2.39,dt,.098))s.path.shift()
    if(!s.path.length){
      d.face(s.gift);change(g,'bite','gripRibbon')
    }
  }else if(s.stage==='bite'){
    d.face(s.gift)
    if(t>.374&&!d.carry){
      d.carry='gift'
      s.lifted=g.time
      g.fx.sound.puff(1540,.052,.33)
    }
    if(t>1.12){s.offerYaw=g.auto?null:g.yaw;change(g,'return','carryGift')}
  }else if(s.stage==='return'){
    // Approach from a slight angle so she never runs through Michelle.
    const a=bearing(g.pos,d.pos)
    const turn=g.auto||s.offerYaw==null?0:wrap(s.offerYaw-a)
    const angle=a+clamp(turn,-.67,.67)
    const range=Math.abs(turn)>.35?2.14:1.33
    if(d.chase(along(g.pos,angle,range),3.73,dt,.078)&&range===1.33){
      d.face(g.pos)
      change(g,'offer','offerGift')
    }
  }else if(s.stage==='offer'){
    d.face(g.pos)
    if(distance(g.pos,d.pos)>1.86){s.offerYaw=g.yaw;change(g,'return','carryGift')}
  }
  if(g.auto)follow(g,dt)
}
// Keep the short greeting in game time. The third bark still lands if
// the button is picked up immediately. Pausing never queues up audio.
function greetReader(g){
  const s=g.shore
  if(s.readAt==null)return
  const cue=g.config.noteBarks[s.nextBark]
  if(cue&&s.age-s.readAt>=cue.at){
    g.dog.do('bark')
    g.fx.sound.bark(cue)
    s.nextBark++
  }
  if(s.nextBark>=g.config.noteBarks.length)s.readAt=null
}
export function shoreStep(g,dt,elapsed=dt){
  const s=g.shore,d=g.dog
  // Keep the show on time even if the device renders below 18 fps.
  // Limit jumps on a stall and keep movement on the physics timestep.
  s.age+=dt
  s.t+=s.stage==='show'?Math.max(dt,Math.min(elapsed,.25)):dt
  greetReader(g)
  tide(g)
  if(s.stage==='stars'){
    // Ease down to the tide after crossing. Manual look takes over at once.
    if(g.auto){
      s.fromPitch??=g.pitch
      g.pitch=g.quiet?-.2:mix(s.fromPitch,-.2,smooth(0,1.48,s.t))
    }
    if(g.pitch<1.09)g.skyOnly=false
    if(g.pitch<(g.auto?-.16:.43)){
      change(g,'water','letsGo')
      g.auto=false
    }
    return
  }
  if(g.section==='S12'){discover(g,dt);return}
  const t=s.t
  if(s.stage==='show'||s.stage==='rest')return displayStep(g,dt)
  if(s.stage==='push'){
    if(t>.343&&!s.click){
      s.click=true
      g.fx.sound.puff(810,.245,.09);g.fx.sound.puff(476,.12,.094,.026)
    }
    if(t>.684){s.click=false;launch(g)}
  }else if(s.stage==='again'&&t>.77)change(g,'ready')
  else if(s.stage==='take'&&t>.88)change(g,'wrapped')
  else if(s.stage==='open'){
    s.open=smooth(.08,1.04,t)
    if(t>1.11){
      change(g,'note')
      s.readAt=s.age;s.nextBark=0
      g.fx.note?.(g.card.text)
    }
  }else if(s.stage==='lift'&&t>1.05){
    change(g,'ready');s.reopened=false
    g.fx.note?.('')
  }else if(s.stage==='ocean'){
    if(!g.auto){change(g,'ready');return}
    const k=damp(dt,g.quiet?.21:.32)
    g.yaw+=wrap(-g.yaw)*k
    g.pitch=mix(g.pitch,.153,k)
    if((Math.abs(wrap(g.yaw))<.025&&Math.abs(g.pitch-.153)<.025)||t>2.42){
      g.auto=false;change(g,'ready')
    }
  }
}

// S09 · Optional snow play. The terrain mask underfoot is also the one
// that draws the snow, mutes grass, crunches and leaves impressions.
import {along,bearing,clamp,damp,distance,mix,ramp,smooth} from './land.js'
import {projectile,advanceShot} from './flight.js'
import {V,quat} from './shapes.js'
import {navigate,resumeLead} from './walk.js'

export function canScoop(g){
  return g.walking&&!g.beach&&!g.snow&&['S07','S08'].includes(g.section)&&
    !(g.creative&&g.place==='stars'&&g.pitch>.88)&&
    g.land.snow(...g.pos)>.42&&!g.stay&&g.dog.overlay?.id!=='pet'
}
export function nearSnow(g,p){
  return canScoop(g)&&distance(g.pos,p)<1.75&&g.land.snow(...p)>.32
}
export function snowLabel(g){
  return canScoop(g)?'Scoop snow':({loose:'Pack snow',ready:'Throw snowball'})[g.snow?.phase]||''
}
function phase(g,id){
  const s=g.snow
  s.phase=id;s.t=0
  g.fx.hint('')
}
function cue(g,hz,volume,duration){
  g.fx.sound.puff(hz,volume,duration)
  g.fx.sound.puff(hz*2.6,volume*.53,duration*.76,.045)
}
function watch(g){
  const d=g.dog
  const offset=clamp((g.frameWidth||.81)*.449,.20,.42)
  const angle=g.yaw+(g.hand?-offset:offset)
  const p=g.land.slide(along(g.pos,angle,2.18),.46)
  if(!g.land.clear(g.pos,p,.23))return g.land.slide(along(g.pos,bearing(g.pos,d.pos),1.87),.46)
  return p
}
export function snowAction(g,side=1,power=.63,aim=0){
  if(canScoop(g)){
    g.hand=side;g.goal=null;g.grasp=null
    g.snow={phase:'scoop',t:0,level:g.pitch,start:g.pos.slice()}
    if(g.dog.visible){
      g.snow.to=watch(g)
      g.walk.route=null
      g.dog.do('come')
    }
    g.goto('S09')
    cue(g,934,.107,.48)
    g.auto=!g.quiet
  }else if(g.snow?.phase==='loose'){
    phase(g,'pack')
    cue(g,960,.084,.31);g.fx.sound.puff(2150,.061,.23,.29)
  }else if(g.snow?.phase==='ready'){
    const s=g.snow
    g.hand=side;s.aim=aim;s.power=clamp(power)
    phase(g,'swing')
  }
}
export function snowGesture(g,{id,values:v,side}){
  const phase=g.snow?.phase
  if(id==='scoop'&&canScoop(g))snowAction(g,side)
  if(phase==='loose'&&(id==='pack'||id==='squeeze'&&side===g.hand))snowAction(g,g.hand)
  if(phase==='ready'&&id==='toss'&&side===g.hand)snowAction(g,side,clamp(v.peakSpeed/12,.11,1),clamp(.59*v.dx,-.76,.76))
}

// Both palms cup the same socket. During packing the second hand closes
// the remaining gap, then lets go before the throwing arm follows through.
export function snowHand(g,i,wrist,rot,frame,h){
  const s=g.snow,a=s.phase,t=s.t,other=i!==g.hand,sign=i?1:-1
  const scoop=a==='scoop'?smooth(0,.38,t):1
  const pack=a==='pack'?smooth(0,.51,t):['scoop','loose'].includes(a)?0:1
  const hold=a==='ready'?smooth(0,.36,t):pack===1&&a!=='pack'?1:0
  const launch=a==='swing'?smooth(.15,.38,t):a==='flight'?1:0
  const prepare=a==='swing'?ramp(0,.14,.16,.36,t):0
  const trail=a==='flight'?1-smooth(0,.52,t):a==='burst'||a==='nose'?0:1
  const w=trail*scoop*(other?1-hold:1)
  const compact=clamp(frame/(h*.93),.68,1)
  const distance=.45+.123*launch-.084*prepare
  const tracked=g.frameHands?.[g.hand],follow=(tracked?.weight||0)*hold*(1-launch)*.49
  const x=distance*frame*mix((g.hand?1:-1)*(.29*hold+.19*prepare-.32*launch),tracked?.x??0,follow)
  const y=distance*h*mix(-.32-.35*(1-smooth(.35,.93,a==='scoop'?t:1))+.35*launch+.121*prepare,clamp((tracked?.y||0)-.16,-.58,.14),follow)
  const socket=V(x,y,-distance)
  s.socket=socket;s.scale=compact;s.pack=pack
  if(w<=0)return
  const squeeze=pack*(1-hold)
  const sep=(.08-.017*pack-.032*hold+.005*Math.sin(t*13)*squeeze)*compact
  const offset=.093*Math.sin(11*t+sign)*squeeze
  const q=quat(-1.12-.29*hold+offset,.047*sign,.053*sign).multiply(quat(0,-sign*(.72+.197*pack-.591*hold)))
  const aim=socket.clone().add(V(sign*sep,-(.071-.01*pack+.011*sign*squeeze)*compact,(.092+offset*.21)*compact))
  wrist.lerp(aim,w)
  rot.slerp(q,w)
  return {curl:w*(.19+.194*pack)*(1-launch),tracking:1-w*.88}
}
function release(g){
  const s=g.snow,p=along(g.pos,g.yaw,.47)
  const origin=g.grasp?.slice()||[p[0],g.height(...p)+g.eyeHeight-.31,p[1]]
  g.shot=projectile(g,'snow',origin,g.hand,s.power,s.aim)
  if(!g.shot){
    phase(g,'ready');g.fx.hint('Face a clear patch of snow')
    return
  }
  g.item={kind:'snow',mode:'flight',p:origin}
  if(g.dog.visible)g.dog.do('snowChase')
  g.walk.route=null
  g.fx.sound.puff(590,.18,.378)
  phase(g,'flight')
}
function impact(g,result){
  const s=g.snow,d=g.dog
  g.item=null;s.burst=result.p;s.burstTime=g.time;s.caught=!!result.catch
  g.bursts=(g.bursts||0)+1
  if(s.caught){
    d.leap=null
    d.do('snowCatch');d.age=.536
    g.snowCatches=(g.snowCatches||0)+1
  }
  g.walk.route=null
  cue(g,s.caught?1590:1180,.125,.28)
  phase(g,'burst')
}
export {finish as finishSnow}
function finish(g){
  g.item=g.snow=g.shot=g.grasp=null
  g.auto=false;g.poseHeight=g.config.eyeHeight
  g.goto('S08')
  if(!g.creative)resumeLead(g)
}
export function snowCommand(g,id){
  if(id==='tilt'&&!g.dog.leap)return g.dog.do(id)
  const s=g.snow
  // Let her land before changing direction. Never lose a queued Stay.
  if(!['stay','letsGo','jump','come','down','sit','pet'].includes(id))return false
  if(s.phase==='flight'||s.phase==='burst'&&s.t<.59){s.after=id;return true}
  finish(g)
  return g.command(id)
}
export function snowStep(g,dt){
  const {snow:s,dog:d,land:l}=g,t=s.t+=dt,a=s.phase
  const bend=a==='scoop'?ramp(0,.29,.46,1.09,t):0
  g.poseHeight=mix(g.poseHeight,g.config.eyeHeight-(g.quiet?.14:.73)*bend,damp(dt,.072))
  if(g.auto&&a==='scoop'){
    const target=mix(Math.min(s.level,-.35),-.146,smooth(.37,1.09,t))-.59*bend
    g.pitch=mix(g.pitch,target,damp(dt,.143))
  }
  if(['scoop','loose','pack','ready','swing'].includes(a)){
    if(distance(g.pos,s.start)>1.37){
      // Walking on instead of throwing lets the snow crumble away.
      finish(g)
      return
    }
    if(d.visible&&navigate(g,s.to,5.41,dt,.19)){
      if(d.id!=='listen')d.do('listen')
      d.face(g.pos)
    }
    if(a==='scoop'){
      if(t>.294&&!g.item)g.item={kind:'snow',mode:'hand',liftedAt:g.time}
      if(t>1.12){
        phase(g,'loose')
        if(g.tracking)g.fx.hint('Cup your hands together or squeeze one palm',3.2)
      }
    }else if(a==='pack'&&t>.68){
      phase(g,'ready')
      if(g.tracking)g.fx.hint('Swing and open your hand to throw',3.2)
    }else if(a==='swing'&&t>.355)release(g)
    return
  }
  if(d.leap!=null&&a!=='flight'){
    d.leap+=dt
    if(d.leap>.44)d.leap=null
  }
  if(a==='flight'){
    if(g.auto)g.pitch=mix(g.pitch,.074,damp(dt,.24))
    if(d.visible&&!g.shot.hit&&!l.clear(d.pos,g.shot.target,.24))navigate(g,g.shot.target,5.68,dt)
    const result=advanceShot(g,g.shot,dt)
    g.item.p=result.p
    if(result.catch||result.ground)impact(g,result)
  }else if(a==='burst'){
    if(!d.visible){
      if(t>.82)finish(g)
      return
    }
    const dest=[s.burst[0],s.burst[2]]
    if(s.caught){
      if(t>.82)phase(g,'nose')
    }else if(navigate(g,dest,4,dt,.47)||t>2.45){
      d.do('sniff')
      phase(g,'nose')
    }
  }else if(a==='nose'&&t>(s.caught?.32:.95)){
    const after=s.after
    finish(g)
    if(after)g.command(after)
  }
}

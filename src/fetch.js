// S05–S06 · Count at release. The original discovery never counts.
// No throwing again after the second return. The last ring stays with her
// until a release, whether she waits at the sploot or brings it closer.
import {along,bearing,between,clamp,damp,distance,mix,ramp,smooth,wrap} from './land.js'
import {projectile,advanceShot} from './flight.js'
import {grasp,yieldGrip,reachable,tugStep} from './tug.js'
import {track} from './greeting.js'
import {navigate} from './walk.js'

const flat=(g,p)=>[p[0],g.height(...p)+.076,p[1]]
const home=g=>along(g.pos,g.land.yaw,1.35)
function state(g,stage,behaviour){
  g.fetch=stage;g.timer=0
  if(behaviour)g.dog.do(behaviour)
}
export function startFetch(g){
  g.goto('S05')
  g.auto=true;g.stay=false
  g.item={kind:'ring',mode:'floor',p:flat(g,g.land.ring)}
  state(g,'notice','notice')
}
export function hold(g){
  const d=g.dog
  d.carry='ring';g.item.mode='jaw'
  d.face(g.pos)
  if(g.item.requested)return bring(g)
  state(g,'keep','keep')
  g.fx.hint('Say “leave it” or “drop it”'+(g.config.touch?'':'  ·  6'),6)
}
function pickup(g){
  const d=g.dog
  g.item.fromFloor=g.fetch==='bite'
  d.carry='ring';g.item.mode='jaw';g.item.caughtAt=g.time
  state(g,'turn','carry')
  g.fx.sound.puff(920,.054,.18)
}
function sploot(g){
  const d=g.dog
  g.goto('S06')
  d.pos=g.land.waypoints[0].slice()
  d.targetYaw=bearing(d.pos,g.pos)+1.04
  state(g,'sploot','sploot')
}
export function fetchReview(g,id){
  g.dog.visible=true;g.pos=g.land.clearing.slice()
  g.dog.pos=home(g);g.pitch=-.77
  g.dog.yaw=g.dog.targetYaw=bearing(g.dog.pos,g.pos)
  startFetch(g)
  if(id==='S06'){
    g.throws=g.config.throws
    g.dog.carry='ring';g.item.mode='jaw'
    g.yaw=bearing(g.pos,g.land.waypoints[0]);g.pitch=-.42
    sploot(g)
  }
}
export function canDrop(g){
  return g.dog.carry==='ring'&&(['keep','found'].includes(g.fetch)||g.fetch==='sploot'&&g.walking)
}
const offerDistance=1.07
function availableRing(g){
  return !g.creative&&(g.section==='S05'||g.section==='S06')&&g.item?.kind==='ring'&&!g.tug?.active&&!g.item.requested
}
export function canBringCloser(g){
  if(!availableRing(g))return false
  if(g.fetch==='done'&&g.item.mode==='floor')return true
  return canDrop(g)&&distance(g.pos,g.dog.pos)>offerDistance+.09
}
// Keep the request with the current toy. Even an early voice cue must
// finish the catch, second return and walking unlock in their usual order.
export function askCloser(g){
  const arriving=g.fetch==='turn'||g.fetch==='return'||g.fetch==='sploot'&&!g.walking
  if(arriving&&availableRing(g)&&g.dog.carry==='ring'){
    g.item.requested=true
    return true
  }
  if(!canBringCloser(g))return false
  if(g.fetch==='done'){
    // The dropped ring is still under her muzzle. Pick that same ring back up.
    g.item.requested=true
    g.dog.face([g.item.p[0],g.item.p[2]])
    state(g,'bite','getRing')
  }else bring(g)
  return true
}
function bring(g){
  g.item.requested=false
  g.item.approach={}
  if(g.section==='S06')g.auto=g.levelAfterSploot&&!g.quiet
  g.fx.hint('')
  g.dog.face(g.pos)
  state(g,'closer','cantReach')
}
function approach(g,dt){
  const d=g.dog,path=g.item.approach
  const gap=distance(d.pos,g.pos)-offerDistance
  path.time=g.timer
  // Let her tuck her legs under her and turn before starting the trot.
  if(gap>.025){
    if(g.timer<.25){d.face(g.pos);return}
    const speed=Math.min(4.6,Math.sqrt(12*gap),gap/dt,1.1+9*(g.timer-.25))
    if(g.land.clear(d.pos,g.pos,.27))d.chase(g.pos,speed,dt)
    else navigate(g,g.pos,speed,dt,offerDistance,path)
    return
  }
  delete g.item.approach
  d.face(g.pos)
  state(g,'keep','listen')
  g.fx.hint('Say “leave it” or “drop it”'+(g.config.touch?'':'  ·  6'),4)
}
export function askDrop(g){
  if(!canDrop(g))return false
  g.fx.hint('')
  yieldGrip(g)
  const final=g.section==='S06'&&g.fetch!=='keep'
  if(final&&g.dog.id==='tug'){g.dog.do('sploot');g.dog.age=1}
  if(final)g.dog.overlay={id:'leaveIt',age:0,clip:t=>({jaw:1,pitch:-.09,tilt:.04}),duration:.62}
  state(g,'lower',final?null:'leaveIt')
  return true
}
export function fetchAction(g,side=1,power=.67,aim=0){
  const {dog:d,fetch:stage}=g
  if(reachable(g)){
    grasp(g,'tap',side)
  }else if(stage==='ground'){
    g.hand=side;g.auto=true;g.reach=0
    state(g,'lift','listen')
    g.fx.hint('')
  }else if(stage==='held'&&g.timer>.22){
    g.hand=side;g.power=clamp(power);g.sideAim=aim;g.auto=true
    g.reach=0
    state(g,'swing','fetch')
    g.fx.hint('')
  }
}
export function fetchGesture(g,{id,side,values:v}){
  if(reachable(g)){
    if(['pinch','grip'].includes(id))grasp(g,'hands',side,v)
    else if(id==='open'&&side===g.tug?.side)yieldGrip(g,'hands')
    return
  }
  if(['pinch','grip'].includes(id)&&g.fetch==='ground'&&v.y<.32){
    fetchAction(g,side)
  }else if(g.fetch==='held'&&g.hand===side){
    if(id==='toss')fetchAction(g,side,clamp(v.peakSpeed/13,.15,1),clamp(.61*v.dx,-.5,.5))
    else if(id==='open'&&g.timer>.56&&v.peakSpeed<3.15){
      g.item.p=flat(g,along(g.pos,g.land.yaw,.69));g.item.mode='floor'
      state(g,'ground','listen')
    }
  }
}
export function fetchLabel(g){
  if(reachable(g))return g.tug?.active?'Tugging…':'Hold to tug'
  return ({ground:'Pick up ring',held:'Throw ring'})[g.fetch]||''
}
export function ringHand(g,i,wrist,rotation,frame,h){
  if(i!==g.hand&&g.fetch!=='keep')return
  const stage=g.fetch,t=g.timer
  if(stage==='keep'&&i!==1)return
  const teasing=stage==='keep'?ramp(0,.34,.62,1.16,g.reach):0
  const lifting=stage==='lift'?smooth(0,.42,t):0
  const carry=stage==='held'?1:stage==='lift'?smooth(.36,.94,t):0
  const swing=stage==='swing'?1:0
  const finish=stage==='flying'?1-smooth(0,.73,t):0
  const w=Math.max(teasing,lifting,carry,swing,finish)
  if(w<=0)return
  const sign=i?1:-1
  const z=.41+.21*Math.max(teasing,lifting*(1-carry))+.14*(swing?smooth(.19,.49,t):finish)
  const x=sign*mix(.052,z*frame*.46,carry+swing)
  wrist.x=mix(wrist.x,x-sign*.16*ramp(0,.16,.24,.46,t)*swing,w)
  wrist.y=mix(wrist.y,mix(-.084,-z*h*.59,carry+swing),w)
  wrist.z=mix(wrist.z,-z,w)
  return {curl:mix(.18,.63,(carry+swing)*w),tracking:1}
}
export function fetchStep(g,dt){
  const {dog:d,item}=g,stage=g.fetch,t=g.timer+=dt
  g.reach+=dt
  const final=g.section==='S06'
  tugStep(g,dt)
  if(d.leap!=null&&stage!=='flying'){
    d.leap+=dt
    if(d.leap>.48)d.leap=null
  }
  if(!final){
    const bend=stage==='lift'?ramp(0,.34,.49,1.06,t):0
    g.poseHeight=mix(g.poseHeight,g.config.eyeHeight-.68*bend-.49*(g.tug?.k||0),damp(dt,.075))
    if(['ground','lift','held','swing'].includes(stage)){
      if(g.auto){
        const target=stage==='ground'?-.98:stage==='lift'?mix(-1.06,-.086,smooth(.39,1.04,t)):-.094
        g.pitch=mix(g.pitch,target,damp(dt,.187))
        g.yaw+=wrap(g.land.yaw-g.yaw)*damp(dt,.26)
      }
    }else if(stage==='flying'){
      if(g.auto){
        const p=item.p,xz=[p[0],p[2]],dist=distance(g.pos,xz)
        g.pitch=mix(g.pitch,Math.atan2(p[1]-.34-g.eyeHeight,Math.max(2.1,dist)),damp(dt,.174))
        g.yaw+=wrap(g.shot.yaw-g.yaw)*damp(dt,.21)
      }
    }else track(g,dt)
  }
  if(final){
    g.poseHeight=mix(g.poseHeight,g.config.eyeHeight-.57*(g.tug?.k||0),damp(dt,.084))
    if(g.tug?.active||stage==='closer'||stage==='keep'&&t<.55)track(g,dt)
    else if(stage==='keep')g.auto=false
  }
  if(stage==='notice'){
    if(t>.44)d.face(g.land.ring)
    if(t>1.86)state(g,'dash','findRing')
  }else if(stage==='dash'||stage==='recover'){
    const p=[item.p[0],item.p[2]]
    // Stop the last step at muzzle reach. A long frame can otherwise
    // carry her shoulders past the near rim before the pickup begins.
    const approach=Math.max(0,distance(d.pos,p)-.48)/Math.max(dt,.00001)
    if(d.chase(p,Math.min(stage==='dash'?5.5:4.5,approach),dt,.49))state(g,'bite','getRing')
  }else if(stage==='bite'){
    if(t>.43)pickup(g)
  }else if(stage==='turn'){
    if(final&&item.requested){
      if(t>.24)bring(g)
      return
    }
    if(t>.14)d.face(g.throws===g.config.throws?g.land.waypoints[0]:home(g))
    if(t>.68)state(g,'return','carry')
  }else if(stage==='return'){
    const last=g.throws===g.config.throws
    const destination=last?g.land.waypoints[0]:home(g)
    if(d.chase(destination,4.21,dt,.04)){
      if(last)sploot(g)
      else hold(g)
    }
  }else if(stage==='closer'){
    approach(g,dt)
  }else if(stage==='keep'){
    d.face(g.pos)
    if(d.id==='keep'&&d.age>.96&&d.overlay?.id!=='tilt')d.do('listen')
  }else if(stage==='lower'&&t>.43){
    d.carry=null
    const p=final?along(d.pos,d.yaw,.56):along(g.pos,g.land.yaw,.72)
    g.dropFrom=g.heldCentre?.slice()||g.muzzle?.slice()||flat(g,p)
    item.p=g.dropFrom.slice()
    g.dropTarget=flat(g,p)
    item.mode='drop'
    state(g,'dropping',final?null:'drop')
  }else if(stage==='dropping'){
    const u=smooth(0,.39,t)
    item.p=g.dropFrom.map((v,i)=>mix(v,g.dropTarget[i],u))
    item.p[1]+=.05*Math.sin(Math.PI*u)
    if(t>=.39){
      item.mode='floor'
      g.fx.sound.puff(630,.11,.26)
      state(g,final?'done':'ground',final?null:'listen')
    }
  }else if(stage==='ground'){
    d.face(g.pos)
  }else if(stage==='lift'){
    if(t>=.36&&item.mode!=='hand'){
      item.mode='hand';item.liftedAt=g.time;g.fx.sound.puff(1500,.04,.23)
    }
    if(t>1.08){
      state(g,'held')
      g.fx.hint(g.config.mouseLook?'Aim with the mouse. Click or press Space to throw.':g.config.touch?'Aim and swipe, or tap to throw':'Aim and drag to throw, or press Space',4)
    }
  }else if(stage==='held'){
    d.face(g.pos)
  }else if(stage==='swing'&&t>.424){
    const p=along(g.pos,g.yaw,.47)
    const source=g.grasp?.slice()||[p[0],g.height(...p)+1.22,p[1]]
    const shot=projectile(g,'ring',source,g.hand,g.power,g.sideAim)
    if(!shot){state(g,'held');return}
    g.throws++;g.shot=shot
    item.mode='flight';item.p=source
    g.fx.sound.puff(1140,.18,.47)
    state(g,'flying')
  }else if(stage==='flying'){
    const result=advanceShot(g,g.shot,dt)
    item.p=result.p
    if(result.catch){g.catches++;pickup(g)}
    else if(result.ground){item.mode='floor';state(g,'recover','fetch')}
  }else if(final){
    if(!g.walking){
      track(g,dt)
      if(d.age>=.94){
        // If she was automatically looking down at the sploot, retain
        // that framing until she catches up. Manual pitch always wins.
        g.levelAfterSploot=g.auto&&!g.quiet
        g.walking=true;g.auto=false
        if(g.land.pass)g.revealed=true
        g.fx.unlock()
      }
    }
    if(g.walking&&item.requested&&stage==='sploot')return bring(g)
    if(g.walking&&distance(g.pos,d.pos)<1.58){
      if(stage==='sploot'){state(g,'found');g.fx.hint('“Leave it” lets the ring go',4)}
      if(stage==='done')g.startWalk()
    }
  }
}

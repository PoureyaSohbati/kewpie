// Kewpie's three presents share the real snow, dog, hands and controls.
// While a game is active the camera stays with the toy. The sky doorway
// only listens again once we return to the walk.
import {along,bearing,between,clamp,damp,distance,mix,ramp,smooth,wrap} from './land.js'
import {navigate} from './walk.js'
import {disarm,join} from './gaze.js'
import {projectile,advanceShot} from './flight.js'
import {grasp,tugStep,yieldGrip} from './tug.js'
import {V,quat} from './shapes.js'
import {jumpEnd} from './jump.js'

import {boxDistance,parcels,parcelFor} from './christmas.js'

export function byTree(g){
  return !!g.gaze&&g.section==='S10'&&!g.gaze.assist&&!g.gaze.hold&&
    !g.creative&&!g.beach&&!g.snow&&g.land.radius(...g.pos)<6.25
}

function clearToy(g){
  yieldGrip(g)
  g.dog.carry=g.dog.brace=g.dog.leap=g.dog.biteLow=null
  g.tug=g.tugSocket=g.grasp=g.shot=g.item=null
  g.auto=false
}

export class Playtime {
  constructor(g,direct=false){
    this.g=g
    const l=g.land,d=g.dog
    this.front=bearing(l.at(l.end),l.tree)
    this.seat=along(l.tree,this.front,-(boxDistance+.85))
    // Throw away from the parcels and across the open side of the snow.
    this.yaw=this.front-1.73
    this.home=along(this.seat,this.yaw-.11,1.67)
    this.rest=along(along(l.tree,this.front,-1.42),this.front-Math.PI/2,1.6)
    this.start={pos:g.pos.slice(),yaw:g.yaw,pitch:g.pitch,height:g.eyeHeight,low:g.crouched}
    this.cut=direct||g.quiet||!l.clear(g.pos,this.seat,.18)||Math.abs(wrap(g.yaw-this.front))>1.25
    disarm(g)
    g.gaze=null;g.playtime=this
    g.goal=g.points=g.gait=g.afterJump=null
    g.velocity=[0,0];g.speed=g.silence=g.stance=g.skyBlend=0
    g.auto=g.stay=g.crouched=false
    g.stroke=3;g.night=g.targetNight=1;g.revealed=true
    this.age=direct?.94:0
    this.opened=-1;this.openedAt=Infinity;this.noticeUntil=0
    this.rounds=0
    this.phase('choose','come')
    this.dogView=0
    this.view=along(l.tree,this.front,-4.14)
    if(this.mine>=0&&g.openGift===this.mine){
      this.opened=this.mine;this.openedAt=-1
      this.returnView=this.start
    }else if(direct){
      g.pos=this.seat.slice();g.poseHeight=.78;g.yaw=this.front;g.pitch=-.526
      d.pos=this.rest.slice();d.yaw=d.targetYaw=bearing(d.pos,g.pos)
    }
    g.fx.hint('');g.fx.toast('')
  }
  phase(name,clip){
    this.stage=name;this.t=0;this.route=null
    if(clip)this.g.dog.do(clip)
  }
  cue(hz,level=.08,duration=.19,delay=0){
    this.g.fx.sound.puff(hz,level,duration,delay)
  }
  get tuggable(){return this.stage==='tug'}
  get label(){
    if(this.tuggable)return this.g.tug?.active?'Tugging…':'Hold to tug'
    return ({ready:'Throw ball',offer:'Take ball',invite:'Offer duck',scoop:'Pick up with bag',clean:'Back to presents'})[this.stage]||''
  }
  get prompt(){
    const s=this.stage
    if(s==='choose'){
      if(this.age<this.noticeUntil)return this.notice
      if(this.unwrapped)return this.t>1.1&&!this.inReach?'Kewpie is coming back…':''
      if(this.opened>=0)return 'Unwrapping…'
      if(this.mine>=0)return 'For '+parcels[this.mine].name
      if(this.g.playerName)return 'No matching name tag'
      return 'Find your present'
    }
    if(s==='ready')return 'Swipe to throw or tap the ball'
    if(s==='offer')return 'Take the ball from Kewpie'
    if(s==='tug')return this.g.tug?.active?'Pull side to side':'Grab the duck and pull'
    if(s==='invite')return 'Give Kewpie the other end'
    if(s==='scoop')return 'Pick up the poop with the bag'
    if(s==='clean')return 'All clean!'
    return ''
  }
  get mine(){
    const name=this.g.playerName||''
    if(name!==this.lastName){this.lastName=name;this.match=parcelFor(name)}
    return this.match
  }
  get unwrapped(){
    return this.opened>=0&&this.opened===this.mine&&this.age-this.openedAt>=.76
  }
  get visiting(){return this.stage==='choose'&&this.unwrapped}
  get spot(){
    // Leave the player's own gift beside Kewpie, within tapping distance.
    return along(along(this.g.land.tree,this.front,-2.46),this.front+Math.PI/2,this.opened===0?.34:-.34)
  }
  get inReach(){
    const d=this.g.dog
    return this.visiting&&this.dogView>.91&&distance(d.pos,this.spot)<.1&&d.pace<.2
  }
  get canTake(){
    const d=this.g.dog
    return this.unwrapped&&(!this.returnView||this.t>.87)&&!(d.id==='jump'&&d.age<jumpEnd)
  }
  lid(i){
    if(i!==this.opened||i!==this.mine)return 0
    return smooth(.02,.71,this.age-this.openedAt)
  }
  choose(i,hand=i===2?0:1){
    if(this.stage!=='choose'||this.g.giftsLoading)return false
    if(!parcels[i]||i!==this.mine){
      this.notice=this.g.playerName?(parcels[i]?'Only '+parcels[i].name+' can open this box':'No matching name tag'):'Enter your name to open your box'
      this.noticeUntil=this.age+1.9
      this.cue(387,.042,.12)
      return false
    }
    this.noticeUntil=0
    if(this.opened!==i){
      this.opened=i
      this.openedAt=Math.max(.83,this.age)
      this.g.openGift=i
      for(let j=0;j<3;j++)this.cue(1250+710*j,.063,.28,j*.116)
      return true
    }
    if(!this.canTake)return false
    const g=this.g
    this.kind=parcels[i].item;this.choice=i
    g.stroke=3
    this.startView=this.dogView
    this.fromMeet={pos:g.pos.slice(),height:g.eyeHeight,pitch:g.pitch}
    this.returnView=this.pendingTrick=null
    this.hand=hand===0?0:1
    this.turned=0;this.bag=0;this.waste=null
    this.anchor=null;this.bring=0
    g.hand=this.hand
    this.phase('take','come')
    this.cue(1450,.085,.27);this.cue(3480,.047,.28,.11)
    return true
  }
  back(){
    const g=this.g
    if(!this.kind){this.leave();return}
    clearToy(g)
    this.returnView={pos:g.pos.slice(),yaw:g.yaw,pitch:g.pitch,height:g.eyeHeight}
    this.dogView=0
    this.kind=null;this.waste=this.anchor=null
    this.bag=this.bring=0
    this.phase('choose','come')
    this.cue(1230,.056)
  }
  leave(){
    const g=this.g,s=this.start
    if(g.playtime!==this)return
    clearToy(g)
    g.stroke=3
    g.playtime=null
    g.pos=s.pos;g.pitch=s.pitch;g.yaw=s.yaw
    g.poseHeight=g.config.eyeHeight;g.crouched=s.low;g.stance=+s.low
    g.silence=g.skyBlend=0;g.velocity=[0,0];g.speed=0
    g.walk.route=null;g.walk.mode='summit';g.walk.time=0
    g.veil=0;g.hand=1;g.fx.hint('');g.fx.toast('')
    join(g)
  }
  action(power=.67,aim=0){
    const g=this.g
    switch(this.stage){
      case 'choose':return this.choose(this.mine)
      case 'ready':
        this.power=clamp(power);this.aim=clamp(aim,-.46,.46)
        this.phase('swing','fetch')
        return true
      case 'offer':
        this.origin=g.muzzle?.slice()
        g.dog.carry=null
        this.phase('takeBack','listen')
        this.cue(691)
        return true
      case 'tug':return grasp(g,'tap',this.hand)
      case 'invite':this.phase('approach','come');return true
      case 'scoop':
        this.phase('bagging')
        this.cue(3890,.081,.32);this.cue(1870,.095,.28,.33)
        return true
      case 'clean':this.back();return true
    }
    return false
  }
  command(id){
    const g=this.g
    if(this.visiting&&['pet','tilt','sit','listen','down','jump','come'].includes(id)){
      const d=g.dog
      if(d.id==='jump'&&d.age<jumpEnd)return false
      if(!this.inReach){this.pendingTrick=id;return true}
      if(id==='pet'){
        g.stroke=0
        d.glad=.9
        this.cue(570,.037,.18)
      }
      return d.do(id==='come'?'listen':id)
    }
    if(id==='tilt'&&['choose','ready','tug','invite','clean','offer','scoop'].includes(this.stage))return g.dog.do(id)
    if(id==='leaveIt'){
      if(this.tuggable){
        clearToy(g);this.phase('invite','listen');return true
      }
      if(this.stage==='offer')return this.action()
    }
    if(id==='letsGo'){this.leave();return true}
    return false
  }
  gesture({id,values:v,side}){
    const grab=id==='grip'||id==='pinch'
    if(this.visiting){
      if(id==='stroke'&&this.g.stroke>1.65)return this.command('pet')
      if(grab)return this.choose(this.mine,side)
    }
    if(this.stage==='choose'&&grab)return this.choose(v.x<-.23?0:v.x>.23?2:1,side)
    if(this.tuggable){
      if(grab){this.hand=side;grasp(this.g,'hands',side,v)}
      else if(id==='open'&&this.g.tug?.side===side)yieldGrip(this.g,'hands')
    }else if(this.stage==='ready'&&id==='toss'&&side===this.hand){
      this.action(v.peakSpeed/13,.61*v.dx)
    }else if(grab&&['offer','invite','scoop'].includes(this.stage)||id==='scoop'&&this.stage==='scoop')this.action()
  }
  go(target,speed,dt,tolerance=.055){
    return navigate(this.g,target,speed,dt,tolerance,this)
  }
  look(yaw,pitch,height,dt,tau=.19){
    const g=this.g,k=g.quiet?1:damp(dt,tau)
    g.yaw+=wrap(yaw-g.yaw)*k
    g.pitch=mix(g.pitch,pitch,k)
    g.poseHeight=mix(g.poseHeight,height,k)
  }
  visit(dt){
    const g=this.g,d=g.dog
    const from=this.returnView||{pos:this.seat,yaw:this.front,pitch:-.526,height:.78}
    const k=g.quiet?1:this.returnView?smooth(0,1.03,this.t):smooth(.71,1.76,this.age-this.openedAt)
    this.dogView=k
    g.pos=between(from.pos,this.view,k)
    g.yaw=from.yaw+wrap(this.front-from.yaw)*k
    g.pitch=mix(from.pitch,-.259,k)
    g.poseHeight=mix(from.height,.89,k)
    if(d.id==='jump'&&d.age<jumpEnd)return
    const spot=this.spot,away=distance(d.pos,spot)
    if(away>.055&&d.id!=='come')d.do('come')
    if(this.go(spot,mix(1.95,5.65,smooth(2.1,4.9,away)),dt,.055)){
      if(d.id==='come'||d.id==='jump')d.do('listen')
      d.face(g.pos)
    }
    if(this.pendingTrick&&this.inReach){
      const id=this.pendingTrick
      this.pendingTrick=null
      this.command(id)
    }
  }
  step(dt){
    const g=this.g,d=g.dog,s=this.stage
    this.t+=dt;this.time=g.time;this.age+=dt
    const t=this.t
    if(this.opened>=0&&this.opened!==this.mine){
      this.opened=-1;this.openedAt=Infinity
      g.openGift=null
      if(this.kind)this.back()
      this.dogView=0;this.pendingTrick=this.returnView=null
      this.age=0;this.cut=true
      return
    }
    if(s==='choose'){
      if(this.unwrapped){this.visit(dt);return}
      if(this.age<1.36){
        const k=this.cut?1:smooth(0,.93,this.age)
        g.pos=between(this.start.pos,this.seat,k)
        g.yaw=this.start.yaw+wrap(this.front-this.start.yaw)*k
        g.pitch=mix(this.start.pitch,-.526,k)
        g.poseHeight=mix(this.start.height,.78,k)
      }else this.look(this.front,-.526,.78,dt,.21)
      if(this.go(this.rest,2.7,dt,.12)){
        if(d.id!=='listen')d.do('listen')
        d.face(g.pos)
      }
      return
    }
    this.turned+=dt
    if(s==='take'){
      const k=g.quiet?Number(t>.59):smooth(.44,1.36,t)
      const approach=g.quiet?Number(t>.59):smooth(.36,1.28,t)
      g.pos=between(this.fromMeet.pos,this.seat,approach)
      this.dogView=this.startView*(1-approach)
      g.yaw=this.front+wrap(this.yaw-this.front)*(g.quiet?Number(t>.59):k)
      g.pitch=mix(this.fromMeet.pitch,this.kind==='duck'?-.48:-.30,k)
      g.poseHeight=mix(this.fromMeet.height,this.kind==='ball'?1.14:.91,k)
      const target=this.kind==='duck'?along(this.seat,this.yaw,1.185):this.home
      if(this.go(target,2.68,dt,.055))d.face(g.pos)
      if(t>1.38){
        if(this.kind==='ball')this.phase('ready','listen')
        if(this.kind==='duck')this.phase('approach','come')
        if(this.kind==='leash')this.phase('sniff','sniff')
      }
      return
    }
    if(this.kind==='ball')this.ball(dt)
    else if(this.kind==='duck')this.duck(dt)
    else this.leash(dt)
  }
  poseHand(i,wrist,rotation,frame,h){
    if(!this.kind)return
    const g=this.g,s=this.stage,t=this.t,sign=i?1:-1
    const take=s==='take'?smooth(0,.34,t):1
    const lift=s==='take'?smooth(.23,.85,t):1
    let k=take,z=.425,x=.45,y=-.68,curl=.59
    let rot=quat(-.72,-sign*1.86,sign*.5)
    let target=null,loop=null,reachWeight=0
    if(this.kind==='ball'){
      if(i!==this.hand)return
      const launch=s==='swing'?smooth(.09,.36,t):s==='flight'?1:0
      const draw=s==='swing'?ramp(0,.11,.12,.28,t):0
      k*=s==='flight'?1-smooth(.04,.53,t):s==='takeBack'?smooth(0,.24,t):
        ['take','ready','swing'].includes(s)?1:0
      z+=.153*launch-.071*draw
      x+=.23*draw-.45*launch;y+=.44*launch+.23*draw
      curl=.51-.42*launch
      rot=quat(-.34-1.21*launch,-sign*1.61,sign*.65)
      if(s==='takeBack'&&this.mouth){
        const tip=this.mouth.clone().add(V(.032*sign,-.069,.116))
        target=V(sign*z*frame*x,y*z*h,-z).lerp(tip,1-smooth(.17,.52,t))
      }
    }else if(this.kind==='duck'){
      if(i!==this.hand)return
      x=.42;y=-.68;z=.456;curl=.79
      if(this.lowerGrip&&(s==='tug'||s==='approach')){
        reachWeight=s==='tug'?1:smooth(.01,.32,t)
        loop=this.lowerGrip
      }
      rot=quat(-1.04,-sign*1.2,sign*.38)
    }else if(i===this.hand){
      // Hold the lead a little higher so the dispenser hangs freely.
      x=.625;y=-.70;curl=.82;z=.55
      if(s==='bagging'){
        const lift=ramp(0,.32,.81,1.25,t)
        x+=.16*lift;y+=.34*lift;z-=.135*lift
      }
      rot=quat(-.67,-sign*1.19,sign*.52)
    }else{
      if(!this.bag)return
      x=.32;y=-.56;z=.558;curl=.22
      const reach=s==='bagging'?ramp(.03,.46,.65,1.045,t):0
      const tied=s==='clean'?1:s==='bagging'?smooth(.67,1.21,t):0
      const pull=s==='scoop'?smooth(.03,.74,t):1
      k=s==='scoop'?smooth(0,.31,t):1
      z+=.051*tied;x+=.184*tied;y+=.32*tied;curl+=.48*tied+.56*reach
      target=V(sign*z*frame*x,y*z*h,-z)
      if(this.roll&&pull<1)target.lerp(this.roll.clone().add(V(.025*sign,-.058,.093)),1-pull)
      if(this.pickup&&reach)target.lerp(this.pickup.clone().add(V(0,-.018,.134)),reach)
      rot=quat(-1.29-reach*.42,-sign*.26,sign*.1).multiply(quat(0,Math.PI))
        .slerp(quat(-.71,-sign*.65,sign*.76),tied)
    }
    if(!k)return
    target??=V(sign*z*frame*x,y*z*h,-z)
    if(s==='take'&&this.boxGrip)target.lerp(this.boxGrip.clone().add(V(sign*.031,-.044,.135)),1-lift)
    wrist.lerp(target,k);rotation.slerp(rot,k)
    if(this.kind==='leash'&&i!==this.hand)this.freeRotation=rotation.clone()
    return {curl:curl*k,tracking:1-k,loop,reach:reachWeight,oppose:.86*curl*k}
  }
  ball(dt){
    const g=this.g,d=g.dog,s=this.stage,t=this.t
    if(d.leap!=null&&s!=='flight'){
      d.leap+=dt
      if(d.leap>.47)d.leap=null
    }
    if(s==='ready'||s==='takeBack'||s==='swing'){
      this.look(this.yaw,-.30,1.14,dt)
      if(this.go(this.home,2.32,dt))d.face(g.pos)
      if(s==='takeBack'&&t>.54)this.phase('ready')
      if(s==='swing'&&t>.326){
        const p=along(g.pos,this.yaw,.6)
        const origin=g.grasp?.slice()||[p[0],g.height(...p)+1.08,p[1]]
        const shot=projectile(g,'ball',origin,this.hand,this.power,this.aim)
        if(!shot){this.phase('ready','listen');return}
        g.shot=shot
        g.item={kind:'ball',mode:'flight',p:origin}
        this.phase('flight','fetch')
        this.cue(1560,.096,.26)
        this.rounds++
      }
      return
    }
    if(s==='flight'){
      const shot=g.shot,result=advanceShot(g,shot,dt)
      const p=g.item.p=result.p
      const h=p[1]-g.height(...g.pos)-1.14
      const a=Math.atan2(h-.24,Math.max(1.8,distance(g.pos,[p[0],p[2]])))
      this.look(shot.yaw,clamp(a,-.32,.51),1.14,dt,.125)
      if(result.catch)this.catchBall(true)
      else if(result.ground){
        this.landing=p
        this.phase('bounce')
        this.cue(335,.11,.153);this.cue(416,.057,.12,.36)
      }
      return
    }
    this.look(bearing(g.pos,d.pos),Math.atan2(-.64,Math.max(1.57,distance(g.pos,d.pos))),1.04,dt,.125)
    if(s==='bounce'){
      // Two diminishing rebounds on packed snow. Never roll through a rock.
      const start=[this.landing[0],this.landing[2]]
      const u=clamp(t/.61),roll=.39*(2*u-u*u)
      const end=along(start,g.shot.yaw,roll)
      const xz=g.land.clear(start,end,.24)?end:start
      const h=t<.38?4.9*t*(.38-t):Math.max(0,4.9*(t-.38)*(.61-t))
      g.item.p=[xz[0],g.height(...xz)+.063+h,xz[1]]
      if(distance(xz,d.pos)>.54)this.go(xz,4.8,dt,.52)
      else d.face(xz)
      if(t>.56&&distance(xz,d.pos)<.59)this.phase('bite','getRing')
      else if(t>3.8){
        // Assist a short throw that has come to rest against a bank.
        this.phase('takeBack','listen');this.origin=g.item.p;g.item=g.shot=null
      }
    }else if(s==='bite'&&t>.421)this.catchBall(false)
    else if(s==='turn'){
      if(t>.17)d.face(g.pos)
      if(t>.54)this.phase('return','carry')
    }else if(s==='return'){
      const near=along(g.pos,this.yaw,1.14)
      if(this.go(near,4.42,dt,.062)){
        this.phase('offer','listen')
        d.face(g.pos);this.cue(980,.051)
      }
    }else if(s==='offer')d.face(g.pos)
  }
  catchBall(air){
    const g=this.g
    this.air=air
    this.caught=g.time;this.origin=g.item.p.slice()
    g.item=g.shot=null
    g.dog.carry='ball'
    this.phase('turn','carry')
    this.cue(452,.104,.128)
  }
  duck(dt){
    const g=this.g,d=g.dog
    const near=along(g.pos,this.yaw,1.185)
    const compact=smooth(.78,.48,g.frameWidth??1)
    const offset=g.tug?.offset||0
    this.look(this.yaw+compact*(.045*(this.hand?1:-1)+.119*offset),-.48,.885,dt,.106)
    if(this.stage==='approach'){
      const arrived=this.go(near,2.85,dt,.022)
      if(arrived)d.face(g.pos)
      if(arrived&&this.t>.32&&Math.abs(wrap(bearing(d.pos,g.pos)-d.yaw))<.13){
        d.carry='duck'
        this.phase('tug','listen')
        this.cue(850,.054,.21)
      }
    }else d.face(g.pos)
    if(this.tuggable){
      g.timer=this.t
      tugStep(g,dt)
    }
  }
  leash(dt){
    const g=this.g,d=g.dog,t=this.t,s=this.stage
    const at=(x,z)=>along(along(g.pos,this.yaw,z),this.yaw+Math.PI/2,x)
    const spot=at(.034,1.53)
    if(s==='sniff'||s==='squat'||s==='moveAside')this.look(this.yaw,-.341,1.023,dt)
    if(s==='sniff'){
      const k=smooth(0,1.19,t)
      const goal=at(-.38+.414*k,1.66-.13*k-.104*Math.sin(k*Math.PI))
      this.go(goal,1.62,dt,.025)
      if(t>1.08)d.targetYaw=this.yaw+1.44
      if(t>1.62&&distance(spot,d.pos)<.084)this.phase('squat','squat')
    }else if(s==='squat'){
      d.targetYaw=this.yaw+1.44
      if(t>1.15&&!this.waste){
        this.waste=along(d.pos,d.targetYaw,-.367)
        this.deposited=g.time
        this.cue(290,.036,.146)
      }
      if(t>2.04)this.phase('moveAside','come')
    }else if(s==='moveAside'){
      const away=at(.474,1.97)
      if(this.go(away,1.46,dt,.038)){
        d.face(g.pos)
        this.phase('scoop','sit')
        this.cue(3540,.085,.31)
        this.cue(2530,.068,.19,.21)
      }
    }else{
      d.face(g.pos)
      const grab=s==='bagging'?ramp(0,.46,.67,1.38,t):0
      const ready=s==='scoop'?smooth(.03,.82,t):s==='bagging'?1-smooth(.55,1.55,t):0
      this.bag=s==='scoop'?smooth(.06,.78,t):1
      if(this.waste)this.pile=this.waste
      g.pos=between(this.seat,this.pile,.636*grab)
      const angle=bearing(this.seat,this.pile)
      const finish=s==='clean'?1:s==='bagging'?smooth(.94,1.58,t):0
      this.look(this.yaw+wrap(angle-this.yaw)*(.145*ready+.855*grab)+.207*finish,-.298-.108*ready-.331*grab,1-.18*ready-.33*grab,dt,.058)
      if(s==='bagging'){
        if(t>.55&&this.waste){
          this.waste=null
          this.cue(2760,.091,.27);this.cue(4170,.07,.25,.2)
        }
        if(t>1.55){
          this.phase('clean','listen')
          g.fx.sound.bark?.({volume:.18,pitch:1.1})
        }
      }
    }
  }
}

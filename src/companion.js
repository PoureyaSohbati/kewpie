// S03–S14 · Authored Kewpie pose clips. Every behaviour is selected through
// the table. Pure simulation in metres and seconds, independent of rendering.
import {clamp,damp,ramp,mix,smooth,bearing,distance,wrap,between,along} from './land.js'
import {strideLength} from './gait.js'
import {parkJump} from './jump.js'
const arc=(a,b,x)=>Math.max(0,1-(2*clamp((x-a)/(b-a))-1)**2)
const neutral={
  sit:0,down:0,sploot:0,crouch:0,sniff:0,ears:.32,
  brace:0,tension:0,rear:0,lift:0,twist:0,lean:0,tilt:0,jaw:.64,pitch:0,blink:0,turn:0,spin:0
}
function spring(u){
  return {crouch:ramp(-.43,-.245,-.175,-.034,u),rear:ramp(-.247,.008,.084,.45,u),
    lift:.204*arc(-.181,.293,u),jaw:1,pitch:.285*ramp(-.39,-.13,.094,.41,u),
    twist:ramp(.009,.212,.37,.56,u),spin:1.63*smooth(.01,.49,u),ears:.81}
}
const clips={
  scent_to_recognition:t=>({sniff:1-smooth(.26,1.22,t),ears:smooth(.31,1.1,t),
    tilt:.17*ramp(1.28,1.68,2.1,2.48,t),crouch:.74*ramp(2.15,2.62,2.71,2.99,t),jaw:.22}),
  gallop_bound_brake:t=>({lift:.122*arc(3.9,4.46,t),tilt:-.14*arc(3.9,4.46,t),
    crouch:.39*arc(4.46,4.96,t),ears:.9*arc(3.9,4.46,t),jaw:.86}),
  // She follows the player with small, staggered adjustments of the
  // ears, eyebrows and chin, occasionally closing her mouth to listen.
  pant_soft:t=>{
    const wait=ramp(2.43,3,3.78,4.46,t%8.6)
    return {jaw:.62-.487*wait+.04*Math.sin(t*2.2),ears:.34+.34*wait+.09*Math.sin(t*2.75),
      turn:.067*Math.sin(1.38*t),tilt:.043*Math.sin(2.13*t)-.043*wait,
      pitch:.032*Math.sin(3.19*t)+wait*.033}
  },
  gather_upright_twist_left_land:parkJump,
  tuck_hips_raise_tail:t=>{
    const k=ramp(.025,.53,1.46,1.98,t)
    return {squat:k,sit:.41*k,crouch:.27*k,turn:-.22*k,ears:.2,pitch:-.19*k,jaw:.15}
  },
  haunches_lower:()=>({sit:1,ears:.38}),
  forepaws_then_chest:()=>({down:1,jaw:.4}),
  settle_ears_forward:()=>({sit:1,ears:1,jaw:.24}),
  turn_trot_brake:()=>({ears:.3,jaw:.82}),
  still_mouth_one_ear_then_tilt:t=>({ears:.82,jaw:.083,tilt:.46*ramp(.08,.38,.94,1.34,t)}),
  close_eyes_lean_in:t=>({lean:ramp(0,.36,1.12,1.57,t),blink:ramp(.23,.41,.94,1.47,t),
    tilt:-.31*ramp(.04,.47,1.06,1.56,t),ears:.05,jaw:.38}),
  ear_flick_fix_turn:t=>({ears:1,jaw:.06,turn:.57*smooth(.18,.65,t),pitch:-.16}),
  dash_sniff_pick:()=>({jaw:.51}),
  soft_jaw_trot:()=>({jaw:.27}),
  chin_back_side_step:t=>({tilt:-.24,jaw:.23,turn:.39*ramp(.01,.2,.47,.9,t)}),
  plant_pull_yield:()=>({jaw:.25,ears:.4}),
  jaw_soften_lower:t=>({sniff:.6*smooth(0,.49,t),jaw:1}),
  nose_tracks_fall:t=>({sniff:.61*(1-smooth(.24,.97,t)),jaw:.42}),
  turn_chase:()=>({jaw:.71}),
  bite_or_pickup:t=>({sniff:ramp(-.12,.3,.47,.85,t),jaw:.72}),
  slide_belly_legs_straight_back:t=>({down:smooth(.05,.55,t),sploot:smooth(.22,.87,t),jaw:.24}),
  rise_check_back_lope:()=>({ears:.51}),
  turn_back_ears_listen:()=>({ears:.89,turn:-.13}),
  spring_chase:()=>({jaw:.73}),
  leap_close_blink:t=>({...spring(t-.51),spin:0,blink:ramp(.48,.56,.64,.75,t),jaw:1-smooth(.49,.63,t)}),
  sit_nose_to_sky:t=>({sit:1,ears:.6,pitch:.12+.99*smooth(.83,2.7,t),jaw:.19}),
  nose_low_weave:t=>({sniff:.92,turn:.32*Math.sin(t*4.1),jaw:.2}),
  take_loop:t=>({sniff:.56*ramp(0,.36,.55,.93,t),jaw:1-smooth(.24,.46,t),ears:.62}),
  carry_by_ribbon:()=>({ears:.58,pitch:.09,jaw:.28}),
  hold_out_gift:t=>({ears:.64,pitch:.08,jaw:.28,tilt:.108*Math.sin(t*1.7)}),
  gentle_lower:t=>({sniff:.65*smooth(0,.58,t),jaw:.78}),
  turn_sit_lean:t=>({sit:1,tilt:-.13,lean:.55,jaw:.18,pitch:.44}),
  soft_bark:t=>({jaw:ramp(.005,.064,.133,.31,t),ears:.49,tilt:-.06,pitch:.44+.19*arc(0,.34,t)})
}
const transient=new Set(['pet','tilt','bark'])
export class Companion {
  constructor(land,table,name='Kewpie'){
    this.name=name
    this.phaseOffset=name==='Kira'?1.823:0
    this.entries=new Map(table.entries.map(b=>[b.id,b]))
    for(const {clip} of this.entries.values())if(!clips[clip])throw Error('Missing animation '+clip)
    this.table=table;this.pos=land.sighting.slice()
    this.yaw=bearing(this.pos,land.clearing)
    this.targetYaw=this.yaw;this.age=0;this.stride=0;this.pace=0;this.race=0;this.speed=0
    this.spin=0;this.was=0;this.glad=0;this.rate={}
    this.pose={...neutral};this.visible=false;this.carry=null
    this.do(table.initial)
  }
  do(id){
    const row=this.entries.get(id)
    if(!row)return false
    this.hello=false
    if(transient.has(id)){
      if(this.overlay?.id===id)return false
      this.overlay={id,age:0,clip:clips[row.clip],duration:row.seconds||1.5}
    }else{
      // Transfer the current heading before changing clips. An interruption
      // cannot rewind the turn, even after the glance over her shoulder.
      if(this.id==='jump'){
        this.yaw=wrap(this.yaw-this.pose.spin)
        this.pose.spin=0
      }
      // Arriving is the happiest moment of a dog’s day.
      if(id==='listen'&&['runIn','come','cantReach','jump'].includes(this.id))this.glad=1
      this.id=id;this.age=0;this.clip=clips[row.clip];this.overlay=null
    }
    return true
  }
  face(point){
    if(distance(this.pos,point)>.035)this.targetYaw=bearing(this.pos,point)
  }
  move(pos,dt){
    const d=distance(pos,this.pos)
    if(d>.0005){
      // A single high-refresh step can be below the stationary look threshold.
      this.targetYaw=bearing(this.pos,pos)
      this.speed=d/dt
      this.stride=(this.stride+d/strideLength(this.speed))%1
      this.pos=pos
    }
  }
  chase(goal,speed,dt,tolerance=.05){
    const d=distance(this.pos,goal)
    if(d<=tolerance)return true
    // She turns before she goes: slower while she faces the wrong way, and
    // up to speed over the first stride instead of in a single frame.
    const off=Math.abs(wrap(bearing(this.pos,goal)-this.yaw))
    const ready=mix(.10,1,smooth(1.9,.5,off))
    const top=Math.max(1.1,this.was)+dt*24
    const step=Math.min(d,dt*Math.min(speed*ready,Math.sqrt(d*29),top))
    this.move(between(this.pos,goal,step/d),dt)
    return d-step<=tolerance
  }
  begin(dt){
    this.age+=dt;this.was=this.speed;this.speed=0
    if(this.overlay&&(this.overlay.age+=dt)>=this.overlay.duration)this.overlay=null
  }
  end(dt,g){
    const {pose:p,age,id}=this
    const t=g.time+this.phaseOffset,params=this.clip(age)
    const goal={...neutral,...params}
    if(this.name==='Kira'&&id==='listen'){
      goal.tilt+=.141*ramp(.23,.7,2.28,2.94,age%7.12)
      goal.ears+=.13*Math.sin(t*2.41)
      goal.jaw+=.027
    }
    if(this.hello&&id==='listen'&&!g.quiet){
      // A quick play bow, then lift one ear and wait for a hand.
      const bow=ramp(0,.29,.39,.75,age)
      goal.crouch+=.81*bow
      goal.sniff+=.31*bow
      goal.ears=.15+.7*smooth(.37,.95,age)
      goal.tilt=.32*ramp(.41,.89,1.48,2.25,age)
      goal.jaw=.73-.27*bow
      goal.lean=.18*bow
      if(age>2.35)this.hello=false
    }
    if(this.overlay){
      Object.assign(goal,this.overlay.clip(this.overlay.age))
      if(this.name==='Kira'&&this.overlay.id==='tilt')goal.tilt*=-.91
    }
    const speedAlong=smooth(.04,1.4,this.speed)
    this.pace=mix(this.pace,speedAlong,damp(dt,.065))
    this.race=mix(this.race,smooth(1.65,4.4,this.speed),damp(dt,.088))
    // Turning builds up and dies away. The rate limits are a quick dog’s.
    const left=wrap(this.targetYaw-this.yaw),quick=mix(5.4,7.4,speedAlong)
    const want=clamp(left*(8.5+3*speedAlong),-quick,quick)
    this.spin+=clamp(want-this.spin,-dt*52,dt*52)
    this.yaw+=Math.abs(this.spin*dt)>Math.abs(left)&&this.spin*left>0?left:this.spin*dt
    const near=distance(this.pos,g.pos)
    const look=['watch','listen','sit','stay','down','jump','come','keep','tug','offerGift','drop','leaveIt','sploot','wait'].includes(id)
    if(look){
      const eye=Math.atan2(g.eyeHeight-.63,Math.max(.26,near-.41))
      goal.pitch+=clamp(eye*.83,.05,.96)*(1-this.pace*.94)*(1-goal.sniff)
      goal.turn+=clamp(wrap(this.yaw-bearing(this.pos,g.pos)),-.87,.87)*.85*(1-this.pace)
    }
    if(id==='runIn')goal.pitch+=.58*smooth(3.84,4.9,age)
    if(this.brace){
      const b=this.brace
      if(b.prone){goal.down=1-b.k;goal.sploot=1-b.k}
      goal.brace=b.k;goal.tension=b.amount
      const angle=(b.prone?-.52:.4)*b.k
      goal.spin=angle;goal.turn-=angle
      goal.crouch=0
      goal.tilt+=b.side*.81
      goal.turn+=b.side
      goal.pitch+=b.pitch-.03*b.amount
      goal.ears+=.37*b.amount
    }
    if(this.carry)goal.jaw=this.carry==='ball'?.6:this.carry==='duck'?.37:.28
    if(this.biteLow)goal.sniff=Math.max(goal.sniff,this.biteLow)
    if(this.leap!=null){
      const jump=spring(this.leap)
      jump.spin=0
      Object.assign(goal,jump)
      if(this.carry)goal.jaw=.25
    }
    goal.pitch-=.71*goal.sniff
    for(const k of Object.keys(neutral)){
      // Eased at both ends. Getting down or up takes most of a second.
      const time={sit:.36,down:.44,sploot:.34,pitch:.17,turn:.17,tilt:.15,lean:.2,sniff:.13,crouch:.11,ears:.10,blink:.05,jaw:.075}[k]??.10
      const w=2/time,n=w*dt,e=1/(1+n+.48*n*n+.235*n*n*n),gap=p[k]-goal[k],v=((this.rate[k]||0)+w*gap)*dt
      this.rate[k]=((this.rate[k]||0)-w*v)*e
      p[k]=goal[k]+(gap+v)*e
    }
    // The jump's contacts have their own timing curves. Filtering them
    // here would leave her rotating after her first paw touches the field.
    p.squat=goal.squat||0
    p.jumpAt=id==='jump'?age:-1
    if(id==='jump'){
      p.lift=goal.lift
      p.rear=goal.rear
      p.spin=goal.spin
      p.crouch=goal.crouch
      p.down*=1-smooth(0,.26,age)
      p.sit*=1-smooth(0,.26,age)
      for(const k of ['lift','rear','spin','crouch','down','sit'])this.rate[k]=0
    }
    p.breath=Math.sin(3.8*t);p.wag=Math.sin(t*(9+this.pace*4))*(id==='lean'||id==='gaze'?.22:1)
    if(p.squat)p.wag*=1-.94*p.squat
    if(this.overlay?.id==='pet')this.glad=Math.max(this.glad,.75)
    this.glad=Math.max(0,this.glad-dt*.17)
    p.joy=smooth(.1,.7,this.glad)*(1-p.down)*(1-.65*p.sit)*(1-this.pace)*smooth(4.5,2.5,near)*(this.carry||g.quiet?0:1)
    p.shut=Math.max(p.blink,ramp(3.87,3.93,3.96,4.08,t%4.15))
    p.a=this.stride*2*Math.PI;p.race=this.race;p.pace=this.pace
    p.strideLength=strideLength(this.speed)
    p.pant=this.carry?0:Math.max(0,p.jaw-.49)*.27*Math.sin(t*23)
  }
}

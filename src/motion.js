// How Kewpie moves. The game says where she is, which way she faces and
// what she’s doing. This works out the body that gets her there: feet that
// plant and stay planted, legs with bones of a fixed length, a back that
// rounds and stretches, and a head that leads. Distances in metres, in her
// own space: +Z to her nose, +Y up, and her left side on +X.
import * as T from '../lib/three.module.min.js'
import {V,quat} from './shapes.js'
import {clamp,mix,smooth,damp,wrap} from './land.js'
import {extra} from './spine.js'
import {gaitFor,between,trunk,limb,strideLength,dutyAt,arc,swing,stepping} from './gait.js'

const {sin,cos,PI,abs,hypot,sqrt,max,min,atan2}=Math
const deg=PI/180,X=V(1,0,0),Y=V(0,1,0),Z=V(0,0,1)
const turnX=a=>new T.Quaternion().setFromAxisAngle(X,a)
const turnY=a=>new T.Quaternion().setFromAxisAngle(Y,a)
// A value that hurries, then settles, without a jolt at either end.
class Ease{
  constructor(x=0,v=0){this.x=x;this.v=v}
  to(goal,time,dt){
    const w=2/time,k=w*dt,e=1/(1+k+.48*k*k+.235*k*k*k),d=this.x-goal,t=(this.v+w*d)*dt
    this.v=(this.v-w*t)*e
    this.x=goal+(d+t)*e
    return this.x
  }
  set(x){this.x=x;this.v=0}
}
// Slow, uneven drift. Three waves that never line up.
const drift=(t,k)=>.5*sin(t*.83+k*2.1)+.31*sin(t*1.37+k*4.7)+.19*sin(t*2.29+k*1.3)

export class Mover{
  constructor(bind){
    this.bind=bind
    this.p=bind.map(v=>v.clone());this.q=bind.map(()=>new T.Quaternion())
    this.legs=[7,11,15,19].map((k,i)=>{
      const b=bind.slice(k,k+4),hind=i%2===1
      return {k,i,hind,sign:i<2?-1:1,b,
        long:[b[0].distanceTo(b[1]),b[1].distanceTo(b[2]),b[2].distanceTo(b[3])],
        pastern:atan2(b[3].z-b[2].z,b[2].y-b[3].y),tilt:atan2(b[3].z-b[0].z,b[0].y-b[3].y),
        at:V(),from:V(),yaw:0,fromYaw:0,down:true,u:1,stance:0,bend:0,wait:0,high:0,phase:0,load:1,
        paw:b[3].clone(),pawYaw:0,toes:0,angle:0}
    })
    this.neck=[bind[1].distanceTo(bind[extra.nape]),bind[extra.nape].distanceTo(bind[3])]
    this.neckUp=atan2(bind[3].y-bind[1].y,bind[3].z-bind[1].z)
    this.air=0;this.winded=0;this.flank={value:0}
    this.last=-1;this.phase=0;this.gait=0;this.kind=0
    this.speed=new Ease();this.turn=new Ease();this.push=new Ease()
    this.v=V();this.pos=V();this.heading=0;this.going=0;this.landings=0
    this.look=new Ease();this.bend=new Ease();this.lean=new Ease();this.low=new Ease();this.wiggle=new Ease()
    this.ears=[{x:V(),v:V()},{x:V(),v:V()}];this.earAt=[V(),V()]
    this.inverse=new T.Matrix4()
  }
  // Another part of the rig has placed her paws. Take over from there.
  stand(p,world){
    for(const l of this.legs){
      l.at.copy(p[l.k+3]).applyMatrix4(world)
      l.down=true;l.u=1;l.wait=0;l.yaw=this.heading
    }
    this.fresh=true
  }
  mouth(out){return out.set(0,-.012,.053).applyQuaternion(this.q[6]).add(this.p[6])}

  // Where a paw belongs when she’s simply standing, sitting or lying.
  place(l,d,out){
    const {sit,down,sploot:flat}=d
    out.copy(l.b[3])
    const narrow=mix(1,.52,this.fast||0)
    if(l.hind){
      out.x=l.sign*mix(mix(abs(out.x)*mix(1,narrow,this.going),.125,sit),.128,down)
      out.z=mix(mix(out.z,-.085,sit),-.105,down)
      if(flat){out.x=mix(out.x,l.sign*.135,flat);out.z=mix(out.z,-.600+.022*l.sign,flat)}
    }else{
      out.x=l.sign*mix(mix(abs(out.x)*mix(1,narrow,this.going),.072,sit),.088,down)
      out.z=mix(mix(out.z,.150,sit),.392+.018*l.sign,down)
    }
    return out
  }

  pose(d,s,time,world,height,dog,g,taken=0){
    const {p,q,bind}=this,e=world.elements
    let dt=time-this.last
    const x=e[12],y=e[13],z=e[14],heading=atan2(e[8],e[10])
    const floor=height||((a,b)=>g.height(a,b))
    const moved=hypot(x-this.pos.x,z-this.pos.z)
    const jumped=this.last<0||dt<0||dt>.2||moved>9.5*dt+.12
    this.last=time
    this.inverse.copy(world).invert()
    if(jumped)this.settle(d,world,floor,heading,x,y,z)
    else if(dt>0)this.sense(d,dt,x,y,z,heading,moved,taken)
    if(dt<0||dt>.2)dt=0
    if(jumped)dt=0
    if(dt>0||jumped)this.step(d,dt,world,floor,heading)
    this.body(d,s,time,dt,dog,g,world)
    return this
  }
  settle(d,world,floor,heading,x,y,z){
    this.pos.set(x,y,z);this.heading=heading;this.v.set(0,0,0)
    this.speed.set(0);this.turn.set(0);this.push.set(0);this.bend.set(0);this.lean.set(0);this.low.set(0)
    this.going=0;this.fast=0
    const a=V()
    for(const l of this.legs){
      l.at.copy(this.place(l,d,a)).applyMatrix4(world)
      l.at.y=floor(l.at.x,l.at.z)
      l.down=true;l.u=1;l.wait=0;l.yaw=heading
    }
    for(const ear of this.ears){ear.x.set(0,0,0);ear.v.set(0,0,0)}
    this.unset=true
  }
  // Read her speed, her turn and how hard she’s pushing off or braking.
  sense(d,dt,x,y,z,heading,moved,taken){
    const k=damp(dt,.045)
    this.v.x+=((x-this.pos.x)/dt-this.v.x)*k
    this.v.z+=((z-this.pos.z)/dt-this.v.z)*k
    const before=this.speed.x
    const speed=this.speed.to(moved/dt,.09,dt)
    this.push.to(clamp((speed-before)/dt,-16,14),.13,dt)
    this.turn.to(clamp(wrap(heading-this.heading)/dt,-8,8),.09,dt)
    this.pos.set(x,y,z);this.heading=heading
    // Turning on the spot is walking too: her paws are a foot from the middle.
    const effort=max(speed,abs(this.turn.x)*.24)
    this.effort=effort
    const still=1-smooth(.02,.2,d.sit+d.down+d.sploot)
    const want=smooth(.07,.34,effort)*max(still,smooth(.3,1,speed))
    this.going+=clamp(want-this.going,-dt*5.2,dt*8.5)
    this.fast=smooth(1.2,5.6,speed)
    this.kind=gaitFor(speed,this.kind)
    this.gait+=clamp(this.kind-this.gait,-dt/.24,dt/.24)
    this.phase=(this.phase+effort/strideLength(effort)*dt)%1
  }
  step(d,dt,world,floor,heading){
    const speed=this.speed.x,effort=this.effort||0
    const duty=dutyAt(effort),rate=effort/strideLength(effort)
    const at=between(this.gait,'at'),flip=between(this.gait,'flip')
    const moving=this.going>.12&&effort>.09
    const air=smooth(.008,.05,d.lift||0)
    const slide=max(d.down,d.sploot,smooth(.45,1,d.sit))
    const n=V(),goal=V(),fx=sin(heading),fz=cos(heading)
    for(const l of this.legs){
      this.place(l,d,n)
      l.wait+=dt
      const phase=((this.phase-at[l.i])%1+1)%1
      l.phase=phase
      const last=l.at.clone()
      const aim=(ahead,reach)=>{
        // Where the body will be when this foot lands, and half a stance on.
        const turn=clamp(this.turn.x*ahead,-.7,.7),a=heading+turn,c=cos(a),t=sin(a)
        const go=ahead+reach
        goal.set(this.pos.x+this.v.x*go+n.x*c+n.z*t,0,this.pos.z+this.v.z*go-n.x*t+n.z*c)
        // A tight turn on the spot swings the paws round as well.
        l.aimYaw=a+clamp(this.turn.x*reach,-.3,.3)
        return goal
      }
      const air2=(1-duty)/max(rate,.5)
      if(l.down){
        let lift=false,settle=false
        if(moving){
          const due=phase>=duty&&l.wait>max(.04,.4*duty/max(rate,.5))
          // Never drag a paw that has been left behind.
          const back=(l.at.x-this.pos.x)*fx+(l.at.z-this.pos.z)*fz-n.z
          const side=(l.at.x-this.pos.x)*fz-(l.at.z-this.pos.z)*fx-n.x
          const late=hypot(back,1.4*side)>.27&&l.wait>.06
          lift=due||late
          l.left=due?max(.07,(1-phase)/max(rate,.5)):clamp(air2*.8,.13,.24)
        }else if(slide<.04){
          // She shifts one foot at a time to stand square again.
          aim(0,0)
          const off=hypot(goal.x-l.at.x,goal.z-l.at.z),twist=abs(wrap(l.yaw-heading))
          const mate=this.legs[(l.i+2)%4],near=this.legs[l.i^1]
          if((off>.05||twist>.42)&&mate.down&&(near.down||near.u>.6)&&l.wait>.07&&mate.wait>.05){lift=settle=true;l.left=.25}
        }
        if(air>.5){lift=true;settle=false;l.left=.3}
        if(lift){
          l.down=false;l.u=0;l.from.copy(l.at);l.fromYaw=l.yaw;l.wait=0
          l.settle=settle;l.flip=settle?.5:flip;l.eased=this.going;l.base=l.high;l.duty=duty
        }else if(slide>.04){
          // Lying down or sitting, she walks her paws out along the ground.
          aim(0,0)
          const k=damp(dt,.085),off=hypot(goal.x-l.at.x,goal.z-l.at.z)
          l.at.x+=(goal.x-l.at.x)*k;l.at.z+=(goal.z-l.at.z)*k
          l.yaw+=wrap(heading-l.yaw)*k
          l.high+=(.030*smooth(.01,.09,off)*(1-d.sploot)-l.high)*damp(dt,.04)
        }else l.high*=1-damp(dt,.03)
      }
      if(!l.down){
        // Time left before it lands. The rhythm of the gait sets it, and a
        // change of pace stretches or hurries the step she’s already taking.
        if(!l.settle&&moving&&phase>=duty)l.left=max(.02,min(l.left+dt*.4,(1-phase)/max(rate,.5)))
        else if(!moving)l.left=min(l.left,.17)
        if(air>.5)l.left=max(l.left,.1)
        const part=min(1,dt/max(l.left,.001))
        l.u+=(1-l.u)*part;l.left=max(0,l.left-dt)
        if(l.u>.9985)l.u=1
        l.duty+=(duty-l.duty)*damp(dt,.06)
        if(l.settle)aim(l.left,0)
        else aim(l.left,.5*duty/max(rate,.6))
        const k=l.settle?swing(l.u):stepping(l.u,l.duty)
        l.at.x=mix(l.from.x,goal.x,k);l.at.z=mix(l.from.z,goal.z,k)
        l.yaw=l.fromYaw+wrap(l.aimYaw-l.fromYaw)*swing(l.u)
        const lift=l.settle?mix(.030,.045,smooth(.05,.2,hypot(goal.x-l.from.x,goal.z-l.from.z))):between(this.gait,l.hind?'hind':'fore')
        l.high=lift*arc(l.u)+l.base*(1-smooth(0,.4,l.u))
        if(l.u>=1&&air<.5){
          l.down=true;l.wait=0
          if(this.going>.2)this.landings++
        }
      }
      l.at.y=floor(l.at.x,l.at.z)
      // Angles of the wrist or hock and of the toes, through this step.
      // How far through the step. A paw that’s down a touch early waits at
      // the start of its stance for the rhythm to catch up.
      if(l.down)l.stance+=((phase<duty?phase/duty:l.wait<.6*duty/max(rate,.5)?0:1)-l.stance)*damp(dt,.016)
      else l.stance=0
      const k=l.down?clamp(l.stance):clamp(l.u)
      const a=limb(l.hind,l.down&&moving,l.down?moving?k:0:k,l.flip??flip,duty)
      const rest=l.hind?1:32
      const w=l.down?this.going:l.settle?sin(PI*l.u)**.8:mix(l.eased,1,smooth(0,.3,l.u))*mix(1,this.going,smooth(.7,1,l.u))
      const angle=mix(0,a.pastern-rest,w)*deg,toes=mix(0,a.toes,w)*deg
      const quick=damp(dt,.012)
      l.angle+=((l.down&&!moving?0:angle)-l.angle)*quick
      l.toes+=((l.down&&!moving?0:toes)-l.toes)*quick
      l.load=l.down?(moving?1-smooth(.86,1,k):1):smooth(.72,1,l.u)*(l.settle?.6:1)
      l.speed=dt?hypot(l.at.x-last.x,l.at.z-last.z)/dt:0
    }
  }

  body(d,s,time,dt,dog,g,world){
    this.dt=dt
    const {p,q,bind,legs}=this
    const go=this.going,speed=this.speed.x
    const w=trunk(this.gait,this.phase,speed)
    const {sit,down,sploot:flat,crouch,sniff}=d
    const rest=1-max(sit,down,flat),calm=(1-go)*(1-taken(d))
    const accel=this.push.x*(1-max(sit,down))
    // A dog turns nose first, then the ribs, then the hips.
    const bend=this.bend.to(clamp(this.turn.x*mix(.19,.085,smooth(1.5,5,speed)),-.72,.72)*rest,.10,dt)
    const lean=this.lean.to(clamp(-speed*this.turn.x/9.8*.62,-.34,.34),.12,dt)
    // Aussies greet with the whole back end.
    const joy=this.wiggle.to(clamp(d.joy||0),.35,dt)
    const wag=sin(time*20.4)*joy
    const sway=.007*drift(time*.55,1)*calm*rest,shift=.006*drift(time*.47,3)*calm*rest

    const hip=bind[0].clone(),chest=bind[1].clone()
    hip.y+=go*(w.hip-between(this.gait,'sink'))
    chest.y+=go*(w.chest-between(this.gait,'sink')*.8)
    hip.x+=go*w.side+sway-.030*wag;chest.x+=.4*go*w.side+.4*sway+.011*wag
    hip.y-=.10*crouch*(1-down)+.0045*abs(sway)*60*.2;chest.y-=.085*crouch*(1-down)
    hip.z-=.030*crouch
    // Pushing off she sinks behind, braking she sits back over her hocks.
    const go2=clamp(accel/11,0,1),stop=clamp(-accel/12,0,1)
    hip.y-=.030*go2+.052*stop;hip.z+=.012*go2+.018*stop
    chest.y+=.006*go2-.004*stop;chest.z+=.030*go2-.045*stop
    // Sitting: the rump goes down behind her feet and her chest comes up.
    // Down: the elbows reach the ground before the hips do.
    const fore=smooth(0,.72,down),rear=smooth(.28,1,down)
    hip.lerp(V(0,.158,-.262),sit);chest.lerp(V(0,.418,.022),sit)
    hip.lerp(V(.030*(1-flat),.150,-.232),rear);chest.lerp(V(.006,.248,.142),fore)
    if(flat){hip.y=mix(hip.y,.132,flat);hip.z=mix(hip.z,-.222,flat)}
    // Reaching for the ground takes the neck first, then the elbows.
    const reach=clamp(sniff)
    chest.y-=.098*smooth(.25,1,reach)*(1-fore)*(1-.5*sit);chest.z+=.030*reach*(1-fore)
    hip.y-=.012*reach*rest
    chest.x+=.046*d.lean;hip.x+=.016*d.lean
    hip.y+=d.lift;chest.y+=d.lift

    // Let either end sink just enough for its planted feet to reach.
    const m=this.inverse
    for(const l of legs){
      l.paw.copy(l.at).applyMatrix4(m)
      l.paw.y+=(l.b[3].y-.0004)+l.high+.034*sin(clamp(l.toes,0,1.2))*(l.down?1:1-smooth(.1,.5,l.u))
      l.pawYaw=wrap(l.yaw-this.heading)
      if(d.lift&&!l.down)l.paw.y+=d.lift*.8
    }
    const drop=[0,0]
    for(const l of legs){
      if(l.hind&&flat>.05)continue
      const end=l.hind?hip:chest,root=l.b[0]
      const dx=l.paw.x-(root.x+end.x),gap=l.paw.z-(end.z+root.z-(l.hind?bind[0].z:bind[1].z))
      const dz=l.hind?gap-(.052*go*sin(w.flex)*2):gap-this.glide(gap-(l.b[3].z-l.b[0].z))
      // The highest this end can ride with the paw where it is.
      const [A,B,C]=l.long,low=B+C*(l.hind?.96:.92)-.003,across=dx*dx
      const limit=this.limit(l),lean=atan2(dz,.35)
      const past=l.hind?lean<limit:lean>limit
      const top=l.paw.y+(past?A*cos(limit)+sqrt(max(.004,low*low-across-(dz-A*sin(limit))**2)):sqrt(max(.01,(A+low)**2-across-dz*dz)))
      const over=end.y+root.y-(l.hind?bind[0].y:bind[1].y)-top
      const i=l.hind?0:1
      drop[i]=max(drop[i],over*l.load)
    }
    // Past a hand’s breadth she’d rather take another step than sink.
    for(const i of [0,1])drop[i]=.115*(1-Math.exp(-drop[i]/.115))
    const ease=1-.9*max(sit,down)
    hip.y-=drop[0]*ease+.18*drop[1]*ease;chest.y-=drop[1]*ease+.18*drop[0]*ease

    // The back. Its two ends are set, and it rounds or stretches between.
    const dir=chest.clone().sub(hip),flex=go*w.flex*(1-.5*abs(bend))+.10*crouch+.30*sit-.05*down+.10*stop*rest-.04*go2+.12*reach*(1-fore)
    const yaw=atan2(dir.x,dir.z),rise=atan2(dir.y,hypot(dir.x,dir.z))
    const roll=lean+go*.5*(w.hipRoll+w.chestRoll)
    const base=turnY(yaw).multiply(turnX(-rise+atan2(bind[1].y-bind[0].y,bind[1].z-bind[0].z))).multiply(quat(0,0,roll))
    const side=bend+.16*d.turn*calm*rest
    const at=(a,b,c)=>base.clone().multiply(quat(a,b,c))
    q[0].copy(at(-.55*flex-.10*sit,-.46*side+go*w.hipYaw+.20*wag,go*(w.hipRoll-w.chestRoll)*.5+.10*wag+.22*rear*(1-flat)))
    q[extra.loin].copy(at(-.05*flex,-.05*side+go*.4*(w.hipYaw+w.chestYaw)-.02*wag,.10*rear*(1-flat)))
    q[extra.ribs].copy(at(.45*flex-.06*sit,.42*side+go*w.chestYaw-.13*wag,go*(w.chestRoll-w.hipRoll)*.5-.04*wag))
    p[0].copy(hip)
    this.hang(extra.loin,0);this.hang(extra.ribs,extra.loin);this.hang(1,extra.ribs)
    const slip=hip.clone().add(chest).sub(p[0]).sub(p[1]).multiplyScalar(.5)
    for(const i of [0,extra.loin,extra.ribs,1])p[i].add(slip)

    // The neck carries the head where she’s looking. It lifts when she’s
    // alert and reaches out low as she runs.
    const up=mix(mix(this.neckUp/deg,between(this.gait,'neck')+(dog?.carry?5:0),go),this.neckUp/deg+17,sit)
    let rising=(mix(up,56,down)+11*clamp(d.pitch,-.4,1)*(1-go)+3.2*drift(time*.7,5)*calm)*deg
    rising=mix(rising,-46*deg,smooth(0,1,reach))+go*w.neck*(1-reach)
    rising+=.10*stop-.16*go2-.16*crouch
    const gaze=this.look.to(d.turn,.10,dt)
    const nape=.42*gaze+.62*bend+.25*lean
    const carry=(i,part)=>q[i].copy(turnY(yaw+nape*part)).multiply(turnX(-(rising-this.neckUp)-(part-.8)*.32*(1-reach)+(part-.8)*.5*reach)).multiply(quat(0,0,.35*roll+.3*d.tilt*part))
    carry(1,.55);this.hang(extra.nape,1);carry(extra.nape,1);this.hang(3,extra.nape)
    const nod=.028*sin(time*22)*max(0,d.pant||0)*2+.012*drift(time*1.3,7)*calm
    q[3].copy(s.q).premultiply(turnY(.34*bend)).multiply(quat(nod+go*.35*w.neck*(this.gait>1.5?1:0),.018*drift(time*.9,9)*calm,.4*lean))
    if(d.pin)this.bite(d,world)
    const gape=clamp(d.jaw+d.pant)
    q[6].copy(q[3]).multiply(quat(.073*gape+.32*smooth(.36,.87,gape)))
    this.hang(6,3)

    q[2].copy(q[0]).multiply(quat(.15*down+.30*go*smooth(2,6,speed)+.25*sit,-.62*d.wag*(1-.5*joy)-.80*wag,.24*d.wag+.3*wag))
    this.hang(2,0)
    this.listen(d,time,dt,world)
    this.breathe(d,dt,speed)

    for(const l of legs)this.leg(l,d,flex)
  }
  hang(i,parent){this.p[i].copy(this.bind[i]).sub(this.bind[parent]).applyQuaternion(this.q[parent]).add(this.p[parent])}
  // How far the upper arm swings forward, and the thigh back. Both are
  // wrapped in muscle and coat, and stay close to her ribs and flank.
  limit(l){return (l.hind?mix(-4,-10,this.fast):mix(2,-2,this.fast))*deg}

  // Her shoulder blade isn’t fixed to bone. It slides along the ribs and
  // gives a front leg a good part of its reach.
  glide(gap){return .034*Math.tanh(.22*gap/.034)}

  // The last few centimetres to something on the ground, shared between
  // the neck, the shoulders and the head.
  bite(d,world){
    const {p,q}=this
    const jaw=q[3].clone().multiply(quat(.073*clamp(d.jaw)+.32*smooth(.36,.87,clamp(d.jaw))))
    const mouth=V(0,-.012,.053).applyQuaternion(jaw).add(this.bind[6].clone().sub(this.bind[3]).applyQuaternion(q[3])).add(p[3])
    const gap=d.contact.clone().applyMatrix4(this.inverse).sub(mouth)
    gap.clampLength(0,.24).multiplyScalar(d.pin)
    for(const [i,k] of [[1,.40],[extra.nape,.72],[3,1],[extra.ribs,.22],[extra.loin,.08]])p[i].addScaledVector(gap,k)
  }

  // Slow and deep at rest. After a run it’s quick, and takes a while to
  // slow down again. Her ribs carry it, in the coat’s own shader.
  breathe(d,dt,speed){
    const work=smooth(1.6,6,speed)
    this.winded+=(work-this.winded)*damp(dt,work>this.winded?2.2:9)
    const open=smooth(.42,.62,d.jaw)*.45
    const rate=mix(.42,2.7,max(this.winded,open))
    this.air=(this.air+rate*dt)%1
    const x=this.air
    this.flank.value=mix(.0058,.0040,smooth(.42,1.8,rate))*(x<.42?-cos(PI*x/.42):cos(PI*(x-.42)/.58))
  }

  // Her ears are soft. The base points where she’s listening, and the rest
  // follows late: up as she drops, back as she runs, and flapping between.
  listen(d,time,dt,world){
    const {p,q}=this,spin=V()
    for(let i=0;i<2;i++){
      const ear=4+i,tip=i?extra.tipR:extra.tipL,sign=i?1:-1,s=this.ears[i]
      this.hang(ear,3)
      const here=p[ear].clone().applyMatrix4(world)
      if(this.unset||dt<=0){if(this.unset){this.earAt[i].copy(here);s.x.set(0,0,0);s.v.set(0,0,0)}}
      else{
        // A light tip on a spring, dragged along by the head.
        const move=here.clone().sub(this.earAt[i]).divideScalar(dt).clampLength(0,9)
        s.air??=V();s.go??=V()
        const pull=move.clone().sub(s.go).divideScalar(dt).clampLength(0,70)
        s.go.lerp(move,damp(dt,.02))
        const n=max(1,Math.ceil(dt/.006)),h=dt/n
        for(let k=0;k<n;k++){
          spin.copy(s.x).multiplyScalar(-880).addScaledVector(s.v,-17).addScaledVector(pull,-.42).addScaledVector(move,-1.5)
          s.v.addScaledVector(spin,h);s.x.addScaledVector(s.v,h)
        }
        s.x.clampLength(0,.055)
        this.earAt[i].copy(here)
      }
      const back=s.x.clone().transformDirection(this.inverse).multiplyScalar(s.x.length()).applyQuaternion(q[3].clone().invert())
      const flick=max(0,sin(time*.61+i*2.6)-.955)*18*sin(time*31)
      const alert=d.ears-.32+.10*sign*drift(time*1.1,i+11)+.20*flick
      const up=clamp(back.y/.04,-1,1),aft=clamp(-back.z/.04,-1,1),out=clamp(back.x/.04,-1,1)
      q[ear].copy(q[3]).multiply(quat(-.37*alert-.34*up+.42*aft,-sign*.08*alert,sign*(.32*alert+.36*up)-.25*out))
      this.hang(tip,ear)
      q[tip].copy(q[ear]).multiply(quat(-.75*up+.72*aft,0,sign*.80*up-.55*out))
    }
    this.unset=false
  }

  // One leg from its root to its paw. The bones never stretch: the wrist or
  // hock takes its angle from the step, and the elbow or knee is solved.
  leg(l,d,flex){
    const {p,q,bind}=this,girdle=l.hind?0:extra.ribs,{k,b}=l
    const root=p[k].copy(b[0]).sub(bind[girdle]).applyQuaternion(q[girdle]).add(p[girdle])
    const F=V(0,0,1).applyQuaternion(q[girdle]);F.y*=.15;F.normalize()
    const paw=p[k+3].copy(l.paw)
    if(!l.hind){
      const gap=(paw.z-root.z)-(b[3].z-b[0].z)*(1-d.down)*(1-d.sit)
      const slide=this.glide(gap)
      root.z+=slide;root.y+=.16*abs(slide)
    }
    const reach=paw.clone().sub(root)
    const ahead=reach.dot(F)
    const D=reach.clone().addScaledVector(F,-ahead)
    // Straight back in the sploot, there’s no “down” in the leg. Use hers.
    D.y-=.05*(d.sploot||0)+.004;D.normalize()
    const tilt=atan2(ahead,max(.02,reach.dot(D)))
    let angle
    if(l.hind){
      angle=l.pastern+.86*(tilt-l.tilt)*(1-max(d.sit,d.down))+l.angle
      angle=mix(angle,86*deg,smooth(.15,.95,max(d.sit,d.down)))
      angle=mix(angle,-97*deg,smooth(.1,.9,d.sploot))
    }else{
      angle=l.pastern+.10*(tilt-l.tilt)+l.angle
      angle=mix(angle,91*deg,smooth(.35,1,d.down))
    }
    const [A,B,C]=l.long
    const wrist=p[k+2].copy(paw).addScaledVector(D,-C*cos(angle)).addScaledVector(F,-C*sin(angle))
    if(l.hind&&d.down+d.sit>.3||!l.hind&&d.down>.3)wrist.y=max(wrist.y,.036)
    const axis=wrist.clone().sub(root)
    let long=axis.length()
    axis.divideScalar(long||1)
    const most=(A+B)*.9985
    if(long>most){const back=long-most;wrist.addScaledVector(axis,-back);paw.addScaledVector(axis,-back);long=most}
    const least=abs(A-B)+.035
    if(long<least)long=least
    const along=(A*A-B*B+long*long)/(2*long),high=sqrt(max(0,A*A-along*along))
    // Knees point forward, elbows back. Folded up in a sit, a knee also
    // turns out past her ribs.
    const out=V(l.sign,0,0).applyQuaternion(q[girdle])
    const pole=F.clone().multiplyScalar(l.hind?1:-1)
    pole.addScaledVector(out,l.hind?.10+.42*max(d.sit,d.down)+.5*d.sploot:.10+.22*d.down)
    if(l.hind)pole.y+=.55*max(d.sit,d.down)*(1-d.sploot)
    pole.addScaledVector(axis,-pole.dot(axis)).normalize()
    const mid=p[k+1].copy(root).addScaledVector(axis,along).addScaledVector(pole,high)
    if(l.hind&&d.sploot>.3)mid.y=max(mid.y,.062)
    if(!l.hind&&d.down>.3)mid.y=max(mid.y,.046)
    // Keep the elbow or knee within its limit, easing into it, and let the
    // two bones below make up the rest of the reach.
    const free=1-max(d.sit,d.down,d.sploot)
    if(free>.01){
      const f=V(0,0,1).applyQuaternion(q[girdle]),dn=V(0,-1,0).applyQuaternion(q[girdle])
      const bone=mid.clone().sub(root).divideScalar(A),across=bone.dot(out)*l.sign
      const swing=atan2(bone.dot(f),bone.dot(dn)),limit=this.limit(l),soft=7*deg,s=l.hind?-1:1
      const over=s*(swing-limit)/soft
      const held=limit-s*soft*(over>30?0:Math.log1p(Math.exp(-over)))
      const a=mix(swing,held,free),flat=sqrt(max(0,1-across*across))
      mid.copy(root).addScaledVector(f,A*flat*sin(a)).addScaledVector(dn,A*flat*cos(a)).addScaledVector(out,l.sign*A*across)
      const line=paw.clone().sub(mid)
      let far=line.length()
      line.divideScalar(far||1)
      const all=(B+C)*.998
      if(far>all){paw.addScaledVector(line,all-far);far=all}
      far=max(far,abs(B-C)+.012)
      const part=(B*B-C*C+far*far)/(2*far),bow=sqrt(max(0,B*B-part*part))
      // The hock always points back. The wrist folds forward in the air and
      // gives backwards under her weight.
      const was=wrist.clone().sub(mid);was.addScaledVector(line,-was.dot(line))
      const way=F.clone().multiplyScalar(l.hind?-1:1);way.addScaledVector(line,-way.dot(line)).normalize()
      if(!l.hind)l.bend+=(clamp(was.dot(way)/max(.012,bow),-1,1)-l.bend)*(this.dt?damp(this.dt,.028):1)
      const bend=l.hind?1:l.bend
      wrist.copy(mid).addScaledVector(line,part).addScaledVector(way,bow*bend)
      // With the wrist nearly in line there’s a sliver of slack. Take it up.
      const fix=wrist.clone().sub(mid);wrist.copy(mid).addScaledVector(fix,B/(fix.length()||1))
      const end=paw.clone().sub(wrist);paw.copy(wrist).addScaledVector(end,C/(end.length()||1))
    }
    const facing=turnY(atan2(F.x,F.z)*.8+l.pawYaw*.2)
    this.aim(k,k+1,facing);this.aim(k+1,k+2,facing);this.aim(k+2,k+3,facing)
    let toes=l.toes
    if(l.hind)toes=mix(toes,2.86,smooth(.15,.9,d.sploot))
    q[k+3].copy(turnY(l.pawYaw*(1-d.sploot))).multiply(turnX(toes))
  }
  aim(i,j,facing){
    const a=this.bind[j].clone().sub(this.bind[i]).normalize()
    const b=this.p[j].clone().sub(this.p[i]).normalize().applyQuaternion(facing.clone().invert())
    this.q[i].copy(facing).multiply(new T.Quaternion().setFromUnitVectors(a,b))
  }
}
const taken=d=>d.jumpAt>=0||d.brace||d.rear>.05?1:0

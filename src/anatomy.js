// S03–14 · The performance, pickup tests, mouth and paw marks use one
// coordinate system. In metres, local +Z points to Kewpie’s nose.
import {V,quat} from './shapes.js'
import {smooth,mix} from './land.js'
import {jumpBack,jumpLimb} from './jump.js'
const mixV=(a,b,k)=>V().lerpVectors(a,b,k)
const plus=(p,x,y,z)=>p.clone().add(V(x,y,z))
const rot=(p,q,x,y,z)=>V(x,y,z).applyQuaternion(q).add(p)
// On a slope the grounded body follows the terrain, while a dog springing
// up aligns with gravity. The collision tests sample this same transform.
export function groundTilt(g,dog){
  const [x,z]=dog.pos,d=dog.pose,heading=dog.yaw-d.spin
  const dx=.36*Math.sin(heading),dz=-.36*Math.cos(heading)
  const slope=(g.height(x+dx,z+dz)-g.height(x-dx,z-dz))/.72
  return -Math.atan(slope)*(1-smooth(.02,.55,d.rear))
}
export const strideAt=speed=>mix(.81,2.06,smooth(1.65,5,speed))
// Each pad travels backwards at ground speed in stance. A cubic swing
// connects the two ends with the same horizontal velocity, rising from
// a pushing toe and reaching forward again with a soft landing.
export function footPath(phase,race,stride){
  const f=phase/(2*Math.PI)-.25
  const d=f-Math.floor(f)-.5
  const hold=mix(.213,.127,race)
  if(Math.abs(d)<=hold)return {forward:-d*stride,high:0,roll:0}
  const span=1-2*hold
  const u=(d+(d<0?1:0)-hold)/span
  const arc=4*u*(1-u),step=u*u*(3-2*u)
  const forward=stride*((2*step-1)*hold-span*.25*arc*(1-2*u))
  return {forward,high:arc*arc,roll:arc*arc*(.59-.96*u)}
}

export function skeleton(d,solveJump=true){
  const {a,pace,race,rear,sit,down,sploot,lift,sniff,twist,crouch,turn:look,lean}=d,run=pace*race
  const bob=(-.011*Math.cos(a*2)*pace+.0028*d.breath)*(1-rear),bound=.076*Math.max(0,-Math.cos(a))*run
  const hip=V(0,.442+bob+bound-sit*.286-down*.323+lift-.14*crouch,-.243-.033*sit+.142*rear)
  const chest=V(.086*twist*rear+.038*lean,.458+bob+.77*bound-sit*.028-down*.316+.414*rear+lift-.134*sniff-.095*crouch,
    .199-.178*sit-.213*rear+.024*sniff)
  // Front feet stay planted. During the pull the withers sink, the
  // pelvis rises and rocks back while the pads keep traction.
  hip.y+=.055*d.brace
  hip.z-=.082*d.brace+.041*d.tension
  chest.y-=.133*d.brace+.056*d.tension
  chest.z-=.036*d.brace+.055*d.tension
  if(d.jumpAt>=0)jumpBack(d,hip,chest)
  const head=plus(chest,.019*look+.044*Math.sin(look)+.024*lean,.179+.057*sit-.084*down+.034*rear-.184*sniff+.044*d.pitch-.011*Math.cos(2*a)*pace,
    .124+.038*down-.066*sit-.122*rear+.072*sniff+.041*(Math.cos(look)-1)+.052*lean)
  const neck=mixV(chest,head,.56),q=quat(-d.pitch+.033*Math.cos(a)*run,look+twist*.53,d.tilt)
  const mouth=rot(head,q,0,-.073-.021*d.jaw,.153)
  const tail=plus(hip,0,.027,-.102),tip=plus(tail,.079*d.wag,-.136+.14*run-.031*sit,-.119-.037*run+.037*sit)
  if(d.squat)tip.y+=.239*d.squat
  tip.y=Math.max(tip.y,.054)
  const legs=[],stride=d.strideLength??mix(.81,2.06,race)
  for(let k=0;k<2;k++){
    const sign=k?1:-1
    const f=a+(1-race)*k*Math.PI+race*k*1.04,h=a+Math.PI+(1-race)*k*Math.PI+race*(k*.97-.39)
    const front=footPath(f,race,stride),hind=footPath(h,race,stride)
    const F=front.high,H=hind.high
    const shoulder=plus(chest,.083*sign,-.034,.005)
    const paw=V(sign*(.079+.026*down+.027*run),.034+(.082+.117*race+bound+.026*run*k)*F*pace+lift*(1-rear),
      .249-.12*sit+.285*down+.109*crouch+front.forward*pace)
    paw.x+=sign*.067*d.brace
    paw.z+=(.142+.025*sign)*d.brace
    paw.lerp(plus(chest,sign*(.088+.033*k),.005+.034*k,.303-.034*k),rear)
    const elbow=plus(mixV(shoulder,paw,.408),sign*.022,-.026-.061*rear,-.084-.021*F*pace)
    elbow.x+=sign*.042*d.brace;elbow.y-=.032*d.brace
    const ankle=plus(mixV(elbow,paw,.767),0,.018+.035*rear,-.022-.014*rear)
    legs.push([shoulder,elbow,ankle,paw,false,front.roll*pace])
    const haunch=plus(hip,.074*sign,0,0)
    const toe=V(sign*(.082+.065*sit+.034*down),.032+(.104+.093*race+bound)*H*pace+Math.max(0,lift-.042),
      -.237+.091*sit+.08*down-.08*crouch+.12*(d.squat||0)+hind.forward*pace+.149*rear+.075*k*rear)
    toe.x+=sign*.053*d.brace;toe.z-=(.128-sign*.043)*d.brace
    const knee=plus(mixV(haunch,toe,.416),sign*.016,.012,.11-.08*rear)
    const hock=plus(mixV(haunch,toe,.726),sign*.006,-.009,-.085+.062*rear)
    toe.lerp(V(sign*.158,.032,-.643+.025*sign),sploot)
    knee.lerp(V(sign*.134,.067,-.357+.019*sign),sploot)
    hock.lerp(V(sign*.144,.053,-.542+.019*sign),sploot)
    legs.push([haunch,knee,hock,toe,true,hind.roll*pace])
  }
  if(solveJump&&d.jumpAt>=0)for(let i=0;i<4;i++){
    const leg=legs[i]
    leg.jump=jumpLimb(d,leg,rest.legs[i],leg[4],i>1)
  }
  return {hip,chest,head,neck,q,mouth,tail,tip,legs}
}

// The spine pitches into the slope. On a traverse the paws also need
// different amounts of reach. Move only their supporting joints, in world
// up, keeping the pad's XZ and every head / toy socket unchanged.
export function fitPads(s,world,height){
  const m=world.elements
  for(const leg of s.legs){
    const paw=leg[3]
    const weight=1-smooth(.037,.165,paw.y)
    if(!weight)continue
    const hit=paw.clone().applyMatrix4(world)
    const gap=height(hit.x,hit.z)+paw.y-hit.y
    const shift=Math.max(-.107,Math.min(.107,gap))*weight
    const up=V(m[1],m[5],m[9])
    leg[1].addScaledVector(up,shift*.24)
    leg[2].addScaledVector(up,shift*.79)
    paw.addScaledVector(up,shift)
  }
}

export const rest=skeleton({
  a:0,pace:0,race:0,rear:0,sit:0,down:0,sploot:0,lift:0,sniff:0,twist:0,
  crouch:0,turn:0,lean:0,breath:0,brace:0,tension:0,pitch:0,tilt:0,jaw:0,wag:0
})
// Shared visual scale about the tail socket for both game skins.
export const tailScale=.5
export const joint={spine:0,neck:1,tail:2,head:3,earL:4,earR:5,jaw:6,legs:7,count:23}

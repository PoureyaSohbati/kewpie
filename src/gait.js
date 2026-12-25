// How a dog of Kewpie's size covers the ground. Speeds in metres a second,
// one stride is a full cycle of all four feet, phases run from 0 to 1.
// The order the feet land in is what makes each gait: a four-beat walk,
// a trot on diagonal pairs, a three-beat canter, and a gallop that gathers
// and stretches the back with all four feet off the ground twice a stride.
import {clamp,mix,smooth} from './land.js'

const table=(keys)=>x=>{
  if(x<=keys[0][0])return keys[0][1]
  for(let i=1;i<keys.length;i++){
    const [b,v]=keys[i],[a,u]=keys[i-1]
    if(x<=b)return mix(u,v,(x-a)/(b-a))
  }
  return keys.at(-1)[1]
}
export const strideLength=table([[0,.28],[.5,.42],[1.1,.60],[1.6,.74],[2.3,.92],[3,1.10],[3.6,1.30],[4.5,1.56],[5.5,1.82],[6.5,2.05],[8,2.42]])
// How far a planted foot travels under her before it has to leave. Her elbow
// and knee stay close to her body, so the sweep is short. At a gallop the
// bending back adds to it.
export const sweep=speed=>mix(.31,.38,smooth(3.2,6,speed))
// So the faster she goes, the less of its cycle a foot spends on the ground.
export const dutyAt=speed=>clamp(sweep(speed)/strideLength(speed),.15,.64)

// Feet in the rig's order: right fore, right hind, left fore, left hind.
export const gaits=[
  {name:'walk',  from:0,    at:[.73,.5,.23,0], fore:.050,hind:.036, flip:.60, sink:.006, neck:46},
  {name:'trot',  from:1.5,  at:[1.0,.5,.50,0], fore:.080,hind:.058, flip:.95, sink:.014, neck:49},
  {name:'canter',from:3.15, at:[.58,.27,.31,0],fore:.105,hind:.082, flip:1.0, sink:.022, neck:40},
  {name:'gallop',from:4.7,  at:[.44,.11,.57,0],fore:.125,hind:.110, flip:1.0, sink:.032, neck:29}
]
// The gait to settle in at this speed. She doesn't dither at a boundary.
export function gaitFor(speed,now){
  let k=now
  while(k<3&&speed>gaits[k+1].from+.09)k++
  while(k>0&&speed<gaits[k].from-.14)k--
  return k
}
// g is between two gaits only while she changes from one to the other.
export function between(g,key){
  const i=Math.min(2,Math.floor(g)),f=smooth(0,1,g-i)
  const a=gaits[i][key],b=gaits[i+1][key]
  return Array.isArray(a)?a.map((v,j)=>mix(v,b[j],f)):mix(a,b,f)
}

const {cos,PI}=Math
const wave=(phase,peak)=>cos(2*PI*(phase-peak))
// The trunk through one stride. Heights in metres, angles in radians.
// flex rounds the back (the hind feet reach under), bend swings the hips
// against the shoulders, and each end rises and sinks over its own feet.
export function trunk(g,p,speed){
  const near=k=>Math.max(0,1-Math.abs(g-k))
  const walk=near(0),trot=near(1),canter=near(2),gallop=near(3)
  const fast=smooth(4.6,7,speed)
  return {
    hip:.007*walk*wave(2*p,2*.31)-.017*trot*wave(2*p,2*.21)-.026*canter*wave(p,.24)-(.028+.008*fast)*gallop*wave(p,.15),
    chest:.007*walk*wave(2*p,2*.54)-.015*trot*wave(2*p,2*.21)-.030*canter*wave(p,.55)-(.030+.010*fast)*gallop*wave(p,.61),
    flex:canter*(.03+.10*wave(p,.95))+gallop*(.05+(.19+.10*fast)*wave(p,.94)),
    hipYaw:-(.075*walk+.05*trot)*wave(p,0)-.03*canter*wave(p,.1),
    chestYaw:-.05*walk*wave(p,.23)-.035*trot*wave(p,.5)-.02*canter*wave(p,.3),
    hipRoll:(.05*walk+.028*trot)*wave(p,.30),
    chestRoll:(.035*walk+.02*trot)*wave(p,.23+.31),
    // The neck gives the head a steadier ride than the shoulders have.
    neck:-.05*walk*wave(2*p,2*.54+.1)+.03*trot*wave(2*p,2*.21)+.10*canter*wave(p,.62)+.15*gallop*wave(p,.60),
    side:-.006*walk*wave(p,.31)
  }
}

// Angles through a step, in degrees. Eased from key to key.
const keyed=keys=>x=>{
  for(let i=1;i<keys.length;i++)if(x<=keys[i][0])return mix(keys[i-1][1],keys[i][1],smooth(keys[i-1][0],keys[i][0],x))
  return keys.at(-1)[1]
}
// The pastern: the short bone between the wrist (or hock) and the paw.
// Positive is paw forward. In the air a front paw folds right back.
// When a stance is over in a blink, the roll onto the toes starts sooner.
const late=(duty,x)=>mix(x-.36,x,smooth(.2,.55,duty))
const foreStance=duty=>keyed([[0,32],[.18,30],[.5*late(duty,.84)+.1,25],[late(duty,.84),14],[1,-24]])
const foreSwing=f=>keyed([[0,-24],[.22,-74*f],[.42,-92*f],[.66,-36*f],[.86,26],[1,32]])
const hindStance=duty=>keyed([[0,8],[.3,1],[late(duty,.72),-3],[1,-20]])
const hindSwing=f=>keyed([[0,-20],[.26,-46*f],[.52,-32*f],[.8,5],[1,8]])
// How far the toes point down. They roll off the ground last.
const foreToes=duty=>keyed([[0,0],[late(duty,.80),0],[1,34]]),hindToes=duty=>keyed([[0,0],[late(duty,.76),0],[1,40]])
const foreToesUp=f=>keyed([[0,34],[.24,84*f],[.46,92*f],[.7,34*f],[.9,-10],[1,0]])
const hindToesUp=f=>keyed([[0,40],[.24,76*f],[.5,46*f],[.8,-7],[1,0]])
export function limb(hind,down,k,flip,duty){
  return hind?
    {pastern:down?hindStance(duty)(k):hindSwing(flip)(k),toes:down?hindToes(duty)(k):hindToesUp(flip)(k)}:
    {pastern:down?foreStance(duty)(k):foreSwing(flip)(k),toes:down?foreToes(duty)(k):foreToesUp(flip)(k)}
}
// A foot leaves quickly, peaks early and reaches forward to land softly.
export const arc=u=>Math.sin(PI*Math.pow(clamp(u),.82))**1.25
export const swing=u=>{u=clamp(u);return u*u*u*(10+u*(6*u-15))}
// On the move, a paw is carried along by the body while it swings from
// behind her to in front. It overshoots a little and is already drawing
// back as it lands, so it meets the ground at nearly the ground’s speed.
export function stepping(u,duty){
  u=clamp(u)
  const c=(1-duty)/duty,back=Math.min(1.1,.34*c),leave=Math.min(.9,.30*c)
  const h=u*u*(3-2*u)-leave*u*(1-u)**2+back*u*u*(1-u)
  return (c*u+h)/(c+1)
}

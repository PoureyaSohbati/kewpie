// S04 · Kewpie's second park jump. All times are seconds since the
// command. This is a trick, separate from the ball and snow intercepts.
import {clamp,mix,ramp,smooth} from './land.js'
import {V} from './shapes.js'

export const push=.366,landing=.908,jumpEnd=2.52
const stepStart=1.51,stepEnd=2.45
const returnTurn=t=>smooth(stepStart,stepEnd,t)

export function parkJump(t){
  const flight=clamp((t-push)/(landing-push))
  const turn=returnTurn(t)
  const glance=ramp(1.095,1.493,1.632,2.193,t)
  const settle=ramp(.894,1.018,1.04,1.268,t)
  const gather=ramp(.016,.143,.172,.353,t)
  return {
    // Launch from the hind pads. A ballistic arc leaves the time of
    // contact independent of pose smoothing or display refresh rate.
    lift:4.905*(landing-push)**2*flight*(1-flight),
    rear:ramp(.16,.425,.54,.91,t),
    crouch:.94*gather+.78*settle,
    spin:Math.PI*(smooth(push,.902,t)+turn),
    twist:.81*ramp(.142,.363,.44,.698,t),
    turn:1.39*glance+.18*settle,
    tilt:-.119*glance-.092*ramp(.26,.534,.671,.906,t),
    pitch:.18*ramp(.12,.332,.463,.695,t)-.59*ramp(.47,.786,1.11,1.51,t)-.143*settle,
    ears:.38+.49*ramp(.143,.348,.538,.811,t)-.21*settle+.34*glance,
    jaw:.64+.26*ramp(.146,.388,.675,.862,t)-.22*settle
  }
}

// Rotate the spine about its centre, leaving the hip over her planted
// back feet during compression. The head leads and the hips follow.
export function jumpBack(d,hip,chest){
  const t=d.jumpAt,weight=ramp(0,.19,1.94,2.47,t)
  if(!weight)return
  const angle=1.121*d.rear
  const z=-.022-.057*d.crouch-.086*d.rear
  const bounce=.008*Math.sin(8*Math.PI*returnTurn(t))
  hip.z=mix(hip.z,z-.221*Math.cos(angle),weight)
  hip.y+=weight*(.018*d.rear+.02*d.crouch+bounce)
  chest.z=mix(chest.z,z+.221*Math.cos(angle),weight)
  chest.y=mix(chest.y,hip.y+.016+.435*Math.sin(angle)-.025*d.crouch,weight)
  chest.x+=weight*.049*d.turn
}

// Each diagonal pair picks up in turn as she steps round to the player.
// Between steps the foot keeps its world-space bearing on the turf.
function stepAround(t,second){
  const phase=returnTurn(t)*8,offset=second?0:1
  const i=Math.floor((phase+offset)/2)*2-offset
  const u=smooth(Math.max(i+.395,0),Math.min(i+1.605,8),phase)
  const bearing=mix(Math.max(i,0),Math.min(i+2,8),u)
  return {yaw:(bearing-phase)*Math.PI/8,lift:.071*4*u*(1-u)}
}

// Three segments. Specify the wrist and the pad, then solve the elbow
// or stifle from the two long bones in the sagittal plane.
function bend(start,wrist,pad,upper,lower,bendSign,air){
  const axis=V().subVectors(wrist,start)
  const span=axis.length()
  axis.normalize()
  const len=mix(span,Math.min(span,upper+lower-.001),air)
  wrist.addScaledVector(axis,len-span)
  pad.addScaledVector(axis,len-span)
  const along=clamp((upper*upper-lower*lower+len*len)/(2*Math.max(.0001,len)),.01,upper)
  const height=bendSign*Math.sqrt(Math.max(0,upper*upper-along*along))
  const side=V(0,-axis.z,axis.y).normalize()
  return start.clone().addScaledVector(axis,along).addScaledVector(side,height)
}

// Only called for the commanded jump. The fallback dog and the fitted
// studio rig each pass their own bind lengths and paw centres.
export function jumpLimb(d,leg,rest,hind,left){
  const t=d.jumpAt
  const w=ramp(.006,.18,2.446,2.51,t)
  if(!w)return
  const [root,joint,wrist,pad]=leg
  const p=rest[3].clone(),sign=left?1:-1
  let roll=0,yaw=0
  if(t>stepStart){
    const step=stepAround(t,hind===left)
    yaw=step.yaw
    p.applyAxisAngle(Y,yaw)
    p.y+=step.lift
    roll=step.lift*3.1
  }else if(hind){
    // The trailing paw leaves a beat later and kicks a little higher.
    const phase=t+(left?.012:-.012)
    // The silent rig editor can trim the arc without retiming contact.
    const kick=ramp(.401,.611,.668,.865,phase)*(d.kickReach??1)
    const gather=ramp(.67,.793,.823,.964,phase)
    const air=ramp(push-.004,.507,.746,.965,phase)
    const angle=kick*1.069
    const length=.378-.058*gather
    p.y+=Math.max(0,d.lift+.014*air+length*(1-Math.cos(angle))+.093*gather)
    p.z+=air*(root.z-rest[0].z)+.043*gather-(left?.99:1.06)*length*Math.sin(angle)
    p.x+=sign*(.012*air+.017*kick)
    roll=1.73*kick+.43*air+.21*gather
  }else{
    // Front wrists curl in against her chest before her rear paws leave.
    const phase=t+(left?-.013:.012)
    const folded=ramp(.198,.437,.609,.877,phase)
    const lift=ramp(.174,.391,.608,.911,phase)
    p.x+=sign*.016*lift
    p.y=Math.max(root.y-.359,mix(p.y,root.y-.297+.169*folded+sign*.017,lift))
    p.z=mix(p.z,root.z+.157+.034*folded-sign*.018,lift)
    roll=.91*lift+.53*folded
  }
  // Her heel follows the shin. The toes point further back than the
  // metatarsus, so the hock must not rotate all the way with the toes.
  const angle=hind?.553*roll:roll
  const carpus=rest[2].clone().sub(rest[3]).applyAxisAngle(X,angle).applyAxisAngle(Y,yaw).add(p)
  const air=smooth(.003,.065,p.y-rest[3].y)
  const middle=bend(root,carpus,p,rest[1].distanceTo(rest[0]),rest[2].distanceTo(rest[1]),hind?-1:1,air)
  middle.x+=sign*.009
  joint.lerp(middle,w)
  wrist.lerp(carpus,w)
  pad.lerp(p,w)
  return {roll,yaw,weight:w}
}
const X=V(1,0,0),Y=V(0,1,0)

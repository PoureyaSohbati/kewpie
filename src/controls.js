// Keyboard and the two standard Dreamspace sticks share one displacement.
// Tap targets respect the same obstacle radii and are interrupted by walking.
import {advanceFeet} from './footfalls.js'
import {routeTo} from './paths.js'
import {V} from './shapes.js'
import {distance,clamp,along,between,mix,damp,bearing,wrap} from './land.js'
import * as T from '../lib/three.module.min.js'
const axis=(keys,a,b)=>Number(keys.has(a))-Number(keys.has(b))
export function movePlayer(g,dt,controls){
  const {keys=new Set(),move={right:0,forward:0}}=controls||{}
  const f=move.forward+axis(keys,'KeyW','KeyS')+axis(keys,'ArrowUp','ArrowDown')
  const r=move.right+axis(keys,'KeyD','KeyA')
  const running=keys.has('ShiftLeft')||keys.has('ShiftRight')
  const max=mix(running?g.config.runMps:g.config.walkMps,g.config.crouchMps,g.crouch)
  const scale=max/Math.max(1,Math.hypot(f,r))
  const s=Math.sin(g.yaw),c=Math.cos(g.yaw)
  let dx=(s*f+c*r)*scale,dz=(-c*f+s*r)*scale
  if(f||r)g.goal=null
  if(g.goal){
    const at=g.points?.[0]||g.goal,dist=distance(g.pos,at)
    if(dist<.15){if(g.points?.length)g.points.shift();if(!g.points?.length)g.goal=null}
    else{
      dx=(at[0]-g.pos[0])*Math.min(max/dist,4.8)
      dz=(at[1]-g.pos[1])*Math.min(max/dist,4.8)
    }
  }
  g.velocity??=[0,0]
  const k=damp(dt,.088)
  g.velocity[0]=mix(g.velocity[0],dx,k);g.velocity[1]=mix(g.velocity[1],dz,k)
  const next=[g.pos[0]+g.velocity[0]*dt,g.pos[1]+g.velocity[1]*dt]
  let p=g.beach?[clamp(next[0],-16,16),clamp(next[1],-1.78,9.8)]:g.land.slide(next)
  // Only the story has a companion to avoid.
  if(!g.creative&&distance(p,g.dog.pos)<.64&&g.dog.pace<.24)p=along(g.dog.pos,bearing(g.dog.pos,g.pos),.64)
  const friend=g.reunion?.kira
  if(!g.creative&&friend?.visible&&distance(p,friend.pos)<.62&&friend.pace<.24)p=along(friend.pos,bearing(friend.pos,g.pos),.62)
  const metres=distance(p,g.pos)
  g.speed=dt>0?metres/dt:0
  if(g.goal&&g.speed<.025&&dt>0&&Math.hypot(...g.velocity)>.11)g.goal=null
  advanceFeet(g,p,metres,dt)
  g.steps=(g.steps||0)+metres;g.pos=p
}
export class Taps{
  constructor(scene){
    this.ray=new T.Raycaster()
    this.marker=new T.Mesh(new T.RingGeometry(.132,.158,28),
      new T.MeshBasicMaterial({color:0xffda97,transparent:true,opacity:.79,side:T.DoubleSide,depthWrite:false}))
    this.marker.rotation.x=-Math.PI/2;this.marker.visible=false;scene.add(this.marker)
  }
  aim(e,g,cam,model){
    const ndc=new T.Vector2(e.clientX/innerWidth*2-1,1-e.clientY/innerHeight*2)
    this.ray.setFromCamera(ndc,cam)
    const ray=this.ray.ray
    if(g.dog.visible&&distance(g.pos,g.dog.pos)<1.95&&ray.distanceToPoint(model.head)<.32)return {kind:'dog'}
    if(ray.direction.y>-.035)return {}
    const test=V()
    for(let d=.1;d<37;d+=.105){
      ray.at(d,test)
      if(test.y<g.height(test.x,test.z)){
        const p=[test.x,test.z]
        return {kind:'ground',p}
      }
    }
    return {}
  }
  walk(g,p){
    if(!g.walking)return
    g.goal=g.beach?[clamp(p[0],-16,16),clamp(p[1],-1.78,9.8)]:g.land.slide(p,.37)
    g.points=g.beach?[g.goal]:routeTo(g.land,g.pos,g.goal)
    if(!g.points.length)g.goal=null
  }
  draw(g){
    this.marker.visible=!!g.goal
    if(g.goal)this.marker.position.set(g.goal[0],g.height(...g.goal)+.063,g.goal[1])
  }
}

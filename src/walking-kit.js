// The Tidewater loop, snap, webbing, carabiner and refill are all from
// the authored leash. Keep the rigid fittings and bend only the free span.
import * as T from '../lib/three.module.min.js'
import {V,quat,softMap} from './shapes.js'
import {mix,smooth,ramp} from './land.js'

const group=parent=>{const root=new T.Group();parent.add(root);return root}
function soft(parent,geometry,color,roughness=.61){
  const mesh=new T.Mesh(geometry,new T.MeshStandardMaterial({color,roughness,side:T.DoubleSide}))
  mesh.castShadow=true;mesh.receiveShadow=true;parent.add(mesh);return mesh
}
function lead(root,art){
  const handle=group(root)
  handle.add(art)
  const part=name=>{
    let item
    art.traverse(o=>{if(o.userData.name===name||o.name===name.replaceAll(' ','_'))item=o})
    if(!item)throw Error('Leash is missing '+name)
    return item
  }
  const snap=part('Collar snap'),clip=snap.quaternion.clone()
  const tip=part('Hand rest'),roll=part('Bag dispenser')
  const web=part('10 ft webbing'),geo=web.geometry
  const pos=geo.attributes.position
  const slices=new Map()
  for(let i=0;i<pos.count;i++){
    const x=pos.getX(i)
    if(x<.3599)continue
    if(!slices.has(x))slices.set(x,{u:(x-.36)/(2.966-.36),points:[]})
    slices.get(x).points.push([i,pos.getY(i)-.01,pos.getZ(i)])
  }
  root.add(snap)
  web.frustumCulled=false
  // Local X follows the centreline. The strap twists softly from the
  // eyelet towards the swivel. Slack bows under gravity, never below snow.
  const up=V(0,1,0),x=V(),y=V(),z=V(),a=V(),b=V(),m=V(),v=V(),c=V()
  const mat=new T.Matrix4()
  const rest=tip.position.clone()
  return (p,cam,dog,grip)=>{
    const g=p.g,sign=p.hand?1:-1
    const k=p.stage==='take'?smooth(.41,1.18,p.t):1
    const lift=Math.sin(g.time*2.9)*.033*(g.quiet?0:1)
    x.set(-.52*sign,.142+lift+(p.stage==='bagging'?.27*ramp(0,.3,.82,1.2,p.t):0),-.79).normalize()
    y.crossVectors(V(0,-1,0),x).normalize()
    z.crossVectors(x,y)
    handle.quaternion.setFromRotationMatrix(mat.makeBasis(x,y,z)).premultiply(cam.quaternion)
    handle.position.copy(grip).sub(v.copy(rest).applyQuaternion(handle.quaternion))
    handle.updateMatrixWorld(true)
    p.roll=roll.getWorldPosition(p.roll||V()).applyMatrix4(cam.matrixWorldInverse)
    // The actual moving withers anchor the clasp. Use the visible side
    // of the collar so the lead doesn't run through Kewpie's chest.
    const far=dog.group.worldToLocal(grip.clone())
    const side=far.x<0?-1:1
    const collar=dog.group.localToWorld(V(.117*side,.521-.115*g.dog.pose.sniff,.227))
    collar.y=Math.min(dog.head.y+.011,collar.y)
    a.set(.36,.01,0).applyMatrix4(handle.matrixWorld)
    b.copy(a).lerp(collar,k)
    const sag=Math.min(.47,.24*a.distanceTo(b))
    m.lerpVectors(a,b,.5)
    m.y=Math.max(g.height(m.x,m.z)+.042,m.y-sag)
    m.addScaledVector(x.set(1,0,0).applyQuaternion(cam.quaternion),sign*(.075+.018*Math.sin(g.time*2)))
    // The snap points along the last tangent. It ends at the collar ring.
    x.subVectors(b,m).normalize()
    if(x.lengthSq()<.2)x.set(1,0,0)
    snap.position.copy(b).addScaledVector(x,-.069)
    snap.quaternion.setFromUnitVectors(V(1,0,0),x).multiply(clip)
    // Bend vertices in the hand's coordinate system, preserving UVs,
    // the woven texture and the small return fold at the far end.
    b.copy(snap.position)
    mat.copy(handle.matrixWorld).invert()
    a.applyMatrix4(mat);m.applyMatrix4(mat);b.applyMatrix4(mat)
    up.set(0,1,0).transformDirection(mat)
    for(const {u,points} of slices.values()){
      const f=1-u
      c.copy(a).multiplyScalar(f*f).addScaledVector(m,2*u*f).addScaledVector(b,u*u)
      x.subVectors(m,a).multiplyScalar(f).addScaledVector(v.subVectors(b,m),u).normalize()
      y.set(0,1,0).lerp(up,smooth(.07,.83,u))
      z.crossVectors(x,y).normalize();y.crossVectors(z,x).normalize()
      for(const [i,dy,dz] of points){
        v.copy(c).addScaledVector(y,dy).addScaledVector(z,dz)
        pos.setXYZ(i,v.x,v.y,v.z)
      }
    }
    pos.needsUpdate=true
    geo.computeVertexNormals()
  }
}

// A wrinkled cuff opening over the free hand, followed by an inverted
// pouch with a pinched neck and two little corners above the knot.
function bag(parent,tied){
  const root=group(parent)
  const profile=tied?
    [[.002,-.138],[.048,-.133],[.069,-.098],[.067,-.068],[.032,-.022],[.011,.002],[.007,.017],[.046,.061]]:
    [[.002,-.121],[.067,-.11],[.081,-.089],[.086,-.028],[.078,.017],[.067,.067],[.072,.113],[.089,.124]]
  const shell=new T.LatheGeometry(profile.map(([r,h])=>new T.Vector2(r,h)),60)
  const pos=shell.attributes.position
  for(let i=0;i<pos.count;i++){
    const x=pos.getX(i),y=pos.getY(i),z=pos.getZ(i),a=Math.atan2(x,z)
    const f=1+.078*Math.sin(9*a-y*8)+.042*Math.cos(17*a+y*17)+.032*Math.sin(23*a-y*9)
    const top=smooth(.02,tied?.055:.12,y)
    pos.setXYZ(i,x*f,y+top*(tied?.024:.009)*Math.cos(2*a)-.004*Math.cos(a*5),z*f*(tied?.81:.91))
  }
  shell.computeVertexNormals()
  const mesh=soft(root,shell,tied?0x3cb775:0x56d88b,.34)
  mesh.material.emissive.setHex(0x074625);mesh.material.emissiveIntensity=.21
  if(tied){
    const knot=soft(root,new T.TorusGeometry(.014,.008,7,19),0x72e299)
    knot.rotation.x=1.25;knot.position.y=.012
  }else{
    mesh.material.transparent=true;mesh.material.opacity=.76;mesh.material.depthWrite=false
    mesh.renderOrder=5
  }
  return root
}

function puppyPile(parent){
  const root=group(parent)
  // Three soft clumps sit in the same little depression on the snow.
  for(const [x,y,z,w,h,d,turn] of [
    [-.023,.028,.013,.067,.034,.03,.23],[.024,.027,-.024,.058,.029,.029,-.19],
    [.007,.058,.003,.053,.032,.029,-.79],[-.016,.081,-.003,.037,.024,.022,.48]
  ]){
    const shape=new T.SphereGeometry(1,19,12)
    const a=shape.attributes.position
    for(let i=0;i<a.count;i++){
      const x=a.getX(i),y=a.getY(i),z=a.getZ(i)
      const r=.987+.061*Math.sin(x*7+y*3)*Math.cos(z*7)
      a.setXYZ(i,x*r,y*r+.139*x*x,z*r)
    }
    shape.computeVertexNormals()
    const m=soft(root,shape,y>.055?0x704021:0x5a311c,.87)
    m.position.set(x,y,z);m.scale.set(w,h,d);m.rotation.y=turn
  }
  const shade=new T.Mesh(new T.PlaneGeometry(.29,.216),new T.MeshBasicMaterial({
    map:softMap(),color:0x211328,transparent:true,opacity:.89,depthWrite:false}))
  root.add(shade)
  shade.position.y=.008;shade.rotation.x=-Math.PI*.5
  return root
}

export function walkingKit(parent,art){
  const whole=group(parent),strap=group(whole),pose=lead(strap,art)
  const sleeve=bag(whole,false),knot=bag(whole,true),pile=puppyPile(whole)
  return (p,cam,dog,hands)=>{
    whole.visible=p.kind==='leash'
    if(!whole.visible)return
    const g=p.g,s=p.stage,t=p.t,fall=g.time-p.deposited
    const world=side=>hands.grips[side].clone().applyMatrix4(cam.matrixWorld)
    strap.visible=s!=='take'||t>.606
    if(strap.visible)pose(p,cam,dog,world(p.hand))
    pile.visible=!!p.waste
    if(pile.visible){
      const [x,z]=p.waste
      pile.position.set(x,g.height(x,z)+.004+.118*(1-smooth(0,.17,fall)),z)
      pile.rotation.y=-p.yaw
      pile.scale.setScalar(smooth(0,.155,fall))
      p.pickup=pile.position.clone().add(V(0,.059,0)).applyMatrix4(cam.matrixWorldInverse)
    }
    const close=s==='bagging'?smooth(.48,.75,t):s==='clean'?1:0
    const free=world(1-p.hand)
    sleeve.visible=!!p.bag&&close<1
    knot.visible=close>0
    if(sleeve.visible){
      sleeve.position.copy(hands.centres[1-p.hand]).lerp(hands.points[1-p.hand][10],.46)
      sleeve.position.lerp(hands.grips[1-p.hand],.39).applyMatrix4(cam.matrixWorld)
      sleeve.quaternion.copy(cam.quaternion).multiply(p.freeRotation||quat()).multiply(quat(Math.PI))
      sleeve.scale.setScalar(Math.min(1,p.bag*2)*(1-close))
      if(s==='bagging'&&p.pickup){
        const reach=ramp(.06,.46,.645,.88,t)
        sleeve.position.lerp(p.pickup.clone().applyMatrix4(cam.matrixWorld),.35*reach)
      }
    }
    if(knot.visible){
      knot.position.copy(free)
      knot.scale.setScalar(close)
      knot.rotation.set(.034*Math.cos(5*g.time),-g.yaw,.082*Math.sin(3*g.time))
    }
  }
}

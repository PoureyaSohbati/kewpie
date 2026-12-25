// S03–14 · Kewpie Motion Studio → the living world. Keep the fitted bind
// proportions. The game supplies movement, eye contact, timing and terrain.
import * as T from '../lib/three.module.min.js'
import {V,quat} from './shapes.js'
import {clamp,ramp,smooth} from './land.js'
import {rest,fitPads,joint,tailScale} from './anatomy.js'
import {jumpLimb} from './jump.js'

// The ring and ribbon are below the muzzle in the neutral pose. Blend
// across the moment the game switches from reaching to carrying. A catch
// in the air never calls for the crouch used for a pickup on the ground.
export function studioPose(dog,g){
  const d={...dog.pose}
  const ball=g.playtime?.kind==='ball'?g.playtime:null
  const groundBite=g.fetch==='turn'&&g.item?.fromFloor||ball?.stage==='turn'&&!ball.air
  const ring=dog.id==='getRing' ? dog.age : groundBite ? .43+g.time-(ball?.caught??g.item.caughtAt) : 0
  if(groundBite){
    // Carry replaces the reaching animation on the contact frame. Blend
    // through that cut in seconds, independent of the device's frame rate.
    const bend=1-smooth(.43,.703,ring)
    d.sniff=Math.max(d.sniff,bend)
    d.pitch=Math.min(d.pitch,-.68*bend)
  }
  const pickup=ramp(.06,.404,.479,.758,ring)
  const grip=dog.id==='gripRibbon'?ramp(.035,.374,.42,.782,dog.age):
    dog.id==='deliver'?ramp(.21,.603,.706,1.09,dog.age)*.63:0
  if(ring>0&&ring<.594&&g.item?.kind==='ring'){
    const [x,y,z]=g.item.p
    const yaw=dog.yaw
    d.contact=V(x-.108*Math.sin(yaw),y+.011,z+.108*Math.cos(yaw))
    d.pin=ramp(.115,.358,.436,.594,ring)
  }else if(ball&&ring>0&&ring<.594){
    const [x,y,z]=g.item?.p||ball.origin
    d.contact=V(x,y,z)
    d.pin=ramp(.115,.358,.436,.594,ring)
  }else if(dog.id==='gripRibbon'&&g.shore?.gift){
    const [x,z]=g.shore.gift
    d.contact=V(x,.198,z)
    d.pin=ramp(.092,.347,.424,.736,dog.age)
  }
  d.floorReach=pickup
  d.sniff=clamp(d.sniff+pickup*.094+grip*.219,0,1.10)
  d.crouch=clamp(d.crouch+pickup*.54+grip*.51)*(1-d.down)
  d.pitch=clamp(d.pitch-pickup*.14-grip*.076,-.96,1.25)
  return d
}

export function installRig(skin){
  if(skin?.bones.length!==23)throw Error('Expected the 23-joint Kewpie rig')
  const bones=skin.bones
  // The fur, skin and cast shadow share this leaf joint. Scale once at
  // its anchored base so the original wag and hip motion still apply.
  bones[joint.tail].scale.setScalar(tailScale)
  const parents=bones.map(b=>bones.indexOf(b.parent))
  const bind=bones.map((b,i)=>V().setFromMatrixPosition(skin.boneInverses[i].clone().invert()))
  const bindQ=bones.map(b=>b.quaternion.clone())
  const local=bones.map(b=>b.position.clone())
  const baseHeight=bind[0].y/rest.hip.y,span=(bind[1].z-bind[0].z)/(rest.chest.z-rest.hip.z)
  const scale=V(.96,baseHeight,span),dir=V(),target=V()
  const p=bind.map(v=>v.clone()),q=bind.map(()=>new T.Quaternion())
  const inverse=new T.Quaternion()
  const limbs=[7,11,15,19].map(k=>p.slice(k,k+4))
  const stance=[7,11,15,19].map(k=>bind.slice(k,k+4))
  const spine=bind[0].distanceTo(bind[1]),neck=bind[1].distanceTo(bind[3])
  function point(n,from,to){
    p[n].subVectors(to,from).multiply(scale).add(bind[n])
  }
  function aim(i,j){
    dir.subVectors(bind[j],bind[i]).normalize()
    target.subVectors(p[j],p[i]).normalize()
    q[i].setFromUnitVectors(dir,target)
  }
  function child(i){
    const parent=parents[i]
    p[i].copy(local[i]).applyQuaternion(q[parent]).add(p[parent])
    q[i].copy(q[parent]).multiply(bindQ[i])
  }
  function pose(d,s,time,follow,world,height){
    const wave=Math.sin(4.21*time)
    point(0,rest.hip,s.hip)
    point(1,rest.chest,s.chest)
    point(3,rest.head,s.head)
    // The fitted model has a deeper chest and a shorter muzzle.
    p[0].y+=.016*d.sit+.040*d.down
    p[1].y+=.091*d.down
    p[3].y=Math.max(.154,p[3].y+.102*d.down+.029*d.sniff-.030*d.floorReach)
    p[3].z+=.033*d.down+.025*d.floorReach
    if(d.jumpAt>=0){
      // The live mesh is shorter along Z than the base skeleton. Rotating
      // that scale into Y would stretch the back during a vertical jump.
      const w=ramp(.005,.196,2.448,2.518,d.jumpAt)
      const back=dir.subVectors(p[1],p[0]).normalize()
      const correction=(spine-p[1].distanceTo(p[0]))*w
      p[1].addScaledVector(back,correction)
      p[3].addScaledVector(back,correction)
      dir.subVectors(p[3],p[1]).normalize()
      p[3].addScaledVector(dir,(neck-p[3].distanceTo(p[1]))*w)
    }
    q[3].copy(s.q)
    const gap=clamp(d.jaw+d.pant)
    q[6].copy(q[3]).multiply(quat(.073*gap+.32*smooth(.36,.87,gap)))
    if(d.pin){
      // Pin the bite to the near rim or the handle. Share the last few
      // centimetres with the chest and leave each paw on its own footing.
      const delta=d.contact.clone().applyMatrix4(new T.Matrix4().copy(world).invert())
      delta.sub(p[3]).sub(target.copy(local[6]).applyQuaternion(q[3]))
      delta.sub(target.set(0,-.012,.053).applyQuaternion(q[6]))
      delta.clampLength(0,.18).multiplyScalar(d.pin)
      p[3].add(delta)
      p[1].addScaledVector(delta,.34)
    }
    aim(0,1);aim(1,3)
    child(2)
    q[2].multiply(quat(.15*d.down+.38*d.race+1.2*(d.squat||0),-.49*d.wag,.2*d.wag))
    for(let j=4;j<6;j++){
      child(j)
      const sign=j===4?-1:1
      const alert=d.ears-.32+.12*sign*wave+.43*d.pace*Math.sin(d.a+sign*.7)
      q[j].multiply(quat(-.37*alert-.84*follow.bounce,-sign*.08*alert+follow.yaw,
        sign*(.32*alert+.51*follow.bounce)+follow.roll))
    }
    p[6].copy(local[6]).applyQuaternion(q[3]).add(p[3])
    for(let limb=0;limb<4;limb++){
      const k=7+4*limb,r=rest.legs[limb],leg=s.legs[limb],hind=leg[4]
      const support=hind?0:1
      p[k].subVectors(bind[k],bind[support]).applyQuaternion(q[0]).add(p[support])
      for(let i=1;i<4;i++){
        const n=k+i
        point(n,r[i],leg[i])
        if(i===3){
          p[n].y=bind[n].y+Math.max(0,leg[i].y-r[i].y)*baseHeight
          if(hind){
            const t=d.sploot
            p[n].y+=.045*Math.sin(Math.PI*t)-.016*t
            p[n].z+=.063*t
          }
        }else{
          if(hind&&d.sploot)p[n].lerp(target.set(leg[i].x,leg[i].y+.022,leg[i].z*span),d.sploot)
          p[n].y=Math.max(p[n].y,.05)
          if(hind){
            p[n].y+=(i===1?.007:.020)*d.down-(i===1?.028:.050)*d.sploot
            if(i===2)p[n].z-=.003*d.sploot
          }else p[n].y+=(i===1?.043:.005)*d.down
        }
      }
      q[k+3].copy(quat((hind?-.28:1.19)*d.rear+leg[5]*(1-d.rear)+(hind?2.84*d.sploot:0)))
      if(d.jumpAt>=0){
        const foot=jumpLimb(d,limbs[limb],stance[limb],hind,limb>1)
        if(foot)q[k+3].slerp(quat(foot.roll,foot.yaw),foot.weight)
      }
    }
    // Fit the retargeted feet, so we sample the snow at the real claws.
    if(height)fitPads({legs:limbs},world,height)
    for(let limb=0;limb<4;limb++){
      const k=7+limb*4
      for(let i=0;i<3;i++)aim(k+i,k+i+1)
      s.legs[limb][3].copy(p[k+3])
    }
    // The game already rotates the parent by heading, spin and ground tilt.
    for(let i=0;i<bones.length;i++){
      const bone=bones[i],j=parents[i]
      if(j<0){
        bone.position.copy(p[i])
        bone.quaternion.copy(q[i])
      }else{
        inverse.copy(q[j]).invert()
        bone.position.subVectors(p[i],p[j]).applyQuaternion(inverse)
        bone.quaternion.multiplyQuaternions(inverse,q[i])
      }
      bone.quaternion.normalize()
    }
    // Return the fitted sockets for petting, toy physics and contact light.
    s.hip.copy(p[0]);s.chest.copy(p[1]);s.head.copy(p[3])
    s.mouth.set(0,-.012,.053).applyQuaternion(q[6]).add(p[6])
  }
  return {bones,pose}
}

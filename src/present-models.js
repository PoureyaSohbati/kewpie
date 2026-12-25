// The gifts in the walk are the real map placements. Only exchange
// their static batches for articulated instances while playing with them.
import * as T from '../lib/three.module.min.js'
import {GLTFLoader} from '../lib/loaders/GLTFLoader.js'
import {parseGLB} from '../map-studio/kit/model.js'
import {V,quat,softMap} from './shapes.js'
import {mix,ramp,smooth} from './land.js'
import {parcels} from './christmas.js'
import {walkingKit} from './walking-kit.js'

const rad=Math.PI/180
function contents(parent,model){
  const node=new T.Group()
  const centre=new T.Box3().setFromObject(model,true).getCenter(V())
  model.position.sub(centre)
  model.traverse(m=>{
    if(!m.isMesh)return
    m.castShadow=m.receiveShadow=true
    const mat=m.material
    if(mat.map){
      mat.map.anisotropy=4
      mat.emissiveMap=mat.map
      mat.emissive.setRGB(.21,.18,.14)
    }else mat.emissive.copy(mat.color).multiplyScalar(.11)
  })
  node.add(model);parent.add(node)
  return node
}
async function load(path){
  const file=await fetch(new URL(path,import.meta.url),{redirect:'error'})
  if(!file.ok)throw Error('Missing '+path)
  return parseGLB(T,GLTFLoader,await file.arrayBuffer())
}

function tissue(width,depth){
  // Low, pleated ivory paper supports each toy below the rim.
  const geo=new T.PlaneGeometry(width-.016,depth-.016,30,24).rotateX(-Math.PI/2)
  const pos=geo.attributes.position
  for(let i=0;i<pos.count;i++){
    const x=pos.getX(i),z=pos.getZ(i)
    const r=Math.max(Math.abs(2*x/width),Math.abs(2*z/depth))
    const fold=Math.sin(Math.atan2(z,x)*15+2*Math.cos(26*x)+z*41)
    pos.setY(i,.018*fold*r+.027*r*r+.003*Math.cos(184*x+78*z))
  }
  geo.computeVertexNormals()
  const m=new T.Mesh(geo,new T.MeshStandardMaterial({color:0xffe5bf,roughness:.92,side:T.DoubleSide}))
  m.receiveShadow=true
  return m
}

function wrapped(root,batch,info,i){
  const id='gift-'+info.name.toLowerCase()
  const set=batch.batches.get(id),source=batch.assets.get(id)
  const row=set.rows[0],{x,z,yaw,lift}=row
  const node=source.root.clone(true)
  node.position.set(x,batch.ground(x,z)+lift,z)
  node.rotation.y=-yaw*rad
  node.traverse(m=>{if(m.isMesh)m.castShadow=m.receiveShadow=true})
  const lid=node.getObjectByName(info.name+'_Lid')
  const [width,h,depth]=lid.parent.userData.size
  // Leave the name cards pinned to the front as each lid swings back.
  for(const part of [...lid.children]){
    if(/thread/.test(part.name))part.visible=false
    if(!/card.stock|inscription|eyelet/.test(part.name))continue
    lid.parent.add(part)
    part.position.y+=h
    part.position.z-=.011
  }
  const filler=tissue(width,depth)
  lid.parent.add(filler)
  root.add(node)
  const itemPos=V(),itemQ=quat()
  const base=lid.parent
  function anim(p){
    const u=p.lid(i),a=u*1.72,half=depth*.5+.008
    const k=smooth(.34,1,u)
    const rise=.064*ramp(.01,.24,.75,1,u)
    lid.rotation.x=-a
    lid.position.set(0,h+Math.sin(a)*half+rise,half*(Math.cos(a)-1)-.032*u)
    // Bring the opened boxes forward from under the lowest bough.
    node.position.set(x,batch.ground(x,z)+lift,z).addScaledVector(V(0,0,1).applyQuaternion(node.quaternion),.124*u)
    filler.position.y=mix(.016,h-[.042,.087,.031][i],k)
    base.updateWorldMatrix(true,false)
    itemPos.set(0,mix([.076,.112,.054][i],h+[.032,.026,.036][i],k),0).applyMatrix4(base.matrixWorld)
    base.getWorldQuaternion(itemQ)
    itemQ.multiply([quat(-.51,.12),quat(-.29,.12,-.31),quat(.35,0,0)][i])
  }
  return {node,lid,set,base,itemPos,itemQ,anim,h,width,depth}
}
const sizes=[1.38,1,.535]
export async function presentModels(scene,batch){
  const [ball,duck,coil,extended]=await Promise.all([
    load('../map-studio/assets/ball.glb'),load('../map-studio/assets/duck.glb'),
    load('../art/leash-coiled.glb'),load('../art/leash-extended.glb')
  ])
  const root=new T.Group()
  root.name='Play by the tree'
  const boxes=parcels.map((info,i)=>wrapped(root,batch,info,i))
  const toys=[ball,duck,coil].map(model=>contents(root,model))
  const walk=walkingKit(root,extended)
  const shadow=new T.Mesh(new T.PlaneGeometry(.227,.202),new T.MeshBasicMaterial({
    map:softMap(),transparent:true,color:0x1b1234,opacity:.76,depthWrite:false}))
  shadow.rotation.x=-Math.PI*.5
  root.add(shadow)
  let shown=false
  root.visible=false;scene.add(root)
  const v=V(),target=V(),angle=quat()
  function drawBall(p,b,cam,dog,grip){
    const g=p.g,s=p.stage,t=p.t
    const inAir=s==='flight'||s==='bounce'||s==='bite'
    const caught=g.dog.carry==='ball'
    if(inAir){
      b.position.fromArray(g.item.p)
      b.rotation.set(g.time*11.3,-g.yaw,.21+g.time*3.4)
    }else if(caught){
      // Catch at the soft front edge. Slide the grip under her lower lip.
      const u=smooth(0,.128,g.time-p.caught)
      const toward=v.subVectors(dog.mouth,dog.head).normalize()
      target.copy(dog.mouth).addScaledVector(toward,.045)
      target.y=Math.max(g.height(target.x,target.z)+.064,target.y-.011)
      b.position.fromArray(p.origin).lerp(target,u)
      b.rotation.set(.017,-g.dog.yaw+Math.PI,g.dog.pose.tilt+.11*Math.sin(g.time*3))
    }else{
      target.set(p.hand?-.035:.035,.039,-.026).applyQuaternion(cam.quaternion).add(grip)
      p.mouth=dog.mouth.clone().applyMatrix4(cam.matrixWorldInverse)
      if(s==='takeBack')b.position.fromArray(p.origin).lerp(target,smooth(.14,.52,t))
      else b.position.copy(target)
      b.quaternion.copy(cam.quaternion).multiply(quat(-.08,.12,.14))
      g.grasp=b.position.toArray()
    }
    b.scale.setScalar(mix(1.22,1,inAir?1:caught?1:0))
    const y=g.height(b.position.x,b.position.z),h=b.position.y-y
    shadow.visible=(inAir||caught)&&h<2
    shadow.material.opacity=mix(.89,.08,smooth(.04,.7,h))
    shadow.position.set(b.position.x,y+.012,b.position.z)
  }
  const mid=V()
  function holdDuck(p,cam,dog){
    const g=p.g,side=p.hand?1:-1,k=g.tug?.k||0
    const sway=side*.15+(g.dog.brace?.side||0)*.5
    // The upper rope stays between her teeth. Solve for the bottom loop
    // first, then bring the player's fingers to it in camera coordinates.
    const length=.144*(1+k*.066)
    angle.copy(cam.quaternion).multiply(quat(-.77-.16*k,sway,.43*side+.26*(g.tug?.offset||0)))
    const lower=V(0,-2*length,0).applyQuaternion(angle).add(dog.mouth)
    p.lowerGrip=lower.clone().applyMatrix4(cam.matrixWorldInverse)
    mid.lerpVectors(lower,dog.mouth,.5)
  }
  function drawDuck(p,item,cam,dog,grip){
    const g=p.g,side=p.hand?1:-1,k=g.tug?.k||0
    const engaged=p.tuggable?smooth(0,.15,p.t):p.stage==='invite'?1-smooth(0,.26,p.t):0
    const q=quat(-.114,.13*side,-.16*side)
    target.set(-side*.026,.112,-.024).applyQuaternion(cam.quaternion).add(grip)
    item.position.copy(target).lerp(mid,engaged)
    item.quaternion.copy(cam.quaternion).multiply(q).slerp(angle,engaged)
    item.scale.set(1-.092*k,1+.066*k,1-.096*k)
  }
  function render(g,cam,dog,hands){
    const p=g.playtime
    if(shown!==!!p){
      shown=root.visible=!!p
      for(const {set} of boxes)for(const mesh of set.meshes)mesh.visible=!shown
    }
    if(!p)return
    shadow.visible=false
    const t=p.t,take=p.stage==='take'?smooth(.16,.71,t):1
    for(const [i,toy] of toys.entries()){
      const box=boxes[i]
      box.anim(p)
      const chosen=p.kind===parcels[i].item
      toy.visible=p.lid(i)>.26
      if(!chosen){
        toy.position.copy(box.itemPos);toy.quaternion.copy(box.itemQ)
        const scale=sizes[i]*(i===2?smooth(.02,.84,p.lid(i))*.28+.72:1)
        toy.scale.setScalar(scale)
        continue
      }
      p.boxGrip=box.itemPos.clone().applyMatrix4(cam.matrixWorldInverse)
      const grip=hands.grips[p.hand].clone().applyMatrix4(cam.matrixWorld)
      if(!i)drawBall(p,toy,cam,dog,grip)
      if(i===1)drawDuck(p,toy,cam,dog,grip)
      if(i===2){
        toy.visible=take<1
        toy.position.copy(grip)
        toy.quaternion.copy(cam.quaternion).multiply(quat(.82,0,.1))
        toy.scale.setScalar(.45*(1-smooth(.64,1,take)))
      }
      if(take<1){
        toy.position.lerp(box.itemPos,1-take)
        toy.position.y+=.128*Math.sin(Math.PI*take)
        toy.quaternion.slerp(box.itemQ,1-take)
        toy.scale.lerp(v.setScalar(sizes[i]),1-take)
      }
    }
    walk(p,cam,dog,hands)
    root.updateMatrixWorld(true)
  }
  return {render,boxes,toys,holdDuck}
}

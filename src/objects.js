// S05, S09 & S13 · One prop travels from the ground to a hand, through
// the air and into a moving mouth. Its attachment is never a second model.
import * as T from '../lib/three.module.min.js'
import {lightSurface} from './daylight.js'
import {Powder} from './powder.js'
import {V,quat,softMap,rgb} from './shapes.js'
import {clamp,mix,smooth,rng} from './land.js'

// reference/toy-ring-new and the well-loved toy in down-with-ring.
// A soft, dirty orange canvas rim with yellow binding. No branding.
function woven(){
  const n=256,random=rng(812),data=new Uint8Array(4*n*n)
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
    const k=4*(y*n+x)
    const nap=Math.sin(x*Math.PI*.5)*Math.sin(y*Math.PI*.5)
    const speck=random()<.024?.58:1
    data[k]=data[k+1]=data[k+2]=(181+41*random()+27*nap)*speck
    data[k+3]=255
  }
  const cotton=new T.DataTexture(data,n,n)
  cotton.generateMipmaps=true;cotton.magFilter=T.LinearFilter;cotton.minFilter=T.LinearMipmapLinearFilter
  cotton.wrapS=cotton.wrapT=T.RepeatWrapping
  cotton.repeat.set(5,1)
  cotton.needsUpdate=true
  return cotton
}
export function wornRing(){
  const g=new T.Group(),r=rng(73),cotton=woven()
  const mat=new T.MeshStandardMaterial({map:cotton,bumpMap:cotton,bumpScale:.00028,
    roughness:.86,vertexColors:true})
  const pressure=g.userData.pressure={value:new T.Vector4()}
  const fold=g.userData.fold={value:new T.Matrix4()}
  const squeeze=g.userData.squeeze={value:0}
  mat.onBeforeCompile=s=>{
    s.uniforms.toMuzzle=fold
    s.uniforms.softGrip=squeeze
    lightSurface(s)
    s.uniforms.bite=pressure
    s.vertexShader='varying vec3 canvasP; uniform mat4 toMuzzle; uniform float softGrip; varying vec3 gripP;\n'+s.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      canvasP=position;
      gripP=vec3(1.);
      // The top edge is folded over the lower lip. Leave the rest of
      // the cloth and the hand socket free to swing around that point.
      if(softGrip>.001){
        vec3 p=(toMuzzle*vec4(position,1.)).xyz;
        float bite=softGrip*(1.-smoothstep(.030,.066,abs(p.x)))*
          (1.-smoothstep(.032,.079,abs(p.y+.047)));
        float over=smoothstep(.021,.042,-p.y);
        vec3 forward=vec3(toMuzzle[0].z,toMuzzle[1].z,toMuzzle[2].z);
        float contact=.182-.001*smoothstep(.012,.027,abs(p.x));
        contact+=.007*(1.-smoothstep(.004,.017,abs(p.x)));
        float press=mix(.148,contact,over)-p.z-.49*position.z;
        transformed+=bite*clamp(press,-.015,.051)*forward/dot(forward,forward);
        gripP=(toMuzzle*vec4(transformed,1.)).xyz;
      }`)
    s.fragmentShader='uniform vec4 bite; varying vec3 canvasP; varying vec3 gripP; uniform float softGrip;\n'+s.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      // The old toy is rubbed pale at the binding, with mud worked
      // into the thread. Both sides have the same pair of sewn welts.
      float radius=length(canvasP.xy);
      float angle=atan(canvasP.y,canvasP.x);
      float grain=sin(angle*31.+radius*369.)*.28+sin(angle*83.-radius*696.)*.21;
      float fibre=fract(3977.*sin(dot(floor(canvasP.xy*1811.),vec2(8.9,42.1))));
      float edge=smoothstep(.129,.141,radius);
      float flecks=smoothstep(.61,.95,fibre+.29*grain);
      float dirt=smoothstep(.14,.63,.246+.241*sin(angle*9.+2.)+.184*cos(18.*angle+radius*214.)+.29*fibre);
      float hem=radius-.002*sin(angle*7.+.8)-.00108*cos(angle*4.);
      float d=min(abs(hem-.117),abs(hem-.079));
      float width=fwidth(radius);
      float piping=(1.-smoothstep(.0001,.0012+width,d))*(1.-smoothstep(.001,.004,width));
      float stitch=(.52+.48*sin(angle*217.))*(1.-smoothstep(.003,.017,fwidth(angle)));
      diffuseColor.rgb*=.96+.098*grain+.216*(fibre-.5)-edge*dirt*.47-.34*piping;
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.43,.27,.136),flecks*(.054+.31*edge));
      diffuseColor.rgb+=vec3(.309,.134,.046)*piping*stitch;
    `).replace('#include <opaque_fragment>',`
      vec3 dMouth=meadowPoint-bite.xyz;
      if(softGrip>.001){
        vec2 tooth=vec2(abs(gripP.x)-.022,gripP.y+.042);
        float shade=1.-smoothstep(.002,.013,length(tooth));
        float lip=(1.-smoothstep(.022,.048,abs(gripP.x)))*(1.-smoothstep(.001,.021,abs(gripP.y+.038)));
        outgoingLight*=1.-softGrip*(.33*shade+.42*lip);
      }
      outgoingLight*=1.-bite.w*.77*(1.-smoothstep(.00004,.0043,dot(dMouth,dMouth)));
      #include <opaque_fragment>`)
  }
  for(const [radius,tube,depth,tint] of [
    [.106,.033,.399,0xff581e],[.138,.008,1.15,0xffc537],[.074,.0041,1.68,0xca3319]
  ]){
    const geo=new T.TorusGeometry(radius,tube,tube>.01?40:12,144)
    const pos=geo.attributes.position,colors=[]
    for(let j=0;j<pos.count;j++){
      const x=pos.getX(j),y=pos.getY(j),z=pos.getZ(j),a=Math.atan2(y,x)
      const edge=1+.024*Math.sin(a*7+.8)+.01*Math.cos(a*4)
      const pressed=Math.max(0,Math.sin(a))**18
      const radial=Math.hypot(x,y)
      const channel=1-.246*Math.exp(-(((radial-.117)/.0029)**2))-.17*Math.exp(-(((radial-.079)/.002)**2))
      const pleat=Math.sin(24*a+radial*193)*.00084+.00041*Math.sin(46*a+radial*317)
      const wrinkle=.0034*Math.sin(4*a)+.0016*Math.cos(7*a)+pleat*(.7+pressed*3)
      pos.setXYZ(j,x*edge,y*edge,wrinkle+z*depth*channel*(1-.49*pressed))
      const patch=.32+.19*Math.sin(a*7.5)+.16*Math.cos(a*13+z*177)+.24*r()
      const wear=smooth(.116,.142,Math.hypot(x,y))
      const level=clamp(patch*(.091+.64*wear)+.16*pressed)
      colors.push(...rgb(tint).lerp(rgb(0x562d21),level).multiplyScalar(1.07+.22*r()).toArray())
    }
    geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));geo.computeVertexNormals()
    const ring=new T.Mesh(geo,mat);ring.castShadow=ring.receiveShadow=true
    g.add(ring)
  }
  return g
}
export class Objects {
  constructor(scene){
    this.ring=wornRing()
    this.heldRotation=quat()
    this.powder=new Powder(scene)
    this.shadow=new T.Mesh(new T.PlaneGeometry(.39,.39),new T.MeshBasicMaterial({
      map:softMap(),transparent:true,depthWrite:false,opacity:.77,color:0x371b13}))
    this.shadow.rotation.x=-Math.PI/2
    scene.add(this.ring,this.shadow)
  }
  update(g,cam,model,palms){
    const item=g.item,ring=this.ring
    g.muzzle=model?.mouth.toArray()
    g.heldCentre=null
    this.powder.update(g,cam)
    this.shadow.visible=ring.visible=!!item&&item.kind==='ring'&&!g.skyOnly
    if(!ring.visible)return
    const t=g.time
    ring.userData.pressure.value.set(model.mouth.x,model.mouth.y,model.mouth.z,item.mode==='jaw'?1:0)
    let spin=t*.16,base=quat(-Math.PI/2)
    if(item.mode==='jaw'){
      const angle=g.dog.yaw-g.dog.pose.turn-(model.studio?g.dog.pose.spin:0)
      const final=g.section==='S06'
      const tilt=(final?.204:.235)+.116*Math.sin(t*(g.dog.pace>.1?10.1:1.84))+.49*(g.tug?.k||0)
      // When lifting, roll over the far rim until it clears the floor.
      const ground=g.height(model.mouth.x,model.mouth.z)
      const clear=model.studio?Math.acos(clamp((model.mouth.y-ground-.018)/.252)):0
      base=quat(Math.max(tilt,clear),-angle,0)
      const target=V(0,-.108,-.002).applyQuaternion(base).add(model.mouth)
      const clearance=model.studio?.018+.119*Math.cos(Math.max(tilt,clear)):.137
      target.y=Math.max(g.height(target.x,target.z)+clearance,target.y)
      const k=item.caughtAt==null?1:smooth(0,.13,t-item.caughtAt)
      ring.position.fromArray(item.p).lerp(target,k)
      g.heldCentre=ring.position.toArray()
    }else if(item.mode==='hand'){
      const local=palms.grips[g.hand].clone()
      const sign=g.hand?1:-1
      local.x-=.06*sign
      local.y+=.035;local.z-=.089
      const p=local.applyMatrix4(cam.matrixWorld)
      ring.position.fromArray(item.p).lerp(p,smooth(0,.19,t-item.liftedAt))
      base=cam.quaternion.clone().multiply(quat(-1.25,0,-.2))
      g.grasp=ring.position.toArray()
    }else{
      ring.position.fromArray(item.p)
      if(item.mode==='flight'){
        base=quat(-Math.PI*.46+.15*Math.sin(g.timer*5),-g.yaw,.19)
        spin=g.timer*16
      }else if(item.mode==='drop'){
        base=quat(-Math.PI*.5*smooth(0,.37,g.timer),-g.yaw)
      }
    }
    const pull=g.tug?.k||0
    ring.scale.set(1-.093*pull,1+.064*pull,1)
    if(item.mode==='jaw')spin=.089*Math.sin(3.6*t)+g.dog.pose.tilt*.47-.139*pull
    ring.quaternion.copy(base.multiply(quat(0,0,spin)))
    const {squeeze,fold}=ring.userData
    squeeze.value=0
    if(item.mode==='jaw'){
      this.heldRotation.copy(ring.quaternion)
      if(model.studio){
        model.face.head.updateWorldMatrix(true,false)
        ring.updateMatrix()
        fold.value.copy(model.face.head.matrixWorld).invert().multiply(ring.matrix)
        const at=item.caughtAt
        squeeze.value=(at==null?1:smooth(0,.17,t-at))*
          (g.fetch==='lower'?1-smooth(.21,.425,g.timer):1)
      }
    }
    if(item.mode==='drop')ring.quaternion.slerp(this.heldRotation,1-smooth(0,.26,g.timer))
    if(g.tug){
      const grip=V(g.tug.side?.036:-.036,-.105,0).applyQuaternion(ring.quaternion).add(ring.position)
      g.tugSocket=grip.applyMatrix4(cam.matrixWorldInverse)
    }
    const {x,y,z}=ring.position,ground=g.height(x,z)
    this.shadow.visible=item.mode!=='hand'&&y-ground<2
    this.shadow.material.opacity=mix(.74,.15,smooth(0,.51,y-ground))
    this.shadow.position.set(x,ground+.018,z)
  }
}

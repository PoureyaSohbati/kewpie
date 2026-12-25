// S09 · One ball of compacted snow. Loose bits compress into the surface,
// shake off between the palms and fly sideways on a catch.
import * as T from '../lib/three.module.min.js'
import {Batch,quat,rgb,V,softMap} from './shapes.js'
import {maps} from './materials.js'
import {rng,smooth,mix} from './land.js'
export class Powder {
  constructor(parent){
    this.root=new T.Group();parent.add(this.root)
    const r=rng(511)
    const mat=new T.MeshStandardMaterial({roughness:.83,emissive:0x33415a,emissiveIntensity:.68})
    const ice=maps['snow-n']
    const shell=new T.SphereGeometry(1,56,39)
    const a=shell.attributes.position
    for(let i=0;i<a.count;i++){
      const x=a.getX(i),y=a.getY(i),z=a.getZ(i)
      const radius=1+.031*Math.cos(5*x+7*y-4*z)+.017*Math.sin(11*x-9*z+5*y)
        +.018*Math.cos(33*y+15*x+11*z)+.008*Math.sin(64*x-53*y+12*z)
      a.setXYZ(i,radius*x,radius*y,radius*z)
    }
    shell.computeVertexNormals()
    const snow=mat.clone()
    snow.normalMap=ice;snow.normalScale.set(1.66,1.66)
    snow.color.setHex(0xebf7ff)
    snow.onBeforeCompile=s=>{
      s.fragmentShader=s.fragmentShader.replace('#include <opaque_fragment>',`
        float edge=1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.);
        float facets=fract(4043.6*sin(dot(floor(vNormalMapUv*vec2(713.,415.)),vec2(9.1,51.2))));
        outgoingLight*=.84+.24*facets;
        outgoingLight+=vec3(.17,.29,.46)*edge*edge+.78*smoothstep(.966,1.,facets);
        #include <opaque_fragment>`)
    }
    this.ball=new T.Mesh(shell,snow)
    this.root.add(this.ball)
    this.bits=new Batch(this.root,new T.IcosahedronGeometry(1,1),58,mat,true)
    this.bits.mesh.renderOrder=2
    const map=softMap()
    this.mist=[-1,1].map(side=>{
      const tuft=new T.Sprite(new T.SpriteMaterial({map,color:0xf5fcff,transparent:true,depthWrite:false}))
      tuft.renderOrder=3;tuft.userData.side=side
      this.root.add(tuft)
      return tuft
    })
    this.seeds=Array.from({length:58},(_,i)=>{
      const a=2*Math.PI*r(),y=2*r()-1
      const b=Math.sqrt(1-y*y),x=Math.sin(a)*b,z=Math.cos(a)*b
      return {v:V(x,y,z),spin:quat(a,y,-z),speed:.6+2.33*r(),dy:1+1.49*r(),
        size:.0038+.012*r(),tint:[0xe2f3ff,0xf9fdff,0xbddef9,0xecf9ff][i%4]}
    })
  }
  update(g,cam){
    const {root,ball,bits}=this,s=g.snow,item=g.item
    root.visible=!!s&&!g.skyOnly&&(item?.kind==='snow'||!!s.burst&&g.time<s.burstTime+.83)
    if(!root.visible)return
    bits.reset();ball.visible=!!item
    for(const m of this.mist)m.visible=!item
    if(item){
      const carried=item.mode==='hand'
      const k=carried?s.pack:1
      if(carried){
        ball.position.copy(s.socket).applyMatrix4(cam.matrixWorld)
        g.grasp=ball.position.toArray()
      }else ball.position.fromArray(item.p)
      const size=carried?.062*s.scale*smooth(0,.19,g.time-item.liftedAt):.063
      ball.quaternion.copy(carried?cam.quaternion:quat(0,g.time*4,s.t*3))
      ball.scale.set(size*mix(1.28,1,k),size*mix(.63,1,k),size)
      if(carried)for(const b of this.seeds.slice(0,35)){
        const p=b.v.clone().multiply(ball.scale).multiplyScalar(1-.064*k)
        const scale=s.scale*smooth(0,.17,g.time-item.liftedAt)
        const h=b.size*mix(1,.285,k)*scale
        if(s.phase==='pack'&&b.speed>1.9){
          const f=Math.max(0,s.t-.039*b.speed)
          p.x+=b.v.x*.59*f
          p.y+=.46*f-3.87*f*f
          if(p.y<-.34)continue
        }
        bits.add(p.applyQuaternion(cam.quaternion).add(ball.position),h,h*.81,h,b.tint,b.spin)
      }
    }else{
      const t=g.time-s.burstTime,scale=1-smooth(.19,.827,t)
      const spread=smooth(0,.34,t)
      for(const m of this.mist){
        const side=m.userData.side
        m.position.fromArray(s.burst)
        m.position.x+=side*Math.cos(g.yaw)*(.083+spread*.386)
        m.position.z+=side*Math.sin(g.yaw)*(.083+spread*.386)
        m.position.y+=.12*spread-.34*t*t
        m.scale.set(.429+.59*spread,.34+.31*spread,1)
        m.material.opacity=.65*(1-smooth(.073,.52,t))
      }
      for(const b of this.seeds){
        const v=b.v.clone()
        v.x*=s.caught?1.4:1
        v.y=b.dy/b.speed
        v.multiplyScalar(t*b.speed*(g.quiet?.58:1))
        v.y-=4.91*t*t
        const at=v.add(V().fromArray(s.burst))
        if(at.y<g.height(at.x,at.z))continue
        const r=b.size*scale*(s.caught?2.14:1.7)
        bits.add(at,r,r*.71,r,b.tint,b.spin)
      }
    }
    bits.flush()
  }
}

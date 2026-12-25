// S03–S14 · Keep gameplay anchors independent of the level of detail.
import * as T from '../lib/three.module.min.js'
import {V,rgb} from './shapes.js'
import {smooth,distance,clamp,damp} from './land.js'
import {values} from './materials.js'
import {lightSurface} from './daylight.js'
import {contactHeight} from './ground.js'
import {Coat} from './coat.js'
import {Features} from './features.js'
import {skeleton,groundTilt,fitPads} from './anatomy.js'
export {skeleton,groundTilt} from './anatomy.js'

// Follow-through is strictly visual. Keep the jaw, paws, contact and
// voice cues driven by the original skeleton. The short lag comes from
// successive poses, so pausing or jumping straight to a review is safe.
export class FollowThrough{
  constructor(){
    this.hem=new T.Vector3()
    this.previous=-1
    this.bounce=this.roll=this.yaw=0
  }
  pose(d,s,time,enabled){
    const dt=time-this.previous
    const drop=s.head.y-.21*d.pitch
    if(!enabled||this.previous<0||dt<0||dt>.15){
      this.y=drop;this.tilt=d.tilt;this.turn=d.turn
      this.hem.set(0,0,0)
      this.bounce=this.roll=this.yaw=0
    }else if(dt>0){
      this.y+=(drop-this.y)*damp(dt,.069)
      this.tilt+=(d.tilt-this.tilt)*damp(dt,.092)
      this.turn+=(d.turn-this.turn)*damp(dt,.135)
      this.bounce=clamp((this.y-drop)*2.82,-.24,.24)
      this.roll=clamp(this.tilt-d.tilt,-.19,.19)
      this.yaw=clamp(this.turn-d.turn,-.21,.21)
      const breeze=.00164*Math.sin(time*3.4)+.0013*Math.sin(time*2.26+1.4)
      const run=d.pace*(.47+.53*d.race),wave=Math.sin(d.a-1.04)
      const swing=.146*this.roll+.069*this.yaw+run*.014*wave
      const lift=.072*Math.abs(this.bounce)+run*(.014+.006*Math.sin(d.a*2.1-.55))
      const forward=.064*this.bounce+.012*d.brace+run*.008
      const k=damp(dt,.057)
      this.hem.x+=(swing+breeze-this.hem.x)*k
      this.hem.y+=(lift+.41*breeze-this.hem.y)*k
      this.hem.z+=(forward+breeze-this.hem.z)*k
    }
    this.previous=time
  }
}

function bandana(parent,lite,hem){
  const {sin,cos,PI,abs}=Math
  const geo=new T.PlaneGeometry(1,1,lite?56:100,lite?12:26)
  const p=geo.attributes.position,col=[]
  for(let i=0;i<p.count;i++){
    const a=p.getX(i)*2*PI,v=.5-p.getY(i)
    const grain=sin(5*a+.77)+.56*sin(11*a-2.4*v)+.48*cos(a*19+5*v)
    const fold=.5+.5*sin(14*v+.84*sin(a*6)+.39*grain)
    const peak=Math.max(0,1-abs(a-.167)/1.14)
    const pleat=sin(a*8.5+v*2.5)*.0046+cos(a*16-.6*v)*.0021+sin(a*6+v*9)*.0019
      +.0029*grain+.0011*sin(v*28.-a*9.3)
    const h=.037+peak*.093+.006*grain
    const r=.114+.004*fold+pleat+v*.014
    p.setXYZ(i,sin(a)*r+.005*v*peak,.011-.088*cos(a)-v*h+.007*sin(a*3+v*3)+.006*grain*(.5+v),
      cos(a)*r+.001+.012*v*peak+.013*sin(v*3.13)*peak)
    const seam=(1-smooth(.001,.006,v*h))+(1-smooth(.001,.006,(1-v)*h))
    const c=rgb(0xed430e).lerp(rgb(0xff7821),.29*fold+.26*seam)
    col.push(...c.multiplyScalar((.67+fold*.46)*(.39+.61*smooth(.06,.41,v))).toArray())
  }
  geo.setAttribute('color',new T.Float32BufferAttribute(col,3));geo.computeVertexNormals()
  const mat=new T.MeshStandardMaterial({vertexColors:true,roughness:.84,side:T.DoubleSide})
  mat.onBeforeCompile=s=>{
    lightSurface(s)
    s.uniforms.hem={value:hem}
    s.vertexShader='varying vec2 weave;uniform vec3 hem;\n'+s.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      weave=uv;
      float edge=(1.-uv.y)*smoothstep(.026,.157,-position.y);
      transformed+=hem*edge*edge;
      transformed.z+=hem.x*edge*sin(uv.x*35.)*.33;`)
    s.fragmentShader='varying vec2 weave;\n'+s.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      vec2 t=weave*vec2(750.,268.);
      float dye=.85+.15*fract(551.*sin(dot(floor(t),vec2(19.,27.))));
      float edge=1.-smoothstep(.003,.017,abs(weave.y-.958));
      float thread=smoothstep(-.4,-.12,sin(weave.x*1188.))
        *(1.-smoothstep(.001,.012,fwidth(weave.x)));
      diffuseColor.rgb*=dye*(1.-.18*sin(t.x*3.14)*sin(t.y*3.14)*(1.-smoothstep(.2,1.,fwidth(t.x))));
      diffuseColor.rgb+=vec3(.38,.189,.046)*thread*edge;
    `)
  }
  const mesh=new T.Mesh(geo,mat);mesh.receiveShadow=true
  parent.add(mesh)
  return mesh
}

export class Kewpie {
  constructor(parent,lite,studio=null){
    const group=this.group=new T.Group()
    parent.add(group)
    this.head=V();this.mouth=V();this.feet=[]
    this.follow=new FollowThrough()
    this.studio=studio
    if(studio){
      group.add(studio.body)
      this.coat=studio.coat
      this.face=studio.face
    }else{
      this.coat=new Coat(group,lite)
      this.face=new Features(group,lite)
      this.scarf=bandana(group,lite,this.follow.hem)
    }
    this.view=new T.Frustum()
    this.clip=new T.Matrix4()
    this.bounds=new T.Box3()
    this.lite=lite
  }
  update(dog,g,cam,contact=values){
    const root=this.group
    root.visible=dog.visible&&!g.skyOnly
    if(!root.visible)return
    const d=this.studio?this.studio.prepare(dog,g):dog.pose
    // The fitted rig solves the kick once, using its own leg lengths.
    const s=skeleton(d,!this.studio)
    const [x,z]=dog.pos,y=g.height(...dog.pos)
    root.position.set(x,y,z)
    const heading=dog.yaw-d.spin
    root.rotation.set(groundTilt(g,dog),Math.PI-heading,0,'YXZ')
    root.updateMatrixWorld()
    const world=p=>p.clone().applyMatrix4(root.matrixWorld)
    const floor=g.beach?null:(x,z)=>contactHeight(g,x,z)
    if(this.studio){
      this.follow.pose(d,s,g.time,!g.quiet)
      this.studio.pose(d,s,g.time,this.follow,root.matrixWorld,floor,dog,g)
      dog.landings=this.studio.mover.landings
    }else if(floor)fitPads(s,root.matrixWorld,floor)
    const hip=world(s.hip),chest=world(s.chest)
    const span=(v,p)=>v.set(p.x,p.z,p.y-g.height(p.x,p.z))
    span(contact.haunch.value,hip);span(contact.withers.value,chest)
    this.head.copy(world(s.head));this.mouth.copy(world(s.mouth));this.feet=s.legs.map(l=>world(l[3]))
    for(let i=0;i<4;i++){
      const paw=this.feet[i]
      const air=paw.y-contactHeight(g,paw.x,paw.z)-.033
      contact.paws.value[i].set(paw.x,paw.z,1-smooth(.002,.085,air))
    }
    // Always update the sockets. Skip the groom and shadow map when the
    // whole dog, her bobbed tail and the cast shadow are out of frame.
    if(cam){
      const b=this.bounds.makeEmpty().expandByPoint(this.head).expandByPoint(this.mouth)
      b.expandByPoint(world(s.tip));b.expandByPoint(hip);b.expandByPoint(chest)
      for(const foot of this.feet)b.expandByPoint(foot)
      b.expandByScalar(.27)
      this.view.setFromProjectionMatrix(this.clip.multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse))
      if(!this.view.intersectsBox(b)){
        // Her shadow can still be in view if she is just outside it.
        if(g.beach||!this.view.intersectsBox(b.expandByScalar(.87))){
          root.visible=false
          return
        }
      }
    }

    const dist=distance(g.pos,dog.pos)
    if(this.studio)return this.studio.detail(dist,d,dog,g.time,g)
    const gape=.041+.51*(d.jaw+d.pant)
    this.follow.pose(d,s,g.time,!g.quiet&&g.section>='S03'&&g.section<='S06')
    this.coat.pose(s,d,g.time,dist,gape,this.follow)
    this.face.pose(s,d,dog,g.time,dist,gape)
    this.scarf.position.lerpVectors(s.chest,s.head,.431)
    this.scarf.position.z+=.045*d.rear
    this.scarf.rotation.set(-.047+.15*d.sit-.25*d.sniff-.239*d.rear,.028*Math.sin(g.time*3.2),.051*d.tilt-.072*d.lean)
    this.scarf.scale.set(1.03,1-.63*d.down-.27*d.brace-.21*d.sniff,.932+.08*d.sit+.109*d.rear)
    this.scarf.updateMatrix()
    this.coat.scarf.copy(this.scarf.matrix).invert()
  }
}

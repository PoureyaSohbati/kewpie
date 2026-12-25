// P01 & P06. One decorated model, two apparent scales. The rock screen
// separates their sight lines. The editor always shows the true 2.10 m fir.
import * as T from '../lib/three.module.min.js'
import {prepare} from './kit/scene.js'
import {smooth} from '../src/land.js'
import {overlook} from './pass-land.js'

export const ornaments=['bow','bells','frost']
export function heroFir(items){
  return items.find(o=>o.id==='summit-fir'&&ornaments.includes(o.asset))||
    items.find(o=>ornaments.includes(o.asset)&&Math.hypot(o.x+48,o.z+56)<3.75)
}
export function reveal(land,g){
  if(!g.revealed||g.beach||g.skyOnly)return 0
  if(land.firstHill)return 1
  const [x,z]=g.pos
  if(land.radius(x,z)<24.5)return 1
  if(Math.hypot(x-overlook[0],z-overlook[1])<14&&z> -19.4)return 9.2
  return 0
}
// Each glass bead in the source GLB is a small, separate icosphere. Recover
// the centres in model space so both resolutions and all three designs glow
// in the same places as their actual lights, including around the back.
export function lightPositions(parts){
  const centres=[],pt=new T.Vector3(),sum=new T.Vector3()
  for(const {geometry,material,local} of parts){
    if(!['Candlelight','Honey'].includes(material.name))continue
    const p=geometry.attributes.position
    let count=0
    const finish=()=>{
      sum.multiplyScalar(1/count)
      centres.push({point:sum.clone(),gold:material.name==='Honey'})
      count=0;sum.setScalar(0)
    }
    const first=new T.Vector3()
    for(let k=0;k<p.count;k++){
      pt.fromBufferAttribute(p,k).applyMatrix4(local)
      if(count&&first.distanceToSquared(pt)>.026**2)finish()
      if(!count)first.copy(pt)
      sum.add(pt);count++
    }
    if(count)finish()
  }
  return centres
}
function fairyLights(parts){
  const bulbs=lightPositions(parts)
  const geo=new T.BufferGeometry().setFromPoints(bulbs.map(b=>b.point))
  geo.setAttribute('honey',new T.Float32BufferAttribute(bulbs.map(b=>+b.gold),1))
  const mat=new T.ShaderMaterial({
    transparent:true,depthWrite:false,blending:T.AdditiveBlending,toneMapped:false,
    uniforms:{screenHeight:{value:720},power:{value:1}},
    vertexShader:`
      uniform float screenHeight;
      attribute float honey;
      varying float gold, core;
      void main(){
        vec4 p=modelViewMatrix*vec4(position,1.);
        float scale=length(modelMatrix[0].xyz);
        // Lift the halo just in front of its bead. Nearby needles still
        // obscure it normally, including while circling the tree.
        p.xyz-=normalize(p.xyz)*scale*.014;
        float width=.5*screenHeight*projectionMatrix[1][1]*scale/max(.06,-p.z);
        gl_Position=projectionMatrix*p;
        gl_PointSize=clamp(width*.144,7.,61.);
        core=clamp(2.15/gl_PointSize,.095,.24);
        gold=honey;
      }`,
    fragmentShader:`
      varying float gold,core;
      uniform float power;
      void main(){
        vec2 d=gl_PointCoord*2.-1.;
        float r2=dot(d,d);
        float bulb=exp(-r2/(core*core));
        float halo=.41*exp(-5.8*r2)+.37*exp(-31.*r2);
        vec3 color=mix(vec3(1.,.64,.226),vec3(1.,.387,.068),gold);
        gl_FragColor=vec4(power*(color*halo+vec3(1.5,1.26,.94)*bulb),1.);
      }`
  })
  const lights=new T.Points(geo,mat)
  lights.name='Glass bead glow';lights.renderOrder=6
  return lights
}
export async function dressSummit(parent,library,land,fir){
  if(!fir)return ()=>{}
  const a=await prepare(T,library.get(fir.asset))
  const root=new T.Group()
  root.name='Velvet summit'
  root.position.set(fir.x,land.ground(fir.x,fir.z)+fir.lift-.014,fir.z)
  root.rotation.y=-fir.yaw*Math.PI/180
  const lights=fairyLights(a.parts)
  root.add(a.root.clone(true),lights)
  // Keep the light in the scene. A change in light count would compile
  // a second set of shaders right as the player turns the corner.
  const lamp=new T.PointLight(0xffbd6d,0,4.4*fir.scale,1.78)
  lamp.position.set(.05,.94,.54).multiplyScalar(fir.scale)
    .applyQuaternion(root.quaternion).add(root.position)
  const glade=new T.PointLight(0xffce82,0,3.4*fir.scale,1.8)
  glade.position.set(-.54,1.4,-.31).multiplyScalar(fir.scale)
    .applyQuaternion(root.quaternion).add(root.position)
  parent.add(root,lamp,glade)
  return (g,screenHeight=720)=>{
    const size=reveal(land,g)
    root.visible=size>0
    if(size)root.scale.setScalar(size*fir.scale)
    const glow=size===1?smooth(12,5,land.radius(...g.pos))*(1-(g.silence||0)*.74)*fir.scale**1.78:0
    lamp.intensity=2.06*glow
    glade.intensity=1.1*glow
    lights.material.uniforms.screenHeight.value=screenHeight
    lights.material.uniforms.power.value=(size>1?1.3:.88)*(1-(g.silence||0)*.27)
  }
}

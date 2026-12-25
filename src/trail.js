// Snow remembers the stride. Wet sand keeps the original impression
// until the advancing water erases it.
import {footIndex} from './footfalls.js'
import {SnowSteps,bootPrints,loadedSole,snowPressure} from './snow-boots.js'
import * as T from '../lib/three.module.min.js'
import {V} from './shapes.js'
import {contactHeight} from './ground.js'
import {along,rng,smooth,clamp} from './land.js'
const pageSize=192
function impression(kind,load='full'){
  const partial=load!=='full'
  const canvas=document.createElement('canvas')
  canvas.width=canvas.height=128
  const ctx=canvas.getContext('2d')
  function ellipse(x,y,w,h,a=0){
    ctx.beginPath();ctx.ellipse(x,y,w,h,a,0,Math.PI*2);ctx.fill()
  }
  function stamp(){
    if(kind==='paw'){
      ellipse(64,81,24,23);ellipse(48,91,17,15,.32);ellipse(80,91,17,15,-.32)
      for(const k of [-1,1]){
        ellipse(64+k*14,35,11,17,k*.08)
        ellipse(64+k*37,51,10,15,k*.41)
        ellipse(64+k*13,14,3.1,5);ellipse(64+k*41,33,2.8,4.9,k*.35)
      }
    }else{
      ellipse(64,37,31,31)
      ctx.beginPath();ctx.moveTo(33,37);ctx.lineTo(95,37);ctx.lineTo(87,80);ctx.lineTo(43,80);ctx.closePath();ctx.fill()
      ellipse(65,101,23,19)
    }
  }
  ctx.fillStyle='#fff'
  if(partial)loadedSole(ctx,load)
  else stamp()
  if(kind==='foot'&&!partial){
    ctx.strokeStyle='#8b8b8b';ctx.lineWidth=3.5
    for(let y of [28,41,54,65,98,109]){
      ctx.beginPath();ctx.moveTo(44,y-4);ctx.lineTo(64,y+2);ctx.lineTo(85,y-4);ctx.stroke()
    }
  }
  // Soften the edges of the cavity. Use the gradient to shade a
  // compressed floor, broken lip and the bright side of the snow rim.
  const r=rng(7249+bootPrints.indexOf(load)),n=128,count=n*n,mask=ctx.getImageData(0,0,n,n).data
  const displacement=new Float32Array(count)
  const dye=new Uint8Array(4*count),norm=new Uint8Array(4*count)
  for(let y=4;y<n-4;y++)for(let x=4;x<n-4;x++){
    const i=x+y*n
    let fill=0
    for(let j=-3;j<=3;j++)for(let k=-3;k<=3;k++)fill+=mask[(i+j+k*n)*4]/(49*255)
    const grit=r()
    const pressure=partial?snowPressure(load,x,y,grit):1
    const edge=4*fill*(1-fill)
    // Crystals shear off the outside of a loaded edge, leaving an
    // uneven shoulder. Keep the original paw and wet-sand relief.
    const lip=partial?edge*(1-smooth(.38,.79,fill))*(.35+.65*grit):0
    displacement[i]=pressure*(-.83*fill+edge*(.162+.159*grit)+.125*lip)+.035*grit
    const c=clamp(.839-.198*fill*pressure+.029*edge+.099*(grit-.5)+.154*lip)
    dye[i*4]=c*239;dye[i*4+1]=c*246;dye[i*4+2]=c*255
    dye[i*4+3]=230*smooth(0,.471,fill)*(.84+.16*grit)*Math.sqrt(pressure)
  }
  for(let i=n;i<count-n;i++){
    const x=(displacement[i-1]-displacement[i+1])*6,y=(displacement[i+n]-displacement[i-n])*6
    const k=127/Math.sqrt(1+x*x+y*y)
    norm[i*4]=127.5+x*k;norm[i*4+1]=127.5+y*k;norm[i*4+2]=127.5+k;norm[i*4+3]=255
  }
  return {dye,norm}
}
function textures(...tiles){
  const n=128,row=4*n
  function bake(channel){
    const data=new Uint8Array(row*n*tiles.length)
    for(const [column,tile] of tiles.entries()){
      for(let y=0;y<n;y++)data.set(tile[channel].subarray(y*row,(y+1)*row),(y*tiles.length+column)*row)
    }
    const tex=new T.DataTexture(data,n*tiles.length,n)
    tex.flipY=true;tex.magFilter=T.LinearFilter;tex.minFilter=T.LinearMipmapLinearFilter
    tex.generateMipmaps=true;tex.needsUpdate=true
    return tex
  }
  const map=bake('dye')
  map.colorSpace=T.SRGBColorSpace
  return {map,normalMap:bake('norm')}
}

// Each page of up to 192 alternating boot prints is still one draw.
// Mirroring both UVs flips the normal-map tangent with the left foot.
function bootPage(geo,material){
  const page=geo.clone()
  page.setAttribute('sole',new T.InstancedBufferAttribute(new Float32Array(pageSize*2),2))
  material.onBeforeCompile=s=>{
    s.vertexShader='attribute vec2 sole;\n'+s.vertexShader.replace('#include <uv_vertex>',`#include <uv_vertex>
      vMapUv.x=(sole.x+.5+(uv.x-.5)*sole.y)/${bootPrints.length}.;
      vNormalMapUv.x=vMapUv.x;`)
  }
  return page
}
// Each paw stamps once on contact. A little hysteresis keeps standing
// and breathing from retriggering the print. Alternating a guessed
// distance would place a trail between the actual feet on turns.
export class PadMarks {
  constructor(){this.down=[false,false,false,false];this.recent=[]}
  step(g,feet,stamp,dog=g.dog){
    for(const [i,p] of feet.entries()){
      const air=p.y-contactHeight(g,p.x,p.z)-.033
      if(air>.021){this.down[i]=false;continue}
      if(air>.006||this.down[i])continue
      this.down[i]=true
      // A hind paw can land directly in the front print. Don't darken
      // one compacted spot twice or lay a new decal during an idle.
      if(this.recent.some(q=>(q[0]-p.x)**2+(q[1]-p.z)**2<.068**2))continue
      const at=[p.x,p.z]
      stamp(at,dog.yaw-dog.pose.spin)
      this.recent.push(at)
      if(this.recent.length>6)this.recent.shift()
    }
  }
}

// Allocate in small pages as the walk grows. A snow mark is never evicted.
// At the beach only the advancing wave can reclaim one of the short-lived slots.
export class Tracks{
  constructor(parent){
    this.group=new T.Group();parent.add(this.group)
    this.pools={foot:[],paw:[]}
    this.geo=new T.PlaneGeometry(1,1)
    const soles=bootPrints.map(load=>impression('foot',load))
    this.maps={foot:textures(soles[0]),paw:textures(impression('paw')),snow:textures(...soles)}
    this.boots=new SnowSteps()
    this.count={foot:0,paw:0};this.pads=new PadMarks();this.friendPads=new PadMarks()
  }
  stamp(g,p,yaw,kind){
    const shore=g.beach
    if(!shore&&g.land.snow(...p)<.32)return
    const boot=!shore&&kind==='foot'?this.boots.plant(footIndex(g)%2):null
    const list=this.pools[kind]
    let chunk=list.at(-1)
    if(!chunk||chunk.mesh.count>=pageSize){
      const material=new T.MeshStandardMaterial({...this.maps[boot?'snow':kind],transparent:true,opacity:shore?.76:.871,roughness:shore?.66:.94,
        polygonOffset:true,polygonOffsetFactor:-2,depthWrite:false,alphaTest:.07,color:shore?0x846451:0xdee6f3})
      const mesh=new T.InstancedMesh(boot?bootPage(this.geo,material):this.geo,material,pageSize);mesh.count=0;mesh.frustumCulled=false
      mesh.renderOrder=3;this.group.add(mesh)
      list.push(chunk={mesh,items:[]})
    }
    if(boot){
      const sole=chunk.mesh.geometry.attributes.sole
      sole.setXY(chunk.mesh.count,boot.tile,boot.side)
      sole.needsUpdate=true
      yaw+=boot.turn
    }
    const [x,z]=p,h=contactHeight(g,x,z),size=kind==='foot'?.293:.132
    const dx=contactHeight(g,x+.1,z)-contactHeight(g,x-.1,z)
    const dz=contactHeight(g,x,z+.1)-contactHeight(g,x,z-.1)
    const n=V(-dx,.2,-dz).normalize(),f=V(Math.sin(yaw),0,-Math.cos(yaw))
    const right=f.clone().cross(n).normalize();f.crossVectors(n,right)
    const m=new T.Matrix4().makeBasis(right,f,n).scale(V(size*(kind==='foot'?.87:1),size,1))
    m.setPosition(x,h+(shore?.009:.007),z)
    const i=chunk.mesh.count++
    chunk.mesh.setMatrixAt(i,m);chunk.mesh.instanceMatrix.needsUpdate=true
    if(shore)chunk.items.push({i,p})
    this.count[kind]++
  }
  startShore(){
    for(const list of Object.values(this.pools))for(const b of list.splice(0)){
      b.mesh.removeFromParent();b.mesh.dispose();b.mesh.material.dispose()
      if(b.mesh.geometry!==this.geo)b.mesh.geometry.dispose()
    }
    this.step=0;this.count={foot:0,paw:0};this.pads=new PadMarks();this.boots=new SnowSteps()
  }
  wash(front){
    for(const list of Object.values(this.pools))for(const chunk of list){
      for(let j=chunk.items.length-1;j>=0;j--){
        const {p,i}=chunk.items[j]
        if(p[1]>front(p[0]))continue
        chunk.items.splice(j,1)
        chunk.mesh.setMatrixAt(i,new T.Matrix4().makeScale(0,0,0))
        chunk.mesh.instanceMatrix.needsUpdate=true
      }
    }
  }
  update(g,feet,friendFeet){
    if(!g.walking||!g.playing||g.skyOnly)return
    if(this.shore!==g.beach){this.startShore();this.shore=g.beach}
    const step=footIndex(g)
    if(step>0&&this.step!==step&&g.gait.contact){
      const {contact,bearing:a}=g.gait
      this.stamp(g,along(contact,a+Math.PI*.5,step%2?.115:-.115),a,'foot')
    }
    this.step=step
    const lead=g.reunion?.kewpie||g.dog,friend=g.reunion?.kira
    if(lead.visible&&feet)this.pads.step(g,feet,(p,a)=>this.stamp(g,p,a,'paw'),lead)
    if(friend?.visible&&friendFeet)this.friendPads.step(g,friendFeet,(p,a)=>this.stamp(g,p,a,'paw'),friend)
    if(g.beach&&g.waveFront)this.wash(g.waveFront)
  }
}

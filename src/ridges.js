// Three layers seen across the valley and from the summit. Keep the
// original skyline. The same folding function shapes each hillside in
// the mesh and in the finer sunlight bake in tools/ridge-light.mjs.
import * as T from '../lib/three.module.min.js'
import {rng,mix,smooth,clamp} from './land.js'
import {values,maps} from './materials.js'

const tau=Math.PI*2
const random=rng(7861)
const contours=Array.from({length:3},()=>Float32Array.from({length:2048},random))
export function crest(row,t){
  const a=t*tau,s=Math.sin(a),c=Math.cos(a)
  const fade=1-smooth(.096,.5,s*.97+c*.23)
  const pattern=contours[row]
  let d=0
  for(let k=0;k<7;k++){
    const m=18<<k,x=t*m,i=Math.floor(x)
    d+=(mix(pattern[i%m],pattern[(i+1)%m],x-i)-.5)*.49**k
  }
  const radius=187-row*31
  const height=(.2-row*.044+d*.178)*radius*fade-13*(1-fade)
  return {t,row,s,c,radius,height}
}

function hash(x,y){
  const n=Math.imul(x,16807)+Math.imul(y,87857)
  const a=Math.imul(n^(n>>>13),0x85ebca6b)
  return ((Math.imul(a^(a>>>16),0x9e3779b9)>>>0)/2147483648)-1
}
// Periodic across the back of the scene, with no texture seam.
export function strata(t,y,count){
  const x=t*count,a=Math.floor(x),b=Math.floor(y)
  const i=(a+count)%count,j=(i+1)%count
  const u=x-a,v=y-b,f=u*u*(3-2*u),g=v*v*(3-2*v)
  return mix(mix(hash(i,b),hash(j,b),f),mix(hash(i,b+1),hash(j,b+1),f),g)
}
export function slopeRadius(p,h,fine=false){
  const {t,radius,height,row}=p
  const y=h*(height+8)-8
  const z=y*.053+row*31
  const drift=strata(t,z,21)*.007+strata(t,z*2.7,76)*.0017
  // Narrow spurs run down from the crest, fanning out across the scree.
  const weight=(.45+.58*Math.sin(h*Math.PI))*(1.-smooth(.90,1.,h))
  let rock=0
  for(let j=0;j<(fine?7:3);j++){
    const freq=1<<j
    const v=strata(t+drift+.00011*y,z*freq*.64,39*freq)
    rock+=(.42-Math.abs(v))*(9.5*.513**j)
  }
  return radius-(1-h)*clamp(height*.56+14,13,42)-rock*weight
}
export function ridges(field,lite){
  const pos=[],relief=[],indices=[]
  const n=lite?768:1536,levels=lite?4:7
  for(let row=0;row<3;row++)for(let j=0;j<=n;j++){
    const t=j/n,p=crest(row,t)
    for(let i=0;i<=levels;i++){
      const k=i/levels,r=slopeRadius(p,k)
      const q=pos.length/3
      pos.push(-16+p.s*r,k*(p.height+8)-8,-33-p.c*r)
      relief.push(t,k,row)
      if(j&&i)indices.push(q-levels-2,q-1,q,q-levels-2,q,q-levels-1)
    }
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  g.setAttribute('relief',new T.Float32BufferAttribute(relief,3))
  g.setIndex(indices)
  const mat=new T.ShaderMaterial({
    side:T.DoubleSide,
    uniforms:{dusk:values.dusk,faces:{value:maps.ridges},stone:{value:maps.granite}},
    vertexShader:`
      attribute vec3 relief;
      varying vec3 slope,wp;
      void main(){
        slope=relief;
        wp=position;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      uniform sampler2D faces,stone;
      uniform float dusk;
      varying vec3 slope,wp;
      void main(){
        float k=slope.y,band=slope.z;
        vec2 uv=vec2(slope.x,(band+.02+.96*k)/3.);
        vec3 info=texture2D(faces,uv).rgb;
        float light=info.r,sky=info.g,ice=info.b;
        vec2 cliff=vec2(slope.x*41.+wp.y*.021,wp.y*.044);
        float grain=texture2D(stone,cliff).r;
        float ledge=texture2D(stone,vec2(cliff.x*2.,cliff.y*1.64+.19)).g;
        float grainy=clamp(.18+grain*3.1+ledge*2.2,0.,1.);
        ice=smoothstep(.14,.91,ice+grainy*.34-.225);
        float up=smoothstep(.0,.8,k);
        float high=smoothstep(14.,45.,wp.y);
        vec3 rock=mix(vec3(.029,.048,.069),vec3(.102,.099,.136),high);
        rock*=.59+grainy*.92;
        vec3 pigment=mix(rock,vec3(.52,.57,.708)*(.8+.32*grainy),ice);
        vec3 shade=vec3(.37,.49,.83)*(.26+.93*sky);
        vec3 direct=vec3(1.94,.874,.377)*light;
        vec3 day=pigment*(shade+direct);
        vec3 night=pigment*vec3(.091,.159,.344)*(.44+.64*sky);
        float blend=smoothstep(.14,.955,dusk);
        vec3 scatter=mix(vec3(.283,.242,.338),vec3(.031,.049,.107),blend);
        float air=clamp(.095+.0023*(distance(cameraPosition,wp)-100.)+.345*(1.-up)-.03*band,.11,.82);
        vec3 col=mix(mix(day,night,blend),scatter,air);
        gl_FragColor=vec4(col,1.);
      }`
  })
  const range=new T.Mesh(g,mat)
  range.name='Mountain ridges'
  field.add(range)
}

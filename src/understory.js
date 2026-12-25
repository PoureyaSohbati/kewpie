// S04–S09 · Creek-side ferns on the banks, willow leaves on the path,
// grass and scrub. Each frond has a stem, a curl and a dry or frosted tip.
import * as T from '../lib/three.module.min.js'
import {filterBatch,filterPlants} from './visibility.js'
import {maps,values,worldLight,plantLight} from './materials.js'
import {V,Batch,rgb,quat} from './shapes.js'
import {along,bearing,rng,clamp,smooth} from './land.js'
const ferns=[[.076,.046,.246,.911],[.311,.227,.463,.986],[.491,.485,.672,.991],[.706,.088,.868,.912]]
const leaves=[[.035,.372,.316,.695],[.463,.428,.596,.631],[.298,.204,.416,.375],[.475,.067,.748,.416]]
function patches(field,lite,kind,trim){
  const items=[]
  function add(x,y,z,length,angle,width,rise,curl,index,gloss,snow,shade){
    if(trim?.(x,z,1)<.88)return
    items.push(x,y,z,length,angle,width,rise,curl,index%4,gloss,snow,shade)
  }
  function finish(){
    const g=new T.InstancedBufferGeometry()
    const plane=new T.PlaneGeometry(1,1,1,kind===0?(lite?3:6):1)
    g.index=plane.index;g.setAttribute('position',plane.attributes.position);g.setAttribute('uv',plane.attributes.uv)
    const a=new T.InstancedInterleavedBuffer(new Float32Array(items),12)
    for(const [key,i] of [['anchor',0],['size',4],['variation',8]])g.setAttribute(key,new T.InterleavedBufferAttribute(a,4,i))
    g.instanceCount=items.length/12
    const ranges=[ferns,leaves][kind]
    const map=[maps.fern,maps.leaves][kind]
    const material=new T.ShaderMaterial({
      side:T.DoubleSide,alphaToCoverage:!lite,
      uniforms:{...values,sprig:{value:map},crop:{value:ranges.map(r=>new T.Vector4(...r))}},
      vertexShader:plantLight+`
        attribute vec4 anchor,size,variation;
        uniform vec4 crop[4];
        varying vec3 wp,hue;
        varying vec2 tex;
        varying float frost;
        void main(){
          vec3 p=anchor.xyz;
          float d=length(cameraPosition.xz-p.xz);
          if(d>${lite?'15.':'24.'}){gl_Position=vec4(3.,3.,3.,1.);return;}
          float k=1.-smoothstep(${lite?'12.,15.':'19.,24.'},d);
          float t=uv.y;
          vec2 a=vec2(cos(size.x),sin(size.x));
          vec2 side=vec2(-a.y,a.x);
          float w=position.x*size.y,reach=anchor.w*t;
          vec2 wave=.114*meadowAir(p.xz).xy;
          p.xz+=k*(reach*(a+wave*t)+side*(w+reach*t*.066*cos(size.x*13.)));
          p.y+=k*(size.z*t+size.w*sin(t*3.14159)+w*.283*sin(size.x));
          vec4 region=crop[int(variation.x)];
          tex=mix(region.xy,region.zw,uv);
          float under=leafSun(p,grove(p));
          float lit=(.46+.67*t)*variation.w*(.39+under*.69);
          float scatter=pow(clamp(dot(normalize(p-cameraPosition),keyDir),0.,1.),7.);
          hue=mix(vec3(.66,.92,.78),vec3(1.88,1.12,.41),variation.y)*lit*
            mix(vec3(1.13,1.02,.81)+sunset*vec3(1.,.51,.12)*scatter,vec3(.18,.373,.66),dusk);
          frost=variation.z*mix(.13,.94,smoothstep(.21,.98,t));
          wp=p;
          gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
        }`,
      fragmentShader:worldLight+`
        uniform sampler2D sprig;
        varying vec3 wp,hue;
        varying vec2 tex;
        varying float frost;
        void main(){
          vec4 c=texture2D(sprig,tex);
          if(c.a<.35)discard;
          vec3 colour=mix(c.rgb*hue,vec3(.25,.37,.55)*(.49+2.*c.g),frost);
          gl_FragColor=vec4(mist(colour,wp),smoothstep(.34,.52,c.a));
        }`
    })
    const mesh=new T.Mesh(g,material)
    mesh.frustumCulled=false;mesh.renderOrder=1
    field.add(mesh)
    filterPlants(field,mesh,a,6,lite?15:24,(a,j)=>a[j+3]+a[j+6]+a[j+7]+a[j+5]*.6)
  }
  return {add,finish}
}
export function understory(field,land,lite,tussockAt){
  const r=rng(4142)
  const fern=patches(field,lite,0,land.trimCover),litter=patches(field,lite,1,land.trimCover),tuft=rng(6206)
  const pebbles=new Batch(field,new T.IcosahedronGeometry(1,lite?0:1),2600,
    new T.MeshStandardMaterial({map:maps.granite??null,roughness:.94}))
  const tiny=rgb(0xc1a68d),warm=rgb(0xe5cb99)
  function plant(x,z,h,k=7){
    const ground=land.ground(x,z),snow=land.snow(x,z)
    if(snow>.76)return
    const yaw=r()*6.28,dye=r()*.42
    for(let i=0;i<k;i++){
      const length=h*(.39+.58*r()),tilt=i*.317+r()
      fern.add(x,ground-.043,z,length*(.41+.23*tilt),yaw+i*2.399,
        length*(.21+.16*r()),length*(.97-.33*tilt),length*(.132+.11*tilt),i,dye+r()*.22,snow,1+r()*.45)
    }
  }
  function tussock(x,z,h){
    if(land.snow(x,z)>.88)return
    // Keep the original nine draws so the pebble, litter and fern positions
    // stay fixed. Only the grass uses the independent growth sequence.
    for(let i=0;i<9;i++)r()
    if(Math.hypot(x-26,z+21.65)<.83)return
    tussockAt(x,z,h,tuft)
    if(h>.44&&tuft()>.52){
      const a=tuft()*6.28,d=h*(.43+.27*tuft())
      tussockAt(x+d*Math.cos(a),z+d*Math.sin(a),h*(.53+.26*tuft()),tuft)
    }
  }
  function pebble(x,z,w,snow){
    if(pebbles.mesh.count>=2600)return
    if(land.pass&&(snow>.23||land.steep(x,z)))return
    const y=land.ground(x,z)
    const c=tiny.clone().lerp(warm,r()).lerp(rgb(0xdfeeff),snow).multiplyScalar(.72+r()*.74)
    pebbles.add(V(x,y-.216*w,z),w,.63*w,w*(.6+.7*r()),c,quat(r()*.48,6.28*r(),.33*r()))
  }
  for(let s=3;s<land.end-2.3;s+=lite?.35:.21){
    const p=land.at(s),a=bearing(land.at(s-.3),land.at(s+.3))
    const snow=land.snow(...p)
    for(const sign of [-1,1]){
      const [x,z]=along(p,a+sign*1.571,.73+.96*r())
      if(snow<.77){
        if(r()<.44)pebble(x,z,.026+.064*r()**3,snow)
        if(r()<.13)plant(x,z,.2+r()*.27,5)
        if(r()<.17)tussock(x,z,.12+r()*.29)
        // Loose leaves gather under shrubs, with a few exposed on the trail.
        for(let i=0;i<4;i++){
          const [u,v]=along(p,a+sign*1.571,.21+r()*1.03)
          const h=.032+r()**2*.091
          litter.add(u,land.ground(u,v)+.001,v,h,r()*6.28,h*.75,.009,.011,i,.46+.5*r(),snow,.8+r()*.59)
        }
      }
    }
  }
  for(const [x,z,w] of [...land.banks,...land.screens]){
    for(let k=0;k<(lite?67:128);k++){
      const phi=k*2.399,dist=w*(.81+r()*.37)
      const [u,v]=along([x,z],phi,dist),snow=land.snow(u,v)
      if(land.near(u,v,3).d<.84)continue
      const scale=.17+r()*.56
      if(k%2===0&&dist>w*.89&&snow<.44)pebble(u,v,.065+scale*.34,snow)
      if(k%3===0)tussock(u,v,scale*.69)
      if(k%2===1)plant(u,v,scale+.28)
    }
  }
  // Off the main route, leave the fetch lane and the hill reveal clear.
  for(let i=0;i<(lite?190:420);i++){
    const x=r()*97-60,z=-5-r()*43
    if(x>4&&z> -14||land.near(x,z,4).d<2.26)continue
    for(let j=0;j<3;j++){
      const [u,v]=along([x,z],j*2.39,r()*1.2)
      if(j===0)plant(u,v,.36+r()*.56)
      else tussock(u,v,.38+r()*.35)
    }
  }
  pebbles.mesh.name='Trail pebbles'
  pebbles.flush()
  filterBatch(field,pebbles,5)
  for(const patch of [fern,litter])patch.finish()
  // A reachable group on the open side of the fern patch, shared by both tiers.
  const group=rng(556)
  for(const [x,z,h] of [[25.64,-21.81,.62],[26.02,-21.65,.53],[26.41,-21.56,.423]])
    tussockAt(x,z,h,group)
}

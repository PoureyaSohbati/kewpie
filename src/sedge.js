// Fine blades at arm's reach. The longer-lived middle layer is visible
// underneath, so backing away thins the same stand without a model swap.
import * as T from '../lib/three.module.min.js'
import {filterPlants} from './visibility.js'
import {values,worldLight,plantLight} from './materials.js'
import {lawnGLSL} from './pressed-grass.js'
import {rng} from './land.js'
import {woodlandGround} from './woodland.js'

// These bands also drive the distant fringe and the visibility bounds.
export const sedgeRanges=lite=>lite
  ? {fine:[3.15,5.92],far:[7.2,12.22]}
  : {fine:[3.9,7.11],far:[9.6,16.4]}

export function sedgeModel(lite,detail){
  const random=rng(detail?2512:89751)
  const count=detail?(lite?66:146):(lite?22:41)
  const sides=detail&&!lite?2:1
  const steps=detail?(lite?4:6):(lite?3:4)
  const points=[],spines=[],tones=[],uv=[],roots=[],idx=[]
  function blade(x,z,dx,dz,len,out,down,sweep,width,twist,dry,bright,stem=false){
    // Cross-section rotates about the bending axis, with a shallow folded
    // rib through the middle. Roots stay put when the tip turns down.
    const roll=(random()-.5)*1.63
    function at(t){
      const k=t*t
      const curl=out*(.22*t+.90*k-.12*k*t)
      const f=sweep*k*(1.4-.4*t)
      return [x+dx*curl+dz*f,len*t*(1-down*k),z+dz*curl-dx*f]
    }
    function vertex(p,t,u,b,type,spine=p){
      points.push(...p)
      spines.push(...spine)
      tones.push(t,b,dry)
      uv.push(u,t)
      roots.push(x,z,type)
      return points.length/3-1
    }
    for(let j=0;j<=steps;j++){
      const t=j/steps,mid=at(t)
      const theta=roll+twist*t
      const pitch=Math.atan2(out*(.22+1.8*t-.36*t*t),len*(1.-3.*down*t*t))
      const taper=stem?1-.51*t:(.76+.33*Math.sin(t*3.25))*(1-Math.pow(t,1.73))+.006
      for(let k=0;k<=sides;k++){
        const u=k/sides,w=width*taper
        const across=(u-.5)*w
        const fold=(.5-Math.abs(u-.5))*w*.36
        const side=across*Math.cos(theta)+fold*Math.sin(theta)
        const lift=across*Math.sin(theta)-fold*Math.cos(theta)
        const along=lift*Math.cos(pitch)
        const n=vertex([mid[0]+dx*along+dz*side,mid[1]-lift*Math.sin(pitch),
           mid[2]+dz*along-dx*side],t,u,bright*(.86+.27*u),stem?1:0,mid)
        if(j&&k)idx.push(n-sides-2,n-sides-1,n,n-sides-2,n,n-1)
      }
    }
    if(!stem)return
    // Tiny pairs of dry spikelets. Their bases follow the same rachis.
    for(let j=0;j<8;j++){
      const t=.82+.023*j,base=at(t)
      const a=j*2.39996
      const u=Math.cos(a),v=Math.sin(a)
      const span=.026+random()*.027
      const head=at(t+.032+.014*random())
      const n=vertex(base,t,0,bright,1)
      for(const side of [-.008,.008]){
        vertex([head[0]+span*u+v*side,head[1],head[2]+span*v-u*side],t,.5,bright*1.23,1,head)
      }
      vertex([head[0]+span*u*1.54,head[1]+.024,head[2]+span*v*1.54],t,1,bright*1.19,1)
      idx.push(n,n+1,n+2,n+2,n+1,n+3)
    }
  }
  for(let i=0;i<count;i++){
    const a=i*2.39996+.45*random(),r=Math.sqrt(random())
    const x=Math.cos(a)*r*.225,z=Math.sin(a)*r*.199
    const dir=a+(random()-.5)*(2.46-1.45*r)
    const old=Math.min(1.,r*r*.84+random()*.23)
    const len=(.71+.489*random())*(1.-.12*old)
    const curl=(.079+.88*old)*(.65+random()*.71)
    const droop=Math.min(.964,old*(.69+.59*random()))
    const twist=(random()-.5)*2.77
    const width=(detail?.011:.018)+random()*(detail?.009:.012)
    blade(x,z,Math.cos(dir),Math.sin(dir),len,curl,droop,(random()-.5)*.48,
      width*(lite?1.36:1),twist,old*.669+random()*.361,.53+.81*random())
  }
  if(detail)for(let i=0;i<(lite?2:3);i++){
    const a=random()*6.283
    blade(.029*i,-.031*i,Math.cos(a),Math.sin(a),1.02+.36*random(),
      .25+.48*random(),.045+.12*random(),.16,.0053,.56,1.,.81+.3*random(),true)
  }
  const g=new T.InstancedBufferGeometry()
  for(const [key,data,n] of [['position',points,3],['spine',spines,3],['tint',tones,3],['uv',uv,2],['sprout',roots,3]])
    g.setAttribute(key,new T.Float32BufferAttribute(data,n))
  g.setIndex(idx)
  return g
}

export function sedges(field,land,lite,points,pressed){
  const data=[]
  for(let i=0;i<points.length;i+=8){
    const [x,y,z,h,c,s,dye,rise]=points.slice(i,i+8)
    const dx=woodlandGround(land,x+.11,z)-woodlandGround(land,x-.11,z)
    const dz=woodlandGround(land,x,z+.11)-woodlandGround(land,x,z-.11)
    data.push(x,y,z,h,c,s,dye,rise,dx/.22,dz/.22,land.snow(x,z))
  }
  const {fine,far}=sedgeRanges(lite)
  for(const detail of [false,true]){
    const end=(detail?fine:far)[1]+.6
    const geo=sedgeModel(lite,detail)
    // Small shoots already carry a full fan of blades. Only full-size
    // clumps need a second fan and fine seed heads at eye level.
    const active=detail?data.filter((_,i)=>data[i-i%11+3]>=.242):data
    const buffer=new T.InstancedInterleavedBuffer(new Float32Array(active),11)
    for(const [key,n,i] of [['root',4,0],['turn',4,4],['slope',3,8]])
      geo.setAttribute(key,new T.InterleavedBufferAttribute(buffer,n,i))
    geo.instanceCount=buffer.count
    const material=new T.ShaderMaterial({
      side:T.DoubleSide,lights:true,
      uniforms:{...T.UniformsUtils.clone(T.UniformsLib.lights),...values,...pressed.uniforms},
      vertexShader:plantLight+lawnGLSL+`
        attribute vec4 root,turn;
        attribute vec3 slope,tint,sprout,spine;
        varying vec3 colour,wp;
        varying vec2 tex;
        void main(){
          float d=distance(root.xz,cameraPosition.xz);
          // Slide the edges onto each blade's curved spine. Root, height,
          // breeze and paw response stay in place at every detail level.
          d+=1.18*(fract(dot(sprout.xy,vec2(7.18,11.41))+turn.z)-.5);
          float blend=smoothstep(${fine.join(',')},d);
          float width=${detail?'1.-blend':
              `(1.+step(.242,root.w)*blend*${lite?'1.6':'1.96'})*(1.-smoothstep(${far.join(',')},d))`};
          if(width<.0001){gl_Position=vec4(3.,3.,3.,1.);return;}
          vec3 blade=spine+(position-spine)*width;
          float t=tint.x;
          mat2 rotate=mat2(turn.x,turn.y,-turn.y,turn.x);
          vec2 base=rotate*sprout.xy*root.w;
          vec2 delta=rotate*(blade.xz-sprout.xy)*root.w;
          vec3 p=root.xyz;
          p.xz+=base;
          p.y+=dot(base,slope.xy);
          vec2 load=pawBend(p.xz);
          float press=max(nearPet(p.xz+delta*.27),load.y);
          vec2 breeze=meadowAir(p.xz).xy*.51;
          p.xz+=delta*(1.+.42*press)+breeze*root.w*t*t;
          p.y+=root.w*turn.w*blade.y*(1.-.79*press)*(1.-.52*dot(breeze,breeze)*t*t);
          vec2 axis=normalize(base+delta*.21+.00001);
          float sun=leafSun(p,grove(p))*passingSun(p)*sunset;
          float side=.5+.5*dot(axis,keyDir.xz);
          float glint=pow(max(dot(normalize(p-cameraPosition),keyDir),0.),6.);
          float dry=smoothstep(.679,1.13,tint.z+.205*turn.z+.235*t);
          vec3 pigment=mix(vec3(.058,.148,.012),vec3(.136,.216,.024),turn.z*.47+t*.49);
          pigment=mix(pigment,vec3(.37,.256,.075),dry);
          pigment=mix(pigment,vec3(.56,.373,.165),sprout.z);
          pigment=mix(pigment,vec3(.24,.37,.54),slope.z*(.15+.73*t));
          vec3 sky=mix(vec3(.34,.49,.47),vec3(.106,.184,.344),dusk);
          vec3 gold=vec3(1.25,.84,.336)*sun*(.44+.77*side+.75*glint);
          float height=smoothstep(.0,.64,spine.y);
          float ao=(.196+.499*height+.31*t)*localShade(p)*(1.-.81*load.x);
          float edgeLight=.25*side+.47*glint+.16*dry;
          colour=(pigment*(sky+gold)*tint.y+vec3(.139,.079,.031)*sun*t*t*edgeLight)*ao;
          wp=p;tex=uv;
          gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
        }`,
      fragmentShader:worldLight+`
        varying vec3 colour,wp;
        varying vec2 tex;
        void main(){
          float fold=abs(tex.x-.5);
          float vein=1.-smoothstep(.01,.079,fold);
          float rim=smoothstep(.33,.5,fold);
          float close=1.-smoothstep(.09,.72,fwidth(tex.x));
          vec3 c=colour*(1.+close*(.18*vein+.33*rim-.09));
          gl_FragColor=vec4(mist(c,wp),1.);
        }`
    })
    const mesh=new T.Mesh(geo,material)
    mesh.name=detail?'Sedge tips':'Sedge'
    mesh.frustumCulled=false;mesh.receiveShadow=true
    field.add(mesh)
    filterPlants(field,mesh,buffer,detail?.93:1.8,end,(a,i)=>2.15*a[i+3],true)
  }
}

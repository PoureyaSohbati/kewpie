// S01–02 · Bent ears that pass within arm's reach. A flexible culm with
// staggered florets and fine awns. Its root samples the same displacement
// field as the thinner blades, even during a two-handed sweep.
import * as T from '../lib/three.module.min.js'
import {V,rgb} from './shapes.js'
import {rng,along} from './land.js'
import {values,plantLight} from './materials.js'
import {filterPlants} from './visibility.js'
import {kernel,filament} from './wild-grass.js'

export function seedHead(lite){
  const r=rng(708),v=[],hue=[],idx=[]
  const straw=rgb(0xb59557),grain=rgb(0xc5ab72),sage=rgb(0x758b3e)
  const p=t=>{
    const elbow=Math.max(0,t-.76)*8.92
    return V(.059*t*t+.112*(1-Math.cos(elbow)),Math.min(t,.76)+.112*Math.sin(elbow),.012*t*t*t)
  }
  const segments=lite?16:25,sides=lite?3:4
  const forward=V(0,0,1)
  // A continuous tapered culm. Keep the transverse rings tangent even
  // through the bend at the top, so no gap opens when viewed side on.
  for(let i=0;i<=segments;i++){
    const t=1.01*(1-(1-i/segments)**2),q=p(t)
    const across=p(t+.001).sub(p(t-.001)).cross(forward).normalize()
    const stem=sage.clone().lerp(straw,t*t)
    const w=.00156-.00108*t
    for(let j=0;j<sides;j++){
      const phi=j*2*Math.PI/sides,k=v.length/3
      const a=q.clone().addScaledVector(across,w*Math.cos(phi)).addScaledVector(forward,w*Math.sin(phi))
      v.push(a.x,a.y,a.z)
      hue.push(...stem.clone().multiplyScalar(.86+.42*Math.cos(phi-.41)).toArray())
      if(i){
        const l=k+(j===sides-1?1-sides:1)
        idx.push(k-sides,l-sides,k,k,l-sides,l)
      }
    }
  }
  // A folded flag leaf grows from the last node. Its tapered tip bends
  // under its own weight and twists to show the paler, sunlit reverse.
  for(const side of [-1,1]){
    const low=side<0?.586:.493
    const r0=p(low)
    const reach=side<0?.102:.131
    const axis=V(side*.51,.0,side*.86)
    const wing=V(-axis.z,0,axis.x)
    const point=u=>r0.clone().addScaledVector(axis,reach*u*u)
      .add(V(.021*u,.23*Math.sin(u*1.89),.021*u*u*u))
    const n=lite?6:11
    const start=v.length/3
    for(let j=0;j<=n;j++){
      const u=j/n,a=point(u),w=.00366*Math.pow(Math.max(.0001,Math.sin(3.14*(u*.84+.16))),.76)
      const rotate=.36+u*1.34
      const edge=wing.clone().multiplyScalar(w*Math.cos(rotate)).addScaledVector(axis,w*Math.sin(rotate))
      for(const k of [-1,0,1]){
        const q=a.clone().addScaledVector(edge,k)
        if(!k)q.y+=w*.28
        v.push(q.x,q.y,q.z)
        const tone=sage.clone().lerp(straw,.5*u*u)
        hue.push(...tone.multiplyScalar((k<0?.32:k>0?.58:.71)*(.52+.48*u)).toArray())
      }
      if(j)for(let l=0;l<2;l++){
        const i=start+3*j+l
        idx.push(i-3,i-2,i,i,i-2,i+1)
      }
    }
  }
  // Alternating spikelets tilt away from the stalk. Each grain is cupped
  // around a shaded midrib, then runs out into a fine translucent bristle.
  const count=lite?17:27
  for(let j=0;j<count;j++){
    const u=(j+r()*.29)/count,t=.819+.185*u
    const q=p(t),a=p(t+.001).sub(q).normalize()
    const n=a.clone().cross(forward).normalize(),phi=j*2.49
    const spike=n.clone().multiplyScalar(Math.cos(phi)).addScaledVector(forward,Math.sin(phi))
    const tip=q.clone().addScaledVector(a,.012+r()*.007).addScaledVector(spike,.004+r()*.007)
    const w=(.00162+.00063*r())*(1-.27*u)
    const c=grain.clone().lerp(sage,.58*r()*(1-u)).multiplyScalar(.54+.54*r())
    kernel(v,idx,hue,q,tip,spike,w,c,lite?3:4)
    const wing=spike.clone().cross(a).normalize()
    const whisker=tip.clone().addScaledVector(a,.016+.022*r()).addScaledVector(spike,.006+r()*.004)
    if(lite)filament(v,idx,hue,tip,whisker,wing,.00032,.000075,grain)
    else{
      const mid=tip.clone().lerp(whisker,.47).addScaledVector(spike,.0012)
      filament(v,idx,hue,tip,mid,wing,.00036,.000211,c)
      filament(v,idx,hue,mid,whisker,wing,.000211,.00004,grain)
    }
  }
  const geo=new T.InstancedBufferGeometry()
  geo.setIndex(idx);geo.setAttribute('position',new T.Float32BufferAttribute(v,3))
  geo.setAttribute('color',new T.Float32BufferAttribute(hue,3))
  return geo
}
export function rye(field,land,spring,lite){
  const geo=seedHead(lite),r=rng(1387),roots=[]
  const reach=lite?6.32:10.6
  const plant=(forward,side,height,yaw,curve)=>{
    const [x,z]=along(along(land.start,land.yaw,forward),land.yaw+Math.PI/2,side)
    const turnSeed=r()
    if(land.trimCover?.(x,z,1)<.88)return
    roots.push(x,land.ground(x,z)-.022,z,height/.872,Math.cos(yaw),Math.sin(yaw),curve,turnSeed)
  }
  // Positions measured along the glide, then sideways from its centre.
  for(const row of [[.91,-.233,1.666,-1.72,.73],[.72,.039,1.51,1.28,.68],
    [1.06,.189,1.775,-2.34,.71],[1.22,-.823,1.682,1.13,.61],
    [.69,-.336,1.452,.92,.62],[1.19,.89,1.691,-1.93,.79],
    [1.42,-.62,1.627,-.19,.84],[1.66,.173,1.596,.14,.93]])plant(...row)
  for(let j=0;j<(lite?82:171);j++){
    const d=1.36+14.5*r(),k=(r()-.5)*5.06
    const taper=Math.min(1,Math.max(.18,(14.7-d)*.23))
    plant(d,k,taper*(1.285+.264*r()),6.28*r(),.53+.77*r())
  }
  // A few lower culms catch against the thumb and brush the space under
  // the index finger. Set them after scattering so the glade is unchanged.
  for(const row of [[.66,-.309,1.577,-.81,.78],[.72,.04,1.361,-2.75,.51],
    [.8,.253,1.512,1.83,.84],[.877,-.073,1.422,.78,.65],
    [.81,.41,1.593,1.48,.91],[.74,-.493,1.477,.23,.73],
    [.91,-.543,1.613,.76,.55],[.92,.12,1.622,-2.66,.62]])plant(...row)
  const buf=new T.InstancedInterleavedBuffer(new Float32Array(roots),8)
  geo.setAttribute('base',new T.InterleavedBufferAttribute(buf,4,0))
  geo.setAttribute('turn',new T.InterleavedBufferAttribute(buf,4,4))
  geo.instanceCount=roots.length/8
  const mat=new T.ShaderMaterial({
    vertexColors:true,side:T.DoubleSide,uniforms:{...values,impulse:{value:spring.map}},
    vertexShader:plantLight+`
      attribute vec4 base,turn;
      uniform sampler2D impulse;uniform vec3 viewer;
      varying vec3 radiance;
      void main(){
        vec3 p=base.xyz;
        vec2 at=(p.xz+vec2(7.,15.))/vec2(34.,24.);
        vec2 hand=(texture2D(impulse,at).rg-128./255.)*1.31;
        vec2 view=viewer.xz-p.xz;
        float dist=length(view);
        // Keep the height of the spike as it recedes. The cross section
        // draws in along the stem, staggered by root, before it is culled.
        float end=${reach.toFixed(2)}-.8*turn.w;
        if(dist>=end){gl_Position=vec4(3.,3.,3.,1.);return;}
        float fade=1.-smoothstep(end-${lite?'1.87':'3.08'},end,dist);
        float scale=base.w;
        float h=position.y;
        vec2 wind=.67*meadowAir(p.xz).xy;
        vec2 shift=hand+wind-normalize(view+.00001)*.312*(1.-smoothstep(.12,.53,dist));
        vec2 curve=turn.xy*(position.x*turn.z)+vec2(-turn.y,turn.x)*position.z;
        p.xz+=scale*(curve*fade+shift*h*h);
        p.y+=scale*h*(1.-min(.5,.43*dot(shift,shift))*h*h);
        float warm=pow(max(0.,dot(keyDir,normalize(p-cameraPosition))),3.);
        float rim=smoothstep(.42,.86,h)*(.58+warm);
        float copper=.55+.66*smoothstep(.09,.77,turn.w);
        vec3 irradiance=stalkLight(p,grove(p));
        vec3 sky=vec3(.128,.18,.243)*irradiance.g;
        vec3 returnLight=vec3(.204,.214,.103)*irradiance.b*(1.-h*.66);
        vec3 light=sky+sunset*(returnLight+vec3(2.27,1.33,.598)*rim*(.11+irradiance.r*.91)*copper);
        radiance=mist(light*color*(.78+.59*turn.w),p);
        gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
      }`,
    fragmentShader:`varying vec3 radiance;void main(){gl_FragColor=vec4(radiance,1.);}`
  })
  const ears=new T.Mesh(geo,mat)
  // Project the jointed stems onto the hands with the same wind, eye
  // and contact field. Use the existing sun pass for this single batch.
  ears.customDepthMaterial=new T.ShaderMaterial({
    vertexColors:true,uniforms:mat.uniforms,vertexShader:mat.vertexShader,
    fragmentShader:`
      #include <packing>
      void main(){gl_FragColor=packDepthToRGBA(gl_FragCoord.z);}`
  })
  ears.frustumCulled=false;field.add(ears)
  filterPlants(field,ears,buf,1.35,(a,j)=>reach-.8*a[j+7],(a,j)=>a[j+3]*1.14)
  return ears
}

// S01–02 · Near umbels of yarrow. Work in units of stalk height, with
// the crown at y=1. The stalk shader bends the bracts and petals with it.
export function yarrow(vertices,indices,dyes,lite){
  const random=rng(60051)
  const point=(x,y,z)=>new T.Vector3(x,y,z)
  const root=point(0,.921,0)
  const stalk=rgb(0x68682f),leaf=rgb(0x65702b),floret=rgb(0xffefc8)
  const vertex=(p,c,gain)=>{
    vertices.push(p.x,p.y,p.z)
    dyes.push(c.r*gain,c.g*gain,c.b*gain)
  }
  function strip(a,b,axis,x,y,colour,scale){
    const j=vertices.length/3
    vertex(a.clone().addScaledVector(axis,x),colour,scale*.73)
    vertex(a.clone().addScaledVector(axis,-x),colour,scale*.57)
    vertex(b.clone().addScaledVector(axis,y),colour,scale*1.19)
    vertex(b.clone().addScaledVector(axis,-y),colour,scale*.87)
    indices.push(j,j+1,j+2,j+2,j+1,j+3)
  }
  const n=lite?10:17
  for(let i=0;i<n;i++){
    const u=Math.sqrt(i/n),a=i*2.4+random()*.25
    const v=point(Math.sin(a),0,Math.cos(a)),across=point(-v.z,0,v.x)
    const head=v.clone().multiplyScalar(u*.041).setY(.986-.014*u*u+.009*random())
    const half=root.clone().lerp(head,.59).addScaledVector(v,.004)
    strip(root,half,across,.00081,.00053,stalk,1.23)
    strip(half,head,across,.00053,.00036,stalk,1.32)
    const petals=lite?6:11
    for(let p=0;p<petals;p++){
      const phi=p*2.4+a,r=Math.sqrt(p/petals)
      const radial=point(Math.sin(phi),.18*Math.sin(phi),Math.cos(phi))
      const side=point(-radial.z,0,radial.x)
      const tip=head.clone().addScaledVector(radial,.0097*r)
      tip.y+=.009-.0051*r*r+.003*random()
      strip(head,tip,side,.0008,.00165,stalk,1.49)
      const centre=tip.clone().addScaledVector(radial,.001)
      centre.y+=.0019
      const petal=.0016+random()*.0025
      const warmth=.75+random()*.61
      // A slightly crumpled cup. The shadow at the base of a flower
      // survives even when just its rim is caught by grazing light.
      strip(tip.clone().addScaledVector(radial,-petal),centre,side,.0012,petal,floret,warmth)
      const lip=centre.clone().addScaledVector(radial,petal)
      lip.y+=.0016
      strip(centre,lip,side,petal,petal*.45,floret,warmth)
    }
  }
  for(let i=0;i<(lite?3:5);i++){
    const base=point(0,.565+.075*i,0),a=2.41*i+.66
    const along=point(Math.sin(a),.19+random()*.62,Math.cos(a))
    const side=point(-along.z,0,along.x),span=.106-.0085*i
    const tip=t=>base.clone().addScaledVector(along,span*t).add(point(0,.026*t*(1.36-t),0))
    strip(base,tip(.5),side,.0017,.001,leaf,1.3)
    strip(tip(.5),tip(1),side,.001,.0001,leaf,1.5)
    const count=lite?7:12
    for(let k=1;k<count;k++)for(const sign of [-1,1]){
      const t=(k+random()*.36)/count
      const shoot=tip(t+.12).addScaledVector(side,sign*(.013+.006*random())*Math.sin(t*2.91))
      strip(tip(t),shoot,along,.0027,.00026,leaf,1.27+random()*.62)
    }
  }
}

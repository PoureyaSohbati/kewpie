// The ordinary woodland fir, from a hand's length to the far ridge.
// Each instance is an entire limb. Trunk, wood and sprays share one rest
// curve. Additional twigs and individual blades grow in only within reach.
import * as T from '../lib/three.module.min.js'
import {filterFirLimbs} from './visibility.js'
import {maps,values,worldLight,plantLight} from './materials.js'
import {rng,mix} from './land.js'
import {V} from './shapes.js'

export const firRanges=lite=>lite?[12,18,3.5,5.6]:[19,28,5.4,8.8]

// Limits of four individual sprigs in the CC0 Fir Tree 01 twig texture.
// The last number is the exact x coordinate of the woody cut. Anchor
// that point to the branch, rather than the middle of the rectangle.
const cuts=[
  [.302,.225,.650,.606,.482],
  [.629,.170,.966,.550,.787],
  [.648,.631,.953,.968,.808],
  [.184,.687,.434,.960,.305]
]
const up=V(0,1,0)
function template(lite,detail,pine){
  const pos=[],uv=[],surface=[],flex=[],alternate=[],index=[]
  const r=rng(918632)
  // Sample the same polygonal centreline as the wood. For a twig
  // sprouting partway down a parent, interpolate the parent's samples.
  // This keeps every base seated during sway, including on Lite.
  const segments=lite?3:4
  const ring=t=>new T.Vector2(t*(1-t),.043*Math.sin(6.283185*t))
  function curve(x){
    const u=Math.max(0,Math.min(1,(x+.012)/.929))*segments
    const i=Math.min(segments-1,Math.floor(u))
    return ring(i/segments).lerp(ring((i+1)/segments),u-i)
  }
  function vertex(p,u,v,kind,shade,knot=curve(p.x)){
    pos.push(p.x,p.y,p.z)
    uv.push(u,v)
    alternate.push(0,0)
    surface.push(kind,shade)
    flex.push(knot.x,knot.y)
    return pos.length/3-1
  }
  // The solid leader has real thickness even when viewed along its axis.
  function wood(a,b,base,tip,rings,sides){
    const axis=b.clone().sub(a).normalize()
    const left=V().crossVectors(axis,up).normalize(),y=V().crossVectors(left,axis)
    for(let i=0;i<=rings;i++){
      const t=i/rings,mid=a.clone().lerp(b,t),rad=mix(base,tip,t)
      for(let j=0;j<sides;j++){
        const theta=j*2*Math.PI/sides
        const pt=mid.clone().addScaledVector(left,Math.cos(theta)*rad).addScaledVector(y,Math.sin(theta)*rad)
        const k=vertex(pt,j/sides*.21,t*.79,-1,.58+.34*Math.sin(theta),curve(mid.x))
        if(!i)continue
        const l=k-j+(j+1)%sides
        index.push(k-sides,l-sides,k,k,l-sides,l)
      }
    }
  }
  function spray(base,end,roll,slot,scale,shade,from=curve(base.x)){
    const axis=end.clone().sub(base),len=axis.length()
    const [u0,v0,u1,v1,centre]=cuts[slot]
    const side=V().crossVectors(axis,up).normalize()
    side.applyAxisAngle(axis.clone().normalize(),roll)
    const width=len*scale*(u1-u0)/(v1-v0)
    const steps=detail?2:1,to=curve(end.x)
    for(let j=0;j<=steps;j++){
      const t=j/steps
      const p=base.clone().addScaledVector(axis,t),knot=from.clone().lerp(to,t)
      p.y-=len*.21*t*(1-t)
      for(let i=0;i<=1;i++){
        const u=mix(u0,u1,i)
        const q=p.clone().addScaledVector(side,(u-centre)/(u1-u0)*width)
        const b=vertex(q,u,mix(v0,v1,t),1,shade*(.68+.43*t),knot)
        // In the two procedural plates the stem starts exactly at the
        // centre. Remap to its real position on the cutout from the fir.
        const centreUV=(centre-u0)/(u1-u0)
        alternate[2*b]=.5+(i-centreUV)*.8
        alternate[2*b+1]=.5*(slot%2+t)
        if(i&&j)index.push(b-3,b-2,b,b-3,b,b-1)
      }
    }
  }
  // Live, tapered individual needles at the exposed tips of the sprays.
  function needles(start,end,count){
    const d=end.clone().sub(start)
    const axis=d.clone().normalize(),left=V().crossVectors(axis,up).normalize()
    const normal=V().crossVectors(left,axis)
    for(let i=0;i<count;i++){
      const t=.44+.56*(i+.45)/count
      const stem=start.clone().addScaledVector(d,t),knot=curve(start.x).lerp(curve(end.x),t)
      const angle=i*2.4+r()*.54
      const reach=(.013+.012*r())*(1-.43*t)
      const radial=left.clone().multiplyScalar(Math.cos(angle)).addScaledVector(normal,Math.sin(angle))
      const side=V().crossVectors(radial,axis).multiplyScalar(.0009+.00065*r())
      const tip=stem.clone().addScaledVector(radial,reach).addScaledVector(axis,reach*(.64+t*.58))
      const c=.76+r()*.58
      const k=vertex(stem.clone().sub(side),0,0,2,.67*c,knot)
      vertex(stem.clone().add(side),0,0,2,.78*c,knot)
      vertex(tip,0,0,2,c,knot)
      index.push(k,k+1,k+2)
    }
  }
  if(!detail)wood(V(-.012,0,0),V(.917,0,0),.016,.0018,segments,lite?3:5)
  // Laterals hang below the leader and turn back up at the ends. Root
  // positions stay the same on both passes so no twig floats in space.
  // Ponderosas carry loose tufts of long needles at the ends of the
  // scaffolding. All side shoots start on the solid, curved leader.
  if(pine){
    const count=lite?4:7
    for(let i=0;i<count;i++)for(const sign of [-1,1]){
      const f=(i+r()*.4)/count
      const at=.289+.566*f+.018*sign
      const v=V(at,0,0)
      const reach=(1.-.53*f)*(.63+.53*r())
      const q=V(at+reach*(.114+.11*r()),reach*(.015+r()*.067),sign*reach*(.13+.124*r()))
      wood(v,q,.0073,.0012,1,3)
      const a=v.clone().lerp(q,.61)
      const t=curve(v.x).lerp(curve(q.x),.61)
      const d=q.clone().add(V(.078,.072,sign*.073))
      spray(a,d,sign*(.21+r()*.39),i%4,.94,.89,t)
      const e=q.clone().add(V(.071,.096,sign*-.021))
      spray(q,e,sign*1.39,(i+1)%4,1.13,1.07)
      if(!lite){
        const b=q.clone().add(V(.118,.053,sign*.069))
        spray(q,b,sign*.41,(i+2)%4,1.24,1.14)
      }
    }
    for(let j=0;j<5;j++){
      const a=V(.81+.018*j,0,0)
      spray(a,V(.97+.058*r(),.07+.077*r(),(j-2)*.079),j*1.96,j%4,1.07,1.11)
    }
  }
  const pairs=pine?0:lite?4:7
  for(let j=0;j<pairs;j++)for(const sign of [-1,1]){
    const k=(j+.5)/pairs
    const t=.118+.71*k+.031*sign+r()*.027
    const size=(1.31-.76*k)*(.86+.24*r())
    const a=V(t,0,0)
    const b=V(t+size*(.201+.123*r()),size*(-.065-.125*r()),size*sign*(.146+.105*r()))
    const roll=sign*(.31+r()*1.35)
    const slot=Math.floor(r()*4)
    const shade=.78+.42*r()
    if(!detail){
      spray(a,b,roll,slot,1.04,shade)
    }else{
      const fork=a.clone().lerp(b,.34)
      const attachment=t=>curve(a.x).lerp(curve(b.x),t)
      const c=b.clone();c.x+=.039;c.y-=size*.063;c.z+=sign*.066*size
      spray(fork,c,-sign*.67,(slot+1)%4,.79,shade*1.03,attachment(.34))
      if(!lite){
        const e=b.clone();e.x-=.074*size;e.y+=.127*size;e.z+=.055*sign
        spray(a.clone().lerp(b,.41),e,roll+1.62,(slot+2)%4,.85,shade*1.12,attachment(.41))
      }
    }
  }
  if(!detail&&!pine){
    spray(V(.59,0,0),V(1,.017,.019),.38,0,1.03,1.18)
    spray(V(.652,0,0),V(.984,-.051,-.036),1.77,3,.94,.99)
  }else if(detail){
    for(const sign of [-1,1]){
      const a=V(.78,0,0),b=V(1.025,.046,sign*.092)
      spray(a,b,sign*1.05,2,.74,1.31)
      wood(a,b,.003,.0009,1,3)
      needles(a,b,lite?15:34)
    }
  }
  const g=new T.InstancedBufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  g.setAttribute('surface',new T.Float32BufferAttribute(surface,2))
  g.setAttribute('flex',new T.Float32BufferAttribute(flex,2))
  g.setAttribute('alternate',new T.Float32BufferAttribute(alternate,2))
  g.setIndex(index)
  return g
}

export function firBranches(field,limbs,lite,detail,pine=false){
  if(!limbs.length)return
  const g=template(lite,detail,pine)
  const data=new T.InstancedInterleavedBuffer(new Float32Array(limbs),12)
  g.instanceCount=data.count
  for(const [name,k] of [['root',0],['aim',4],['tone',8]]){
    g.setAttribute(name,new T.InterleavedBufferAttribute(data,4,k))
  }
  const [start,end,near,far]=firRanges(lite)
  const lo=detail?near:start,hi=detail?far:end
  const material=new T.ShaderMaterial({
    side:T.DoubleSide,
    defines:detail?{FIR_TIP:1}:{BOUGH:1},
    uniforms:{...values,sprig:{value:maps.needles},wood:{value:maps.bark},mixed:{value:maps.sprays}},
    vertexShader:plantLight+`
      attribute vec4 root,aim,tone;
      attribute vec2 surface,flex,alternate;
      varying vec3 wp,lighting;
      varying vec2 tc;
      varying vec4 leaf;
      void main(){
        vec2 f=aim.xy;
        vec3 origin=root.xyz;
        vec2 side=vec2(-f.y,f.x);
        float u=position.x;
        float t=clamp(u,0.,1.);
        vec2 delta=origin.xz-cameraPosition.xz;
        float d=length(delta);
        #ifdef FIR_TIP
          d=length(origin+.52*root.w*vec3(f.x,aim.z,f.y)-cameraPosition);
        #endif
        float k=1.-smoothstep(${lo.toFixed(2)},${hi.toFixed(2)},d);
        if(k<=0.||tone.x<0.&&surface.x>0.){
          gl_Position=vec4(3.,3.,3.,1.);return;
        }
        float family=floor(tone.w);
        float seed=fract(tone.w);
        vec3 sway=meadowAir(origin.xz);
        float turn=(.82+.36*seed);
        vec3 v=position;
        // The main stem bends under its own weight but new growth lifts.
        #ifndef FIR_TIP
          if(surface.x<0.)v.yz*=smoothstep(0.,.53,k);
        #endif
        v.y+=aim.z*u-aim.w*flex.x+flex.y;
        v.z+=.57*(seed-.5)*flex.x;
        v.y+=u*.011*sway.z;
        vec3 p=origin;
        p.xz+=(v.x*f+v.z*side*turn+.067*u*sway.xy)*root.w;
        p.y+=v.y*root.w;
        float top=tone.y;
        float across=dot(keyDir.xz,f);
        float h=clamp(.13+.67*t+.33*top+.85*position.y,0.,1.);
        float rim=max(0.,dot(normalize(p-cameraPosition),keyDir));
        float outer=clamp(h*(.77+.34*across+.47*position.z*dot(keyDir.xz,side)),0.,1.);
        float lit=.32+.68*leafSun(p,grove(p));
        float sun=sunset*outer*lit;
        float warmth=pow(rim,7.)*sunset;
        vec3 ambient=mix(vec3(.46,.64,.83),vec3(.089,.164,.372),dusk)*(.53+.59*h);
        vec3 direct=vec3(1.48,1.05,.53)*sun+vec3(1.26,.49,.092)*warmth*(.12+h)*(.22+.78*lit);
        lighting=(ambient+direct)*abs(tone.x)*surface.y;
        if(surface.x<0.)lighting*=.92;
        wp=p;
        tc=uv;
        bool fan=family>.5&&surface.x==1.;
        if(fan)tc=vec2((family-1.+alternate.x)/3.,alternate.y);
        float tip=smoothstep(.71,1.,t);
        float frost=tone.z*clamp(.51+.54*h+position.y*1.95,0.,1.);
        leaf=vec4(fan?3.:surface.x,k,frost,tip);
        gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
      }`,
    fragmentShader:worldLight+`
      uniform sampler2D sprig,wood,mixed;
      varying vec3 wp,lighting;
      varying vec2 tc;
      varying vec4 leaf;
      void main(){
        float d=distance(wp,cameraPosition);
        vec3 c;
        if(leaf.x<0.){
          c=texture2D(wood,tc).rgb*vec3(.93,.82,.75);
        }else if(leaf.x<1.5||leaf.x>2.5){
          vec4 sampled=leaf.x>2.5?texture2D(mixed,tc):texture2D(sprig,tc);
          float cut=mix(.35,.071,smoothstep(.7,10.,d));
          if(sampled.a<mix(1.003,cut,sqrt(leaf.y)))discard;
          c=sampled.rgb*mix(vec3(.64,.69,1.1),vec3(1.24,1.17,.87),leaf.w);
        }else c=vec3(.092,.199,.057);
        if(leaf.x>1.5&&leaf.y<.07)discard;
        vec3 snow=vec3(.96,1.02,1.22);
        float cover=leaf.x<0.?0.:leaf.z*smoothstep(.032,.19,c.g);
        vec3 col=mix(c,snow,cover)*lighting;
        gl_FragColor=vec4(mist(col,wp),1.);
      }`
  })
  const mesh=new T.Mesh(g,material)
  mesh.name=pine?'Ponderosa boughs':detail?'Fir tips':'Fir boughs'
  mesh.frustumCulled=false
  field.add(mesh)
  filterFirLimbs(field,mesh,data,hi,detail)
}

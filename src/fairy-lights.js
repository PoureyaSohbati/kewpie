// S10 · Individual warm miniatures at real branch positions. Bake a
// small volume of incident light once. Needles, snow and bark can sample
// the glow of all strings with one lookup, including on phones.
import * as T from '../lib/three.module.min.js'
import {V,rgb} from './shapes.js'
import {rng} from './land.js'

export const lanterns=`
  uniform highp sampler3D radiance;
  uniform float bright;
  float christmas(vec3 p){
    vec3 uv=(p+vec3(9.,0.,9.))/vec3(18.,27.,18.);
    float v=texture(radiance,uv).r;
    return bright*v*v*2.84;
  }
`
function voxelise(points,weights,lite){
  const w=lite?44:72,h=w*1.5,scale=w/18
  const data=new Float32Array(w*h*w)
  const radius=1.38,extent=radius*scale
  for(let n=0;n<points.length;n+=3){
    const x=(points[n]+9)*scale-.5,y=points[n+1]*scale-.5,z=(points[n+2]+9)*scale-.5
    const k=weights[n/3]
    for(let i=Math.max(0,Math.floor(x-extent));i<=Math.min(w-1,x+extent);i++){
      const x2=(i-x)**2
      for(let j=Math.max(0,Math.floor(y-extent));j<=Math.min(h-1,y+extent);j++){
        const r2=x2+(j-y)**2
        if(r2>extent*extent)continue
        for(let l=Math.max(0,Math.floor(z-extent));l<=Math.min(w-1,z+extent);l++){
          const d=(r2+(l-z)**2)/(scale*scale)
          if(d<radius*radius)data[i+j*w+l*w*h]+=k*(1-d/(radius*radius))**2/(1.3+14*d)
        }
      }
    }
  }
  const bytes=new Uint8Array(data.length)
  for(let i=0;i<data.length;i++)bytes[i]=Math.min(255,Math.round(151.2*Math.sqrt(data[i])))
  const grid=new T.Data3DTexture(bytes,w,h,w)
  grid.format=T.RedFormat
  grid.minFilter=grid.magFilter=T.LinearFilter;grid.unpackAlignment=1;grid.needsUpdate=true
  return grid
}

export function strings(root,lite){
  const lights=[],colours=[],sizes=[],weights=[],wire=[]
  const r=rng(121947)
  function bulb(p,strength=1){
    const k=(.43+.78*r())*strength
    const dye=rgb(r()<.29?0xff922b:r()<.45?0xffcc81:0xffb142)
    lights.push(...p.toArray())
    colours.push(...dye.multiplyScalar(k).toArray())
    weights.push(k)
    sizes.push((.77+r()*.47)*(.7+.34*strength))
  }
  function connect(a,b){
    if(!lite)wire.push(...a.toArray(),...b.toArray())
  }
  // Lay a string in gentle scallops. The anchors are actual twig tips.
  function span(a,b,sag,spacing=.28,strength=1){
    const n=Math.max(2,Math.ceil(a.distanceTo(b)/spacing))
    let last=a
    for(let i=1;i<=n;i++){
      const t=i===n?1:(i+(r()-.5)*.327)/n,p=V().lerpVectors(a,b,t)
      p.y-=sag*4*t*(1-t)
      connect(last,p)
      if(i<n||r()>.38)bulb(p,strength*(.72+.51*r()))
      last=p
    }
  }
  function bake(){
    const radiance={value:voxelise(lights,weights,lite)},bright={value:1}
    const h={value:760},clock={value:0}
    if(!lite){
      const wireMesh=new T.BufferGeometry()
      wireMesh.setAttribute('position',new T.Float32BufferAttribute(wire,3))
      root.add(new T.LineSegments(wireMesh,new T.LineBasicMaterial({color:0x142326,transparent:true,opacity:.28,depthWrite:false})))
    }
    const bulbs=new T.BufferGeometry()
    bulbs.setAttribute('position',new T.Float32BufferAttribute(lights,3))
    bulbs.setAttribute('tint',new T.Float32BufferAttribute(colours,3))
    bulbs.setAttribute('size',new T.Float32BufferAttribute(sizes,1))
    const material=new T.ShaderMaterial({uniforms:{height:h,clock,bright},
      transparent:true,depthWrite:false,blending:T.AdditiveBlending,
      vertexShader:`
        attribute vec3 tint;
        attribute float size;
        uniform float height,bright,clock;
        varying vec3 colour;
        varying float core,closeup;
        void main(){
          vec4 p=modelViewMatrix*vec4(position,1.);
          gl_Position=projectionMatrix*p;
          float diameter=height*projectionMatrix[1].y*.028*size/max(.31,-p.z);
          float halo=clamp(8.+diameter*10.,7.,106.);
          gl_PointSize=halo;
          core=clamp((diameter+1.65)/halo,.054,.33);
          closeup=smoothstep(2.,6.,diameter);
          float shimmer=.97+.044*sin(position.y*3.1+position.x*6.9+clock*1.05);
          colour=tint*shimmer*bright*mix(.63,.97,smoothstep(.23,1.15,diameter));
        }
      `,
      fragmentShader:`
        varying vec3 colour;
        varying float core,closeup;
        void main(){
          vec2 v=gl_PointCoord*2.-1.;
          float d=length(v);
          if(d>1.)discard;
          float size=d/core;
          float orb=exp(-size*size*2.11);
          float filament=(1.-smoothstep(.39,.56,size))*closeup;
          float glass=exp(-315.*(size-.55)*(size-.55))*closeup;
          float glow=.27*exp(-d*6.5)+.038*exp(-d*2.47);
          float star=.055*exp(-min(abs(v.x),abs(v.y))*35.-3.8*d);
          vec3 lit=colour*(orb*(5.25-1.47*closeup)+glow+star+glass*.84);
          lit+=filament*mix(colour,vec3(colour.r),.37)*3.41;
          gl_FragColor=vec4(lit*smoothstep(0.,.33,1.-d),1.);
        }
      `})
    const lamps=new T.Points(bulbs,material)
    lamps.renderOrder=8
    root.add(lamps)
    return {radiance,bright,height:h,clock}
  }
  return {bulb,span,bake}
}

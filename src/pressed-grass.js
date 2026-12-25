// One small, moving patch of turf shared by the near blades and tufts.
// R is live contact, G is the slower spring-back. Positions stay in world
// space when the patch moves. Reuse the buffers, even during a gallop.
import * as T from '../lib/three.module.min.js'
import {clamp} from './land.js'

export class PressedGrass {
  constructor(lite){
    this.n=lite?80:128
    const n=this.n
    this.span=4.6
    this.texels=new Uint8Array(n*n*2)
    this.copy=new Uint8Array(n*n*2)
    const map=new T.DataTexture(this.texels,n,n,T.RGFormat)
    map.minFilter=map.magFilter=T.LinearFilter
    map.needsUpdate=true
    this.window=new T.Vector3(0,0,1/this.span)
    this.uniforms={pawMap:{value:map},patchOrigin:{value:this.window}}
    this.clear=true
    this.decay=0
  }
  step(dt,feet,active){
    const {n,span,texels,copy,window}=this
    const map=this.uniforms.pawMap.value
    if(!active){
      if(!this.clear){texels.fill(0);this.clear=true;map.needsUpdate=true}
      return
    }
    const k=n/span
    // Quantising the origin to a texel avoids a swimming contact edge.
    const x=Math.round((feet[0].x-span*.5)*k),z=Math.round((feet[0].y-span*.5)*k)
    const u=x-Math.round(window.x*k),v=z-Math.round(window.y*k)
    window.set(x/k,z/k,1/span)
    this.decay+=dt*255/1.39
    const release=Math.floor(this.decay)
    this.decay-=release
    if(!this.clear){
      if(u||v){
        copy.set(texels);texels.fill(0)
        const start=Math.max(0,-u),end=Math.min(n,n-u)
        if(end>start)for(let row=Math.max(0,-v);row<Math.min(n,n-v);row++){
          const first=2*((row+v)*n+start+u)
          texels.set(copy.subarray(first,first+2*(end-start)),2*(row*n+start))
        }
      }
      for(let i=0;i<texels.length;i+=2){
        texels[i]=0
        texels[i+1]=Math.max(0,texels[i+1]-release)
      }
    }
    // Each contact comes from the fitted leg. A lifted foot cannot stamp.
    for(const p of feet){
      if(p.z<.01)continue
      const a=p.x*k-x-.5,b=p.y*k-z-.5,r=.166*k
      for(let j=Math.max(0,Math.ceil(b-r));j<=Math.min(n-1,b+r);j++){
        for(let i=Math.max(0,Math.ceil(a-r));i<=Math.min(n-1,a+r);i++){
          const d=((i-a)**2+(j-b)**2)/(r*r)
          if(d>=1)continue
          const at=(j*n+i)*2
          const load=Math.round(255*p.z*clamp((1-d)*(1-d)*1.47))
          texels[at]=Math.max(texels[at],load)
          texels[at+1]=Math.max(texels[at+1],load)
        }
      }
    }
    this.clear=false;map.needsUpdate=true
  }
}

// Sample Three's existing directional depth pass on the blades themselves.
// Only the small patch near Kewpie needs a depth lookup. There is no new
// shadow pass and the hand-shadow caster never samples its own target.
export const lawnGLSL=`
  uniform vec3 patchOrigin;
  uniform sampler2D pawMap;
  #if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
    #include <packing>
    uniform sampler2D directionalShadowMap[NUM_DIR_LIGHT_SHADOWS];
    uniform mat4 directionalShadowMatrix[NUM_DIR_LIGHT_SHADOWS];
  #endif
  vec2 pawBend(vec2 p){
    vec2 uv=(p-patchOrigin.xy)*patchOrigin.z;
    if(max(abs(uv.x-.5),abs(uv.y-.5))>.5)return vec2(0.);
    return texture2D(pawMap,uv).rg;
  }
  float passingSun(vec3 p){
    #if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
      vec2 r=p.xz-pet.xy;
      if(afternoon>0.&&dot(r,r)<32.){
        vec4 sc=directionalShadowMatrix[0]*vec4(p,1.);
        vec3 q=sc.xyz/sc.w;
        if(all(greaterThan(q,vec3(0.)))&&all(lessThan(q,vec3(1.)))){
          float d=unpackRGBAToDepth(texture2D(directionalShadowMap[0],q.xy));
          return 1.-afternoon*smoothstep(.00019,.0027,q.z-d);
        }
      }
    #endif
    return 1.;
  }
`

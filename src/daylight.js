// S01–06 · A sun-space projection for direct light and a horizontal
// irradiance grid for skylight / light returned from the meadow floor.
// These extents and the low sun also drive tools/bake-daylight.mjs.
import * as T from '../lib/three.module.min.js'
import {smooth} from './land.js'

export const sunAzimuth=.569
export const sun=new T.Vector3(Math.sin(sunAzimuth),.158,-Math.cos(sunAzimuth)).normalize()
export const region={x:-14,z:-26,width:64,depth:48}
// Two shoulders beyond the eastern player limit. Leave the sight line
// between them low so the far valley can be seen behind Kewpie.
export function meadowBank(x,z){
  if(x<=44.6||z< -55||z>23)return 0
  const edge=smooth(44.6,54.4,x)*smooth(74,56,x)*smooth(-55,-37,z)*smooth(23,6,z)
  const lane=z+.375*x
  const shoulders=.78*smooth(-3,-13,lane)+2.53*smooth(-1,13,lane)
  return edge*(.28+shoulders+.57*Math.sin(.36*z+.181*x)+.22*Math.cos(.67*x+.63*z))
}

// A few natural breaks between the distant stands. Select by distance
// perpendicular to a ray, once at planting. The moving dog still walks
// through the shadows of actual foliage, with no light locked to her.
const openings=[[21.52,-8.04,1.23],[31.37,-11.84,1.11],[36.67,-13.72,1.62]]
export function treeHeight(x,z,h){
  if(x<21||x<44&&z> -26)return h
  for(const [u,v,r] of openings){
    const a=x-u,b=z-v
    const across=Math.abs(-sun.z*a+sun.x*b)
    if(across>r)continue
    const along=sun.x*a+sun.z*b
    const gap=smooth(7,15,along)*smooth(r,r*.37,across)
    h-=Math.max(0,h-(.104*along+.28))*gap
  }
  return h
}

export const daylight={
  meadowMap:{value:null}, afternoon:{value:0}
}

// Keep both fields continuous across the sploot and walking unlock.
// By the first concealed wait the path has its original blue-hour light.
export function meadowWeight(g){
  if(g.beach||g.skyOnly||g.section>'S07')return 0
  if(!g.walk)return 1
  if(g.creative)return 1-smooth(9,21,-g.pos[1])
  return 1-smooth(4,14,g.walk.peak??0)
}

// A detour can reset the route's progress when Kewpie comes back.
// Hold the dimmest reached level for this walk, without changing state.
export function afternoonFade(){
  let walk,light=1,last=0
  return g=>{
    const level=meadowWeight(g)
    if(g.creative||!g.walk||walk!==g.walk||g.time<last)light=level
    else{
      const dt=g.time-last
      const mix=1-Math.exp(-dt/.18)
      light+=Math.min(0,level-light)*mix
      if(light<.0003||g.section>'S07')light=0
    }
    walk=g.walk;last=g.time
    return light
  }
}

export function sunFoot(x,y,z){
  return [x-y*sun.x/sun.y,z-y*sun.z/sun.y]
}
const {x,z,width,depth}=region
export const fieldGLSL=`
  uniform sampler2D meadowMap;
  uniform float afternoon;
  vec2 meadowUV(vec2 p){
    return (p-vec2(${x.toFixed(1)},${z.toFixed(1)}))/vec2(${width.toFixed(1)},${depth.toFixed(1)});
  }
  float fieldEdge(vec2 uv){
    vec2 a=min(uv,1.-uv);
    return smoothstep(0.,.069,min(a.x,a.y));
  }
  // Intersect the ray with the reference plane. A tip a metre above
  // the turf receives the light passing *above* the shadow at its root.
  float meadowSun(vec3 p){
    vec2 uv=meadowUV(p.xz-p.y*vec2(${(sun.x/sun.y).toFixed(6)},${(sun.z/sun.y).toFixed(6)}));
    return mix(.59,texture2D(meadowMap,uv).r,fieldEdge(uv));
  }
  vec3 meadowLight(vec3 p){
    vec2 uv=meadowUV(p.xz);
    vec2 ambient=mix(vec2(.86,.56),texture2D(meadowMap,uv).gb,fieldEdge(uv));
    return vec3(meadowSun(p),ambient);
  }
`

// Patch the irradiance terms before the material combines them. A sky
// reflection should survive a passing shadow. The low sun should not.
export function lightSurface(shader,hasField=false){
  Object.assign(shader.uniforms,daylight)
  const src=hasField?shader.fragmentShader:fieldGLSL+shader.fragmentShader
  shader.fragmentShader=src.replace('#include <aomap_fragment>',`
    #include <aomap_fragment>
    vec3 meadowPoint=cameraPosition-vViewPosition*mat3(viewMatrix);
    vec3 skyPatch=vec3(1.);
    if(afternoon>0.){
      skyPatch=meadowLight(meadowPoint);
      vec3 wn=normal*mat3(viewMatrix);
      float groundFacing=.5-.5*wn.y;
      float lightFromSky=skyPatch.g*(.52+.48*skyPatch.g);
      vec3 skyTone=vec3(.53,.686,1.)*lightFromSky;
      // A pale straw and leaf return underneath the jaw and fingers.
      vec3 under=vec3(.24,.236,.119)*skyPatch.b*(.16+.84*groundFacing);
      float visible=mix(1.,skyPatch.r,afternoon);
      reflectedLight.directDiffuse*=visible;
      reflectedLight.directSpecular*=visible;
      reflectedLight.indirectSpecular*=mix(1.,.51+.49*skyPatch.g,afternoon);
      reflectedLight.indirectDiffuse*=mix(vec3(1.),skyTone,afternoon);
      reflectedLight.indirectDiffuse+=under*diffuseColor.rgb*afternoon;
    }`)
}

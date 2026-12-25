// P03 · Last light. Share one sun projection between snow, bark and
// granite. It is computed from the *mounted* edited map before the first
// frame. The small moving shadow camera stays with the dog and hands.
import * as T from '../lib/three.module.min.js'
import {smooth,mix} from '../src/land.js'
import {bakeTransfer,indirect,indirectGLSL} from './shelf-volume.js'

const west=new T.Vector3(-.193,.215,.978).normalize()
export const alpine={
  ...indirect,
  lateSun:{value:west},shelfLight:{value:0},passShade:{value:0},shelfDepth:{value:null},
  shelfProjection:{value:new T.Matrix4()},shelfPixel:{value:new T.Vector2()},
  skyDepth:{value:null},skyProjection:{value:new T.Matrix4()},
  farAlps:{value:null}
}
export const alpineGLSL=indirectGLSL+`
  uniform vec3 lateSun;
  uniform float shelfLight,passShade;
  uniform highp sampler2DShadow shelfDepth;
  uniform highp sampler2D skyDepth;
  uniform mat4 shelfProjection,skyProjection;
  uniform vec2 shelfPixel;
  float maskFrame(vec2 p){
    vec2 a=min(p,1.-p);
    return smoothstep(.004,.09,min(a.x,a.y));
  }
  float underSun(vec3 p,vec3 n){
    if(passShade<=0.)return 1.;
    vec3 t=(shelfProjection*vec4(p+.034*n,1.)).xyz*.5+.5;
    float k=maskFrame(t.xy);
    if(k<=.0||t.z<.001||t.z>1.)return 1.;
    // Follow the receiving plane under the filter. With a low winter
    // sun even a single texel can cover a long section of level trail.
    vec3 side=normalize(vec3(lateSun.z,0.,-lateSun.x));
    vec3 high=cross(lateSun,side);
    vec2 slope=vec2(dot(n,side),dot(n,high))/max(.17,dot(n,lateSun));
    float bias=(.022+.46*shelfPixel.x*64.*length(slope))/96.;
    float sum=0.;
    for(int i=0;i<9;i++){
      vec2 q=vec2(float(i%3)-1.,float(i/3)-1.);
      vec2 delta=q*shelfPixel*.978;
      float z=t.z+dot(delta*vec2(64.,36.),slope)/96.;
      sum+=texture(shelfDepth,vec3(t.xy+delta,z-bias));
    }
    return mix(1.,sum/9.,k);
  }
  // An orthographic depth pass from above gives contact darkening below
  // ledges and at the seam of two separate pieces. Use world metre taps,
  // independent of view depth and of the screen's resolution.
  float openSky(vec3 p,vec3 n){
    vec3 t=(skyProjection*vec4(p+.084*n,1.)).xyz*.5+.5;
    float k=maskFrame(t.xy);
    if(k<=.0||t.z<.001||t.z>1.)return 1.;
    float shade=0.;
    for(int i=0;i<9;i++){
      float a=float(i)*2.4;
      float radius=.063+.068*float(i);
      vec2 q=vec2(cos(a),sin(a))*radius/vec2(64.,36.);
      float dy=(t.z-texture2D(skyDepth,t.xy+q).r)*96.;
      shade+=smoothstep(.01+.082*radius,.18+radius,dy)*(1.-.67*smoothstep(1.,6.,dy));
    }
    return 1.-.94*k*min(1.,shade/6.8);
  }
`
export function useShelfLight(s){
  Object.assign(s.uniforms,alpine)
  s.fragmentShader=alpineGLSL+s.fragmentShader
}
export const skylight=point=>`
  vec4 lightVolume=vec4(1.,1.,.116,.24);
  if(passShade>.001){
    vec3 surfaceN=normalize(normal*mat3(viewMatrix));
    #if !defined(FLAT_SHADED)
      surfaceN=normalize(vNormal*mat3(viewMatrix))*(gl_FrontFacing?1.:-1.);
    #endif
    lightVolume=transferField(`+point+`,surfaceN);
    float sun=underSun(`+point+`,surfaceN);
    float viewSky=openSky(`+point+`,surfaceN);
    reflectedLight.directDiffuse*=mix(1.,sun,passShade);
    reflectedLight.directSpecular*=mix(1.,sun,passShade);
    float viewOpen=.71*lightVolume.r+.29*lightVolume.g;
    float fill=mix(1.,(.45+.55*viewSky)*(.23+.77*viewOpen),passShade);
    reflectedLight.indirectDiffuse*=fill;
    reflectedLight.indirectSpecular*=fill;
    // The last two channels are reflected sunlight and sky. Preserve a
    // dim cool return once the sun has disappeared beyond the summits.
    vec3 valley=vec3(.517,.213,.119)*lightVolume.b*shelfLight;
    vec3 diffuse=vec3(.161,.19,.263)*lightVolume.a;
    float weights=.245+.755*(.5-.5*surfaceN.y);
    reflectedLight.indirectDiffuse+=passShade*diffuseColor.rgb*weights*(valley+diffuse)*(.236+.764*shelfLight);
  }
`
export function shadeShelf(shader,point){
  useShelfLight(shader)
  shader.fragmentShader=shader.fragmentShader.replace('#include <aomap_fragment>',
    '#include <aomap_fragment>\n'+skylight(point))
}

// The same library plant can also appear in a sunny meadow. Attach this
// pass only when mounting the climb, leaving the original wind hook intact.
export function underCliff(mat,id){
  const wind=mat.onBeforeCompile
  const variant=mat.customProgramCacheKey()+'-under-cliff'
  if(id==='sedge')mat.color.setHex(0x92b98c)
  mat.customProgramCacheKey=()=>variant
  mat.onBeforeCompile=function(shader,renderer){
    wind.call(this,shader,renderer)
    shadeShelf(shader,'(cameraPosition-vViewPosition*mat3(viewMatrix))')
  }
}

function bake(renderer,root,terrain,lite){
  const scene=new T.Scene()
  const material=new T.MeshBasicMaterial({side:T.DoubleSide,colorWrite:false})
  // Use stand-ins so there is no change to layer visibility, instance
  // order, materials, or the collision geometry. The renderer can reuse
  // the same geometry buffers. Discard the private instance buffers.
  root.updateMatrixWorld(true)
  const collect=m=>{
    if(!m.isInstancedMesh||!m.material.userData.alpineCaster)return
    const proxy=new T.InstancedMesh(m.geometry,material,m.count)
    proxy.userData.surface=m.material.userData.volumeSurface||'rock'
    proxy.instanceMatrix.array.set(m.instanceMatrix.array.subarray(0,m.count*16))
    proxy.matrixAutoUpdate=false;proxy.matrix.copy(m.matrixWorld)
    scene.add(proxy)
  }
  root.traverseVisible(collect)
  scene.add(new T.Mesh(terrain.geometry,material))
  const current=renderer.getRenderTarget()
  const draw=(sun,view,map,scale)=>{
    const scaleUp=scale&&renderer.capabilities.maxTextureSize>=4096?2:1
    const w=lite?1024:2048*scaleUp,h=lite?576:1152*scaleUp
    const depthTexture=new T.DepthTexture(w,h,T.UnsignedIntType)
    if(scale)depthTexture.compareFunction=T.LessEqualCompare
    depthTexture.minFilter=depthTexture.magFilter=T.LinearFilter
    const out=new T.WebGLRenderTarget(w,h,{depthTexture})
    const eye=new T.OrthographicCamera(-32,32,18,-18,1,97)
    const focus=new T.Vector3(.75,12.5,-51)
    if(sun.y===1)eye.up.set(0,0,-1)
    eye.position.copy(focus).addScaledVector(sun,49)
    eye.lookAt(focus);eye.updateMatrixWorld()
    view.value.multiplyMatrices(eye.projectionMatrix,eye.matrixWorldInverse)
    renderer.setRenderTarget(out)
    renderer.clear()
    renderer.render(scene,eye)
    map.value=out.depthTexture
    if(scale)scale.value.set(1/w,1/h)
    return out
  }
  try{
    const targets=[draw(west,alpine.shelfProjection,alpine.shelfDepth,alpine.shelfPixel),
      draw(new T.Vector3(0,1,0),alpine.skyProjection,alpine.skyDepth)]
    if(!lite){
      const probes=bakeTransfer(renderer,scene,alpine)
      if(probes)targets.push(probes)
    }
    return targets
  }finally{
    renderer.setRenderTarget(current)
    for(const o of scene.children)if(o.isInstancedMesh)o.dispose()
    material.dispose()
  }
}

// Atmospheric perspective across the gorge. The distant forest and
// mountains dissolve into a cylindrical horizon in the linear light pass.
// Actual scene depth keeps every foreground surface, including the open
// trail, nearer firs, the dog and the underside of the rock, in front.
const skyBand=`
  uniform float outlook,shelfLight;
  uniform mat4 viewRay;
  uniform vec3 observer;
  uniform sampler2D farAlps;
  // Nearby ridges, boot impressions and scattered rock do not all
  // share geometry. Estimate missing diffuse light over two world-space
  // radii using the real depth of the nearest visible surfaces.
  float pathDepth(vec2 uv){
    float d=texture2D(depthTex,uv).r;
    return portrait.z*portrait.w / mix(portrait.w,portrait.z,d);
  }
  vec3 neighbour(vec2 uv,vec2 offset,vec3 v,vec2 m,float depth){
    float z=pathDepth(uv+offset);
    return v*(z-depth)+vec3(offset*m*z,0.);
  }
  float hollow(float depth){
    if(depth<.14||depth>23.)return 1.;
    // The first two columns are the horizontal and vertical ray basis.
    // Work in view space to retain accuracy on very short offsets.
    vec2 m=2.*vec2(length(viewRay[0].xyz),length(viewRay[1].xyz));
    vec3 v=vec3((coord-.5)*m,-1.);
    vec3 l=neighbour(coord,vec2(-pixel.x,0.),v,m,depth);
    vec3 r=neighbour(coord,vec2(pixel.x,0.),v,m,depth);
    vec3 d=neighbour(coord,vec2(0.,-pixel.y),v,m,depth);
    vec3 u=neighbour(coord,vec2(0.,pixel.y),v,m,depth);
    vec3 face=cross(abs(l.z)<abs(r.z)?-l:r,abs(d.z)<abs(u.z)?-d:u);
    vec3 n=face*inversesqrt(max(1e-25,dot(face,face)));
    float phase=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.005837))));
    float a=phase*1.215;
    vec2 dir=vec2(cos(a),sin(a));
    vec2 radius=vec2(.516)/(m*max(depth,1.08));
    float cover=0.;
    for(int i=0;i<24;i++){
      dir=mat2(-.737368,.67549,-.67549,-.737368)*dir;
      float k=(float(i)+.615+phase*.39)/24.;
      vec2 tap=round(dir*(1.843+k*k*radius/pixel))*pixel;
      vec3 d=neighbour(coord,tap,v,m,depth);
      float r2=max(1.e-7,dot(d,d));
      float angle=dot(d,n)*inversesqrt(r2);
      float weight=1.-smoothstep(.045,.391,r2);
      cover+=weight*max(0.,angle-.067);
    }
    return mix(exp2(-cover*.241),1.,smoothstep(11.,23.,depth));
  }
  vec3 alpineSunset(vec3 col){
    if(outlook<=.0)return col;
    float z=texture2D(depthTex,coord).r;
    float range=portrait.z*portrait.w/mix(portrait.w,portrait.z,z);
    vec3 ray=(viewRay*vec4(2.*coord-1.,1.,1.)).xyz;
    col*=mix(1.,hollow(range),outlook);
    range*=length(ray);
    if(range<16.)return col;
    vec3 d=normalize(ray);
    float a=atan(d.x,-d.z)+2.293;
    float lon=atan(sin(a),cos(a)),lat=asin(clamp(d.y,-1.,1.));
    vec2 uv=vec2(.5+lon*.434,.431+lat*1.074);
    vec2 e=min(uv,1.-uv);
    float mask=smoothstep(.001,.128,min(e.x,e.y));
    // Apply aerial haze only past the opposite slope. Avoid a ridge
    // shining through trees or buildings on the playable side of the pass.
    vec3 hit=observer+d*range;
    float across=smoothstep(-46.,-29.,hit.z);
    float air=max(smoothstep(122.,165.,range),across*smoothstep(18.,38.,range));
    vec3 ridge=texture2D(farAlps,uv,-.42).rgb;
    vec3 glow=vec3(.953,.325,.071)*exp(-21.*(lon+.368)*(lon+.368)-49.*(lat-.086)*(lat-.086))*smoothstep(-.21,.015,lat);
    vec3 color=ridge*vec3(1.152,1.094,1.067)+glow;
    color*=mix(vec3(.238,.326,.534),vec3(1.),shelfLight);
    return mix(col,color,outlook*mask*air);
  }
`
const ember=new T.Color(0xffab7a),rose=new T.Color(0x8e83b1)
const blue=new T.Color(0xb5beec),bounce=new T.Color(0xb5b0bf)
export function lastLight(marked,lite,image){
  alpine.farAlps.value=image
  const tmp=new T.Vector3()
  return {
    outlook:{value:0},
    // Carry the same warm haze into the distant firs beyond the map.
    // Their atlas uses a custom shader, so it does not inherit scene fog.
    haze:{
      uniforms:{shelfLight:alpine.shelfLight},
      source:`
        uniform float shelfLight;
        vec3 forestAir(vec3 light,float d,float frost){
          vec3 rose=vec3(.405,.241,.27);
          float h=1.-exp(-.000269*d*d);
          vec3 far=mix(light*vec3(1.127,.78,.58),rose,h);
          return mix(light,far,shelfLight*smoothstep(.12,.49,frost));
        }
      `
    },
    valley(mat){
      mat.uniforms.shelfLight=alpine.shelfLight
      mat.uniforms.farAlps=alpine.farAlps
      mat.uniforms.outlook=this.outlook
      mat.fragmentShader=mat.fragmentShader.replace('void main(){',skyBand+'void main(){').replace('vec2 q=coord-.5;','c=alpineSunset(c);\n vec2 q=coord-.5;')
    },
    init(renderer,terrain){
      this.maps=bake(renderer,marked,terrain,lite)
    },
    tick(g,key,fill,fog,scene){
      const [x,z]=g.pos
      const shade=g.beach||g.skyOnly?0:smooth(-14,-36,z)*smooth(-40,-22,x)
      const k=shade*(1-smooth(.367,.738,g.night))*(.611+.389*smooth(3,8,g.height(x,z)))
      this.outlook.value=shade*smooth(-33,-48,z)*smooth(-32,-16,x)*smooth(5,11,g.height(x,z))
      alpine.shelfLight.value=k
      alpine.passShade.value=shade
      if(!shade)return
      scene.environmentIntensity*=1-.887*shade
      key.color.lerp(ember,k)
      key.intensity=mix(key.intensity,7.67,k*k)
      tmp.copy(key.target.position).addScaledVector(west,10)
      key.position.lerp(tmp,shade)
      fill.color.lerp(blue,k);fill.groundColor.lerp(bounce,k)
      fill.intensity=mix(fill.intensity,1.57,k)
      fog.color.lerp(rose,k*.7)
      fog.density=mix(fog.density,.012,k)
    }
  }
}

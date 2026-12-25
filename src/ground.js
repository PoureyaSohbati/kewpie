// S01–S11. A single continuous terrain and a short-range shadow
// receiver. The three pigments are blended by the actual walked route.
import * as T from '../lib/three.module.min.js'
import {maps,values,secondDog,worldLight,sun} from './materials.js'
import {lightSurface,meadowBank} from './daylight.js'
import {rng,smooth,clamp} from './land.js'
// S10 · The flat summit lets a short drift feather into the main snow
// mesh. Both use the same world-space material and receive moving shade.
// Most of the relief falls inside the trunk's existing collision radius.
export function snowAtRoots(x,z){
  const r=Math.hypot(x,z)
  const a=Math.atan2(x,z)
  const lobes=.081*Math.sin(7*a+.81*r)+.053*Math.cos(11*a+1.62*r)+.049*Math.sin(3*a)
  const wind=.084*Math.sin(3.9*x+2.8*z)*Math.sin(2.9*z-3.28*x)
  const edge=r+(lobes+wind)*smooth(.2,.92,r)
  const bank=.302*smooth(1.427,.729,edge)+.058*smooth(1.456,.94,r)
  const lip=.026*Math.exp(-((edge-1.16)**2)*24)*(.67+.33*Math.cos(23*a))
  return (bank+lip+.0075)*smooth(2,1.48,r)-.008*smooth(1.69,1.98,r)
}
// The tiny bank on top of the hill affects paws and impressions only.
// It never steers the player, changes the route or moves a pickup.
export function contactHeight(g,x,z){
  const h=g.height(x,z)
  if(g.beach||g.land.pass||g.land.firstHill||Math.abs(x-g.land.tree[0])>2||Math.abs(z-g.land.tree[1])>2)return h
  return h+Math.max(0,snowAtRoots(x-g.land.tree[0],z-g.land.tree[1]))
}

function drift(land,lite,mat){
  const n=lite?34:64
  const geo=new T.PlaneGeometry(4,4,n,n).rotateX(-Math.PI/2)
  const p=geo.attributes.position,layers=new Float32Array(p.count*2)
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),z=p.getZ(i)
    const h=land.surface?land.ground(land.tree[0]+x,land.tree[1]+z):land.rise
    p.setXYZ(i,land.tree[0]+x,h-.014+snowAtRoots(x,z),land.tree[1]+z)
    layers[2*i+1]=1
  }
  geo.setAttribute('layer',new T.BufferAttribute(layers,2))
  geo.computeVertexNormals()
  const mesh=new T.Mesh(geo,mat)
  mesh.receiveShadow=true
  return mesh
}

export function makeGround(field,land,lite){
  const w=lite?236:320,h=lite?180:248
  const geo=land.surface?.()||new T.PlaneGeometry(207,159,w,h).rotateX(-Math.PI/2).translate(-2,0,-24)
  const [cx,cz,radius]=land.banks[2]||[0,0,1]
  const p=geo.attributes.position,blend=new Float32Array(p.count*2)
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),z=p.getZ(i)
    let d=9
    if(!land.pass&&x<=22&&x>=-49&&z<-7&&z>-57)d=land.near(x,z,1).d
    const bank=smooth(8,41,Math.hypot(Math.max(x-43,0,-62-x),Math.max(z-6,0,-72-z)))
    // Bend three is a drift over the rock. The soft edge stays inside
    // the existing collision circle and is tall enough to conceal the wait.
    const d2=land.pass?9:Math.hypot(x-cx,z-cz)/radius
    const drift=smooth(1.01,.20,d2)*(2.37+.16*Math.cos(x*1.21+z)+.08*Math.sin(z*1.63))
    p.setY(i,land.ground(x,z)+meadowBank(x,z)+drift-.014+bank*(-3.5+.95*Math.cos(x*.13+z*.13)+1.45*Math.sin(z*.26)))
    blend[i*2]=land.trailAt?land.trailAt(x,z):smooth(1.55,.34,d)*smooth(-7.1,-11,z)
    blend[i*2+1]=Math.max(land.snow(x,z),smooth(.996,.67,d2))
  }
  geo.setAttribute('layer',new T.BufferAttribute(blend,2))
  geo.computeVertexNormals()
  const mat=new T.MeshStandardMaterial({roughness:.91,metalness:0})
  const finish=land.floorShader
  mat.onBeforeCompile=s=>{
    Object.assign(s.uniforms,values,{soil:{value:maps.soil},sod:{value:maps.turf},sodN:{value:maps['turf-n']},wind:{value:maps.surf},ice:{value:maps['snow-n']}})
    Object.assign(s.uniforms,{friendPaws:secondDog.paws,friendHips:secondDog.haunch,friendChest:secondDog.withers,friend:secondDog.amount})
    s.vertexShader='attribute vec2 layer; varying vec2 layers; varying vec3 ground;\n'+s.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
      layers=layer;ground=position;`)
    s.fragmentShader='varying vec3 ground;varying vec2 layers;uniform sampler2D soil,sod,sodN,ice,wind;uniform vec3 paws[4],friendPaws[4],friendHips,friendChest;uniform float friend;uniform highp sampler3D canopy;\n'+worldLight+s.fragmentShader
    s.fragmentShader=s.fragmentShader.replace('#include <map_fragment>',`
      vec2 p=ground.xz;
      vec2 uv=p*.50;
      vec3 m=texture2D(sod,uv).rgb;
      vec3 m2=texture2D(sod,mat2(.077,.15,-.15,.077)*p).rgb;
      vec3 a=texture2D(soil,uv*.81).rgb;
      float rough=(m.r+m.g+m.b)*.33;
      float snow=smoothstep(.06,.9,layers.y+.64*(rough-.15));
      float fade=smoothstep(.17,.78,layers.x+(rough-.21)*1.07);
      vec4 grain=texture2D(wind,p*.019);
      float tussock=smoothstep(.16,.83,grain.b*.72+texture2D(wind,p*.17).b*.28);
      float depth=distance(cameraPosition.xz,p);
      vec3 turf=m*(vec3(.484,.549,.232)+m2*vec3(.68,.94,.56));
      turf*=mix(vec3(.48,.635,.48),vec3(1.193,1.14,1.19),tussock);
      vec3 hay=vec3(.084,.104,.026)*(.47+.64*tussock+.26*grain.g);
      turf=mix(turf,hay,smoothstep(4.,13.,depth)*.62);
      turf*=.743+.43*smoothstep(.11,.91,grain.b*.46+.59*grain.g);
      vec3 frost=texture2D(ice,uv*.79).rgb;
      ${finish?.weather||''}
      vec3 c=mix(turf,a*vec3(1.57,1.31,.94),fade);
      vec2 shade=texture2D(shadeMap,(p+vec2(88.,91.))/vec2(168.,132.)).rg;
      float ao=shade.r;
      float grassSoil=(1.-smoothstep(.026,.18,fade))*(1.-snow);
      float understory=grassSoil*smoothstep(23.,33.,-p.y)*smoothstep(1.,7.,p.x);
      c*=mix(vec3(1.),vec3(.477,.763,.583)*(.83+.38*tussock),understory);
      float glade=afternoon*(1.-snow)*fieldEdge(meadowUV(p));
      // Saturated moss at the roots, clover green on the tips and a
      // worn, softer edge alongside the first curve.
      float matting=smoothstep(.017,.263,rough);
      float cover=glade*(1.-.87*fade);
      c*=mix(vec3(1.),vec3(.446,.68,.664)*(.61+.44*matting),cover);
      ao=mix(ao,.67+.33*ao,glade);
      c=mix(c,vec3(.828,.886,.924)*(.79+.4*frost.r-.072*fade),snow);
      diffuseColor.rgb=c*mix(.69,.31,smoothstep(34.,51.,p.x))*mix(vec3(.43,.56,.76),vec3(1.),ao);
      ${finish?.tint||''}
    `).replace('#include <normal_fragment_maps>',`
      vec3 frostNormal=vec3(frost.r-.5,.86,.5-frost.g);
      float crystals=(1.-smoothstep(2.,9.,depth))*snow;
      if(crystals>.002){
        vec2 micro=texture2D(ice,p.yx*2.018).rg-.5;
        frostNormal.xz+=vec2(-micro.y,micro.x)*.68*crystals;
      }
      vec2 relief=frostNormal.xz*mix(.72,1.52,snow);
      if(glade>.001){
        vec2 folds=texture2D(sodN,uv).xy*2.-1.;
        relief=mix(relief,folds*(.61-.38*fade),glade);
      }
      ${finish?.bump||'normal=normalize(normal+mat3(viewMatrix)*vec3(relief.x,0.,relief.y));'}
    `).replace('#include <opaque_fragment>',`
      if(glade>0.){
        vec3 filtered=reflectedLight.directDiffuse*vec3(.58,.226,.041);
        // Upright tips catch a low sun even when the average slope is flat.
        outgoingLight+=glade*filtered;
      }
      // Grazing sunlight on the uneven turf where individual stems
      // are sub-pixel. Keep the same canopy gaps through the distance cut.
      if(afternoon>.0&&ground.x>8.){
        float edge=afternoon*smoothstep(8.,15.,ground.x)*smoothstep(3.,11.,depth)*(1.-fade);
        float toward=pow(max(0.,dot(normalize(ground-cameraPosition),keyDir)),4.);
        float dry=.36+.43*tussock+.29*grain.g;
        vec3 high=vec3(.142,.083,.017)*skyPatch.r*dry*(.61+toward);
        outgoingLight+=high*edge*.49;
        float verge=afternoon*smoothstep(39.,46.,ground.x+.94*tussock);
        outgoingLight*=1.-.37*verge;
        outgoingLight+=vec3(.027,.039,.016)*verge*matting*dry;
        float air=smoothstep(11.,42.,depth)*afternoon*smoothstep(8.,15.,ground.x);
        outgoingLight=mix(outgoingLight,vec3(.184,.19,.266)+vec3(.331,.114,.027)*toward,.189*air);
      }
      ${finish?.shade||`if(dusk>.03&&snow>.015){
      // The lowest strings illuminate irregular patches in the powder.
      // A contact shadow at the trunk anchors it even when the lights dim.
      vec2 delta=ground.xz-vec2(-48.,-56.);
      float r=length(delta);
      float shine=0.;
      float phi=atan(delta.y,delta.x);
      float radial=r+sin(13.*phi)*.31+cos(7.*phi)*.51;
      float ring=exp(-.156*pow(abs(radial-6.3),2.));
      float caustic=.75+.21*sin(16.*phi+sin(r))+.23*cos(7.*phi+.26*r);
      shine=ring*caustic+.23*exp(-.036*r*r);
      outgoingLight*=mix(1.,.57+.43*smoothstep(1.9,11.,r),dusk*snow);
      outgoingLight+=warmth(ground)*diffuseColor.rgb*.25;
      outgoingLight+=firLight*vec3(.261,.11,.027)*shine;
      // The hollows at the root flare stay blue. Warm reflected light on
      // the windward side separates the pale drift from the dark trunk.
      float base=1.-smoothstep(.97,2.43,r);
      float warmthAtRoot=clamp(dot(normal,normalize(mat3(viewMatrix)*vec3(.27,.78,.63))),0.,1.);
      outgoingLight*=mix(vec3(1.),vec3(.31,.39,.61),base);
      if(r<2.43){
        vec3 cone=vec3(delta.x+9.,max(ground.y-8.,0.),delta.y+9.)/vec3(18.,27.,18.);
        float v=texture(canopy,cone).r;
        outgoingLight+=firLight*vec3(.95,.438,.139)*(.074+1.25*v*v)*base*warmthAtRoot;
      }
      outgoingLight*=.46+.54*smoothstep(.81,1.24,r);
      float glimmer=fract(1331.*sin(dot(floor(ground.xz*354.),vec2(12.113,7.17))));
      float reflectivity=pow(clamp(abs(dot(normal,normalize(vViewPosition))),0.,1.),13.);
      outgoingLight+=vec3(.22,.29,.37)*snow*reflectivity*smoothstep(.986,1.,glimmer);
      }
      `}
      // Soft soil contact survives even under a sky-lit canopy. Red and
      // green share the existing world-space sample. Never tint the trail.
      outgoingLight*=mix(1.,max(.24,shade.g),grassSoil);
      if(pet.z>0.&&length(ground.xz-pet.xy)<1.08){
        float shade=0.;
        for(int toe=0;toe<4;toe++){
          vec2 offset=ground.xz-paws[toe].xy;
          shade=max(shade,exp(-244.*dot(offset,offset))*paws[toe].z);
        }
        outgoingLight*=localShade(ground)*(1.-.68*shade);
      }
      if(friend>0.&&length(ground.xz-friendHips.xy)<1.18){
        vec2 axis=friendChest.xy-friendHips.xy;
        vec2 d=ground.xz-friendHips.xy;
        float t=clamp(dot(d,axis)/max(.0001,dot(axis,axis)),0.,1.);
        vec2 v=d-t*axis;
        float h=smoothstep(.11,.72,mix(friendHips.z,friendChest.z,t));
        float body=mix(.92,.33,h)*exp(-mix(32.,9.,h)*dot(v,v));
        float pads=0.;
        for(int toe=0;toe<4;toe++){
          vec2 offset=ground.xz-friendPaws[toe].xy;
          pads=max(pads,exp(-244.*dot(offset,offset))*friendPaws[toe].z);
        }
        outgoingLight*=(1.-friend*body)*(1.-.68*friend*pads);
      }
      #include <opaque_fragment>`)
    finish?.prepare(s)
    lightSurface(s,true)
  }
  const ground=new T.Mesh(geo,mat)
  ground.receiveShadow=true;field.add(ground)
  if(!land.pass&&!land.firstHill)field.add(drift(land,lite,mat))
  return ground
}
// Compute a fixed canopy irradiance field once. Moving subjects are
// shadowed separately, keeping a 26 m tree out of a 6 m paw shadow map.
export function cover(){
  const w=1024,h=768,pixels=new Uint8Array(w*h*2).fill(255),r=rng(341)
  function dab(x,z,rx,rz,weight,channel=0){
    const px=(x+88)*w/168,pz=(z+91)*h/132
    rx*=w/168;rz*=h/132
    for(let j=Math.max(0,Math.floor(pz-rz));j<=Math.min(h-1,pz+rz);j++)
      for(let i=Math.max(0,Math.floor(px-rx));i<=Math.min(w-1,px+rx);i++){
        const a=((i-px)/rx)**2+((j-pz)/rz)**2
        if(a<1)pixels[2*(j*w+i)+channel]*=1-(1-a)*weight
      }
  }
  function shade(x,z,width,height){
    dab(x,z,width*1.7,width*1.7,.68)
    for(let j=0;j<20;j++){
      const k=(j+r())/20,d=k*height*2.14
      const radius=width*(1.24-.81*k)
      dab(x-d*sun.x+(r()-.5)*radius,z-d*sun.z+(r()-.5)*radius,radius,radius*1.2,.43)
    }
  }
  // Ground contact is independent of the long sunset shadows. Do not
  // advance their seed sequence when adding grass or a small root flare.
  shade.contact=(x,z,size,strength)=>{
    dab(x,z,size,size*.93,strength,1)
    dab(x-.46*size*sun.x,z-.46*size*sun.z,size*1.29,size*1.43,strength*.39,1)
  }
  const map=new T.DataTexture(pixels,w,h,T.RGFormat)
  map.minFilter=map.magFilter=T.LinearFilter;map.needsUpdate=true
  values.shadeMap.value=map
  return shade
}

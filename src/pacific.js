// S12–14 · A shoreline at human scale. The water path uses one draw,
// no mirrored framebuffer or screen-space history. All highlights are
// linear light in the same buffer as the actual fireworks and pier.
import * as T from '../lib/three.module.min.js'
import {maps,values,dogShade} from './materials.js'
import {tideShader} from './tide.js'
import {pier} from './pier.js'

const common=`
  uniform float phase,clock;
  uniform sampler2D ripple,beach,fine;
  uniform vec3 skyLight;
  uniform vec4 blooms[6];
  varying vec3 world;
`+tideShader+dogShade
const reflection=`
  float trail(float dx,float lamp,float width){
    float v=(dx-lamp)/width;
    return 1./(1.+v*v);
  }
  vec3 reflection(vec2 p,float distortion,float glint,float zoom){
    vec2 view=normalize(p-cameraPosition.xz+vec2(.0001));
    float dx=view.x+distortion;
    float shore=cameraPosition.z;
    float east=29.-cameraPosition.x;
    float pierDir=east/length(vec2(east,54.+shore));
    float pierDir2=(east-3.)/length(vec2(east-3.,34.+shore));
    float pier=trail(dx,pierDir,.021)+.59*trail(dx,pierDir-.055,.012)
      +.68*trail(dx,pierDir2,.011)+.39*trail(dx,pierDir2+.12,.019);
    float house=clamp(view.y*4.,0.,1.);
    vec3 r=vec3(1.,.441,.121)*(pier*.47*(1.-house)+
      house*.109*pow(.5+.5*cos(dx*38.),7.));
    vec3 sparks=vec3(0.);
    for(int i=0;i<6;i++){
      vec4 bloom=blooms[i];
      sparks+=bloom.yzw*(trail(dx,bloom.x,.035)*1.31+.23*trail(dx,bloom.x,.098));
    }
    float light=glint*glint;
    return (r*(.016+1.81*light)+sparks*(.047+2.63*light)*(1.-house))*zoom;
  }
  vec3 sandLight(vec2 p,float edge,float depth){
    vec3 grain=texture2D(beach,p*.51).rgb;
    vec4 noise=texture2D(ripple,p*.123);
    vec2 n=texture2D(fine,p*.51).rg-.5;
    float wet=1.-smoothstep(.83,2.,p.y+.71*noise.z);
    float sheen=wet*(.48+.52*exp(-abs(edge)*.69));
    float strip=pow(max(0.,noise.w),3.)*exp(-abs(edge)*1.63);
    float cool=clamp(.48+n.x*.69-n.y+.21*noise.r,.04,1.);
    vec3 c=grain*mix(vec3(.402,.327,.342),vec3(.123,.118,.181),wet)*cool;
    c+=vec3(.06,.078,.142)*sheen*(.49+noise.r*.47+n.y);
    c+=.79*strip*vec3(.148,.235,.36);
    c+=reflection(p,.21*n.x+.118*(noise.g-.5),cool,sheen*.56*smoothstep(.0,1.4,depth));
    c+=skyLight*(.064+.082*wet)*(.39+cool);
    c*=1.-.88*nearPet(p);
    return mix(c,vec3(.016,.021,.044),smoothstep(8.,38.,depth));
  }
`
const sand=common+reflection+`
  void main(){
    vec2 p=world.xz;
    vec3 c=sandLight(p,p.y-front(p.x,phase),distance(p,cameraPosition.xz));
    vec4 eb=texture2D(ripple,p*vec2(.73,.91)+.03*phase);
    float seep=p.y-front(p.x,phase)+.25*(eb.g-.48);
    float rim=exp(-max(0.,seep)*12.)*(.32+.68*eb.a);
    gl_FragColor=vec4(mix(c,vec3(.135,.231,.342),rim),1.);
    #include <colorspace_fragment>
  }
`
// The shoaling bank runs up to z = -3.39. Crests steepen toward the
// beach, and the shoal lifts the trough above the wet sand.
const surface=common+`
  varying vec3 swell;
  void main(){
    vec3 point=position;
    float k=front(point.x,phase)-point.z;
    float x=point.x,z=point.z;
    float q=.763*z-phase*1.14+.71*sin(x*.21+z*.061-phase*.13)
      +.34*sin(.61*x+.22*z+.23*phase)+.47*sin(z*.286+phase*.115);
    float a=cos(q);
    float c=cos(.71*x+1.86*z-1.541*phase+.63*sin(x*.21+phase*.73));
    float wind=.71*sin(.298*z+.17*x-phase*.736)+.29*sin(.235*z-.141*x-phase*.62);
    float crest=pow(max(0.,a),6.);
    float b=smoothstep(.19,5.,k);
    point.y=.012+b*(.127*a+.184*crest+.044*c+.12*wind+.024*sin(3.1*z+1.3*x-2.68*phase))
      +.021*exp(-abs(k)*5.);
    point.y=max(point.y,.009+min(0.,(point.z+3.42)*.29));
    point.z-=.162*sin(q)*b;
    swell=vec3(sin(q),a,c*.069+wind*.128);
    world=point;
    gl_Position=projectionMatrix*modelViewMatrix*vec4(point,1.);
  }
`
const water=common+reflection+`
  varying vec3 swell;
  void main(){
    vec2 p=world.xz;
    float k=front(p.x,phase)-p.y;
    if(k<-.055)discard;
    float depth=distance(p,cameraPosition.xz);
    float shore=smoothstep(.1,3.7,k);
    float dist=smoothstep(9.,96.,depth);
    float curl=sin(phase)*.156;
    vec4 a=texture2D(ripple,p*vec2(.062,.105)+vec2(clock*.0083,-phase*.053));
    vec4 b=texture2D(ripple,p*vec2(.263,.53)+vec2(-phase*.021,-clock*.084)+a.xy*.036);
    vec4 c=texture2D(ripple,p*vec2(.71,1.46)+b.xy*.026+vec2(.05*phase,-.077*clock));
    float noise=.48*a.b+.3*b.b+.22*c.b;
    float strand=k+(noise-.49)*.196+(c.w-.23)*.023;
    if(strand<0.)discard;
    // Wind chops modulate the sky reflection. Tip the normals of the
    // shoaling swell towards the sea and flatten them in the thin wash.
    vec2 slopes=(a.rg-.5)*.44+(b.rg-.5)*.318+(c.rg-.5)*.193;
    slopes.y+=.147*shore*swell.x*(1.+max(0.,swell.y));
    slopes*=.47+.53*shore;
    vec3 eye=normalize(cameraPosition-world);
    vec3 n=normalize(vec3(slopes.x,1.,slopes.y));
    float facing=max(0.,dot(n,eye));
    vec3 reflected=reflect(-eye,n);
    float fresnel=pow(clamp(1.-facing,0.,1.),3.);
    float sky=clamp(reflected.y+.29*noise,0.,1.);
    float glow=smoothstep(.21,.8,sky);
    vec3 deep=mix(vec3(.002,.011,.025),vec3(.039,.074,.153),1.-glow);
    vec3 ocean=mix(vec3(.003,.013,.019),deep,.37+.58*fresnel);
    ocean+=vec3(.003,.015,.024)*smoothstep(.73,.99,swell.y+noise*.29);
    float glitter=clamp(.047+.91*pow(max(0.,1.-abs(reflected.y-.236)),4.)+.11*c.r+.29*b.g,0.,1.);
    float glint=glitter*smoothstep(.16,.77,.67*b.r+.33*c.g);
    float visible=smoothstep(.0,2.9,depth)*(1.-smoothstep(17.,108.,depth));
    ocean+=reflection(p,slopes.x*.51+.064*(b.b-.5),glint,visible);
    ocean+=skyLight*(.012+.028*fresnel);
    if(strand<.74){
      vec3 bed=sandLight(p,strand,depth);
      ocean=mix(bed,ocean,smoothstep(-.17,.74,strand));
    }
    // Primary and secondary breaks peel apart. Foamy lace advects with
    // the last wash up the sand. Bubble cells disappear in the distance.
    float wind=swell.y+swell.z+1.04*(noise-.51)+.083*sin(.92*p.x+phase*.54);
    float breaker=smoothstep(.72,1.14,wind)*smoothstep(1.,3.6,k);
    vec4 lace=texture2D(ripple,p*vec2(.52,.74)+vec2(phase*.023,curl-.032*phase)+b.rg*.029);
    float froth=clamp(.65*b.a+.61*c.a+.72*lace.a,0.,1.);
    float layer=(.46+.55*lace.b)*exp(-strand*6.1)+.51*exp(-strand*1.38);
    float frothWind=(.48*lace.b+.54*noise-.43)*1.8+.54*froth;
    float foam=smoothstep(.67,1.13,layer+breaker+frothWind*.87);
    foam+=.21*exp(-strand*.77)*froth;
    float shoreLight=clamp(.23+.32*c.b+.29*lace.g+.42*froth,0.,1.);
    vec3 suds=(vec3(.186,.287,.43)+skyLight*.214)*shoreLight;
    ocean=mix(ocean,suds,clamp(foam,0.,1.)*(1.-dist*.62));
    ocean*=1.-.83*nearPet(p);
    ocean=mix(ocean,vec3(.035,.052,.106)+skyLight*.022,dist*.89);
    gl_FragColor=vec4(ocean,1.);
    #include <colorspace_fragment>
  }
`

export function pacific(scene,lite){
  const root=new T.Group();root.visible=false;scene.add(root)
  const uniforms={phase:{value:0},clock:{value:0},ripple:{value:maps.surf},pet:values.pet,haunch:values.haunch,withers:values.withers,
    beach:{value:maps.sand},fine:{value:maps['sand-n']},
    skyLight:{value:new T.Color(0)},blooms:{value:Array.from({length:6},()=>new T.Vector4(0,0,0,0))}}
  const shore=new T.PlaneGeometry(432,163,1,163).rotateX(-Math.PI/2)
  shore.translate(0,-.013,76)
  const positions=shore.attributes.position
  for(let i=0;i<positions.count;i++){
    const z=positions.getZ(i)
    positions.setY(i,-.013+Math.min(0,z+3.39)*.41)
  }
  const base=new T.Mesh(shore,new T.ShaderMaterial({uniforms,fragmentShader:sand,
    vertexShader:'varying vec3 world;void main(){world=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}' }))
  root.add(base)
  const geo=new T.PlaneGeometry(2,2,lite?110:188,lite?127:204)
  const attr=geo.attributes.position
  for(let i=0;i<attr.count;i++){
    const x=attr.getX(i),z=(attr.getY(i)+1)*.5
    attr.setXYZ(i,x*13+211*x**5,0,2.8-16*z-58*z*z-145*z**7)
  }
  // The negative Z mapping keeps the surface facing skyward.
  const ocean=new T.Mesh(geo,new T.ShaderMaterial({uniforms,fragmentShader:water,vertexShader:surface,side:T.DoubleSide}))
  root.add(ocean)
  pier(root,lite)
  return g=>{
    root.visible=g.beach&&!g.skyOnly
    if(!root.visible)return
    uniforms.clock.value=g.shore.age
    uniforms.phase.value=g.tidePhase
    uniforms.skyLight.value.setRGB(...(g.illumination||[0,0,0]))
    for(const [i,v] of uniforms.blooms.value.entries()){
      const r=g.reflections?.[i]
      if(r)v.set(...r)
      else v.set(0,0,0,0)
    }
  }
}

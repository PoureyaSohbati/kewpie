// S14 · Two shaped shells over the Pacific. The small point sets are sampled
// from the owner's portraits. No photo, backdrop, metadata or screen overlay.
import * as T from '../lib/three.module.min.js'
import {rng,ramp} from './land.js'
import {portraits,portraitEnd,breakup,shellTime} from './display.js'

const stage=`
  uniform float age, flicker, viewH, calm, span, horizon, centre, breadth, density;
  varying vec3 light;
  varying float glow;
  void hidePoint(){
    gl_Position=vec4(3.,3.,3.,1.);gl_PointSize=1.;glow=0.;light=vec3(0.);
  }
  // The shell has real depth. Preserve the bearing of each star from the
  // launch point, even though some stars are much closer than others.
  void project(vec3 p){
    gl_Position=projectionMatrix*modelViewMatrix*vec4(p.xy*(1.-p.z),p.z-1.,1.);
  }
`

const faceVertex=stage+`
  attribute vec3 pigment;
  attribute vec4 trail;
  varying vec2 direction;
  varying float glint,stretch;
  void main(){
    float phase=trail.x;
    float rim=trail.w;
    float outwards=length(position.xy);
    float ignition=.038+trail.z*.096+outwards*.13;
    float t=age-ignition;
    float release=${breakup}+trail.y*.34+.12*(1.-rim);
    float drift=max(0.,age-release);
    if(t<=0.||drift>1.57){hidePoint();return;}
    float fall=drift*(1.-calm);
    float k=clamp(t/(.72+.216*trail.z),0.,1.);
    float radius=mix(1.-pow(1.-k,3.52),1.,calm);
    vec2 unit=normalize(position.xy+vec2(.0001));
    float a=phase*6.283185;
    vec2 gust=vec2(cos(a),sin(a));
    float grit=.13+1.1*rim;
    vec2 p=position.xy*(radius+.009*(t-1.)*(1.-calm));
    p+=gust*(1.-calm)*(.046*(1.-k)+grit*.004*sin(a+t*3.65));
    p+=fall*(unit*(.042+.082*grit)+gust*(.027+.084*rim)+vec2(.045,-.034));
    p.y-=(1.-calm)*(.0033*t*t+fall*fall*(.101+.147*trail.z));
    float z=position.z*radius+.12*fall*(phase-.5);
    p*=span;
    p.y+=centre;
    project(vec3(p,z));
    float fade=smoothstep(.02,mix(.38,.79,calm),t)*(1.-smoothstep(.05,1.14,drift));
    fade*=smoothstep(horizon+.003,horizon+.04,p.y)*(1.-smoothstep(3.67,4.16,age));
    float blink=pow(max(0.,sin(a+(.72+trail.z)*5.8*flicker)),10.);
    float accent=step(.934,trail.z);
    glint=accent*(.56+2.11*blink)*(1.-calm);
    float intensity=mix(.77+.48*trail.y+.49*blink,1.,calm);
    float value=max(pigment.r,max(pigment.g,pigment.b));
    float strength=step(.48,value);
    vec3 hue=pow(pigment,vec3(2.57));
    float neckline=(1.-smoothstep(-.449,-.26,position.y))*rim;
    hue=mix(hue,hue*vec3(1.31,.94,.59)+vec3(.63,.217,.054),neckline*.94);
    hue+=vec3(.116,.038,.004)*rim*rim*strength;
    float warmFur=smoothstep(.05,.33,pigment.r-pigment.g)*(1.-smoothstep(.45,.73,pigment.b));
    hue*=mix(vec3(1.,1.18,1.),vec3(.91,1.47,.71),warmFur);
    // A few pinpoints catch along the dark hair. Leave open space between
    // them for the pupils and nose to read against the white blaze.
    hue+=vec3(.16,.121,.15)*(.28+rim)*glint;
    hue=mix(hue,hue*vec3(1.,.43,.15)+vec3(.32,.094,.022),smoothstep(.02,1.11,fall));
    float lightUp=mix(.19,1.,smoothstep(.13,.84,k))*mix(1.,.72,calm);
    light=hue*intensity*mix(1.4,2.54,strength)*lightUp;
    float size=span*viewH*density;
    float d=clamp(size*4.24,2.35,22.);
    float soft=clamp(size*4.24/d,.02,1.);
    glow=fade*soft*soft*(1.-.53*neckline);
    direction=normalize(vec2(unit.x,-unit.y)+.25*gust+vec2(0.,2.6*fall));
    stretch=1.+.81*rim+3.3*neckline+1.71*fall;
    gl_PointSize=d*stretch;
  }
`
const faceFragment=`
  varying vec2 direction;
  varying vec3 light;
  varying float glow,glint,stretch;
  void main(){
    vec2 d=(gl_PointCoord-.5)*2.;
    vec2 q=vec2(dot(d,direction),dot(d,vec2(direction.y,-direction.x))*stretch);
    float r=dot(q,q);
    if(r>1.)discard;
    float core=exp(-r*12.);
    float haze=exp(-r*4.);
    float ember=(.87*core+.073*haze)*glow/stretch;
    vec3 fire=light*ember*(1.+glint*1.8);
    gl_FragColor=vec4(fire,.44*glow*haze/stretch);
  }
`

// XY in unsigned 16-bit fixed point, RGB in display space, then the
// amount of edge falloff. Prefixes have the same spatial distribution.
function makePortrait(parent,u,lite,cloud,spark,raw){
  if(raw.byteLength!==49152*8)throw Error('Incomplete firework')
  const n=lite?20480:49152
  const bytes=new DataView(raw),random=rng(84191)
  const position=new Float32Array(n*3),pigment=new Float32Array(n*3),trail=new Float32Array(n*4)
  for(let i=0;i<n;i++){
    const off=i*8,x=bytes.getUint16(off,true)/65535-.5,y=bytes.getUint16(off+2,true)/65535-.5
    const z=.19*Math.max(0,1-5.2*(x*x+y*y))+.062*(random()-.5)
    position.set([x,y,z],i*3)
    for(let j=0;j<3;j++)pigment[i*3+j]=bytes.getUint8(off+j+4)/255
    trail.set([random(),random(),random(),bytes.getUint8(off+7)/255],i*4)
  }
  const mesh=cloud(parent,u,{position:[3,position],pigment:[3,pigment],trail:[4,trail]},faceVertex,faceFragment,24)
  Object.assign(mesh.material,{
    blending:T.CustomBlending,blendSrc:T.OneFactor,blendDst:T.OneMinusSrcAlphaFactor
  })
  fringe(mesh,u,lite,cloud,spark,position,trail)
  mesh.visible=false
  return mesh
}

// Short filaments flare away from the outline of the ears and ruff.
// The roots are the very same points as the face, behind its dark areas.
const filaments=stage+`
  attribute vec4 fibre;
  void main(){
    float k=fibre.x;
    float t=age-.085-.185*k;
    if(t<0.){hidePoint();return;}
    float spread=1.-pow(1.-min(t*1.31,1.),3.5);
    float late=max(0.,age-2.36-fibre.y*.45)*(1.-calm);
    vec2 p=position.xy;
    vec2 axis=normalize(p+vec2(.02,-.02));
    axis+=vec2(fibre.y-.5,.15*fibre.y)*.44;
    p+=axis*(k*fibre.z+.036*late);
    p*=mix(spread+.008*(t-1.),1.,calm);
    p.y-=(1.-calm)*(.0033*t*t+late*late*.14);
    p*=span;p.y+=centre;
    project(vec3(p,position.z));
    float twinkle=pow(max(0.,sin(14.*k+flicker*6.6+21.*fibre.y)),5.);
    float pulse=mix(.32+1.6*twinkle,.49,calm);
    float weight=(1.-k*k)*fibre.w*(1.-.33*calm);
    glow=weight*pulse*smoothstep(.2,.86,t)*(1.-smoothstep(2.61,3.66,age));
    glow*=smoothstep(horizon+.002,horizon+.049,p.y);
    light=mix(vec3(1.7,.62,.16),vec3(2.7,1.65,.88),fibre.y);
    gl_PointSize=clamp(viewH*span*density*2.78,1.67,9.);
  }
`
function fringe(mesh,u,lite,cloud,spark,xyz,trail){
  const rnd=rng(18721),p=[],fibre=[]
  const step=lite?12:18
  for(let i=0;i<xyz.length/3;i++){
    const x=xyz[3*i],y=xyz[3*i+1],rim=trail[4*i+3]
    const ruff=y<-.23&&rim>.26
    if(!ruff&&(rim<.59||Math.abs(x)<.142))continue
    const taper=ruff?Math.max(.21,1-3.34*Math.abs(x+.026)):1
    if(rnd()>taper*(ruff?.174:.144))continue
    const phase=rnd(),size=(ruff?.119:.081)*(.27+1.19*rnd())
    const strength=(ruff?.87:.66)*(.44+.84*rnd())
    for(let j=0;j<step;j++){
      const k=(j+.8*rnd())/step
      p.push(x+(.003+.011*k)*(rnd()-.5),y+(.003+.014*k)*(rnd()-.5),-.1)
      fibre.push(k,phase,size,strength)
    }
  }
  cloud(mesh,u,{position:[3,p],fibre:[4,fibre]},filaments,spark,23)
}

const trailVertex=stage+`
  uniform vec3 gold;
  attribute vec4 path;
  void main(){
    bool rocket=path.y<0.;
    float t=mix(age,1.44,calm)-path.x;
    if(rocket){
      if(t>0.||t<-1.08||calm>.5){hidePoint();return;}
      float k=1.+t/1.08;
      float x=(1.-k)*(.11+.021*sin(11.*k));
      float y=mix(horizon,centre,1.-(1.-k)*(1.-k));
      project(vec3(x,y,0.));
      light=vec3(1.,.67,.34);
      glow=smoothstep(0.,.13,k)*exp(-path.x*14.);
      gl_PointSize=clamp(viewH*path.w*.016,1.8,18.);
      return;
    }
    if(t<0.||age<=0.||age>4.14){hidePoint();return;}
    // Drag slows the outward motion, gravity bends the willow tips.
    // Older, scattered sparks trace the path behind each head.
    float advance=1.07*(1.-exp(-1.54*t));
    vec3 p=position;
    p.xy*=vec2(breadth,span);
    p*=advance;
    float gravity=span*path.y*t*t;
    p.y-=gravity;
    p.x+=.0043*t*t;
    float radius=length(p.xy)/span;
    p.y+=centre;
    project(p);
    float drift=path.x;
    float twinkle=.67+.33*sin(path.z+flicker*10.);
    float burn=(1.-smoothstep(1.5,3.94,age))*smoothstep(0.,.16,t);
    burn*=smoothstep(horizon+.006,horizon+.076,p.y);
    burn*=mix(1.,smoothstep(.18,.38,radius),smoothstep(.07,.52,age));
    float head=exp(-drift*28.);
    float intensity=mix(twinkle,1.,calm)*exp(-drift*.91);
    glow=burn*intensity*mix(2.,.77,calm)*min(1.,path.w);
    glow*=mix(1.,smoothstep(0.,.65,age),calm);
    vec3 colour=mix(vec3(1.,.328,.085),gold,step(.46,fract(path.z*.171)));
    light=mix(colour,vec3(1.,.77,.39),head*.72)*2.3;
    gl_PointSize=clamp(viewH*path.w*(.0107+.009*head),2.05,21.);
  }
`

function streamers(parent,u,lite,cloud,spark,seed){
  const p=[],path=[],rnd=rng(seed)
  for(let j=0;j<56;j++){
    p.push(0,0,0)
    path.push(j*.005,-1,0,j===0?1.41:.45+.42*rnd())
  }
  const main=13
  for(const sign of [-1,1])for(let j=0;j<(lite?31:61);j++){
    const primary=j<main
    const angle=primary?-.29+1.26*(j+.72*rnd())/main:rnd()*2.14-.49
    const r=primary?.823+.155*rnd():.384+.598*rnd()
    const x=sign*Math.cos(angle)*r,y=(Math.sin(angle)*1.09+.084)*r
    const z=rnd()*.26-.21,weight=.097+.064*rnd()
    const scale=primary?.98+.28*rnd():.43+.47*rnd()
    const id=rnd()*27
    const m=primary?(lite?154:328):(lite?76:125)
    for(let i=0;i<m;i++){
      const k=i/m
      const tail=k*(1.61+1.11*k)
      const scatter=(.0009+.014*k)*(i%3===1?3.25:1)
      p.push(x+(rnd()-.5)*scatter,y+(rnd()-.5)*scatter,z)
      path.push(tail,weight,id+.47*i,scale*(.54+.76*rnd())*(1.-.32*k))
    }
  }
  return cloud(parent,u,{position:[3,p],path:[4,path]},trailVertex,spark,21)
}

export function portraitShell(root,shared,lite,cloud,spark,map){
  const sky=new T.Group()
  root.add(sky)
  function setup({at,asset,gold}){
    const garden=asset==='garden'
    const u={viewH:shared.viewH,calm:shared.calm,gold:{value:new T.Color().setRGB(...gold)},
      density:{value:(lite?.00445:.00287)*(garden?1.06:1)}}
    for(const k of ['age','flicker','span','horizon','centre','breadth'])u[k]={value:0}
    const haze=new T.Sprite(new T.SpriteMaterial({map,transparent:true,depthWrite:false,
      blending:T.AdditiveBlending,color:u.gold.value}))
    haze.renderOrder=16
    sky.add(haze)
    return {at,asset,garden,u,haze,arms:streamers(sky,u,lite,cloud,spark,garden?73992:48235),face:null}
  }
  async function load(shot){
    const url=new URL('../art/'+shot.asset+'.bin',import.meta.url)
    const response=await fetch(url,{redirect:'error'})
    if(!response.ok)throw Error('Missing firework '+shot.asset)
    shot.face=makePortrait(sky,shot.u,lite,cloud,spark,await response.arrayBuffer())
  }
  let shots,ready
  return {
    prepare(){
      if(!ready){
        shots=portraits.map(setup)
        ready=Promise.all(shots.map(shot=>load(shot).catch(()=>load(shot))))
      }
      return ready
    },
    frame(g,cam){
      const {axis,t}=g.shore
      const halfH=Math.tan(cam.fov*Math.PI/360),halfW=halfH*cam.aspect
      const horizon=-Math.tan(axis.pitch)
      const top=.91*halfH,bottom=horizon+.09*halfH
      const centre=(top+bottom)/2
      sky.rotation.x=axis.pitch
      sky.scale.setScalar(Math.max(17,shared.letterDepth.value))
      for(const {at,garden,u,haze,arms,face} of shots){
        const elapsed=t-at
        const live=elapsed>0&&elapsed<portraitEnd
        arms.visible=elapsed>=-1.08&&elapsed<portraitEnd
        if(face)face.visible=live
        haze.visible=live
        if(!arms.visible)continue
        const age=shellTime(elapsed)
        u.flicker.value=elapsed
        const span=Math.min((top-bottom)*(garden?1.118:1.062),halfW*(garden?1.77:2.02))
        u.age.value=age;u.span.value=span
        u.horizon.value=horizon;u.centre.value=centre
        u.breadth.value=Math.min(.959*halfW,1.58*span)
        haze.position.set(.012*age,centre*1.16,-1.16)
        haze.scale.setScalar(span*(1.48+.40*age))
        haze.material.rotation=at+.043*age
        haze.material.opacity=g.quiet?.062*ramp(0,.63,1.5,3.5,age):
          ramp(0,.13,.39,3.26,age)*(.19+.91*Math.exp(-age*3.3))
      }
    }
  }
}

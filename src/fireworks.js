// S14 · A launch from the horizon, then expanding shells, falling
// embers and the message. All the sparks stay anchored over the sea.
import * as T from '../lib/three.module.min.js'
import {rng,ramp,smooth} from './land.js'
import {maps} from './materials.js'
import {portraitShell} from './portrait-shell.js'
import {shells,stageExtent,firePosition} from './display.js'
import {lettering} from './letters.js'

function cloud(root,uniforms,attributes,vertexShader,fragmentShader,order=20){
  const geo=new T.BufferGeometry()
  for(const [key,[size,data]] of Object.entries(attributes)){
    geo.setAttribute(key,new T.Float32BufferAttribute(data,size))
  }
  const material=new T.ShaderMaterial({uniforms,vertexShader,fragmentShader,
    depthWrite:false,transparent:true,blending:T.AdditiveBlending})
  const points=new T.Points(geo,material)
  points.frustumCulled=false;points.renderOrder=order
  root.add(points)
  return points
}
const inputs=`
  uniform float t,viewH,wide,middle,portrait,calm,unit,halfLine,firstWord,letterRise;
  varying vec3 light;
  varying float glow;
  void hidePoint(){gl_Position=vec4(3.,3.,3.,1.);gl_PointSize=1.;glow=0.;light=vec3(0.);}
`
const spark=`
  varying vec3 light;
  varying float glow;
  void main(){
    vec2 d=(gl_PointCoord-.5)*2.;
    float r=dot(d,d);
    if(r>1.)discard;
    float a=(1.83*exp(-r*16.)+.143*exp(-r*4.9))*glow;
    gl_FragColor=vec4(light,a);
  }
`
const burstVertex=inputs+`
  attribute vec4 timing;
  attribute vec4 emitter;
  attribute vec3 tint;
  void main(){
    float phase=t-emitter.x;
    float age=phase-timing.x;
    float span=timing.y;
    // The launch trail shares the first few attributes with each bloom.
    bool launch=span<0.;
    if((launch&&(age>0.||age<-.98||calm>.5))||(!launch&&(age<0.||age>span))){
      hidePoint();return;
    }
    vec3 base=vec3(emitter.y*min(wide,.99),emitter.z+middle-.157,-1.);
    if(portrait>.5)base.y+=abs(emitter.y)>.63?-.101:.086;
    vec3 loc=base;
    float size=1.;
    light=tint;
    if(launch){
      float q=clamp(1.+age/.98,0.,1.);
      loc.y=mix(-.015,base.y,1.-(1.-q)*(1.-q));
      loc.x+=.006*sin(q*8.+emitter.x)+(1.-q)*.059;
      size=timing.w*viewH*.009;
      glow=(1.-timing.x*3.58)*smoothstep(0.,.135,q)*.97;
      light=mix(tint,vec3(1.,.834,.57),.72);
    }else{
      float speed=emitter.w*min(1.24,wide*2.56);
      float f=(1.-exp(-age*2.6))*speed;
      if(calm>.5)f=speed*(.84+.16*smoothstep(0.,1.05,age));
      loc+=position*f;
      // Hot stars lose speed to drag, cool and fall, each leaving a
      // different length of incandescent trail in the coastal breeze.
      float drag=.183+.061*sin(timing.z);
      loc.y-=age*age*speed*(calm>.5?.055:drag);
      if(calm<.5)loc.x+=age*age*.0074+.0019*sin(timing.z*6.+age*12.)*age;
      size=viewH*timing.w*(.0087-.0046*age/span);
      float life=(1.-smoothstep(.41*span,span,age))*smoothstep(-.012,.057,age);
      float glint=.81+.19*sin(age*16.+timing.z);
      float tail=3.46+1.29*sin(emitter.x*2.);
      glow=life*glint*exp(-timing.x*tail);
      if(calm>.5)glow*=.32*smoothstep(0.,.43,age);
      else glow*=1.57;
      vec3 cooling=mix(tint,vec3(1.,.26,.069),smoothstep(.28,1.,age/span)*.49);
      light=mix(cooling,vec3(1.,.94,.78),.59*max(0.,1.-2.4*age/span));
    }
    // Subdue only sparks crossing the lettering, leaving each shell
    // bright outside the words. The same band fits one or two lines.
    vec2 offset=abs(loc.xy-vec2(0.,middle+letterRise));
    vec2 gap=offset-vec2(halfLine+.024,unit*(portrait>.5?1.36:.74));
    float mask=1.-smoothstep(.003,.057,max(gap.x,gap.y));
    glow*=1.-.993*mask*smoothstep(firstWord-.22,firstWord+.12,t);
    gl_Position=projectionMatrix*modelViewMatrix*vec4(loc*96.,1.);
    gl_PointSize=clamp(size,1.44,21.);
  }
`
function salutes(root,u,lite){
  const p=[],motion=[],emitter=[],tint=[],random=rng(2718)
  for(const e of shells){
    const count=Math.floor((lite?74:143)*(.77+random()*.48))
    const point=(x,y,z,t,l,r,s)=>{
      p.push(x,y,z);motion.push(t,l,r,s);tint.push(...e[4])
      emitter.push(...e.slice(0,4))
    }
    for(let j=0;j<28;j++)point(0,0,0,.0087*j,-1,0,j===0?1.62:.45+random()*.46)
    const shift=random()*6.28
    for(let j=0;j<count;j++){
      const a=shift+j*2.399963+.18*random()
      const b=(j+.5)/count*2-1
      const k=(.68+random()*.35)*Math.sqrt(1-b*b)
      const x=k*Math.sin(a),y=k*Math.cos(a),z=.77*b
      const phase=random()*6.28,life=1.15+random()*1.13,scale=.78+random()*.67
      const trail=(lite?12:22)
      for(let i=0;i<trail;i++){
        const rel=i/trail
        const off=rel*(.245+.192*rel)*(1+.35*Math.sin(phase))
        point(x,y,z,off,life,phase,scale*(i===0?1.32:.95-rel*.49))
      }
    }
  }
  return cloud(root,u,{position:[3,p],timing:[4,motion],emitter:[4,emitter],tint:[3,tint]},burstVertex,spark)
}

const letterVertex=inputs+`
  uniform float until,letterDepth;
  attribute vec3 timing;
  varying float dust;
  void main(){
    float a=t-position.z;
    if(a<0.||t>until){hidePoint();return;}
    vec3 p=vec3(position.xy*unit,-1.);
    p.y+=middle+letterRise;
    dust=timing.z;
    float life=smoothstep(-.05,.134,a)*(1.-smoothstep(until-1.46,until,t));
    float glitter=.84+.16*sin(7.12*a+timing.x*6.28);
    if(dust>.5){
      float drift=fract(a*.72+timing.y);
      p.x+=unit*(timing.x-.5)*drift*.46;
      p.y+=unit*(.06*sin(6.28*timing.x)*drift-.52*drift*drift);
      life*=.65*(1.-drift)*(1.-calm);
      gl_PointSize=clamp(unit*viewH*.093,1.6,13.);
    }else{
      life*=mix(glitter,1.,calm);
      gl_PointSize=clamp(unit*viewH*.253,6.,70.);
    }
    glow=life;
    light=mix(vec3(1.,.55,.195),vec3(1.,.91,.617),timing.y);
    gl_Position=projectionMatrix*modelViewMatrix*vec4(p*letterDepth,1.);
  }
`
const letterFragment=`
  varying float dust;
  varying vec3 light;
  varying float glow;
  void main(){
    vec2 d=(gl_PointCoord-.5)*2.;
    float a=dot(d,d);
    if(a>1.)discard;
    float core=exp(-a*39.);
    float halo=exp(-a*4.8);
    float k=dust>.5?exp(-a*7.):1.29*core+.127*halo;
    gl_FragColor=vec4(light,k*glow);
  }
`
function writing(root,u,config,narrow,lite){
  const random=rng(412),p=[],timing=[]
  const {points,width}=lettering(config.message,narrow)
  for(const [x,y,word] of points){
    p.push(x,y,config.wordSeconds[word])
    timing.push(random(),random(),0)
    if(random()<(lite?.52:.91)){
      p.push(x,y,config.wordSeconds[word]+.02)
      timing.push(random(),random(),1)
    }
  }
  const letters=cloud(root,u,{position:[3,p],timing:[3,timing]},letterVertex,letterFragment,25)
  return {letters,width}
}

export function fireworks(scene,config,lite){
  const root=new T.Group();root.visible=false;scene.add(root)
  const u={}
  for(const key of ['t','viewH','wide','middle','portrait','calm','unit','until','letterDepth','firstWord','halfLine','letterRise'])u[key]={value:0}
  u.until.value=config.displaySeconds
  u.firstWord.value=config.wordSeconds[0]
  salutes(root,u,lite)
  // Seed a diffuse veil of smoke from the same offline noise as the
  // swash. One texture and at most a handful of live sprites.
  const n=128
  const veil=new Uint8Array(n*n*4)
  const grain=maps.surf.image.data
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
    const i=y*n+x
    const d=Math.hypot(2*x/n-1,2*y/n-1)
    const v=grain[4*(2*x+y*512)+2]/255
    const a=smooth(1,0,d)
    veil[i*4]=veil[i*4+1]=veil[i*4+2]=255
    veil[i*4+3]=255*a*a*(.037+.68*v*v)
  }
  const map=new T.DataTexture(veil,n,n)
  map.magFilter=map.minFilter=T.LinearFilter
  map.needsUpdate=true
  const portrait=portraitShell(root,u,lite,cloud,spark,map)
  const glows=shells.map(e=>{
    const material=new T.SpriteMaterial({map,transparent:true,depthWrite:false,blending:T.AdditiveBlending})
    material.color.setRGB(...e[4])
    const sprite=new T.Sprite(material)
    sprite.renderOrder=16
    root.add(sprite)
    return sprite
  })
  const horizontal=writing(root,u,config,false,lite),vertical=writing(root,u,config,true,lite)
  function draw(g,cam,height){
    const s=g.shore
    root.visible=s?.stage==='show'
    if(!root.visible)return
    const {narrow,w,centre}=stageExtent(g)
    const {axis}=s
    root.position.set(axis.pos[0],g.config.eyeHeight,axis.pos[1]);root.rotation.y=-axis.yaw
    horizontal.letters.visible=!narrow;vertical.letters.visible=narrow
    const line=narrow?vertical:horizontal
    for(let i=0;i<shells.length;i++){
      const sprite=glows[i],e=shells[i],time=s.t-e[0]
      sprite.visible=time>0&&time<2.43
      if(!sprite.visible)continue
      const [x,y,r]=firePosition(g,e)
      sprite.position.set(x*96+.86*time,y*96,-96)
      sprite.material.rotation=e[0]*3.87+time*.066
      sprite.scale.setScalar(r*(227+317*smooth(0,1.56,time)))
      sprite.material.opacity=g.quiet?.071*ramp(0,.36,1.05,2.28,time):
        (.45+1.32*Math.exp(-6.97*time))*(1-smooth(.26,2.43,time))
    }
    u.t.value=s.t
    u.viewH.value=height/(2*Math.tan(cam.fov*Math.PI/360))
    u.wide.value=w;u.middle.value=centre;u.portrait.value=narrow?1:0
    u.calm.value=g.quiet?1:0
    u.unit.value=Math.min(narrow?.129:.14,(narrow?1.53:1.45)*w/line.width)
    u.halfLine.value=u.unit.value*line.width*.5
    // A nearer row of sparks over the water clears the pier, including
    // when the player has wandered east before opening the parcel.
    // The east end of the beach has a much higher palm silhouette.
    // Raise the salutation gradually there without moving the viewer.
    u.letterRise.value=.093+.161*smooth(.02,.49,axis.pos[0]/40+Math.sin(axis.yaw))
    const east=Math.sin(axis.yaw)+Math.cos(axis.yaw)*u.halfLine.value
    u.letterDepth.value=Math.min(48,(23-axis.pos[0])/Math.max(.01,east))
    portrait.frame(g,cam)
  }
  return {draw,prepare:portrait.prepare}
}

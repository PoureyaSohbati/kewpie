// Loose powder on the pass. The wind is integrated, so changing its
// bearing cannot rotate the snow cloud or teleport a flake. Keep both
// distance seams and the top / bottom of each world-space cell invisible.
import * as T from '../lib/three.module.min.js'
import {rng,smooth} from '../src/land.js'
import {alpine,alpineGLSL} from './alpine-light.js'
import {values} from '../src/materials.js'

export function flurries(parent,lite){
  const r=rng(194806)
  const geo=new T.BufferGeometry()
  const p=[],shape=[]
  const count=lite?1641:3803
  for(let k=0;k<count;k++){
    p.push(22*r(),10*r(),22*r())
    shape.push(.46+.64*r(),.08+.92*r()**2,r()*.94,r()*6.283)
  }
  geo.setAttribute('position',new T.Float32BufferAttribute(p,3))
  geo.setAttribute('style',new T.Float32BufferAttribute(shape,4))
  const uniforms={...alpine,windFlow:values.windFlow,
    sweep:{value:new T.Vector3()},weather:{value:0},resolution:{value:1}}
  const fall=new T.ShaderMaterial({
    uniforms,transparent:true,depthTest:true,depthWrite:false,
    vertexShader:alpineGLSL+`
      uniform vec3 sweep;
      uniform vec4 windFlow;
      uniform float weather,resolution;
      attribute vec4 style;
      varying vec4 colour;
      void main(){
        vec3 pos=position;
        float time=sweep.z,swirl=style.w+time*style.x;
        pos.xz+=sweep.xy*(.71+.49*style.z)+vec2(sin(swirl),cos(swirl*1.36))*.29;
        pos.y+=.136*sin(2.4*swirl)-style.x*time;
        vec3 diff=mod(pos-cameraPosition,vec3(22.,10.,22.))-vec3(11.,5.,11.);
        vec3 world=cameraPosition+diff;
        vec4 v=viewMatrix*vec4(world,1.);
        float d=length(diff);
        float fade=smoothstep(.44,1.76,d)*(1.-smoothstep(7.,10.9,d))*(1.-smoothstep(3.41,4.89,abs(diff.y)));
        // The same roof that blocks sunlight also stops vertical snowfall.
        vec3 top=(skyProjection*vec4(world,1.)).xyz*.5+.5;
        float drop=96.*(texture2D(skyDepth,top.xy).r-top.z);
        float roof=maskFrame(top.xy)*(1.-smoothstep(-.036,.21,drop));
        fade*=1.-roof*(1.-.32*windFlow.z);
        float shaft=shelfLight*underSun(world,vec3(0.,1.,0.));
        float shine=.689+.311*pow(.5+.5*sin(2.24*swirl),3.);
        float extent=resolution*(.0081+.0157*style.y)/max(.28,-v.z);
        gl_PointSize=clamp(extent,1.72,9.7);
        gl_Position=projectionMatrix*v;
        colour=vec4(mix(vec3(.789,.816,1.),vec3(1.86,1.471,1.099),shaft),
          weather*fade*shine*min(1.,extent*.963)*mix(.755,1.,style.y));
      }`,
    fragmentShader:`
      varying vec4 colour;
      void main(){
        vec2 q=gl_PointCoord-.5;
        gl_FragColor=vec4(colour.rgb,colour.a*(1.-smoothstep(.051,.248,dot(q,q))));
      }`
  })
  const points=new T.Points(geo,fall)
  points.name='Windblown snow';points.frustumCulled=false;points.renderOrder=8
  parent.add(points)
  // Thin streamers shed by the raised edge. Use the exact terrain
  // elevation at each root and throughout each short flight.
  const n=lite?14:31,stream=new T.BufferGeometry()
  const roots=new Float32Array(n*3),a=new Float32Array(n*3)
  const trails=Array.from({length:n},(_,i)=>({
    phase:r(),x:0,z:0,scale:.24+.74*r(),speed:.54+.62*r(),id:i,age:1
  }))
  const positions=new T.BufferAttribute(roots,3).setUsage(T.DynamicDrawUsage)
  const curve=new T.BufferAttribute(a,3).setUsage(T.DynamicDrawUsage)
  stream.setAttribute('position',positions);stream.setAttribute('plume',curve)
  const mist=new T.Points(stream,new T.ShaderMaterial({
    transparent:true,depthWrite:false,uniforms,
    vertexShader:`
      uniform float resolution,weather;
      uniform vec4 windFlow;
      attribute vec3 plume;
      varying float strength,phase;
      varying vec2 along;
      void main(){
        vec4 v=viewMatrix*vec4(position,1.);
        gl_Position=projectionMatrix*v;
        gl_PointSize=clamp(resolution*plume.x/max(.28,-v.z),1.,202.);
        strength=weather*windFlow.z*plume.y*.168*smoothstep(.57,2.,-v.z)*(1.-smoothstep(8.,15.,-v.z));
        phase=plume.z;
        vec2 line=(mat3(viewMatrix)*vec3(windFlow.x,.137,windFlow.y)).xy;
        along=normalize(line*vec2(1.,-1.)+vec2(.0001));
      }`,
    fragmentShader:`
      varying float strength,phase;
      varying vec2 along;
      void main(){
        vec2 q=(gl_PointCoord-.5)*2.;
        float u=dot(q,along),v=dot(q,vec2(-along.y,along.x));
        float t=1.-smoothstep(.01,1.,u*u+v*v*9.);
        float f=.65+.19*sin(u*7.+phase+v*4.)+.15*cos(u*17.-v*9.+phase);
        gl_FragColor=vec4(.77,.807,.916,strength*f*t);
      }`
  }))
  mist.name='Surface spindrift';mist.frustumCulled=false;mist.renderOrder=7
  parent.add(mist)
  const shift=uniforms.sweep.value
  return (g,height,dt)=>{
    const x=g.pos[0],z=g.pos[1],w=g.wind
    const snowy=g.land.snow(x,z)
    const amount=smooth(.03,.94,snowy)*smooth(4,8.3,g.height(x,z))*(1.-smooth(.67,.944,g.night))
    points.visible=!g.beach&&!g.skyOnly&&amount>.002&&!g.quiet
    mist.visible=points.visible&&w.force>.04
    if(!points.visible)return
    shift.x+=w.dx*w.force*dt*1.71
    shift.y+=w.dz*w.force*dt*1.71
    shift.z+=dt
    uniforms.weather.value=amount
    uniforms.resolution.value=height
    if(!mist.visible)return
    for(const o of trails){
      const k=o.id
      o.age+=dt*o.speed*.55
      if(o.age>=1||Math.hypot(o.x-x,o.z-z)>14){
        o.age=o.phase;o.phase=0
        const s=g.land.near(x,z).s+11*r()-4
        const [u,v]=g.land.at(s),[tx,tz]=g.land.at(s+.23)
        const edge=(r()<.5?-1:1)*(.82+1.21*r())/Math.max(.1,Math.hypot(tx-u,tz-v))
        o.x=u+(tz-v)*edge;o.z=v-(tx-u)*edge
      }
      o.x+=w.dx*w.force*dt*o.speed*2.84
      o.z+=w.dz*w.force*dt*o.speed*2.84
      const wave=Math.sin(o.age*Math.PI)
      positions.setXYZ(k,o.x,g.height(o.x,o.z)+.059+.276*wave*o.scale,o.z)
      curve.setXYZ(k,.33+1.57*o.scale*wave,wave*wave,k+o.age*4)
    }
    positions.needsUpdate=curve.needsUpdate=true
  }
}

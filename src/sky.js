import * as T from '../lib/three.module.min.js'
import {starField} from './stars.js'
import {maps,values,sun} from './materials.js'
import {rgb,V} from './shapes.js'
import {smooth,mix} from './land.js'
import {afternoonFade} from './daylight.js'
export function atmosphere(scene,lite){
  const afternoon=afternoonFade()
  const sky=new T.Mesh(new T.SphereGeometry(320,40,20),new T.ShaderMaterial({
    uniforms:{night:{value:0},time:{value:0},amount:{value:1},valley:{value:maps.valley},dome:{value:maps.dome},milky:{value:maps.galaxy},keyDir:{value:sun}},
    side:T.BackSide,depthWrite:false,
    vertexShader:`
      varying vec3 ray;
      void main(){ray=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}
    `,
    fragmentShader:`
      varying vec3 ray;
      uniform float night,time,amount;
      uniform sampler2D valley,dome,milky;
      uniform vec3 keyDir;
      void main(){
        vec3 d=normalize(ray);
        float y=max(d.y,0.);
        float azimuth=length(d.xz)<1e-6?0.:atan(d.x,-d.z);
        float az=azimuth-1.212;
        az=atan(sin(az),cos(az));
        float lat=asin(d.y);
        float u=az*(.342+.126*smoothstep(-.07,.65,az))+.5;
        float v=.317+(lat-.158)*1.36;
        // One turn of longitude samples one turn of the real sky.
        // Unwrap screen derivatives too, including the back meridian.
        vec2 uv=vec2(.50856+azimuth*.159154943,lat*.636619772);
        vec2 dx=dFdx(uv),dy=dFdy(uv);
        dx.x-=floor(dx.x+.5);
        dy.x-=floor(dy.x+.5);
        vec3 field=textureGrad(dome,uv,dx,dy).rgb;
        float toward=.5+.5*dot(d,normalize(vec3(keyDir.x,0.,keyDir.z)));
        float height=smoothstep(.08,.66,lat);
        float warmth=pow(toward,1.63)*(1.-.82*height);
        float outline=smoothstep(.105,.18,lat);
        float veil=field.r*outline;
        float sunlit=smoothstep(.205,.902,field.g);
        vec3 horizon=mix(vec3(.343,.234,.304),vec3(.85,.368,.199),warmth);
        vec3 blue=mix(vec3(.152,.256,.493),vec3(.066,.155,.35),smoothstep(.52,1.45,lat));
        vec3 sky=mix(horizon,blue,smoothstep(.11,.495,lat));
        vec3 shadow=mix(vec3(.079,.069,.146),vec3(.094,.11,.21),height);
        vec3 lining=mix(vec3(.52,.321,.382),vec3(1.07,.511,.293),min(1.,warmth+.09));
        vec3 lit=mix(shadow,lining,sunlit)+vec3(.062,.027,.009)*sunlit*(1.-field.r);
        // Thin edges transmit more of the sky. Their warm highlights
        // remain visible without painting an outline round every cloud.
        float thin=(1.-field.r)*(1.-sunlit);
        sky=mix(sky,lit,veil*(1.-.6*thin));
        // A narrow last strip of pink below the cool cloud base
        // separates the back wall of the valley from the snow line.
        float afterglow=exp(-87.*(lat-.206)*(lat-.206))*(1.-warmth);
        sky+=vec3(.216,.045,.013)*afterglow*(1.-.32*veil);
        vec3 hills=mix(vec3(.199,.158,.231),vec3(.018,.032,.068),field.b);
        hills+=vec3(.054,.021,.007)*(1.-field.b)*warmth;
        sky=mix(sky,hills,smoothstep(.062,.275,field.b));
        // The original composition frames Kewpie's run. End its blend
        // before either edge of the valley plate, at native cloud scale.
        vec3 ridge=texture2D(valley,vec2(u,v)).rgb;
        float rim=max(smoothstep(.32,.494,abs(u-.5)),smoothstep(.66,.987,v));
        float evening=smoothstep(.04,.91,night);
        float gain=1.-smoothstep(.09,.62,night);
        float l=clamp(dot(d,keyDir),0.,1.);
        vec3 clouds=mix(ridge,sky,rim);
        vec3 col=clouds*(1.32+.19*smoothstep(.31,.82,v));
        col+=gain*vec3(1.,.5,.141)*(pow(l,42.)*.124+pow(l,441.)*.768+
          pow(l,3186.)*2.68+smoothstep(.999926,.999969,l)*24.);
        col*=mix(vec3(1.),vec3(.32,.39,.59),evening);
        if(night>0.){
          vec3 dark=mix(vec3(.045,.067,.129),vec3(.003,.006,.021),smoothstep(.0,.47,y));
          vec2 p=d.xz/(1.+y);
          // The Milky Way arcs across the summit and the Pacific.
          vec2 axes=vec2(dot(p,vec2(.54,.84)),dot(p,vec2(.84,-.54))+.055);
          vec2 galaxy=.5+axes*vec2(1450./3072.,1450./1024.);
          vec3 light=texture2D(milky,galaxy,-.26).rgb;
          vec3 diffuse=texture2D(milky,galaxy,2.6).rgb;
          vec3 dust=max(vec3(0.),light+.61*(light-diffuse));
          dark+=vec3(.45,.48,.65)*dust*(.51+.49*smoothstep(.01,.43,y));
          dark+=vec3(.009,.004,.017)*exp(-abs(axes.y)*5.4)*y;
          float west=clamp(dot(d,normalize(vec3(-.72,.146,-.68))),0.,1.);
          float belt=exp(-35.*(y-.146)*(y-.146));
          float lastLight=smoothstep(.13,.49,night)*(1.-smoothstep(.48,.917,night));
          col+=lastLight*(pow(west,24.)*vec3(1.16,.496,.183)+
               belt*pow(west,4.)*vec3(.35,.135,.097)+vec3(.03,.074,.142));
          col=mix(col,dark,smoothstep(.21,.952,night));
        }
        gl_FragColor=vec4(col,amount);
        #include <colorspace_fragment>
      }
    `
  }))
  // Draw behind opaque geometry after depth is populated, before the stars.
  sky.renderOrder=95;sky.frustumCulled=false;scene.add(sky)
  const stars=starField(scene,sky,lite)
  const key=new T.DirectionalLight(0xffd392,2.52)
  const fill=new T.HemisphereLight(0xcde0ff,0xc49463,1.06)
  scene.add(key,fill,key.target)
  key.castShadow=true
  key.shadow.mapSize.setScalar(lite?512:1536)
  Object.assign(key.shadow.camera,{left:-3,right:3,bottom:-3,top:3,near:.12,far:23})
  key.shadow.camera.updateProjectionMatrix()
  key.shadow.normalBias=.003;key.shadow.bias=-.00021;key.shadow.radius=2.7
  const fog=scene.fog=new T.FogExp2(0xbeb1a7,.0141)
  const peach=rgb(0xcebaa6),navy=rgb(0x33446a),dusk=rgb(0xffca83),blue=rgb(0xaac7ff)
  const skyLight=rgb(0xd7e6ff),nightLight=rgb(0x9bbcff)
  const temp=V(),grassTint=rgb(0xa29b60),veil=rgb(0x918eab)
  // The probe's brightest part and the key agree in azimuth.
  scene.environmentRotation.set(0,-.088,0)
  return function light(camera,g,height){
    values.viewer.value.copy(camera.position)
    sky.position.copy(camera.position)
    stars(camera,g,height)
    const t=g.night
    const late=values.afternoon.value=afternoon(g)
    const l=1-smooth(.09,.62,t)
    values.dusk.value=t
    values.windTime.value=g.time*(g.quiet?.22:1.)
    const {dx,dz,force,gust,x:travelX,z:travelZ,time}=g.wind
    values.windFlow.value.set(dx,dz,force,gust)
    values.windTravel.value.set(travelX,travelZ,time)
    values.sunset.value=l
    values.firLight.value=g.revealed&&!g.beach&&!g.land.pass&&!g.land.firstHill?t*(1-(g.silence||0)*.72):0
    const dog=g.dog
    const [x,z]=dog.pos
    values.pet.value.set(x,z,dog.visible?1-smooth(.01,.42,dog.pose.lift):0)
    sky.material.uniforms.night.value=t
    sky.material.uniforms.time.value=g.time
    scene.environment=(t>.73?maps.blue:maps.amber)||null
    scene.environmentIntensity=t>.73?.41*smooth(.73,.99,t):(.47-.29*t)*(1-smooth(.43,.73,t))
    key.color.copy(dusk).lerp(blue,smooth(.17,.84,t))
    key.intensity=mix(2.63,.484,smooth(.06,.85,t))
    key.target.position.set(x,g.height(x,z)+.49,z)
    // The same shadow map follows the hand contact patch until the meadow
    // opens. Only the blades in that patch need to cast. Give the map back
    // to Kewpie as soon as she comes into view.
    const meadow=g.section==='S01'||g.section==='S02'
    const span=meadow?.95:3
    const shadow=key.shadow.camera
    if(shadow.right!==span){
      Object.assign(shadow,{left:-span,right:span,bottom:-span,top:span})
      shadow.updateProjectionMatrix()
    }
    if(meadow||!dog.visible)key.target.position.copy(camera.position)
    if(meadow)key.target.position.y-=.14
    // The height of the actual disc sets the direction of the moving
    // shadows. The old steeper key returns gradually past the glade.
    const slope=mix(.48+.74*t,sun.y,late)
    key.position.copy(key.target.position).addScaledVector(temp.copy(sun).setY(slope).normalize(),10)
    fill.color.copy(skyLight).lerp(nightLight,t)
    fill.groundColor.setHex(0xd7a06b).lerp(navy,t)
    fill.intensity=mix(.97,.46,t)
    fog.color.copy(peach).lerp(navy,t)
    if(g.beach){
      fog.color.setHex(0x273149);key.color.setHex(0xffcc9b);key.intensity=.88
      fill.color.setHex(0x8db6ff);fill.intensity=.78
      if(g.illumination){
        fill.color.add(rgb(0).setRGB(...g.illumination))
        fill.intensity+=.72*Math.max(...g.illumination)
      }
    }
    fog.density=mix(.0068,.008,t)
    if(late>0){
      key.intensity=mix(key.intensity,4.95,late)
      fill.groundColor.lerp(grassTint,late)
      fill.intensity*=1-.19*late
      scene.environmentIntensity*=1-.12*late
      fog.color.lerp(veil,late)
    }
    g.land.lastLight?.tick(g,key,fill,fog,scene)
  }
}

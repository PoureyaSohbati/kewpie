// The entire world shares one scene-referred linear buffer. Pool small
// postprocess targets and keep the greeting, controls and text in the DOM.
import * as T from '../lib/three.module.min.js'
import {Presentation} from './presentation.js'
import {sun,values} from './materials.js'
import {fieldGLSL,daylight} from './daylight.js'
const vertexShader=`varying vec2 coord;
void main(){coord=uv;gl_Position=vec4(position.xy,0.,1.);}`
const inputs=`
varying vec2 coord;
uniform sampler2D full,small,light,depthTex;
uniform vec4 portrait;
uniform vec2 pixel,dir,source;
uniform float halo,exposure,hdr,furFilter;
`
function pass(uniforms,main){
  return new T.ShaderMaterial({uniforms,vertexShader,depthTest:false,depthWrite:false,
    fragmentShader:inputs+main})
}
export function lens(renderer,lite,firstLook,lastLight){
  const canvas=renderer.domElement
  const fp=renderer.extensions.has('EXT_color_buffer_float')
  const type=fp?T.HalfFloatType:T.UnsignedByteType
  const opts={type,depthBuffer:false}
  const frame=new T.WebGLRenderTarget(1,1,{type})
  // Close focus only for the first unhurried greeting. Keep the hand
  // and any object between it and Kewpie crisp. The pass also needs
  // linear depth to resolve the distant valley on either quality level.
  if(!lite||lastLight)frame.depthTexture=new T.DepthTexture(1,1,T.UnsignedIntType)
  const blur=new T.WebGLRenderTarget(1,1,opts)
  const cloud=new T.WebGLRenderTarget(1,1,opts)
  const veil=new T.WebGLRenderTarget(1,1,opts)
  const show=new Presentation(renderer)
  const u={...daylight,furFilter:{value:0},viewRay:{value:new T.Matrix4()},observer:{value:new T.Vector3()},keyDir:{value:sun},depthTex:{value:frame.depthTexture||null},portrait:{value:new T.Vector4()},full:{value:frame.texture},small:{value:blur.texture},light:{value:veil.texture},
    source:{value:new T.Vector2()},pixel:{value:new T.Vector2()},dir:{value:new T.Vector2()},
    exposure:{value:1},halo:{value:0},hdr:{value:0}}
  const extract=pass(u,`
    void main(){
      vec2 a=vec2(pixel.x,pixel.y)*1.12;
      vec3 c=(texture2D(full,coord+a).rgb+texture2D(full,coord-a).rgb+
        texture2D(full,coord+vec2(a.x,-a.y)).rgb+texture2D(full,coord+vec2(-a.x,a.y)).rgb)*.25;
      float peak=max(c.r,max(c.g,c.b));
      float gap=smoothstep(.43,1.06,peak);
      ${lite?'':'if(halo>.001)gap*=smoothstep(.999841,.999969,texture2D(depthTex,coord).r);'}
      gl_FragColor=vec4(min(vec3(6.),c)*smoothstep(.83,1.78,peak),gap);
    }`)
  // March towards the first visible surface in the quarter-size buffer.
  // Project each location back along the real sun ray through the same
  // canopy as the grass. Keep Lite on the existing single shaft filter.
  const air=lite?'':fieldGLSL+`
    uniform vec3 observer,keyDir;
    uniform mat4 viewRay;
    float throughAir(){
      vec3 v=(viewRay*vec4(coord*2.-1.,1.,1.)).xyz;
      vec3 ray=normalize(v);
      float alignment=max(0.,dot(ray,keyDir));
      if(alignment<.46||ray.y>.43)return 0.;
      float d=texture2D(depthTex,coord).r;
      float distance=portrait.z*portrait.w/mix(portrait.w,portrait.z,d);
      float span=min(28.,distance*length(v));
      if(span<1.)return 0.;
      float shift=fract(dot(floor(gl_FragCoord.xy),vec2(.75487767,.56984029)));
      float density=0.;
      for(int i=0;i<14;i++){
        float t=(float(i)+.28+.46*shift)/14.;
        vec3 p=observer+ray*(span*t);
        float opening=meadowSun(p);
        float height=1.-smoothstep(.6,6.4,p.y);
        density+=height*opening*opening*(1.-.39*t);
      }
      return density*span/14.*(.0013+.0135*pow(alignment,14.));
    }
  `
  const scatter=pass(u,air+`
    void main(){
      vec4 glow=texture2D(small,coord)*.23;
      for(int i=1;i<=4;i++){
        vec2 off=dir*float(i)*1.6;
        float k=exp(-float(i*i)*.165)*.239;
        glow+=k*(texture2D(small,coord-off)+texture2D(small,coord+off));
      }
      vec2 rel=coord-source;
      float gain=0.;
      if(dir.x>0.&&halo>.002&&dot(rel,rel)<.53){
        // Integrate sky visibility between the sun and this pixel.
        // Near tree tips break the beam. Foreground hands remain in shade.
        float len=length(rel*vec2(pixel.y/pixel.x,1.));
        float beam=0.;
        const int count=${lite?11:24};
        float extent=min(1.,.137/max(.01,len));
        for(int j=0;j<count;j++){
          float u=(float(j)+.62)/float(count);
          vec2 pos=source+rel*(.047+u*.953)*extent;
          beam+=texture2D(small,pos).a*(1.4-.8*u);
        }
        float shaft=beam/float(count);
        float blend=exp(-4.36*len);
        // The dense foreground occludes the direct disc. A gap between
        // neighbouring branches still admits the broad forward lobe.
        float lobe=smoothstep(.165,.806,shaft);
        gain=halo*((lobe*lobe*.78+.118*shaft)*blend+.032*exp(-len*14.));
      }else if(dir.y>0.){
        gain=texture2D(small,coord).a;
        ${lite?'':'if(halo>.01&&afternoon>.01)gain+=halo*afternoon*throughAir();'}
      }
      gl_FragColor=vec4(glow.rgb, gain);
    }`)
  const finish=pass(u,fieldGLSL+`
    // Smooth shoulder above middle grey. Keep the relative RGB of the
    // midtones; let very bright fire and the solar core lose saturation.
    vec3 film(vec3 s){
      s=max(vec3(0.),s-.002);
      float v=max(s.r,max(s.g,s.b));
      float peak=v<.56?v:.56+.44*(1.-.44/(v-.12));
      vec3 y=s*(peak/max(v,.00001));
      y=mix(y,vec3(peak),1.-1./(1.+max(0.,v-.73)*.26));
      return y*(1.+hdr*min(2.42,.44*max(v-1.25,0.)));
    }
    void main(){
      vec3 c=texture2D(full,coord).rgb;
      // Smooth subpixel tips against the bright snow at the reunion.
      float fibre=max(furFilter,${lite?'afternoon':'0.'});
      if(fibre>0.){
        vec2 tap=.61*pixel;
        vec3 nw=texture2D(full,coord-tap).rgb,se=texture2D(full,coord+tap).rgb;
        vec3 sw=texture2D(full,coord+vec2(-tap.x,tap.y)).rgb;
        vec3 ne=texture2D(full,coord+vec2(tap.x,-tap.y)).rgb;
        vec3 mean=(nw+ne+sw+se)*.25;
        vec3 luma=vec3(.23,.68,.09);
        float contrast=abs(dot(c-mean,luma))/max(.046,dot(mean+c,luma));
        c=mix(c,mean,fibre*(.61*smoothstep(.067,.56,contrast)+.23*furFilter));
      }
      ${lite?'':`
      if(abs(portrait.x)>.001){
        float depth=texture2D(depthTex,coord).r;
        float z=portrait.z*portrait.w/mix(portrait.w,portrait.z,depth);
        // Negative strength selects the short focus range for a photograph.
        float aperture=portrait.x<0.?-portrait.x*smoothstep(.025,.176,z-portrait.y):
          portrait.x*smoothstep(.18,1.53,z-portrait.y);
        if(aperture>.028){
          vec3 total=c; float weight=1.;
          vec2 stepUV=vec2(pixel.x/pixel.y,1.)*.0069*aperture;
          vec2 seed=vec2(0.,1.);
          int taps=portrait.x<0.?32:12;
          for(int j=0;j<taps;j++){
            seed=mat2(-.737,.676,-.676,-.737)*seed;
            vec2 tc=coord+seed*stepUV*sqrt((float(j)+.5)/float(taps));
            vec3 bg=texture2D(full,tc).rgb;
            float k=1.+.5*min(2.,dot(bg,vec3(.24,.69,.07)));
            total+=bg*k;
            weight+=k;
          }
          c=total/weight;
        }
      }
      `}
      vec4 glow=texture2D(light,coord);
      float scattering=glow.a;
      ${lite?'':'if(halo>.002)scattering*=smoothstep(.962,.995,texture2D(depthTex,coord).r);'}
      c+=glow.rgb*.129+vec3(1.,.464,.124)*scattering*.94;
      vec2 q=coord-.5;
      float t=1.-.34*dot(q,q);
      vec3 colour=film(c*t*exposure);
      gl_FragColor=vec4(colour,1.);
      #include <colorspace_fragment>
      float d=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.005837))));
      gl_FragColor.rgb+=(d-.5)/255.;
    }`)
  lastLight?.valley(finish)
  const plane=new T.Mesh(new T.PlaneGeometry(2,2),extract)
  const view=new T.OrthographicCamera(-1,1,1,-1,0,1)
  plane.frustumCulled=false
  function draw(material,target){
    plane.material=material
    renderer.setRenderTarget(target)
    renderer.render(plane,view)
  }
  const point=new T.Vector3()
  return (scene,cam,g)=>{
    const w=canvas.width,h=canvas.height
    const down=lite?6:4
    const sw=Math.max(1,Math.floor(w/down)),sh=Math.max(1,Math.floor(h/down))
    if(w!==frame.width||h!==frame.height){
      frame.samples=lite||!fp||renderer.getPixelRatio()>1.45?0:Math.min(4,renderer.capabilities.maxSamples)
      frame.setSize(w,h)
      for(const small of [blur,cloud,veil])small.setSize(sw,sh)
      u.pixel.value.set(1/w,1/h)
    }
    renderer.setRenderTarget(frame)
    // Her near coat and face first appear mid-gallop. Link those programs
    // once during loading, with the same light list and linear render target.
    // Compiling a hidden group never draws it or advances the animation.
    if(firstLook){
      if(g.section<='S03')renderer.compile(firstLook,cam,scene)
      firstLook=null
    }
    renderer.render(scene,cam)
    if(!lite||lastLight){
      u.observer.value.copy(cam.position)
      u.viewRay.value.extractRotation(cam.matrixWorld).multiply(cam.projectionMatrixInverse)
    }
    point.copy(sun).transformDirection(cam.matrixWorldInverse)
    const behind=point.z>-.23
    point.applyMatrix4(cam.projectionMatrix)
    u.source.value.set(.5+.5*point.x,.5+.5*point.y)
    u.halo.value=behind||g.quiet||g.beach?0:values.sunset.value*Math.max(0,Math.min(1,(1.13-Math.max(Math.abs(point.x),Math.abs(point.y)))*6))
    u.exposure.value=g.beach?1.06:1.03+.13*g.night
    const here=g.dog.pos
    const focus=point.set(here[0],g.height(...here)+.55-.3*g.dog.pose.down,here[1]).applyMatrix4(cam.matrixWorldInverse)
    const near=g.section==='S03'||g.section==='S04'||g.section==='S05'||g.section==='S06'
    const k=near&&!lite&&!g.quiet&&g.dog.visible?Math.max(0,Math.min(1,((cam.aspect<1?71:58)-cam.fov)/15)):0
    u.portrait.value.set(k*Math.max(0,Math.min(1,3.75+focus.z)),Math.max(1.2,-focus.z),cam.near,cam.far)
    const together=g.reunion?.kira.visible&&!g.beach
    u.furFilter.value=together?1:0
    if(together&&g.playtime?.pairView&&!lite&&!g.quiet){
      const age=g.reunion.age
      u.portrait.value.x=.46*g.playtime.pairView*Math.max(0,Math.min(1,(age-2.87)/.88))
      u.portrait.value.y=1.56
    }
    if(cam.userData.photoFocus)u.portrait.value.set(-1.145,cam.userData.photoFocus,cam.near,cam.far)
    draw(extract,blur)
    u.dir.value.set(1/sw,0)
    draw(scatter,cloud)
    u.dir.value.set(0,1/sh)
    u.small.value=cloud.texture
    draw(scatter,veil)
    u.small.value=blur.texture
    show.show(hdr=>{
      u.hdr.value=hdr?1:0
      draw(finish,null)
    })
  }
}

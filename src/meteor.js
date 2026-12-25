// A single streak across the milky band. Seconds are measured against
// the player's uninterrupted look, so no event or timer drives the story.
import * as T from '../lib/three.module.min.js'

export const flightSeconds=1.04,trailSeconds=.65,previewPeriod=7
export function meteorAge(g){
  if(!g.playing||g.quiet||g.beach||g.night<.98)return -1
  if(g.creative)return g.place==='stars'&&g.pitch>1.06?g.elapsed%previewPeriod-1.76:-1
  return g.section==='S11'&&g.gaze?.phase==='sat'?g.gaze.hold-.54:-1
}

// A narrow strip spans two sightlines selected at ignition. Its rotation
// then stays fixed in the sky, even when the player turns to follow it.
export function shootingStar(scene){
  const uniforms={
    path:{value:new T.Vector4()},size:{value:1},age:{value:0},amount:{value:1}
  }
  const meteor=new T.Mesh(new T.PlaneGeometry(1,1),new T.ShaderMaterial({
    transparent:true,depthWrite:false,blending:T.AdditiveBlending,uniforms,
    vertexShader:`
      uniform vec4 path;
      uniform float size;
      varying vec2 track;
      varying float span;
      void main(){
        vec2 delta=path.zw-path.xy,axis=normalize(delta);
        span=length(delta)/size;
        track=uv*vec2(span+54.,54.)-27.;
        vec2 v=path.xy+(axis*track.x+vec2(-axis.y,axis.x)*track.y)*size;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(v*190.,-190.,1.);
      }
    `,
    fragmentShader:`
      varying vec2 track;
      varying float span;
      uniform float age,amount;
      float sq(float x){return x*x;}
      void main(){
        // Nearly constant apparent velocity, with slight drag. The core
        // burns out first, then the last suspended line of light.
        float t=clamp(age/${flightSeconds},0.,1.);
        float travel=t*(1.11-.11*t)*span;
        vec2 p=vec2(travel-track.x,track.y);
        float r2=dot(p,p);
        float pulse=smoothstep(.0,.11,t)*(1.-smoothstep(.74,1.,t));
        float flare=1.+1.55*exp(-sq((t-.676)/.060));
        float hot=exp(-r2*.255)*5.7+exp(-r2*.033)*.53+exp(-r2*.0068)*.076;
        vec3 radiance=vec3(.83,.957,1.)*hot*pulse*flare;
        // Both ends of the wake taper, so the bright trail grows out
        // of the head instead of appearing all at once.
        float distanceBack=max(0.,p.x)/span;
        float cooling=max(0.,age-${flightSeconds})/${trailSeconds};
        float fade=(1.-smoothstep(.0,1.,distanceBack*1.70+cooling));
        float fadeIn=smoothstep(0.,.13,track.x/span);
        float fadeOut=1.-smoothstep(.76,1.,track.x/span);
        float line=exp(-sq(p.y/(.58+.68*fade)));
        float haze=exp(-sq(p.y/(2.6+1.82*fade)));
        float tail=fadeIn*fadeOut*fade*(1.-smoothstep(.0,1.8,-p.x));
        vec3 tint=mix(vec3(1.,.57,.33),vec3(.59,.84,1.),smoothstep(.08,.93,fade));
        radiance+=tint*(line*(.26+.78*fade)+haze*.102)*tail;
        gl_FragColor=vec4(radiance,amount);
        #include <colorspace_fragment>
      }
    `
  }))
  meteor.name='Shooting star'
  meteor.renderOrder=-88;meteor.frustumCulled=false
  // The same strip blends through the summit dissolve as the star field.
  const cover=meteor.clone()
  cover.name='Shooting star · dissolve'
  cover.material=meteor.material.clone()
  cover.material.depthTest=false;cover.renderOrder=100
  meteor.visible=cover.visible=false
  scene.add(meteor,cover)
  let last=-1
  return (camera,g,height)=>{
    const age=meteorAge(g)
    meteor.visible=age>=0&&age<flightSeconds+trailSeconds
    cover.visible=meteor.visible&&g.skyBlend>0&&!g.skyOnly
    if(!meteor.visible){last=-1;return}
    if(last<0||age<last){
      const v=1/camera.projectionMatrix.elements[5],u=v*Math.min(camera.aspect,1.81)
      uniforms.path.value.set(-.66*u,.5*v,.61*u,-.136*v)
      meteor.quaternion.copy(camera.quaternion)
    }
    last=age
    // Use actual framebuffer pixels for the narrow core, including Lite.
    uniforms.size.value=2/Math.min(880,height)/camera.projectionMatrix.elements[5]
    uniforms.age.value=age
    meteor.position.copy(camera.position)
    if(cover.visible){
      cover.position.copy(meteor.position);cover.quaternion.copy(meteor.quaternion)
      const u=cover.material.uniforms
      u.path.value.copy(uniforms.path.value)
      u.size.value=uniforms.size.value;u.age.value=age;u.amount.value=g.skyBlend
    }
  }
}

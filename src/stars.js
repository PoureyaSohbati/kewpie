// S10–S12 · One fixed sky. A second pass only during the brief dissolve
// puts the very same rays over the boughs, then disappears at full sky.
import * as T from '../lib/three.module.min.js'
import {rng,smooth} from './land.js'
import {V,rgb} from './shapes.js'
import {shootingStar} from './meteor.js'

export function starField(scene,sky,lite){
  const random=rng(12252026),positions=[],colors=[],radii=[]
  const meteor=shootingStar(scene)
  const times=lite?9300:17400
  for(let i=0;i<times;i++){
    const a=random()*Math.PI*2,y=random(),r=Math.sqrt(1-y*y)
    let p=V(Math.sin(a)*r,y,Math.cos(a)*r)
    const faint=i>=(lite?3650:6660)
    if(faint){
      // Finer, warmer points follow the same dust lane as the shader.
      // Invert sky.js's stereographic projection. Stay aligned with
      // the dust even near the horizon and around the zenith.
      const u=(random()-.5)*1.94
      const offset=(random()+random()+random()+random()-2)*.152-.055
      const h=1-u*u-offset*offset
      p=V(2*(.54*u+.84*offset),h,2*(.84*u-.54*offset)).normalize()
    }
    const bright=Math.pow(random(),7)
    const tint=rgb(random()<.31?0xffd4ae:random()<.61?0xb8daff:0xf2eeff)
    tint.multiplyScalar((.114+3.12*bright)*smooth(.01,.16,p.y)*(faint?.43:1))
    positions.push(...p.multiplyScalar(259).toArray())
    radii.push((.46+.54*bright)*(faint?.73:1))
    colors.push(...tint.toArray())
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  geo.setAttribute('radius',new T.Float32BufferAttribute(radii,1))
  const stars=new T.Points(geo,new T.ShaderMaterial({
    vertexColors:true,transparent:true,depthWrite:false,blending:T.AdditiveBlending,
    uniforms:{power:{value:1},scale:{value:1}},
    vertexShader:`
      attribute float radius;
      uniform float scale;
      varying vec3 tint;
      varying float hot,width,span;
      void main(){
        tint=color;
        hot=radius;
        vec4 p=modelViewMatrix*vec4(position,1.);
        gl_Position=projectionMatrix*p;
        width=.43+(.075+.17*scale)*smoothstep(.38,1.,hot);
        span=hot>.78?ceil(scale*12.):hot>.57?7.:4.;
        gl_PointSize=span;
      }
    `,
    fragmentShader:`
      varying vec3 tint;
      varying float hot,width,span;
      uniform float power;
      void main(){
        vec2 q=abs(gl_PointCoord-.5)*span;
        float k=dot(q,q);
        // Core widths stay above a subpixel so faint stars survive a
        // pan. Only the brightest have a restrained halo and diffraction.
        float core=exp(-.5*k/(width*width));
        float halo=0.;
        if(hot>.57){
          halo=.050*exp(-k*.26)*smoothstep(.57,.96,hot);
          if(hot>.78)halo+=.061*exp(-min(q.x,q.y)*2.4-k*.093)*smoothstep(.78,1.,hot);
        }
        gl_FragColor=vec4(tint,power*(core+halo));
        #include <colorspace_fragment>
      }
    `
  }))
  stars.frustumCulled=false
  stars.renderOrder=-89
  scene.add(stars)
  const cover=sky.clone(),lastStars=stars.clone()
  cover.material=sky.material.clone()
  cover.material.transparent=true;cover.material.depthTest=false
  lastStars.material=stars.material.clone();lastStars.material.depthTest=false
  cover.renderOrder=98;lastStars.renderOrder=99
  scene.add(cover,lastStars)
  return (camera,g,height)=>{
    const strength=smooth(.43,.963,g.night)
    meteor(camera,g,height)
    sky.rotation.y=g.skyYaw||0
    stars.position.copy(sky.position)
    stars.rotation.copy(sky.rotation)
    stars.visible=strength>0
    const scale=Math.max(.79,Math.min(height/915,1.86))
    stars.material.uniforms.power.value=strength
    stars.material.uniforms.scale.value=scale
    const k=g.skyBlend||0
    cover.visible=lastStars.visible=k>0&&!g.skyOnly
    if(cover.visible){
      for(const m of [cover,lastStars]){
        m.position.copy(sky.position);m.rotation.copy(sky.rotation)
      }
      const u=cover.material.uniforms
      u.night.value=g.night;u.time.value=g.time;u.amount.value=k
      lastStars.material.uniforms.power.value=k*strength
      lastStars.material.uniforms.scale.value=scale
    }
  }
}

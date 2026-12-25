// S02–06 · Close plants in the playing field. Each instance is either
// three folded leaflets or a button of small, open clover florets.
import * as T from '../lib/three.module.min.js'
import {rng} from './land.js'
import {values,plantLight} from './materials.js'
import {lawnGLSL} from './pressed-grass.js'
import {filterPlants} from './visibility.js'

const {sin,cos,PI}=Math
export function trefoil(lite,flower=false){
  const p=[],st=[],idx=[]
  function add(x,y,z,u,v,id){
    p.push(x,y,z);st.push(u,v,id)
  }
  // Each stalk turns in the direction its stem is growing.
  const top=flower?.104:.058
  for(const s of [-1,1]){
    add(.001*s,0,0,s,0,0)
    add(.019+.0007*s,top,.004,s,1,0)
  }
  idx.push(0,1,2,1,3,2)
  if(!flower){
    const parts=lite?3:5
    for(let k=0;k<3;k++){
      const angle=k*2.094+.17*sin(k*14),x=cos(angle),z=sin(angle)
      const length=.027+.004*sin(k*2.1)
      const start=p.length/3
      for(let j=0;j<=parts;j++){
        const t=j/parts
        const width=.0117*Math.pow(Math.max(.004,sin(PI*t**1.33)),.537)
        for(const sign of [-1,0,1]){
          const across=width*sign
          const f=length*t-.0023*(1-Math.abs(sign))*t**5
          const up=.014*sin(t*2.76)+.007*t*cos(3.2*k)+width*Math.abs(sign)*.34
          add(.019+x*f-z*across,top+up,.004+z*f+x*across,sign,t,1+k*.1)
        }
        if(j)for(let m=0;m<2;m++){
          const h=start+j*3+m
          idx.push(h-3,h-2,h,h,h-2,h+1)
        }
      }
    }
  }else{
    const n=lite?9:17
    for(let j=0;j<n;j++){
      const a=j*2.397,v=j/n,x=cos(a),z=sin(a)
      const span=.0138*(1-v*v),h=.013*(1.18*v-.32)
      const ix=p.length/3
      add(.019,top-.004,.004,0,0,2)
      for(const k of [-1,1]){
        add(.019+span*x*.79-.0038*k*z,top+h+.0032,.004+span*z*.79+.0038*k*x,k,.72,2)
      }
      add(.019+span*x,top+h+.007,.004+span*z,0,1,2)
      idx.push(ix,ix+1,ix+2,ix+2,ix+1,ix+3)
    }
  }
  const geo=new T.InstancedBufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(p,3))
  geo.setAttribute('part',new T.Float32BufferAttribute(st,3))
  geo.setIndex(idx)
  return geo
}

function cloverMaterial(pressed,lite){
  return new T.ShaderMaterial({side:T.DoubleSide,lights:true,
    uniforms:{...T.UniformsUtils.clone(T.UniformsLib.lights),...values,...pressed.uniforms},
    vertexShader:plantLight+lawnGLSL+`
      attribute vec4 root;
      attribute vec3 part,turn;
      varying vec3 colour,uvLeaf;
      void main(){
        vec3 p=root.xyz;
        uvLeaf=part;
        float seed=turn.z;
        float height=clamp(position.y*11.8,0.,1.);
        float d=distance(p.xz,cameraPosition.xz)+seed-.5;
        float visible=1.-smoothstep(${lite?'3.25,5.47':'4.31,7.1'},d);
        if(visible<=0.){gl_Position=vec4(3.,3.,3.,1.);return;}
        float size=root.w*sqrt(visible);
        vec2 offsetXZ=mat2(turn.x,turn.y,-turn.y,turn.x)*position.xz;
        vec2 breeze=.043*meadowAir(p.xz).xy;
        // Droop and part under exactly the same paws as the fine grass.
        vec2 printLoad=pawBend(p.xz+offsetXZ*size);
        p.xz+=size*(offsetXZ*(1.+.76*height*printLoad.y)+breeze*height*height);
        p.y+=size*position.y*(1.-.84*printLoad.y);
        float orient=dot(normalize(.00001+offsetXZ),keyDir.xz);
        float sun=leafSun(p,grove(p))*passingSun(p);
        float fold=.44+.33*orient+.24*part.x*dot(turn.xy,keyDir.xz);
        float brdf=.53+.42*fold;
        vec3 straw=mix(vec3(.029,.086,.02),vec3(.112,.172,.029),seed);
        vec3 tint=straw;
        if(part.z>1.9)tint=mix(vec3(.183,.121,.047),vec3(.94,.835,.636),part.y*part.y);
        float glint=pow(max(0.,dot(normalize(p-cameraPosition),keyDir)),4.);
        vec3 light=mix(vec3(.26,.39,.52),vec3(.111,.19,.38),dusk)+sun*sunset*vec3(1.98,1.27,.567)*(brdf+.47*glint);
        vec3 rim=vec3(.026,.021,.006)*sun*abs(part.x)*height*height;
        colour=(tint*light*(.27+1.07*height)+rim)*localShade(p)*(1.-.694*printLoad.x);
        gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
      }`,
    fragmentShader:`
      varying vec3 colour,uvLeaf;
      void main(){
        vec3 c=colour;
        if(uvLeaf.z>.92&&uvLeaf.z<1.9){
          float x=abs(uvLeaf.x);
          float v=uvLeaf.y-.22*x;
          float crescent=1.-smoothstep(.02,.092,abs(v-.49));
          float rib=1.-smoothstep(.012,.142,x);
          float soft=1.-smoothstep(.067,.36,fwidth(v));
          c*=.8+.24*x+soft*(.38*crescent+.27*rib+.096*sin(48.*v));
        }
        gl_FragColor=vec4(c,1.);
      }`
  })
}

// Small colonies rather than a uniform scatter. Coordinates are relative
// to the original greeting, so the quiet lane between her feet stays open.
export function clover(field,land,lite,pressed){
  const group=new T.Group()
  field.add(group)
  const r=rng(83827),mats=cloverMaterial(pressed,lite),plants=[[],[]]
  const right=cos(land.yaw),forward=sin(land.yaw)
  function patch(side,dist,radius,n,s){
    const x=land.clearing[0]+side*right+forward*dist
    const z=land.clearing[1]+side*forward-right*dist
    colony(x,z,radius,n,s)
  }
  function colony(x,z,radius,n,s){
    const phase=r()*6.28
    for(let i=0;i<n;i++){
      const a=i*2.393+phase,q=radius*Math.sqrt((i+r())/n)
      const u=x+cos(a)*q,v=z+sin(a)*q,k=(.61+.74*r())*s
      const turn=r()*6.28,seed=r()
      const flower=i>0&&i%17===0&&seed>.36
      // Both detail settings share their roots. Only thin out the extras.
      if(lite&&!flower&&i%3===2)continue
      if(land.trimCover?.(u,v,1)<.88)continue
      plants[Number(flower)].push(u,land.ground(u,v)-.016,v,k,cos(turn),sin(turn),seed)
    }
  }
  for(const row of [
    [-.55,.96,.214,44,1.04],[.397,1.29,.163,32,.984],[-.78,1.62,.274,42,1.11],
    [.84,1.92,.248,49,1.06],[-.209,1.644,.097,13,.873],[.08,.807,.098,15,.87],
    [1.48,2.73,.331,51,1.35],[-1.39,2.98,.287,42,1.27],[-.61,3.29,.208,29,1.04]
  ])patch(...row)
  for(let j=0;j<78;j++){
    const d=r()*12-2.5,side=(r()-.5)*11
    if(Math.abs(side)<1.04&&d<3.35)continue
    patch(side,d,.103+.25*r(),13+Math.floor(39*r()),.8+.57*r())
  }
  // Small colonies in the open grass on either side of the sunny clearing.
  for(let i=0;i<230;i++){
    const x=r()*36+6,z=r()*27-26
    if(Math.hypot(x-16,z+6)<5||land.near(x,z,3).d<2.11)continue
    colony(x,z,.114+.15*r(),9+Math.floor(16*r()),.67+.33*r())
  }
  for(const [x,z] of [[25.56,-21.52],[26.57,-21.8],[26.16,-21.29],[25.82,-21.97]])
    colony(x,z,.126,13,.78)
  for(let i=0;i<plants.length;i++){
    const geo=trefoil(lite,!!i)
    const buf=new T.InstancedInterleavedBuffer(new Float32Array(plants[i]),7)
    geo.setAttribute('root',new T.InterleavedBufferAttribute(buf,4,0))
    geo.setAttribute('turn',new T.InterleavedBufferAttribute(buf,3,4))
    geo.instanceCount=plants[i].length/7
    const mesh=new T.Mesh(geo,mats)
    mesh.receiveShadow=true;mesh.frustumCulled=false
    group.add(mesh)
    filterPlants(field,mesh,buf,1.09,lite?5.98:7.61,()=>.268,true)
  }
  return group
}

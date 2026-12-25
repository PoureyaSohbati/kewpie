// S08–S11 · The 26 m fir. The original 192 ornament hooks are also the
// ends of the scaffold branches. Every level of detail shares those and
// the same lights. Needles and snow carry the baked bounce of each lamp.
import * as T from '../lib/three.module.min.js'
import {V,Batch} from './shapes.js'
import {rng,clamp} from './land.js'
import {sockets,firRadius,hang} from './ornaments.js'
import {maps,values} from './materials.js'
import {strings,lanterns} from './fairy-lights.js'
import {tips as needles} from './needles.js'
import {filterBatch,filterBoughs} from './visibility.js'

// Bark, wire and light share the trunk flare, even at eye level.
function barkAt(a,y,pad=0){
  const h=Math.max(y,0)
  const buttress=.72+.32*Math.cos(a*7+.42*h)+.22*Math.sin(a*13-.73*h)
  const flute=.024*Math.sin(13*a+.42*y)+.017*Math.sin(19*a+.27*Math.cos(2.41*y))+.009*Math.cos(31*a-2.6*y)
  const radius=(.823-.02955*h)*(1+flute+.041*Math.cos(5*a+.24*y))+.32*Math.exp(-h*1.56)*buttress+pad
  return V(Math.sin(a)*radius+.096*Math.sin(y*.67),y,Math.cos(a)*radius+.08*Math.sin(.39*y))
}

function trunkLights(root,lights){
  const r=rng(88571)
  const cable=new Batch(root,new T.CylinderGeometry(1,1,1,5,1,true),346,
    new T.MeshStandardMaterial({roughness:.59,metalness:.16}))
  // Follow the bark with a fine lead. The loops lift as they pass
  // the low branches and disappear among the needles overhead.
  let last
  const n=224
  for(let i=0;i<=n;i++){
    const t=i/n,a=3.16+t*20.83
    const y=.42+t*3.16+.133*Math.sin(a*1.68+.91)+.067*Math.sin(a*2.57+.37)
    const p=barkAt(a,y,.018)
    if(last)cable.line(last,p,.00261,0x202922,undefined,1.013)
    if(i%2===0){
      const socket=barkAt(a,y,.037)
      socket.y+=.008*Math.sin(1.77*i)
      cable.line(p,socket,.0075,0x403929,undefined,1.13)
      lights.bulb(socket,.39+.33*r())
    }
    last=p
  }
  cable.flush()
  return cable.mesh
}

function trunk(root,uniforms,lite){
  // Ring spacing is tight near the snow where the viewer can see the
  // flare of individual roots. The higher rings disappear into needles.
  const trunk=new T.CylinderGeometry(1,1,1,lite?48:96,lite?34:58,true)
  const p=trunk.attributes.position,uv=trunk.attributes.uv
  for(let i=0;i<p.count;i++){
    const t=p.getY(i)+.5,y=25.87*t*t-.069
    const a=Math.atan2(p.getX(i),p.getZ(i)),v=barkAt(a,y)
    p.setXYZ(i,v.x,y,v.z)
    uv.setXY(i,uv.getX(i)*5+.012*Math.sin(a*6+.82*y),y*.516+.012*Math.cos(10*a+1.62*y))
  }
  trunk.computeVertexNormals()
  const mat=new T.MeshStandardMaterial({map:maps.bark,bumpMap:maps.bark,bumpScale:.167,roughness:.94,color:0xa89f96})
  mat.onBeforeCompile=s=>{
    Object.assign(s.uniforms,uniforms)
    s.vertexShader='varying vec3 treeP;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\ntreeP=position;')
    s.fragmentShader=lanterns+'varying vec3 treeP;\n'+s.fragmentShader.replace('#include <opaque_fragment>',`
      vec3 light=vec3(1.,.49,.167);
      float foot=1.-smoothstep(.26,.77,treeP.y);
      outgoingLight+=diffuseColor.rgb*(light*(.115+christmas(treeP)*1.38)+vec3(.092,.124,.21)*foot);
      outgoingLight*=.52+.48*smoothstep(.098,.485,treeP.y);
      #include <opaque_fragment>`)
  }
  root.add(new T.Mesh(trunk,mat))
}
// All branchlets share one strip geometry. The outer rows bend under
// the snow load. A second layer uses a close view of individual needles.
function sprigs(root,data,uniforms,fine,lite){
  const grid=new T.PlaneGeometry(1,1,fine?1:lite?2:4,1)
  const geo=new T.InstancedBufferGeometry()
  geo.index=grid.index
  for(const key of ['uv','position'])geo.setAttribute(key,grid.attributes[key])
  const buffers=new T.InstancedInterleavedBuffer(new Float32Array(data),12)
  for(const [name,i] of [['branch',0],['end',4],['tilt',8]])geo.setAttribute(name,new T.InterleavedBufferAttribute(buffers,4,i))
  geo.instanceCount=data.length/12
  filterBoughs(root,geo,buffers)
  const mat=new T.ShaderMaterial({
    defines:fine?{FINE:1}:{},side:T.DoubleSide,alphaToCoverage:!lite,
    uniforms:{...uniforms,leaves:{value:fine?maps.needles:maps.bough}},
    vertexShader:`
      attribute vec4 branch,end,tilt;
      varying vec2 tex;
      varying vec3 v;
      varying vec3 p;
      void main(){
        p=mix(branch.xyz,end.xyz,uv.x);
        float sag=uv.x*(1.-uv.x);
        p.y-=sag*end.w;
        p+=tilt.xyz*position.y;
        float id=branch.w;
        #ifdef FINE
          vec2 a=vec2(uv.y,uv.x);
          if(id<.5)tex=mix(vec2(.291,.215),vec2(.654,.607),a);
          else if(id<1.5)tex=mix(vec2(.631,.163),vec2(.968,.562),a);
          else if(id<2.5)tex=mix(vec2(.642,.622),vec2(.962,.973),a);
          else tex=mix(vec2(.181,.668),vec2(.432,.954),a);
        #else
          tex=(uv+vec2(mod(id,2.),floor(id*.5)))*.5;
        #endif
        float facing=normalize(tilt.xyz).y*position.y;
        v=vec3(facing,uv.x,tilt.w);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
      }
    `,
    fragmentShader:lanterns+`
      uniform sampler2D leaves;
      varying vec2 tex;
      varying vec3 v,p;
      void main(){
        vec4 a=texture2D(leaves,tex);
        if(a.a<.26)discard;
        float ice=smoothstep(.062,.486,v.x+(a.g-.087)*.76+.196*v.z);
        float edge=.54+.46*v.y;
        vec3 green=a.rgb*vec3(.73,1.14,1.48)*(.68+.87*v.z);
        vec3 albedo=mix(green,vec3(.63,.746,.822),ice);
        float bulb=christmas(p);
        vec3 light=vec3(.065,.128,.258)*(v.x+.59)+bulb*vec3(.86,.367,.099);
        vec3 c=albedo*light*edge+bulb*vec3(.016,.007,.001);
        gl_FragColor=vec4(c,smoothstep(.26,.524,a.a));
      }`
  })
  const mesh=new T.Mesh(geo,mat)
  mesh.frustumCulled=false;mesh.renderOrder=fine?3:1
  root.add(mesh)
  return mesh
}

function snowCaps(root,data,uniforms,lite,low){
  // The lobes are drawn along the twigs, with gently rippled undersides.
  // Align the rings with the twig so that even the silhouette seen from
  // directly underneath rounds over at each end. Reserve the fine mesh
  // for the lower branches and keep the distant crown light.
  const mesh=low?new T.SphereGeometry(1,lite?6:9,lite?7:10).rotateZ(Math.PI/2):
    lite?new T.IcosahedronGeometry(1,0):new T.SphereGeometry(1,7,5).rotateZ(Math.PI/2)
  const g=new T.InstancedBufferGeometry()
  g.index=mesh.index
  g.setAttribute('position',mesh.attributes.position)
  const buf=new T.InstancedInterleavedBuffer(new Float32Array(data),12)
  for(const [name,i] of [['low',0],['high',4],['across',8]])g.setAttribute(name,new T.InterleavedBufferAttribute(buf,4,i))
  g.instanceCount=data.length/12
  filterBoughs(root,g,buf,true)
  const material=new T.ShaderMaterial({
    uniforms:{...uniforms,grain:{value:maps['snow-n']}},side:T.DoubleSide,
    vertexShader:`
      attribute vec4 low,high,across;
      varying vec3 p,n;
      void main(){
        vec3 t=high.xyz-low.xyz;
        float phase=position.x*7.2+across.w;
        float k=(1.+.135*sin(phase)+.089*cos(5.*position.z+across.w));
        p=mix(low.xyz,high.xyz,.5+position.x*.52)+across.xyz*position.z*k;
        p.y+=low.w*k*position.y+.024*sin(phase)+high.w*(position.x*position.x-1.);
        n=normalize(normalize(t)*position.x*.41+normalize(across.xyz)*position.z*.79+
            vec3(0.,position.y,0.));
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
      }`,
    fragmentShader:lanterns+`
      varying vec3 p,n;
      uniform sampler2D grain;
      void main(){
        vec2 bump=texture2D(grain,p.xz*.8+p.y*.43).rg-.5;
        vec3 normal=normalize(n+vec3(bump.x,0.,bump.y)*.95);
        float up=clamp(normal.y*.58+.49,0.,1.);
        float scatter=.52+up*.48;
        float warm=christmas(p);
        vec3 dusk=vec3(.091,.153,.281)*(.245+.73*up+.117*normal.z+.079*normal.x);
        gl_FragColor=vec4(dusk+vec3(1.02,.431,.159)*scatter*warm,1.);
      }`
  })
  const caps=new T.Mesh(g,material)
  caps.frustumCulled=false
  root.add(caps)
}

export function christmasTree(parent,cfg,lite){
  const root=new T.Group()
  root.visible=false
  root.position.fromArray(cfg.tree.baseM)
  parent.add(root)
  const tips=sockets(cfg.tree),random=rng(cfg.tree.seed)
  const lights=strings(root,lite),small=[],large=[],caps=[],lower=[]
  const branches=new Batch(root,new T.CylinderGeometry(.74,1,1,lite?5:7),2200,
    new T.MeshStandardMaterial({map:maps.bark,roughness:.93}))
  function leaf(dst,a,b,width,roll,droop,variation){
    const across=V(a.z-b.z,0,b.x-a.x).normalize().multiplyScalar(width*Math.cos(roll))
    across.y=width*Math.sin(roll)
    dst.push(...a.toArray(),variation%4,...b.toArray(),droop,...across.toArray(),.215+.75*random())
  }
  function snow(a,b,w){
    const across=V(a.z-b.z,0,b.x-a.x).normalize().multiplyScalar(w*1.09)
    const dst=Math.min(a.y,b.y)<6.65?lower:caps
    dst.push(...a.toArray(),.72*w,...b.toArray(),.182*w,...across.toArray(),random()*6.283)
  }
  const anchors=[]
  function bough(angle,height,radius,index,primary){
    const forward=V(Math.sin(angle),0,Math.cos(angle)),side=V(forward.z,0,-forward.x)
    const scale=clamp(.13+.175*radius,.19,1.16)
    const raise=(1+.66*random())*scale
    const sway=(random()-.5)*.34
    function place(t,x=0,y=0){
      const spread=4*t*(1-t)
      const p=forward.clone().multiplyScalar(radius*t).addScaledVector(side,x+sway*spread)
      p.y=height+raise*(1-t)-.51*scale*spread+y
      p.y=Math.min(p.y,25.97)
      return p
    }
    // A continuous woody spine. The last node on each long limb coincides
    // with a hanging point, and the final run of needles curls up around it.
    let last=place(0)
    const count=primary?5:3
    for(let i=1;i<=count;i++){
      const t=i/count,p=place(t)
      branches.line(last,p,(.124-.103*t)*scale,0xab8353,undefined,1.05)
      last=p
    }
    const n=Math.max(3,Math.ceil(radius*(primary?1.8:1.24)))
    for(let j=0;j<n;j++){
      const t=.047+.873*(j+random()*.46)/n
      const origin=place(t)
      const lance=scale*(.65+.49*random())*(1.-.57*t)
      for(const sign of [-1,1]){
        const span=lance*(.86+random()*.69)
        const scatter=(random()-.5)*.24
        const end=place(Math.min(t+.112+.082*random(),1.02),sign*span,-.16*scale+scatter)
        const width=scale*(.51+.51*random())*(1.15-.4*t)
        const roll=.29+.86*random()
        leaf(large,origin,end,width,sign*roll,scale*.23,j+index)
        if(primary||j%2===0)leaf(large,origin,end,width*.95,-sign*roll*.53,scale*.14,j+index+1)
        // Twin sprays around the tips. The wide layer is always present.
        const a=V().lerpVectors(origin,end,.56)
        const thrust=forward.clone().multiplyScalar(width*.47)
        const b=end.clone().addScaledVector(thrust,.69)
        b.y+=.09*width
        leaf(small,a,b,width*.53,sign*.47,.069,index+j*3)
        if(j%2)leaf(small,origin,a.clone().add(thrust),width*.72,-sign*.87,.092,index+j*3+2)
        const thick=width*(.154+.164*random())
        if(random()<(primary?.71:.42)&&width>.126){
          const m=V().lerpVectors(origin,end,.06)
          const v=V().lerpVectors(origin,end,.82+.21*random())
          m.y+=width*.251;v.y+=width*.226
          snow(m,v,thick)
        }
      }
    }
    const tip=place(1)
    for(let i=-1;i<2;i++){
      const out=place(1+.044*random(),.31*i*scale,.17*scale)
      leaf(large,place(.73),out,.59*scale,i*.99,scale*.13,4+i+index)
      leaf(small,place(.937),out,.36*scale,i*1.34,.019,3+i+index)
    }
    if(primary){
      const anchor=tip.clone()
      anchor.y-=.067*scale
      anchors.push(anchor)
    }
  }
  for(const [i,spot] of tips.entries()){
    const y=spot.p[1],r=firRadius(y)
    bough(spot.phase,y,r,i,true)
    const mid=y+.69+random()*.47
    bough(spot.phase+.164+(random()-.5)*.12,mid,firRadius(mid)*(.79+.239*random()),i,false)
  }
  for(let j=0;j<21;j++){
    const h=24.34+j*.069
    bough(j*2.399,h,firRadius(h)*.73,j,false)
  }
  leaf(large,V(0,24.93,0),V(.013,26,0),.51,.24,.02,1)
  // Three strings sweep between the outer anchors and dip deeper in,
  // with occasional spurs running under the boughs near the player.
  const r=rng(3189),n=cfg.tree.socketsPerRing
  for(const [i,a] of anchors.entries()){
    const b=anchors[i%n===n-1?i-n+1:i+1]
    const f=clamp(a.y/25)
    const end=V().lerpVectors(a,b,.45+r()*.16)
    const dip=.89+r()*.16
    end.x*=dip;end.z*=dip
    end.y-=.043+.337*r()*(1-f)
    lights.span(a,end,.131*(1-f),.282,.94)
    lights.span(end,b,.11*(1-f),.267,.92)
    const branch=point=>{
      const k=.76+r()*.16
      return V(point.x*k,point.y+.47+r()*.51,point.z*k)
    }
    if(a.y<21.27)lights.span(branch(a),branch(b),.15+r()*.31,.289,.84)
    if(a.y<8.16&&i%3!==2||i%6===0){
      const inner=V(a.x*.114,a.y+.42+.46*r(),a.z*.114)
      const mid=V(a.x*.59+.68*(r()-.5),a.y-.04-.52*r(),a.z*.59+.68*(r()-.5))
      lights.span(inner,mid,.117+.184*r(),.37+r()*.14,.53)
      lights.span(mid,a,.075+.24*r(),.365,.84)
    }
  }
  for(let i=0;i<39;i++)lights.bulb(V(Math.sin(i*2.399)*(39-i)*.019,24.29+i*.043,Math.cos(i*2.399)*(39-i)*.019))
  lights.bulb(V(0,26,0),1.4)
  // A broken skirt of heavy lower branches, tucked inside the outer
  // tips. Leave headroom to walk all the way round the tree. The small
  // loops follow those branches and leave the ornament sockets clear.
  const inside=[]
  for(let i=0;i<10;i++){
    const a=i*.628319+.147*r()
    const y=2.34+.44*r(),width=3.58+.99*r()
    bough(a,y,width,i,false)
    const tip=V(Math.sin(a)*width,y-.012,Math.cos(a)*width)
    inside.push(tip)
    const near=V(tip.x*.34,3.08+.43*r(),tip.z*.34)
    lights.span(near,tip,.11+r()*.147,.294,.599)
  }
  for(let i=0;i<10;i++)if(i%3){
    const a=inside[i],b=inside[(i+1)%10]
    lights.span(a,b,.155+r()*.061,.266,.722)
  }
  const cable=trunkLights(root,lights)
  branches.flush()
  filterBatch(parent,branches,2.45,0,root)
  const u=lights.bake()
  values.canopy.value=u.radiance.value
  trunk(root,u,lite)
  sprigs(root,large,u,false,lite)
  const edge=sprigs(root,small,u,true,lite)
  snowCaps(root,caps,u,lite,false)
  snowCaps(root,lower,u,lite,true)
  const underside=needles(root,lower,u,lite)
  const pool=new T.PointLight(0xffb256,0,14,1.65)
  pool.position.set(4.33,3.34,4.49);root.add(pool)
  if(cfg.items.length)hang(root,cfg,tips)
  return (g,height)=>{
    root.visible=!!g.revealed&&!g.skyOnly&&!g.beach
    if(!root.visible)return
    const bright=1-.856*(g.silence||0)
    const radius=g.land.radius(...g.pos)
    edge.visible=radius<(lite?14:23)
    cable.visible=radius<(lite?4.75:9.15)
    underside.visible=radius<14.62
    pool.intensity=11.1*(.24+.76*bright)
    u.clock.value=g.quiet?0:g.time
    u.height.value=height
    u.bright.value=bright
  }
}

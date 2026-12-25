// The meadow fringe. Each fern has curved, folded fronds that share one
// root. The sedges use real tapered blades, including the dry outside growth.
import * as T from '../lib/three.module.min.js'
import {filterPlants} from './visibility.js'
import {maps,worldLight,plantLight,values} from './materials.js'
import {sedgeModel,sedges,sedgeRanges} from './sedge.js'
import {understory} from './understory.js'
import {rng,mix,smooth} from './land.js'
import {meadowClumps,woodlandGround,bankGap} from './woodland.js'

const fronds=[
  [.076,.049,.251,.902,.16],
  [.306,.232,.466,.989,.394],
  [.492,.485,.672,.989,.599],
  [.702,.092,.876,.919,.765]
]

export function patchModel(fern,lite){
  if(!fern)return sedgeModel(lite,true)
  const r=rng(33165)
  const p=[],uv=[],tone=[],idx=[]
  const n=lite?9:14
  const steps=lite?5:8
  const sides=lite?1:2
  for(let i=0;i<n;i++){
    const a=i*2.39996+r()*.29,dx=Math.sin(a),dz=Math.cos(a)
    const rim=(i+r()*.65)/n
    const tall=(.82+.45*r())*(1-.34*rim)
    const reach=(.49+rim*.83)*tall
    const [u,v,U,V,m]=fronds[i%4]
    const pigment=.64+r()*.53
    const curl=.16+.24*r(),twist=(r()-.5)*.82
    const width=tall*(.231+.13*r())
    for(let j=0;j<=steps;j++){
      const t=j/steps
      const spread=.039+reach*Math.pow(t,1.34)
      const rise=tall*t*(1.92-.42*rim-(1.03+.52*rim)*t)
      const bend=twist*reach*t*t+.079*Math.sin(t*4.7)*rim
      for(let k=0;k<=sides;k++){
        const f=k/sides
        const along=mix(u,U,f)
        const diff=(along-m)/(U-u)
        const lateral=diff*width
        const roll=twist+curl*Math.sin(3.6*t)
        const lift=lateral*roll-.144*Math.abs(lateral)
        const ahead=spread-.34*lateral*Math.cos(a)
        const b=p.length/3
        p.push(ahead*dx+(bend+lateral)*dz,rise+lift,ahead*dz-(bend+lateral)*dx)
        tone.push(t,pigment*(.72+.42*t+.17*diff),rim)
        uv.push(along,mix(v,V,t))
        if(j&&k)idx.push(b-sides-2,b-sides-1,b,b-sides-2,b,b-1)
      }
    }
  }
  const g=new T.InstancedBufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(p,3))
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  g.setAttribute('tint',new T.Float32BufferAttribute(tone,3))
  g.setIndex(idx)
  return g
}

function ferns(field,points,lite){
  const geo=patchModel(true,lite)
  const buffer=new T.InstancedInterleavedBuffer(new Float32Array(points),8)
  geo.setAttribute('root',new T.InterleavedBufferAttribute(buffer,4,0))
  geo.setAttribute('turn',new T.InterleavedBufferAttribute(buffer,4,4))
  geo.instanceCount=buffer.count
  const range=lite?12:20
  const material=new T.ShaderMaterial({
    side:T.DoubleSide,defines:{SWORD_FERN:1},
    uniforms:{...values,frond:{value:maps.fern}},
    vertexShader:plantLight+`
      attribute vec4 root,turn;
      attribute vec3 tint;
      varying vec2 tex;
      varying vec3 shade,wp;
      void main(){
        float dist=distance(root.xz,cameraPosition.xz);
        float k=1.-smoothstep(${range-4}.,${range}.,dist);
        if(k<=0.){gl_Position=vec4(3.,3.,3.,1.);return;}
        vec2 off=mat2(turn.x,turn.y,-turn.y,turn.x)*position.xz;
        vec2 sway=.28*meadowAir(root.xz).xy;
        float t=tint.x;
        float flex=t*t;
        vec3 p=root.xyz;
        float bend=nearPet(p.xz+off*root.w*.46);
        p.xz+=root.w*k*(off*(1.+.36*bend)+sway*flex);
        p.y+=position.y*root.w*k*turn.w*(1.-.74*bend);
        float key=leafSun(p,grove(p));
        float glint=pow(max(dot(normalize(p-cameraPosition),keyDir),0.),5.);
        float side=dot(normalize(off+.0001),keyDir.xz);
        float through=key*sunset*(.62+.29*side+.53*glint);
        vec3 sky=mix(vec3(.57,.72,.88),vec3(.099,.163,.36),dusk);
        vec3 light=sky+vec3(1.75,1.03,.37)*through;
        vec3 green=mix(vec3(.56,.78,.89),vec3(1.33,1.22,.73),turn.z*.61+.2*t);
        wp=p;
        tex=uv;
        shade=green*light*tint.y*(.34+.76*smoothstep(.0,.44,t))*localShade(p);
        gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
      }`,
    fragmentShader:worldLight+`
      uniform sampler2D frond;
      varying vec2 tex;
      varying vec3 shade,wp;
      void main(){
        vec3 color=shade;
        vec4 sprout=texture2D(frond,tex);
        if(sprout.a<.35)discard;
        color*=sprout.rgb;
        gl_FragColor=vec4(mist(color,wp),1.);
      }`
  })
  const mesh=new T.Mesh(geo,material)
  mesh.name='Sword ferns'
  mesh.frustumCulled=false
  field.add(mesh)
  filterPlants(field,mesh,buffer,2.5,range,(a,j)=>1.65*a[j+3],true)
}

export function woodlandFloor(field,land,lite,shade,trees,pressed){
  const herbs=[],grass=[]
  for(const {x,z,h,fern,seed} of meadowClumps(land,trees)){
    const r=rng(seed)
    function add(a,b,size,list){
      const turn=r()*6.28
      if(bankGap(land,a,b)<.12||land.near(a,b,2).d<2.4)return
      const y=woodlandGround(land,a,b)
      const tone=r(),lift=.85+r()*.32
      if(land.trimCover?.(a,b,1)<.88)return
      list.push(a,y-.028,b,size,Math.cos(turn),Math.sin(turn),tone,lift)
      shade(a,b,size*.29,size*.47)
      shade.contact(a,b,size*.55,.48)
    }
    if(fern)add(x,z,h,herbs)
    else add(x,z,h,grass)
    add(x+r()-.5,z+r()-.5,h*(.4+.39*r()),grass)
  }
  ferns(field,herbs,lite)
  understory(field,land,lite,(x,z,h,r)=>{
    if(bankGap(land,x,z)<.12)return
    const a=r()*6.283
    const tone=r(),lift=.81+.31*r()
    if(land.trimCover?.(x,z,1)<.88)return
    grass.push(x,woodlandGround(land,x,z)-.028,z,h,Math.cos(a),Math.sin(a),tone,lift)
    shade(x,z,h*.293,h*.39)
    shade.contact(x,z,h*.62,.57)
  })
  tussocks(field,land,lite,shade,grass)
  sedges(field,land,lite,grass,pressed)
}

// Distant grass uses the same clump centres as the individual blades.
// Past the playable boundary a denser strip follows both banks of the
// valley, leaving a shallow opening directly behind Kewpie's run-in.
function tussocks(field,land,lite,shade,grass){
  const r=rng(71514),data=[]
  const {far}=sedgeRanges(lite)
  function add(x,y,z,height){
    const a=r()*Math.PI,tint=.31+.69*r()
    const width=height*(1.63+.74*r())
    for(let i=0;i<2;i++){
      const angle=a+i*1.58
      data.push(x,y,z,height, Math.cos(angle)*width,Math.sin(angle)*width,Math.floor(r()*4),tint)
    }
  }
  for(let i=0;i<grass.length;i+=8){
    if(grass[i+3]>.23)add(grass[i],grass[i+1],grass[i+2],grass[i+3])
  }
  for(let i=0;i<(lite?469:790);i++){
    const z=-36+r()*44
    const x=45.24+r()*9+.87*Math.sin(z*.46+1)
    const lane=smooth(.42,8.5,Math.abs(z+.375*x))
    const height=(.57+.7*r()**2)*(.59+.5*lane)*(.89+.24*Math.cos(z*.69))
    const y=woodlandGround(land,x,z)-.028
    const h=Math.min(.798,height)
    add(x,y,z,h)
    const turn=height*37.
    grass.push(x,y,z,h,Math.cos(turn),Math.sin(turn),height*.72,.92+.2*height)
    shade(x,z,height*.68,height*.42)
  }
  const g=new T.InstancedBufferGeometry(),quad=new T.PlaneGeometry(1,1)
  g.index=quad.index
  g.setAttribute('position',quad.attributes.position)
  g.setAttribute('uv',quad.attributes.uv)
  const a=new T.InstancedInterleavedBuffer(new Float32Array(data),8)
  g.instanceCount=a.count
  for(const [name,n,i] of [['root',4,0],['tuft',4,4]])
    g.setAttribute(name,new T.InterleavedBufferAttribute(a,n,i))
  const mat=new T.ShaderMaterial({
    side:T.DoubleSide,uniforms:{...values,fringe:{value:maps.grass}},
    vertexShader:plantLight+`
      attribute vec4 root,tuft;
      varying vec2 tc;
      varying float amount;
      varying vec3 wp,light;
      void main(){
        vec3 p=root.xyz;
        float d=length(cameraPosition.xz-p.xz);
        amount=smoothstep(${far.join(',')},d+tuft.w-.655);
        if(amount<=0.){gl_Position=vec4(3.,3.,3.,1.);return;}
        vec2 sway=.51*meadowAir(root.xz).xy*uv.y*uv.y;
        p.xz+=tuft.xy*position.x+sway*root.w;
        p.y+=uv.y*root.w;
        vec4 tile=tuft.z<.5?vec4(.021,.007,.242,.137):
          tuft.z<1.5?vec4(.294,.005,.517,.107):
          tuft.z<2.5?vec4(.598,.013,.803,.116):vec4(.193,.111,.457,.242);
        tc=mix(tile.xy,tile.zw,uv);
        float high=.24+.88*uv.y;
        vec3 key=vec3(1.13,.71,.27)*leafSun(p,grove(p))*sunset;
        vec3 sky=mix(vec3(.49,.68,.52),vec3(.131,.241,.414),dusk);
        light=(sky+key)*high*tuft.w;
        wp=p;
        gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
      }`,
    fragmentShader:worldLight+`
      varying vec2 tc;
      varying float amount;
      varying vec3 wp,light;
      uniform sampler2D fringe;
      void main(){
        vec4 sprout=texture2D(fringe,tc);
        if(sprout.a<.24)discard;
        if(amount<1.&&fract(dot(floor(tc*vec2(1741.,721.)),vec2(.754877,.56984)))>amount)discard;
        gl_FragColor=vec4(mist(sprout.rgb*light,wp),1.);
      }`
  })
  const mesh=new T.Mesh(g,mat)
  mesh.name='Meadow fringe'
  mesh.frustumCulled=false
  field.add(mesh)
  filterPlants(field,mesh,a,5,0,(a,i)=>1.67*a[i+3])
}

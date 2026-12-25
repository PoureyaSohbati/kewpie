import * as T from '../lib/three.module.min.js'
import {GLTFLoader} from '../lib/loaders/GLTFLoader.js'
import {mergeGeometries} from '../lib/utils/BufferGeometryUtils.js'
import {parseGLB} from './kit/model.js'
import {cliff,stoneTypes} from './granite.js'
import {snowFir} from './snowfir.js'
import {windpine,wildOats} from './windpine.js'
import {seedRandom} from './kit/map.js'
import {species,span} from '../src/mixed-forest.js'
import {patchModel} from '../src/woodland-floor.js'
import {tulipGeometry,palette} from '../src/tulips.js'
import {trefoil} from '../src/clover.js'
import {maps,values} from '../src/materials.js'
import {sculpture} from '../src/meadow-exhibit.js'
import {trimVelvet} from '../src/keepsakes.js'
import {wornRing} from '../src/objects.js'
import {caseModel,switchModel} from '../src/wrapping.js'
import {Batch} from '../src/shapes.js'
import {fronds} from '../src/pier.js'

export const heights={young:5.4,fir:9,cedar:12,pine:15,oak:8}
const colors={young:0x668645,fir:0x416840,pine:0x54754a,cedar:0x426653,oak:0x809843}
const cache=new Map()
export function texture(name){
  if(maps[name])return maps[name]
  if(!cache.has(name))cache.set(name,(async()=>{
    const t=await new T.TextureLoader().loadAsync(new URL('../art/'+name+'.webp',import.meta.url).href)
    t.colorSpace=name.endsWith('-n')?T.NoColorSpace:T.SRGBColorSpace;t.wrapS=t.wrapT=T.RepeatWrapping;t.anisotropy=4
    return t
  })())
  return cache.get(name)
}
function group(...objects){const g=new T.Group();g.add(...objects);return g}
const mesh=(geometry,options)=>new T.Mesh(geometry,new T.MeshStandardMaterial({roughness:.86,...options}))
function floor(root,rotate=false){
  const pivot=group(root)
  if(rotate)pivot.rotation.x=-Math.PI/2
  const box=new T.Box3().setFromObject(pivot,true)
  pivot.position.set(-(box.min.x+box.max.x)*.5,-box.min.y,-(box.min.z+box.max.z)*.5)
  return group(pivot)
}
async function glb(path){
  const res=await fetch(new URL(path,import.meta.url))
  if(!res.ok)throw Error('Missing '+path)
  return parseGLB(T,GLTFLoader,await res.arrayBuffer())
}
// In the overhead drafting camera the tall trees use their meadow canopy
// atlas and a whorl of tilted boughs so their crown widths also read from above.
// In the game the same roots go through the native trunk/limb/needle generator.
async function overviewTree(id){
  const i=species.indexOf(id),h=heights[id],w=span[id]*h,r=seedRandom(647+i)
  const [map,bark,sprays]=await Promise.all(['canopy-lite','bark','needles'].map(texture))
  const trunk=mesh(new T.CylinderGeometry(.013,.044+h*.017,h*.922,8).translate(0,h*.46,0),{map:bark,color:0xb59d81})
  const geometry=[]
  for(let n=0;n<4;n++){
    const g=new T.PlaneGeometry(w,h,2,4),uv=g.attributes.uv
    for(let k=0;k<uv.count;k++)uv.setXY(k,(i+(i===4?2:1)*(.008+.984*uv.getX(k)))/6,(2-n%3+.008+.965*uv.getY(k))/3)
    g.translate(0,h/2,0).rotateY(n*Math.PI/4)
    geometry.push(g)
  }
  const leaves=mesh(mergeGeometries(geometry),{map,alphaTest:.45,side:T.DoubleSide,color:0xf4ffe4})
  const boughs=[]
  const cuts=[[.302,.225,.65,.606],[.629,.17,.966,.55],[.648,.631,.953,.968],[.184,.687,.434,.96]]
  for(let j=0;j<38;j++){
    const t=(j+r())/38
    const size=id==='oak'?(.45+.55*Math.sin(t*Math.PI)):(id==='pine'?.85:1.05)*(1-t)**.53
    const len=w*.415*(.73+r()*.27)*size
    const g=new T.PlaneGeometry(len*(id==='oak'?1.25:.88),len,2,2)
    const uv=g.attributes.uv,[a,b,c,d]=cuts[j%4]
    for(let k=0;k<uv.count;k++)uv.setXY(k,a+(c-a)*uv.getX(k),b+(d-b)*uv.getY(k))
    const base=id==='pine'?.49:id==='oak'?.37:.12
    g.translate(0,len*.46,0).rotateX(1.45+.48*r()).translate(0,(base+(.98-base)*t)*h,0).rotateY(j*2.4+r()*.47)
    boughs.push(g)
  }
  const limbs=mesh(mergeGeometries(boughs),{map:sprays,alphaTest:.35,side:T.DoubleSide,color:id==='oak'?0xbaba69:0xb9caab})
  return group(trunk,leaves,limbs)
}
function colored(geo,fn){
  const g=new T.BufferGeometry(),p=geo.attributes.position,tint=[]
  g.setIndex(geo.index);g.setAttribute('position',p.clone())
  if(geo.attributes.uv)g.setAttribute('uv',geo.attributes.uv)
  for(let i=0;i<p.count;i++)tint.push(...fn(i,geo.attributes,p).toArray())
  g.setAttribute('color',new T.Float32BufferAttribute(tint,3))
  g.computeVertexNormals()
  return g
}
// The wind uses the same motion and timing as the native meadow. Vertices
// move above the root in world space, even after rotating a plant.
function plant(geo,game,config={}){
  const m=mesh(geo,{side:T.DoubleSide,vertexColors:true,...config})
  if(game){
    m.material.onBeforeCompile=shader=>{
      Object.assign(shader.uniforms,{windFlow:values.windFlow,windTime:values.windTime})
      shader.vertexShader='uniform vec4 windFlow; uniform float windTime;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
        #include <begin_vertex>
        vec3 root=instanceMatrix[3].xyz;
        vec3 lean=vec3(windFlow.x,0.,windFlow.y);
        float wave=sin(windTime*3.5+root.x*1.21+root.z*.76);
        transformed+=transpose(mat3(instanceMatrix))*lean*(windFlow.z*(.16+.085*wave)*max(0.,position.y-.045)/max(.0001,dot(instanceMatrix[0].xyz,instanceMatrix[0].xyz)));
      `)
    }
  }
  m.castShadow=false
  return m
}
const color=c=>new T.Color(c)
async function grasses(id,game){
  const fern=id==='fern',gold=id==='rye',tall=id==='tall'||gold,detail=fern
  const g=patchModel(fern,!detail),parts=[],r=seedRandom(id.length+82347)
  const n=fern||id==='sedge'?1:4
  const base=fern?0xc6e77f:gold?0xb48736:tall?0x446221:id==='sedge'?0x67752f:0x516f2c
  const tip=gold?0xffd069:tall?0xb9bf47:id==='sedge'?0xc6bc5b:0xa5b854
  const shape=colored(g,(i,{tint})=>color(base).lerp(color(fern?0xffffff:tip),Math.min(1,tint.getX(i)**1.6)).multiplyScalar(.69+.57*tint.getY(i)))
  for(let i=0;i<n;i++){
    const a=i*2.39,len=i?(tall?.26:.28)*(.45+.72*r()):0
    const h=(.79+.41*r())*(fern?.55:id==='sedge'?.48:tall?1.02:.235)
    const wide=tall?.5:id==='grass'?.3:h
    parts.push(shape.clone().scale(wide,h,wide).rotateY(r()*6.28).translate(Math.sin(a)*len,0,Math.cos(a)*len))
  }
  return plant(mergeGeometries(parts),game,fern?{map:await texture('fern'),alphaTest:.38}:{})
}
function clover(game){
  const leaves=colored(trefoil(true),(i,{part})=>color(0x50812f).lerp(color(0x9ec054),part.getY(i)))
  const flower=colored(trefoil(true,true),(i,{part})=>color(part.getZ(i)>1?0xffe4cf:0x527b36))
  const gs=[],r=seedRandom(2117)
  for(let i=0;i<70;i++){
    const a=r()*6.28,d=.236*Math.sqrt(r()),s=.95+.74*r()
    gs.push((i%7===0?flower:leaves).clone().scale(s,s,s).rotateY(a).translate(Math.cos(a)*d,0,Math.sin(a)*d))
  }
  return plant(mergeGeometries(gs),game)
}
function tulips(name,game){
  const {plant:stem,centre}=tulipGeometry(true),parts=[]
  const cultivars=name==='mix'?['rose','gold','scarlet','lilac','ivory','sunrise','blush']:[name]
  for(const [j,cultivar] of cultivars.entries()){
    const [body,lip,k]=palette[cultivar],a=j*2.4,d=Math.sqrt(j)*.133,s=1+.13*Math.sin(5*j)
    for(const base of [stem,centre]){
      const geo=colored(base,(i,{detail})=>{
        const part=detail.getZ(i),t=detail.getY(i)
        if(part<2)return color(0x326425).lerp(color(0x86a440),t*.82)
        if(part>=4)return color(0xf3b235)
        return color(body).lerp(color(lip),Math.pow(t,.4/k)).multiplyScalar(.86+.31*t)
      })
      geo.scale(s,s,s).rotateZ(.113*Math.sin(6.4*j+.7)).rotateY(a).translate(d*Math.sin(a),0,d*Math.cos(a))
      parts.push(geo)
    }
  }
  return plant(mergeGeometries(parts),game)
}
async function stone(id){
  const map=await texture('granite'),g=new T.DodecahedronGeometry(1,3),p=g.attributes.position
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),y=p.getY(i),z=p.getZ(i),k=1+.07*Math.sin(4*x+3*y+z)+.044*Math.cos(7*z-4*x+2*y)
    p.setXYZ(i,x*k,y*k,z*k)
  }
  g.computeVertexNormals()
  if(id==='pebble'){
    const r=seedRandom(797),stones=[]
    for(let j=0;j<7;j++){
      const s=.046+.072*r()
      stones.push(g.clone().scale(s,.56*s,.77*s).rotateY(j).translate(r()*.49-.245,s*.27,r()*.38-.19))
    }
    return mesh(mergeGeometries(stones),{map,color:0xc1b897})
  }
  g.scale(.86,.713,.724).translate(0,.23,0)
  return mesh(g,{map,color:id==='rock'?0xcfbea1:0x93a16a})
}
async function log(){
  const map=await texture('bark')
  const g=new T.CylinderGeometry(.216,.254,2.43,20).rotateZ(-Math.PI/2).translate(0,.22,0)
  const body=mesh(g,{map})
  const cuts=mesh(new T.CylinderGeometry(.199,.23,2.443,20).rotateZ(-Math.PI/2).translate(0,.22,0),{color:0xb98b5e})
  return group(body,cuts)
}
// The beach props already batch small details (palm segments, gilt, leaves).
// Bake each nested batch once, preserving the per-piece tint. The outer
// placement batch can then repeat the complete object in a single draw/part.
function bakeDetails(root){
  const list=[],m=new T.Matrix4(),tint=new T.Color()
  root.traverse(o=>{if(o.isInstancedMesh)list.push(o)})
  for(const o of list){
    const parent=o.parent,parts=[]
    o.removeFromParent()
    if(!o.count)continue
    for(let i=0;i<o.count;i++){
      o.getMatrixAt(i,m)
      const g=o.geometry.clone().applyMatrix4(m)
      const c=new Float32Array(g.attributes.position.count*3)
      tint.set(0xffffff)
      if(o.instanceColor)o.getColorAt(i,tint)
      for(let j=0;j<c.length;j+=3)tint.toArray(c,j)
      g.setAttribute('color',new T.BufferAttribute(c,3))
      parts.push(g)
    }
    const material=o.material.clone()
    material.vertexColors=true
    const flat=new T.Mesh(mergeGeometries(parts),material)
    flat.position.copy(o.position);flat.scale.copy(o.scale);flat.quaternion.copy(o.quaternion)
    parent.add(flat)
    parts.forEach(g=>g.dispose())
    o.dispose()
  }
  return root
}
function palm(){
  const root=new T.Group()
  const stem=new Batch(root,new T.CylinderGeometry(.96,1,1,8),9)
  const leaf=fronds(root,stem,false)
  leaf.palm(0,0,6.4)
  leaf.finish()
  return bakeDetails(root)
}
export function assets(game,lite){
  const list=[]
  const add=(id,label,group,spacing,radius,load,options={})=>list.push({id,label,group,spacing,radius,load,...options})
  const showpiece=id=>async()=>{
    if(game)return sculpture(id,lite)
    const model=await glb('../art/meadow-'+id+'-lite.glb')
    return id==='bow'?trimVelvet(model,true):model
  }
  add('bells','Golden bells','Christmas',1.64,.27,showpiece('bells'),{cost:100,variants:['bow','bells','frost']})
  add('bow','Velvet bows','Christmas',1.64,.27,showpiece('bow'),{cost:100,variants:['bow','bells','frost']})
  add('frost','Frosted fir','Christmas',1.64,.27,showpiece('frost'),{cost:100,variants:['bow','bells','frost']})
  add('gifts','Gift pile','Gifts',1.24,.45,showpiece('gifts'),{cost:65})
  for(const [id,label,space] of [['fir','Douglas fir',3.27],['pine','Ponderosa',4.28],['cedar','Cedar',3.2],['oak','Black oak',4.5],['young','Young fir',1.92]]){
    add(id,label,'Trees',space,.04*heights[id],()=>overviewTree(id),{tree:true,height:heights[id],color:colors[id],variants:Object.keys(heights),
      costAt:scale=>Math.ceil((id==='oak'?14:8)*Math.max(1,scale*scale/4))})
  }
  for(const [id,label,space] of [['grass','Soft grass',.42],['tall','Tall grass',.47],['fern','Sword fern',.71],['sedge','Sedge',.53],['rye','Golden rye',.53]]){
    add(id,label,'Grasses',space,0,()=>grasses(id,game),{plant:true,cast:false,cost:id==='sedge'||id==='fern'?1:2})
  }
  add('clover','White clover','Flowers',.48,0,()=>clover(game),{plant:true,cast:false,cost:2})
  for(const name of ['mix',...Object.keys(palette)]){
    const label=name==='mix'?'Tulip patch':name[0].toUpperCase()+name.slice(1)+' tulip'
    add('tulip-'+name,label,'Flowers',name==='mix'?.57:.196,0,()=>tulips(name,game),{plant:true,cast:false,cost:name==='mix'?2:1})
  }
  for(const [id,{label,r,h}] of Object.entries(stoneTypes))
    add(id,label,'Mountain',r*1.98,r,()=>cliff(id,texture,lite,game),{cliff:true,cast:!game,height:h,cost:11,variants:Object.keys(stoneTypes)})
  add('canopy-rock','Granite overhang','Mountain',6.9,1.73,()=>cliff('canopy-rock',texture,lite,game),
    {cliff:true,cast:!game,height:8.69,cost:72})
  for(const [id,label,space,radius] of [
    ['rim','Powder ledge',1.04,.354],['shale','Broken granite',1.24,.472],['flake','Fallen slab',.72,.282],['scree','Granite chips',.43,0]])
    add(id,label,'Mountain',space,radius,()=>cliff(id,texture,lite,game),{cast:!game,cost:3})
  add('snowfir','Snow fir','Mountain',2.4,.164,()=>snowFir(texture,lite,game),{cast:!game,cost:19})
  add('windpine','Windswept pine','Mountain',3.7,.284,()=>windpine(texture,lite,game),{cast:!game,cost:91})
  add('oat','Winter grass','Grasses',.47,0,()=>wildOats(lite),{cast:false,cost:1})
  add('rock','Granite','Rocks',1.3,.77,()=>stone('rock'))
  add('moss','Mossy stone','Rocks',1.4,.77,()=>stone('moss'))
  add('pebbles','River stones','Rocks',.53,0,()=>stone('pebble'),{cost:4})
  add('log','Fallen log','Rocks',2.4,.39,log)
  for(const name of ['Michelle','Steven','CJ','Midnight','Holly','Paw-prints','Peppermint','Rose-drum','Snow-drum','Tartan-drum']){
    add('gift-'+name.toLowerCase(),name.replace('-',' '),'Gifts',.39,.16,async()=>floor(await glb('assets/'+name+'.glb')),{cost:14})
  }
  add('duck','Plush duck','Toys',.32,0,async()=>floor(await glb('assets/duck.glb'),true),{cost:10})
  add('ball','Kewpie ball','Toys',.19,0,async()=>floor(await glb('assets/ball.glb')),{cost:8})
  add('ring','Fetch ring','Toys',.34,0,()=>{
    const ring=wornRing()
    ring.traverse(o=>{if(o.isMesh)o.material=o.material.clone()})
    return floor(ring,true)
  },{cost:9})
  add('snowball','Snowball','Toys',.18,0,()=>mesh(new T.IcosahedronGeometry(.083,3).translate(0,.082,0),{color:0xf0f6ff}))
  add('palm','Beach palm','Beach',4.3,.22,palm,{cost:5})
  add('parcel','Holiday parcel','Gifts',.38,.13,()=>{
    const {root,note}=caseModel()
    note.removeFromParent()
    return floor(bakeDetails(root))
  },{cost:14})
  add('switch','Fireworks button','Beach',.16,0,()=>floor(bakeDetails(switchModel().root),true),{cost:7})
  return list
}

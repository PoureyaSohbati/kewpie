import {visibleItems,distance} from './map.js'
export function catalogue(assets){
  const map=new Map()
  for(const a of assets){
    if(map.has(a.id)||!a.id||!a.label||typeof a.load!=='function'&&!a.root)throw Error('Invalid asset '+a.id)
    map.set(a.id,a)
  }
  return map
}

// Both the editor and the running game use this path. Asset source nodes
// never move. Geometry, materials and decoded textures are shared by instances.
export async function prepare(T,a){
  if(a.parts)return a
  if(a.pending)return a.pending
  a.pending=(async()=>{
    const root=a.root||await a.load()
    if(!root?.isObject3D)throw Error('Could not load '+a.label)
    const parts=[]
    root.updateMatrixWorld(true)
    const box=new T.Box3(),temp=new T.Box3()
    let triangles=0
    root.traverseVisible(mesh=>{
      if(!mesh.isMesh)return
      const {geometry,material}=mesh
      geometry.computeBoundingBox()
      const local=mesh.matrixWorld.clone()
      box.union(temp.copy(geometry.boundingBox).applyMatrix4(local))
      parts.push({geometry,material,local,cast:mesh.castShadow||!material.alphaTest&&a.cast!==false})
      triangles+=(geometry.index?.count||geometry.attributes.position.count)/3
    })
    if(!parts.length||box.isEmpty()||!Number.isFinite(box.max.y))throw Error('Missing geometry in '+a.label)
    a.box=box;a.root=root;a.parts=parts;a.triangles=Math.ceil(triangles)
    a.span=box.getSize(new T.Vector3())
    return a
  })()
  try{return await a.pending}finally{delete a.pending}
}
export async function prepareItems(T,library,items){
  await Promise.all([...new Set(items.map(it=>it.asset))].map(id=>prepare(T,library.get(id))))
}
export function transform(T,o,ground,out=new T.Matrix4()){
  const r=o.scale
  return out.makeRotationY(-o.yaw*Math.PI/180).scale(new T.Vector3(r,r,r))
    .setPosition(o.x,ground(o.x,o.z)+o.lift,o.z)
}

export class Batches {
  constructor(T,parent,assets,ground){
    this.T=T;this.assets=assets;this.ground=ground;this.batches=new Map()
    this.group=new T.Group();this.group.name='Map placements';parent.add(this.group)
  }
  drop(id){
    const b=this.batches.get(id)
    if(!b)return
    for(const m of b.meshes){this.group.remove(m);m.dispose()}
    this.batches.delete(id)
  }
  clear(){for(const id of this.batches.keys())this.drop(id);this.group.removeFromParent()}
  update(items,refresh=false){
    const T=this.T,sets=new Map(),m=new T.Matrix4(),matrix=new T.Matrix4()
    for(const it of items){
      if(!this.assets.get(it.asset)?.parts)continue
      if(!sets.has(it.asset))sets.set(it.asset,[])
      sets.get(it.asset).push(it)
    }
    for(const id of this.batches.keys())if(!sets.has(id))this.drop(id)
    for(const [id,rows] of sets){
      const a=this.assets.get(id)
      let b=this.batches.get(id)
      if(!refresh&&b&&b.rows.length===rows.length&&rows.every((o,i)=>o===b.rows[i]))continue
      if(!b||b.capacity<rows.length){
        this.drop(id)
        const capacity=2**Math.ceil(Math.log2(rows.length))
        const meshes=a.parts.map(p=>{
          const mesh=new T.InstancedMesh(p.geometry,p.material,capacity)
          mesh.name=a.label;mesh.userData.asset=id
          mesh.castShadow=p.cast;mesh.receiveShadow=true
          mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
          this.group.add(mesh)
          return mesh
        })
        this.batches.set(id,b={meshes,capacity})
      }
      b.rows=rows
      rows.forEach((o,i)=>{
        transform(T,o,this.ground,m)
        b.meshes.forEach((mesh,j)=>mesh.setMatrixAt(i,matrix.multiplyMatrices(m,a.parts[j].local)))
      })
      for(const mesh of b.meshes){
        mesh.count=rows.length;mesh.instanceMatrix.needsUpdate=true;mesh.computeBoundingSphere()
      }
    }
    this.group.updateMatrixWorld(true)
  }
  pick(ray,editable){
    // Cull before exact picking so painting thousands of flowers doesn't
    // make selecting one expensive or let a locked tree swallow the click.
    const T=this.T,box=new T.Box3(),tmp=new T.Mesh(),m=new T.Matrix4(),hits=[]
    let result,best=Infinity
    for(const [id,b] of this.batches){
      const a=this.assets.get(id)
      for(let i=0;i<b.rows.length;i++){
        const o=b.rows[i]
        if(!editable(o))continue
        box.copy(a.box).applyMatrix4(transform(T,o,this.ground,m))
        if(!ray.ray.intersectsBox(box))continue
        for(const mesh of b.meshes){
          mesh.getMatrixAt(i,tmp.matrixWorld)
          tmp.geometry=mesh.geometry;tmp.material=mesh.material;hits.length=0
          tmp.raycast(ray,hits)
          for(const h of hits)if(h.distance<best){best=h.distance;result=o}
        }
      }
    }
    return result
  }
}

// A tile of fine gravel over the earth colour. Anchor the UVs in world space
// so two meeting strokes share a grain pattern regardless of direction.
const grains=new WeakMap()
function dirt(T){
  if(grains.has(T))return grains.get(T)
  const size=256,data=new Uint8Array(4*size*size)
  let seed=528
  const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)
  for(let i=0;i<size*size;i++){
    const x=(i%size)*Math.PI*2/size,z=Math.floor(i/size)*Math.PI*2/size
    const clump=17*Math.cos(3*x+z+Math.sin(12*z))+14*Math.sin(19*z+21*x)+9*Math.sin(11*x-5*z)
    const tone=192+clump+81*(random()-.5)+(random()<.046?-65:0)
    data.fill(Math.max(50,Math.min(255,tone)),i*4,i*4+3)
    data[i*4+3]=Math.min(255,223+clump+73*(random()-.5))
  }
  const texture=new T.DataTexture(data,size,size)
  texture.wrapS=texture.wrapT=T.RepeatWrapping
  texture.generateMipmaps=true;texture.anisotropy=4
  texture.magFilter=T.LinearFilter;texture.minFilter=T.LinearMipmapLinearFilter
  texture.needsUpdate=true;grains.set(T,texture)
  return texture
}
// Convert world-space strokes to a soft-edged, terrain-following ribbon.
// A guide is an instruction for another creator. It never becomes gameplay.
export function ribbon(T,path,ground,preview=false){
  if(path.points.length<2||path.kind!=='trail'&&!preview)return
  const guide=path.kind==='guide',clear=path.kind==='clear'
  const line=[]
  for(const p of path.points){
    const q=line.at(-1)
    if(q){
      const d=distance(q,p)
      if(d<.005)continue
      const steps=Math.min(640,Math.max(path.points.length===2?6:1,Math.ceil(d/(guide?.36:.18))))
      for(let i=1;i<steps;i++)line.push({x:q.x+(p.x-q.x)*i/steps,z:q.z+(p.z-q.z)*i/steps})
    }
    line.push(p)
  }
  if(line.length<2)return
  // Very short strokes still need an interior row between the faded ends.
  if(line.length===2)line.splice(1,0,{x:(line[0].x+line[1].x)/2,z:(line[0].z+line[1].z)/2})
  const lengths=[0]
  for(let i=1;i<line.length;i++)lengths.push(lengths.at(-1)+distance(line[i],line[i-1]))
  const fade=Math.min(lengths.at(-1)*.4,Math.max(.24,path.width*.48))
  const vertices=[],colors=[],uv=[],indices=[],base=new T.Color(guide?0xffbf4e:clear?0xa4d68b:0xc89e73)
  for(let i=0;i<line.length;i++){
    const p=line[i],from=line[i-1]||p,to=line[i+1]||p
    const len=Math.max(.001,distance(from,to)),dx=(to.z-from.z)/len,dz=(from.x-to.x)/len
    const row=vertices.length/3
    const end=Math.min(1,lengths[i]/fade,(lengths.at(-1)-lengths[i])/fade)
    const tip=end*end*(3-2*end)
    const steps=guide?2:8
    for(let j=0;j<=steps;j++){
      const k=(j/steps-.5)*2,w=(guide?Math.max(.09,path.width*.095):path.width)*.5
      const drift=guide?1:1+.061*Math.cos(p.x*6+p.z*4+k)*Math.sin(p.z*3-p.x)
      const x=p.x+k*dx*w*drift,z=p.z+k*dz*w*drift
      vertices.push(x,ground(x,z)+(guide?.16:preview?.066:.055),z)
      uv.push(x*.58,z*.58)
      const f=guide?1:.94+.06*Math.sin(x*39+z*27)
      colors.push(base.r*f,base.g*f,base.b*f,guide?.98:(1-Math.pow(Math.abs(k),3.3))*(clear?.36:.96)*tip)
      const a=row+j,b=a-steps-1
      if(j&&i)indices.push(b-1,a-1,a,b-1,a,b)
    }
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,4));geo.setIndex(indices)
  geo.computeVertexNormals()
  const Material=guide||clear?T.MeshBasicMaterial:T.MeshLambertMaterial
  const mat=new Material({vertexColors:true,side:T.DoubleSide,depthWrite:false,transparent:true,depthTest:!guide,
    polygonOffset:true,polygonOffsetUnits:-3,polygonOffsetFactor:-2,map:guide||clear?null:dirt(T)})
  mat.forceSinglePass=true
  const obj=new T.Mesh(geo,mat);obj.renderOrder=guide?15:1;obj.receiveShadow=true
  return obj
}

// Portable game-side loader. Supply your own height field and asset catalogue.
// Optional filter lets a host substitute its native instanced forest or physics.
export async function mountMap({T,parent,library,doc,ground=()=>0,filter=()=>true}){
  const items=visibleItems(doc).filter(filter)
  await prepareItems(T,library,items)
  const batch=new Batches(T,parent,library,ground)
  batch.update(items)
  const paths=doc.paths.map(p=>ribbon(T,p,ground)).filter(Boolean)
  for(const path of paths)parent.add(path)
  const obstacles=items.flatMap(o=>{
    const r=library.get(o.asset).radius||0
    return r>0&&o.lift<1.8?[{x:o.x,z:o.z,radius:r*o.scale,id:o.id}]:[]
  })
  return {batch,obstacles,spawn:{...doc.spawn},dispose(){
    batch.clear()
    for(const p of paths){p.removeFromParent();p.geometry.dispose();p.material.dispose()}
  }}
}

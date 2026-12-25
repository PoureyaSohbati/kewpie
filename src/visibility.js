// S01–S11 · The GL backend draws one batch at a time. Cull conservative
// cells within each batch, without multiplying draw calls. Repack the
// active prefix only when the visible counts change. World space in metres.
import * as T from '../lib/three.module.min.js'
const groups=new WeakMap()
const view=new T.Frustum(),proj=new T.Matrix4()
export function cull(field,camera){
  if(!field.visible)return
  view.setFromProjectionMatrix(proj.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse))
  for(const sift of groups.get(field)||[])sift(view,camera.position)
}

// Shaders fade a stand by distance to the root, even when the crown
// reaches far beyond it. Keep those distances separate from the full
// frustum bounds. A height slice also drops branches above the view.
function distanceSquared(eye,box,spherical){
  const dx=Math.max(0,box.min.x-eye.x,eye.x-box.max.x)
  const dz=Math.max(0,box.min.z-eye.z,eye.z-box.max.z)
  const dy=spherical?Math.max(0,box.min.y-eye.y,eye.y-box.max.y):0
  return dx*dx+dy*dy+dz*dz
}
// Sorted once per cell, longest-lived roots first. Only remove a root
// when even the closest point of its cell is beyond the end of its fade.
function surviving(cell,eye){
  const d=distanceSquared(eye,cell.roots,false)
  const ends=cell.ends
  if(d>ends[0])return 0
  if(d<=ends[cell.count-1])return cell.count
  let lo=0,hi=cell.count
  while(lo<hi){
    const mid=(lo+hi)>>>1
    if(ends[mid]>=d)lo=mid+1
    else hi=mid
  }
  return lo
}
function cells(field,count,span,range,describe,attributes,draw,tree,{roots=false,spherical=false,slice=0}={}){
  const regions=new Map(),pt=new T.Vector3()
  for(let i=0;i<count;i++){
    const {x,y,z,r,rx=r,ry=r,rz=r}=describe(i)
    const column=Math.floor(x/span)*1024+Math.floor(z/span)
    const id=tree||slice?column*128+Math.floor(y/(slice||span)):column
    let cell=regions.get(id)
    if(!cell){
      cell={box:new T.Box3(),roots:roots?new T.Box3():null,ids:[],visible:null}
      regions.set(id,cell)
    }
    if(roots)cell.roots.expandByPoint(pt.set(x,y,z))
    cell.box.expandByPoint(pt.set(x-rx,y-ry,z-rz))
    cell.box.expandByPoint(pt.set(x+rx,y+ry,z+rz))
    cell.ids.push(i)
  }
  const cells=Array.from(regions.values())
  for(const cell of cells){
    if(tree)cell.box.translate(tree.position)
    if(typeof range==='function'){
      const limits=cell.ids.map(range)
      const order=cell.ids.map((_,i)=>i).sort((a,b)=>limits[b]-limits[a])
      cell.ends=Float32Array.from(order,i=>(limits[i]+.001)**2)
      cell.ids=order.map(i=>cell.ids[i])
    }
    cell.data=attributes.map(([attr,step])=>{
      const buffer=attr.array
      const slice=new buffer.constructor(cell.ids.length*step)
      let out=0
      for(const i of cell.ids){
        let j=i*step
        for(let k=0;k<step;k++)slice[out++]=buffer[j++]
      }
      return slice
    })
    cell.count=cell.ids.length
    delete cell.ids
  }
  for(const [attr] of attributes)attr.setUsage(T.DynamicDrawUsage)
  if(!groups.has(field))groups.set(field,[])
  groups.get(field).push((frustum,eye)=>{
    if(tree&&!tree.visible)return
    let dirty=false
    for(const cell of cells){
      const b=cell.box
      const visible=(!range||cell.ends||(cell.roots?distanceSquared(eye,cell.roots,spherical)<=range*range:
        eye.x+range>b.min.x&&eye.x-range<b.max.x&&eye.z+range>b.min.z&&eye.z-range<b.max.z))&&
        frustum.intersectsBox(b)
      const count=visible?(cell.ends?surviving(cell,eye):cell.count):0
      if(cell.visible!==count){cell.visible=count;dirty=true}
    }
    if(!dirty)return
    let n=0
    for(const cell of cells)if(cell.visible){
      for(let j=0;j<attributes.length;j++){
        const [attr,step]=attributes[j]
        const src=cell.data[j]
        attr.array.set(cell.visible===cell.count?src:src.subarray(0,cell.visible*step),n*step)
      }
      n+=cell.visible
    }
    for(const [attr,step] of attributes){
      attr.clearUpdateRanges()
      if(n){attr.addUpdateRange(0,n*step);attr.needsUpdate=true}
    }
    draw(n)
  })
}

// Static catalogue parts have transforms but no per-instance colour.
// Keep their real rotated bounds, including the cantilever over the road.
// Render everything intersecting the view, at any distance. Frustum changes
// cannot recalculate shadows baked from the full unfiltered instance set.
export function filterPlacements(field,mesh){
  if(!mesh.count||mesh.castShadow||mesh.instanceColor||!mesh.isInstancedMesh)return
  const a=mesh.instanceMatrix,box=new T.Box3(),matrix=new T.Matrix4()
  const mid=new T.Vector3(),span=new T.Vector3()
  if(!mesh.geometry.boundingBox)mesh.geometry.computeBoundingBox()
  cells(field,mesh.count,3.1,0,i=>{
    mesh.getMatrixAt(i,matrix)
    box.copy(mesh.geometry.boundingBox).applyMatrix4(matrix)
    box.getCenter(mid);box.getSize(span)
    return {x:mid.x,y:mid.y,z:mid.z,rx:.07+.5*span.x,ry:.07+.5*span.y,rz:.07+.5*span.z}
  },[[a,16]],n=>{mesh.count=n;mesh.visible=n>0})
}

// Used with ordinary instanced meshes after placement (never animated).
export function filterBatch(field,batch,span,range=0,tree){
  const m=batch.mesh,transforms=m.instanceMatrix,colors=m.instanceColor
  if(!m.count)return
  m.geometry.computeBoundingSphere()
  const s=m.geometry.boundingSphere,tm=new T.Matrix4(),ball=new T.Sphere()
  cells(field,m.count,span,range,i=>{
    m.getMatrixAt(i,tm)
    ball.copy(s).applyMatrix4(tm)
    return {x:ball.center.x,y:ball.center.y,z:ball.center.z,r:ball.radius+.03}
  },[[transforms,16],[colors,3]],n=>{m.count=n;m.visible=n>0},tree)
}

// S10 · As Michelle walks below the tree, most of its height is above
// the camera. Group the branches by height as well as across the hill.
// Both ends, the bend and the width contribute to the visible bounds.
export function filterBoughs(tree,geometry,buffer,snow=false,range=0){
  const a=buffer.array
  cells(tree.parent,geometry.instanceCount,2,range,i=>{
    const j=i*buffer.stride
    const c=k=>(a[j+k+4]+a[j+k])*.5
    const extent=k=>Math.abs(a[j+k+4]-a[j+k])*(snow?.53:.5)+.012
    const width=k=>Math.abs(a[j+k+8])*(snow?1.31:.5)
    const drop=snow?a[j+3]*1.31+a[j+7]+.049:a[j+7]*.25
    return {x:c(0),y:c(1),z:c(2),rx:extent(0)+width(0),
      ry:extent(1)+width(1)+drop,rz:extent(2)+width(2)}
  },[[buffer,buffer.stride]],n=>geometry.instanceCount=n,tree)
}

// The three levels use identical metrics on CPU and GPU. The very fine
// tips fade by distance to the midpoint of each limb, including height.
export function filterFirLimbs(field,mesh,buf,range,detail){
  const a=buf.array,k=buf.stride
  cells(field,mesh.geometry.instanceCount,detail?1.6:1.35,range,i=>{
    const j=i*k,L=a[j+3],offset=detail?.52*L:0
    return {
      x:a[j]+offset*a[j+4],y:a[j+1]+offset*a[j+6],z:a[j+2]+offset*a[j+5],
      r:(detail?1.12:1.4)*L+.04
    }
  },[[buf,k]],n=>{mesh.geometry.instanceCount=n;mesh.visible=n>0},null,
    {roots:true,spherical:detail,slice:detail?1.6:2.4})
}

export function filterFirTrunks(field,mesh,range){
  const m=mesh.instanceMatrix,a=m.array
  cells(field,mesh.count,2.4,range,i=>{
    const j=i*16
    return {x:a[j+12],y:a[j+13],z:a[j+14],
      r:Math.hypot(a[j],a[j+2])*3.1,ry:a[j+5]*.55+.27}
  },[[m,16],[mesh.instanceColor,3]],n=>{mesh.count=n;mesh.visible=n>0},null,{roots:true})
}

// Short rooted plants and distant tree crowns. A numeric range covers
// the stand. A callback gives the last visible horizontal distance for
// each root before culling and repacking change the buffer order.
export function filterPlants(field,mesh,buf,span,range,radius,roots=false){
  const a=buf.array,k=buf.stride
  const limit=typeof range==='function'?i=>range(a,i*k):range
  cells(field,mesh.geometry.instanceCount,span,limit,i=>{
    const j=i*k
    return {x:a[j],y:a[j+1],z:a[j+2],r:radius(a,j)}
  },[[buf,k]],n=>{mesh.geometry.instanceCount=n;mesh.visible=n>0},null,{roots:roots||typeof range==='function'})
}

// A patch is an entire ground quad, including both triangles. Their
// shared edge never shifts. Lighting and hit positions stay unchanged.
export function filterGround(field,mesh,span=9){
  const geo=mesh.geometry,idx=geo.index,pt=geo.attributes.position
  cells(field,idx.count/6,span,0,i=>{
    const j=idx.array[i*6],k=idx.array[i*6+5]
    const x=pt.getX(j),y=pt.getY(j),z=pt.getZ(j)
    return {x,y,z,r:Math.max(3,Math.abs(pt.getY(k)-y)+2)}
  },[[idx,6]],n=>geo.setDrawRange(0,6*n))
}

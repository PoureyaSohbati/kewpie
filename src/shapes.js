import * as T from '../lib/three.module.min.js'

export const V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z)
export const rgb=(c)=>new T.Color(c)
export const quat=(x=0,y=0,z=0)=>new T.Quaternion().setFromEuler(new T.Euler(x,y,z,'YXZ'))
export const up=V(0,1,0)
export const plain=()=>new T.MeshLambertMaterial({flatShading:true})
const identity=quat()
// One draw per silhouette family. The same buffer can be refilled every pose.
export class Batch {
  constructor(parent,geometry,capacity,material=plain(),live=false) {
    this.mesh=new T.InstancedMesh(geometry,material,capacity)
    this.mesh.count=0
    this.mesh.setColorAt(0,rgb(0xffffff))
    this.matrix=new T.Matrix4()
    this.scale=V()
    this.color=rgb()
    this.dir=V()
    this.q=quat()
    this.mid=V()
    if(live){
      this.mesh.frustumCulled=false
      this.mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
      this.mesh.instanceColor.setUsage(T.DynamicDrawUsage)
    }
    parent.add(this.mesh)
  }
  add(p,x,y,z,c,q=identity){
    const m=this.mesh,i=m.count++
    if(i>=m.instanceMatrix.count)throw Error('Batch limit '+m.instanceMatrix.count)
    m.setMatrixAt(i,this.matrix.compose(p,q,this.scale.set(x,y,z)))
    m.setColorAt(i,this.color.set(c))
  }
  line(a,b,r,c,width=r,length=1){
    this.dir.subVectors(b,a)
    const d=this.dir.length()
    if(d<1e-6)return
    this.add(this.mid.lerpVectors(a,b,.5),r,d*length,width,c,this.q.setFromUnitVectors(up,this.dir.multiplyScalar(1/d)))
  }
  reset(){this.mesh.count=0}
  flush(){
    const m=this.mesh
    for(const attr of [m.instanceMatrix,m.instanceColor]){
      attr.clearUpdateRanges()
      if(m.count)attr.addUpdateRange(0,m.count*attr.itemSize)
      attr.needsUpdate=true
    }
    if(m.frustumCulled)m.computeBoundingSphere()
  }
}
export function geometry(parent,positions,colors,options={}){
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  g.computeVertexNormals()
  const m=new T.Mesh(g,new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide,...options}))
  parent.add(m)
  return m
}
export function softMap(){
  const c=document.createElement('canvas'); c.width=c.height=64
  const ctx=c.getContext('2d'),g=ctx.createRadialGradient(32,32,0,32,32,32)
  for(const [d,a] of [[0,1],[.27,.66],[.64,.19],[1,0]])g.addColorStop(d,'rgba(255,255,255,'+a+')')
  ctx.fillStyle=g;ctx.fillRect(0,0,64,64)
  return new T.CanvasTexture(c)
}

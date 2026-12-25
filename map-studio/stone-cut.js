// P03 · Angular bedrock. All dimensions here are metres. A polygon is a
// transverse fracture, extruded along the strike and chipped on both ends.
// Subdivide faces independently while sampling displacement in a common
// space. Points that meet along a fracture never pull apart.
import * as T from '../lib/three.module.min.js'
import {rng,mix} from '../src/land.js'
const V=(...args)=>new T.Vector3(...args)
const midpoint=(a,b)=>a.clone().lerp(b,.5)
const mean=arr=>arr.reduce((p,v)=>p.add(v),V()).multiplyScalar(1/arr.length)
export class StoneCut{
  constructor(seed,lite=false){
    this.r=rng(seed)
    this.lite=lite
    this.p=[];this.c=[];this.idx=[]
    this.phase=this.r()*11
  }
  profile(points,cz,depth,options={}){
    const {step=.46,tint=1,rubble=.049,yaw=0,shear=0,dip=0,bevel=.14,
      shift=0,offset=[0,0,0],taper=.19,snow=false,top=0}=options
    const r=this.r,n=points.length,co=Math.cos(yaw),si=Math.sin(yaw)
    const cx=points.reduce((s,p)=>s+p[0],0)/n,cy=points.reduce((s,p)=>s+p[1],0)/n
    const center=V(...offset)
    const vertex=(x,y,z)=>V(x*co-z*si,y,z*co+x*si).add(center)
    const span=Math.min(depth,Math.max(...points.map(p=>Math.abs(p[1]-cy))))
    const crush=Math.min(rubble,span*.24)
    const ridge=.68+.48*r()
    const make=(side,edge)=>{
      const size=side<0?1-taper:1
      return points.map(([x,y])=>{
        const b=edge?bevel*(.19+1.08*r()):0
        const k=size*(1-b)
        const i=cx+(x-cx)*k+(side<0?shift:0)
        const j=cy+(y-cy)*k+top*(side-1)
        const z=cz+depth*(side*(edge?1:1-bevel*(.23+.91*r()))+.038*(r()-.5))+
          shear*(i-cx)+dip*(j-cy)
        return vertex(i,j,z)
      })
    }
    const slices=[make(-1,true),make(-1,false),make(1,false),make(1,true)]
    const size=step*(this.lite?2.82:1.57)
    const facet=(arr,base,round=false)=>{
      const mid=mean(arr),lut=new Map()
      const point=p=>{
        const key=p.x+1.21987*p.y+.847219193*p.z
        let idx=lut.get(key)
        if(idx!==undefined)return idx
        idx=this.p.length/3
        lut.set(key,idx)
        const {x,y,z}=p
        const w=this.phase
        // Low frequency folds, fractured chips, then crystalline grit.
        const a=1.97*x+1.35*z+.61*y
        const b=1.68*y+z*1.55-.81*x
        const u=Math.sin(a*1.24+Math.sin(b*2)+w)+.44*Math.cos(7.63*a+w)+.27*Math.sin(21.6*b)
        const v=Math.sin(b+.82*Math.sin(3.83*a)+w)+.57*Math.cos(7.14*b-3.2*a)+.31*Math.sin(a*22.4+b)
        const h=Math.cos(a*1.37-b*3.5+w)+.47*Math.sin(5.28*a-b*7)+.21*Math.cos(18*a-34*b+w)
        this.p.push(x+crush*u,y+crush*v*.82,z+crush*h)
        const t=base*(1+.064*v+.044*h)
        this.c.push(t,t*(.96+.037*ridge),t*(.948+.047*ridge))
        return idx
      }
      // Split the longest edge, so a small chip meets the same edge on
      // the large neighbouring face. No centre fan on the long side cuts.
      const tri=(a,b,c,level=0)=>{
        const ab=a.distanceToSquared(b),bc=b.distanceToSquared(c),ca=c.distanceToSquared(a)
        const max=Math.max(ab,bc,ca)
        if(max<=size*size||level===10){
          this.idx.push(point(a),point(b),point(c));return
        }
        if(max===bc)[a,b,c]=[b,c,a]
        else if(max===ca)[a,b,c]=[c,a,b]
        const m=midpoint(a,b)
        tri(a,m,c,level+1);tri(m,b,c,level+1)
      }
      if(arr.length===4&&!round){
        tri(arr[0],arr[1],arr[2]);tri(arr[0],arr[2],arr[3])
      }else for(let i=0;i<arr.length;i++)tri(mid,arr[i],arr[(i+1)%arr.length])
    }
    // Viewed from the front the outline winds counterclockwise.
    facet([...slices[0]].reverse(),tint*.92)
    for(let k=1;k<slices.length;k++)for(let i=0;i<n;i++){
      const a=slices[k-1],b=slices[k],j=(i+1)%n
      facet([a[i],a[j],b[j],b[i]],tint*(.84+.22*r()),snow)
    }
    facet(slices[3],tint)
  }
  block(x,y,z,rx,ry,rz,{tilt=0,...o}={}){
    const r=this.r
    const outline=[[-.98,-.46],[-.67,-.97],[.51,-.98],[.97,-.63],
      [.95,.48],[.52,.87],[-.52,.98],[-.94,.66]]
    const shape=outline.map(([i,j])=>{
      const a=i*rx*(.76+.32*r()),b=j*ry*(.76+.3*r())
      return [a*Math.cos(tilt)-b*Math.sin(tilt),a*Math.sin(tilt)+b*Math.cos(tilt)]
    })
    this.profile(shape,0,rz,{bevel:.23,...o,offset:[x,y,z]})
  }
  geometry(){
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(this.p,3))
    g.setAttribute('color',new T.Float32BufferAttribute(this.c,3))
    g.setIndex(this.idx)
    g.computeVertexNormals()
    return g
  }
}

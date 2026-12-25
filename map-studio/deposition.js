// Project the catalogue object onto an XZ grid once. Snow can reach
// its top face, never the underside of a plate. Work in local metres.
import * as T from '../lib/three.module.min.js'
import {mix,smooth} from '../src/land.js'

function surface(rock,size){
  rock.computeBoundingBox()
  const {min,max}=rock.boundingBox
  const scale=(size-5)/Math.max(max.x-min.x,max.z-min.z)
  const H=new Float32Array(size*size).fill(-Infinity)
  const idx=rock.index.array,v=rock.attributes.position.array
  for(let k=0;k<idx.length;k+=3){
    const a=idx[k]*3,b=idx[k+1]*3,c=idx[k+2]*3
    const x0=(v[a]-min.x)*scale+2,z0=(v[a+2]-min.z)*scale+2
    const x1=(v[b]-v[a])*scale,z1=(v[b+2]-v[a+2])*scale
    const x2=(v[c]-v[a])*scale,z2=(v[c+2]-v[a+2])*scale
    const det=x2*z1-x1*z2
    if(det<=1e-7)continue
    const xLow=Math.ceil(x0+Math.min(0,x1,x2)),xHigh=Math.floor(x0+Math.max(0,x1,x2))
    const zLow=Math.ceil(z0+Math.min(0,z1,z2)),zHigh=Math.floor(z0+Math.max(0,z1,z2))
    for(let z=zLow;z<=zHigh;z++)for(let x=xLow;x<=xHigh;x++){
      const u=(x2*(z-z0)-z2*(x-x0))/det,w=(z1*(x-x0)-x1*(z-z0))/det
      if(u<0||w<0||u+w>1)continue
      const h=v[a+1]+u*(v[b+1]-v[a+1])+w*(v[c+1]-v[a+1])
      const i=z*size+x
      if(h>H[i])H[i]=h
    }
  }
  return (x,z)=>{
    const i=Math.round((x-min.x)*scale)+2,j=Math.round((z-min.z)*scale)+2
    return i>=0&&i<size&&j>=0&&j<size?H[j*size+i]:-Infinity
  }
}

// Follow the shoulder until it rolls off into the cliff. Build a smooth
// taper, allowing a few centimetres of overhang, then curl the hem back
// into the surface. Each of the two stones has a different wind scour.
export function drift(rock,large,lite){
  const top=surface(rock,lite?71:132)
  const x0=large?-.064:.012,z0=large?.006:-.026
  const n=lite?18:34,peaks=[],edge=[]
  const geometry=new T.BufferGeometry(),p=[],idx=[]
  for(let i=0;i<n;i++){
    const a=i*2*Math.PI/n,dx=Math.cos(a),dz=Math.sin(a)
    const heights=[top(x0,z0)]
    const min=heights[0]-(large?.152:.101)
    for(let step=1;step<=66;step++){
      const x=x0+dx*step*.012,z=z0+dz*step*.012
      const height=top(x,z)
      if(height<min||heights.at(-1)-height>.054)break
      heights.push(height)
    }
    edge.push(heights.length*.012)
    peaks.push(heights)
  }
  const r=[[0,1],[.29,.976],[.54,.903],[.76,.752],[.91,.568],[.982,.341],
    [1.033,.08],[1.046,-.197],[1.012,-.397],[.916,-.58],[.73,-1],[.17,-1.6]]
  const rings=lite?r.filter((_,i)=>![1,3,6,10].includes(i)):r
  for(const [j,[u,depth]] of rings.entries()){
    for(let i=0;i<n;i++){
      const a=i*2*Math.PI/n,dx=Math.cos(a),dz=Math.sin(a)
      const radius=.59*edge[i]+.205*(edge[(i+n-1)%n]+edge[(i+1)%n])
      const wear=Math.sin(2*a+3.17)+.57*Math.cos(5*a+1.73)+.294*Math.sin(11*a)
      const rim=(large?.923+.093*Math.cos(3*a+1.5):.825+.14*Math.cos(a*2+2))-.059*wear
      const d=radius*(u||.006)*rim*(1+.042*Math.cos(5*a+1.5)+.036*Math.sin(8*a))
      const x=x0+dx*d,z=z0+dz*d
      const h=peaks[i],center=top(x0,z0)
      const y=h[Math.round((h.length-1)*Math.min(.842,u*.896))]
      const angle=.337*Math.sin(3*a)+.19*Math.cos(4*a-.39)
      const shrink=smooth(.47,1,u)
      // On the windward flank let a varying strip of the rock itself
      // break through the white rim. The exposed crest has a thinner lip.
      const thick=large?.067:.047
      const falloff=1-shrink*(.186+.13*wear)
      const snow=thick*(depth*falloff+shrink*angle*.51+.091*Math.cos(9*x-16*z)+.037*Math.cos(37*z+7*x))
      let b=mix(center,y,Math.min(1,.58+u))
      b-=shrink*(large?.017:.012)*(1+wear*.55)
      // Lower the exposed hem against the side of steep faces.
      if(j>=rings.length-3)b=Math.min(b,top(x0+dx*d*.75,z0+dz*d*.75))-thick*.35
      if(!Number.isFinite(b))b=y-thick
      p.push(x,b+snow,z)
      if(j){
        const a=j*n+i,c=j*n+(i+1)%n
        idx.push(a-n,c-n,a,a,c-n,c)
      }
    }
  }
  const k=(rings.length-1)*n
  for(let j=1;j<n-1;j++)idx.push(0,j+1,j,k,k+j,k+j+1)
  geometry.setIndex(idx)
  geometry.setAttribute('position',new T.Float32BufferAttribute(p,3))
  geometry.computeVertexNormals()
  return geometry
}

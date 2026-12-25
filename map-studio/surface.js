// The playable area uses precisely the same lattice as the editor. Beyond
// the boundary, keep a coarser apron so the player never sees the edge.
import * as T from '../lib/three.module.min.js'
import {resolution,relief} from './kit/sculpt.js'
export function surface(doc,blank=false){
  const [a,b,r,d]=doc.bounds,[nx,nz]=resolution(doc.bounds)
  const outer=blank?[-147,-149,131,87]:[-105.5,-103.5,101.5,55.5]
  function axis(first,last,n,lo,hi){
    const left=Math.ceil(first-lo),right=Math.ceil(hi-last)
    return Array.from({length:left+n+right+1},(_,j)=>{
      const i=j-left
      if(i<0)return first+i*(first-lo)/left
      if(i>n)return last+(i-n)*(hi-last)/right
      return first+(last-first)*i/n
    })
  }
  const x=axis(a,r,nx,outer[0],outer[2]),z=axis(b,d,nz,outer[1],outer[3])
  const geo=new T.PlaneGeometry(1,1,x.length-1,z.length-1).rotateX(-Math.PI/2)
  const p=geo.attributes.position,uv=geo.attributes.uv
  for(let j=0;j<z.length;j++)for(let i=0;i<x.length;i++){
    const k=i+j*x.length
    p.setXYZ(k,x[i],0,z[j])
    uv.setXY(k,(x[i]-outer[0])/(outer[2]-outer[0]),1-(z[j]-outer[1])/(outer[3]-outer[1]))
  }
  return geo
}
export function withRelief(doc,base=()=>0){
  if(!doc.terrain)return base
  const offset=relief(doc),[a,b,r,d]=doc.bounds
  return (x,z)=>{
    const u=Math.min(1,Math.max(0,a-x,x-r,b-z,z-d)/12)
    return base(x,z)+offset(x,z)*(1-u*u*(3-2*u))
  }
}

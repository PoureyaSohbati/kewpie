// The old lookout was inside a rock when the opening's lighting was baked.
// Reintegrate the sky over just the changed side of the field on each load.
// The intact hand/grass and fetch lanes keep their fine needle shadows.
import * as T from '../lib/three.module.min.js'
import {region,daylight,sun} from '../src/daylight.js'
import {clamp,mix,smooth} from '../src/land.js'
import {maps} from '../src/materials.js'

const rays=Array.from({length:16},(_,i)=>[Math.cos(i*Math.PI/8),Math.sin(i*Math.PI/8)])
export function passExposure(land){
  const step=.5,cols=106,rows=88,left=-20,back=-36
  const height=new Float32Array(cols*rows)
  for(let j=0;j<rows;j++)for(let i=0;i<cols;i++){
    const x=left+i*step,z=back+j*step
    let h=land.ground(x,z)
    for(const [u,v,r,y] of land.banks){
      if(Math.abs(x-u)>r||Math.abs(z-v)>r)continue
      const q=((u-x)**2+(v-z)**2)/(r*r)
      if(q<1)h=Math.max(h,land.ground(u,v)+y*(1-.39*q))
    }
    height[i+j*cols]=h
  }
  const read=(i,j)=>height[clamp(Math.round(i),0,cols-1)+clamp(Math.round(j),0,rows-1)*cols]
  const exposure=new Float32Array(height.length*3)
  for(let j=0;j<rows;j++)for(let i=0;i<cols;i++){
    const x=left+i*step,z=back+j*step,k=(i+j*cols)*3
    const base=land.ground(x,z)+.23
    let value=0
    for(const [dx,dz] of rays){
      let slope=0
      for(const t of [1,2,3,5,7,10,14,20,27])
        slope=Math.max(slope,(read(i+t*dx,j+t*dz)-base)/(t*step))
      value+=1/(1+slope*slope)
    }
    const sky=value/rays.length
    let shade=0
    for(let t=1;t<=32;t++){
      const delta=read(i+sun.x*t,j+sun.z*t)-step*sun.y*t
      shade=Math.max(shade,smooth(-.06,.78,delta))
    }
    exposure[k]=.16+.72*(1-shade)
    exposure[k+1]=.33+.64*sky
    exposure[k+2]=.18+.31*sky+.36*exposure[k]
  }
  return (x,z,c)=>{
    const u=clamp((x-left)/step,0,cols-1.001),v=clamp((z-back)/step,0,rows-1.001)
    const i=Math.floor(u),j=Math.floor(v),k=(i+j*cols)*3+c,d=3*cols
    return mix(mix(exposure[k],exposure[k+3],u-i),mix(exposure[k+d],exposure[k+d+3],u-i),v-j)
  }
}
export function relightPass(land){
  const measure=passExposure(land)
  const source=maps.meadow.image,{width:w,height:h}=source
  const canvas=document.createElement('canvas')
  canvas.width=w;canvas.height=h
  const ctx=canvas.getContext('2d')
  ctx.drawImage(source,0,0)
  const data=ctx.getImageData(0,0,w,h).data
  for(let j=0;j<h;j++){
    const z=region.z+(j+.5)*region.depth/h
    if(z> -3)break
    for(let i=0;i<w;i++){
      const x=region.x+(i+.5)*region.width/w
      if(x>24)break
      const edge=smooth(-3,-10,z)*smooth(24,15,x)
      const opening=smooth(9,4,Math.hypot(x-12.45,z+13.35))
      const t=Math.max(edge,opening)
      if(t<=0)continue
      const k=4*(i+j*w)
      for(let c=0;c<3;c++)data[k+c]=mix(data[k+c],255*measure(x,z,c),t)
    }
  }
  const map=new T.DataTexture(new Uint8Array(data.buffer),w,h)
  map.minFilter=map.magFilter=T.LinearFilter
  map.needsUpdate=true
  daylight.meadowMap.value=map
}

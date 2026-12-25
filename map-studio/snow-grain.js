// Two metres of snow in a periodic height field. Deposit and scour soft
// elliptical folds at five scales. Store slope, cavity and height separately.
// This tile stays still under either the camera or the moving snowfall.
import * as T from '../lib/three.module.min.js'
import {rng} from '../src/land.js'
let tile
export function snowGrain(){
  if(tile)return tile
  const n=512,mask=n-1,bed=new Float32Array(n*n),r=rng(345922)
  const id=(x,y)=>(x&mask)+n*(y&mask)
  // Each kernel has a round lee side and a blunt windward edge.
  function deposit(radius,amp,count,stretch){
    for(let i=0;i<count;i++){
      const x=n*r(),y=n*r(),w=radius*(.54+.76*r()),h=w*(.313+r()*.56)*stretch
      const a=(r()-.5)*3.14*(.5+.5*stretch),u=Math.cos(a),v=Math.sin(a)
      const k=(r()<.29?-.8:1)*amp*(.61+.83*r())
      const sx=Math.ceil(w*Math.abs(u)+h*Math.abs(v))
      const sy=Math.ceil(w*Math.abs(v)+h*Math.abs(u))
      for(let j=Math.floor(y)-sy;j<=y+sy;j++)for(let q=Math.floor(x)-sx;q<=x+sx;q++){
        const dx=q-x,dy=j-y
        const s=(dx*u+dy*v)/w,t=(dy*u-dx*v)/h
        const d=1-s*s-t*t
        if(d>0)bed[id(q,j)]+=d*d*k*(1+t*.67)
      }
    }
  }
  // Units are millimetres. The spectrum runs from a single long gust
  // down to particles that have only just settled in the softer troughs.
  deposit(84,4.92,82,.83)
  deposit(38,2.23,404,.826)
  deposit(16,1.39,1862,.95)
  deposit(7.5,.792,8656,.81)
  deposit(3.27,.509,32049,1.08)
  const raw=new Uint8ClampedArray(n*n*4)
  const read=(i,j)=>bed[id(i,j)]
  for(let j=0;j<n;j++)for(let i=0;i<n;i++){
    const px=id(i,j),k=px*4
    const h=bed[px]
    const lap=d=>h-(read(i-d,j)+read(i+d,j)+read(i,j-d)+read(i,j+d))*.25
    raw[k]=127.5+(read(i-1,j)-read(i+1,j))*34
    raw[k+1]=127.5+(read(i,j-1)-read(i,j+1))*34
    raw[k+2]=150+lap(2)*84+lap(5)*23+lap(14)*8.5
    raw[k+3]=120+h*9
  }
  tile=new T.DataTexture(new Uint8Array(raw.buffer),n,n)
  tile.name='Wind combed powder'
  tile.magFilter=T.LinearFilter
  tile.minFilter=T.LinearMipmapLinearFilter
  tile.wrapS=tile.wrapT=T.RepeatWrapping
  tile.anisotropy=8
  tile.generateMipmaps=true
  tile.needsUpdate=true
  return tile
}


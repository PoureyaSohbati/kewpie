// S07 · Shared route solver for detours, whistle returns and ground taps.
// The 0.65 m grid is built lazily per terrain. Path points are smoothed
// only across lines whose full body clearance has been checked.
import {distance,between} from './land.js'
const west=-60,north=-68,unit=.65,w=161,h=114
function cell(q){return [west+q%w*unit,north+Math.floor(q/w)*unit]}
function nearest(p){return Math.round((p[1]-north)/unit)*w+Math.round((p[0]-west)/unit)}
function grid(land){
  const closed=new Uint8Array(w*h)
  for(const [x,z,radius] of land.obstacles){
    const r=radius+.37
    for(let j=Math.max(0,Math.floor((z-r-north)/unit));j<h&&north+j*unit<=z+r;j++)
      for(let i=Math.max(0,Math.floor((x-r-west)/unit));i<w&&west+i*unit<=x+r;i++)
        if((west+i*unit-x)**2+(north+j*unit-z)**2<r*r)closed[j*w+i]=1
  }
  return closed
}
const deltas=[-w,w,1,-1,-w+1,-w-1,w+1,w-1]
export function routeTo(land,p,q){
  q=land.slide(q,.36)
  if(land.clear(p,q,.27))return [q]
  const closed=land.grid??=grid(land)
  function index(v){
    const j=nearest(v)
    if(!closed[j])return j
    for(let d=1;d<=3;d++){
      for(const n of deltas){
        const k=j+n*d
        if(k>=0&&k<w*h&&!closed[k]&&land.clear(v,cell(k),.19))return k
      }
    }
    return j
  }
  const a=index(p),b=index(q)
  const prev=new Int32Array(closed.length).fill(-1)
  const queue=new Int32Array(closed.length)
  queue[0]=a;prev[a]=a
  let head=0,tail=1
  while(head<tail&&prev[b]===-1){
    const j=queue[head++]
    for(const dx of deltas){
      const k=j+dx
      if(k<0||k>=w*h||Math.abs(k%w-j%w)>1||closed[k]||prev[k]!==-1)continue
      if(Math.abs(dx)>w-2&&Math.abs(dx)!==w){
        if(closed[j+Math.sign(dx)*w]||closed[k-Math.sign(dx)*w])continue
      }
      prev[k]=j;queue[tail++]=k
    }
  }
  if(prev[b]===-1)return []
  const raw=[q],result=[]
  for(let k=b;k!==a;k=prev[k])raw.push(cell(k))
  for(let k=raw.length-1;k>=0;){
    let n=k
    while(n>0&&land.clear(p,raw[n-1],.28))n--
    p=raw[n];result.push(p);k=n-1
  }
  return result
}

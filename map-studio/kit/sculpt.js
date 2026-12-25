// Terrain is a signed centimetre offset from the host's original surface.
// Keep this module usable outside of Three, including servers and map tools.
export const RELIEF_VERSION=2
export const MAX_CM=4800
const clip=(x,l,h)=>Math.min(h,Math.max(l,x))
const flat=()=>0
export function resolution([x,z,x1,z1]){
  const samples=m=>clip(Math.ceil(m*3),2,384)
  return [samples(x1-x),samples(z1-z)]
}
function metrics(bounds){
  const [a,b,r,d]=bounds,[nx,nz]=resolution(bounds)
  return {a,b,nx,nz,dx:(r-a)/nx,dz:(d-b)/nz,stride:nx+1}
}
export function readTerrain(field,bounds){
  const [nx,nz]=resolution(bounds)
  if(!field||field.nx!==nx||field.nz!==nz||!Array.isArray(field.cm)||field.cm.length!==(nx+1)*(nz+1))
    throw Error('The terrain grid does not match the size of this map.')
  const cm=[]
  for(const v of field.cm){
    if(!Number.isInteger(v)||Math.abs(v)>MAX_CM)throw Error('Check the terrain heights in this map.')
    cm.push(v)
  }
  return {nx,nz,cm}
}
// Match the diagonal of PlaneGeometry rotated -90 degrees about X. The same
// sampler drives props, routes, the cursor, the walker's feet and collisions.
export function relief({bounds,terrain}){
  if(!terrain)return flat
  const {a,b,nx,nz,dx,dz,stride}=metrics(bounds),h=terrain.cm
  return (x,z)=>{
    const u=clip((x-a)/dx,0,nx),v=clip((z-b)/dz,0,nz)
    const i=Math.min(nx-1,Math.floor(u)),j=Math.min(nz-1,Math.floor(v))
    const s=u-i,t=v-j,k=i+j*stride
    return .01*(s+t<=1
      ?h[k]*(1-s-t)+h[k+1]*s+h[k+stride]*t
      :h[k+stride+1]*(s+t-1)+h[k+1]*(1-t)+h[k+stride]*(1-s))
  }
}
export function groundFor(doc,base=flat){
  if(!doc.terrain)return base
  const offset=relief(doc)
  return (x,z)=>base(x,z)+offset(x,z)
}
export function elevationRange(doc,base=flat){
  const {a,b,nx,nz,dx,dz,stride}=metrics(doc.bounds),cm=doc.terrain?.cm
  let low=Infinity,high=-Infinity
  for(let j=0;j<=nz;j++)for(let i=0;i<=nx;i++){
    const h=base(a+i*dx,b+j*dz)+.01*(cm?.[j*stride+i]||0)
    if(h<low)low=h
    if(h>high)high=h
  }
  return [low,high]
}
export const actions={
  raise:'Raise',lower:'Lower',smooth:'Smooth',level:'Level',restore:'Restore'
}
// A stroke is a swept disc. Its strongest influence wins at each vertex, so
// drawing the same ridge slowly or quickly gives the same result. Only the
// preview buffer is mutable. Once the gesture ends the buffer belongs to
// history and the next brush works against a fresh copy.
export function sculpt(doc,base=flat,{mode='raise',radius=3,step=.7,blend=1,softness=.85}={}){
  if(!Object.hasOwn(actions,mode)||![radius,step,blend,softness].every(Number.isFinite)||radius<=0)throw Error('Invalid terrain brush.')
  const {a,b,nx,nz,dx,dz,stride}=metrics(doc.bounds)
  const src=doc.terrain?.cm||new Array(stride*(nz+1)).fill(0)
  const cm=src.slice(),weights=new Float32Array(src.length)
  const radius2=radius*radius,falloff=1/clip(softness,.01,1)
  const delta=clip(step,.01,10)*100*(mode==='lower'?-1:1)
  const ground=groundFor(doc,base),mix=clip(blend,0,1)
  const height=(i,j)=>src[j*stride+i]+base(a+i*dx,b+j*dz)*100
  function smoothHeight(i,j){
    // A separable tent with a bounded footprint, clipped at map edges.
    let sum=0,w=0
    const reach=clip(Math.round(radius*.42/Math.max(dx,dz)),1,5)
    for(let t=Math.max(0,j-reach);t<=Math.min(nz,j+reach);t++){
      for(let s=Math.max(0,i-reach);s<=Math.min(nx,i+reach);s++){
        const f=(reach+1-Math.abs(s-i))*(reach+1-Math.abs(t-j))
        sum+=f*height(s,t);w+=f
      }
    }
    return sum/w
  }
  let last,target,next=doc
  return p=>{
    if(!last){last=p;target=ground(p.x,p.z)*100}
    const x0=last.x,z0=last.z,vx=p.x-x0,vz=p.z-z0,sq=vx*vx+vz*vz
    const left=Math.max(0,Math.ceil((Math.min(x0,p.x)-a-radius)/dx))
    const right=Math.min(nx,Math.floor((Math.max(x0,p.x)-a+radius)/dx))
    const upper=Math.max(0,Math.ceil((Math.min(z0,p.z)-b-radius)/dz))
    const lower=Math.min(nz,Math.floor((Math.max(z0,p.z)-b+radius)/dz))
    let changed=false
    for(let j=upper;j<=lower;j++)for(let i=left;i<=right;i++){
      const x=a+i*dx-x0,z=b+j*dz-z0,k=j*stride+i
      const t=sq?clip((x*vx+z*vz)/sq,0,1):0
      const d=(x-t*vx)**2+(z-t*vz)**2
      if(d>=radius2)continue
      const u=Math.min(1,(1-Math.sqrt(d)/radius)*falloff)
      const w=Math.fround(u*u*(3-2*u))
      if(w<=weights[k])continue
      weights[k]=w
      let change=delta
      if(mode==='restore')change=-src[k]*mix
      if(mode==='level')change=(target-height(i,j))*mix
      if(mode==='smooth')change=(smoothHeight(i,j)-height(i,j))*mix
      const value=clip(src[k]+Math.round(w*change),-MAX_CM,MAX_CM)
      if(value===cm[k])continue
      cm[k]=value;changed=true
    }
    last=p
    if(changed)next={...doc,version:RELIEF_VERSION,terrain:{nx,nz,cm}}
    return next
  }
}

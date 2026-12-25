// S01–S10 · Metres on the x,z plane. Positive yaw turns to the right.
export const clamp = (x,a=0,b=1)=>Math.min(b,Math.max(a,x))
export const mix = (a,b,t)=>a+(b-a)*t
export function ease(t){ t=clamp(t); return t*t*(3-2*t) }
export const smooth = (a,b,t)=>ease((t-a)/(b-a))
export const ramp = (a,b,c,d,t)=>smooth(a,b,t)*smooth(d,c,t)
export const wrap = a=>Math.atan2(Math.sin(a),Math.cos(a))
export const damp = (dt,tau)=>1-Math.exp(-dt/tau)
export const distance = (a,b)=>Math.hypot(b[0]-a[0],b[1]-a[1])
export const bearing = (a,b)=>Math.atan2(b[0]-a[0],a[1]-b[1])
export const along = (p,a,d)=>[p[0]+Math.sin(a)*d,p[1]-Math.cos(a)*d]
export const between = (a,b,k)=>[mix(a[0],b[0],k),mix(a[1],b[1],k)]
export function rng(seed){
  return ()=>{seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/4294967296}
}
export function curve(points,n=16){
  const path=[points[0]]
  for(let i=0;i<points.length-1;i++){
    const a=points[i-1]||points[i],b=points[i],c=points[i+1],d=points[i+2]||c
    for(let k=1;k<=n;k++){
      const t=k/n
      path.push(b.map((v,j)=>v+.5*t*(c[j]-a[j]+t*(2*a[j]-5*v+4*c[j]-d[j]+t*(3*(v-c[j])+d[j]-a[j])))))
    }
  }
  return path
}
export function makeLand(data){
  const {start,clearing,tree,waypoints,waits,banks}=data
  const yaw=bearing(start,clearing), path=curve([clearing,...waypoints]), arc=[0]
  const radius=(x,z)=>Math.sqrt((x-tree[0])**2+(z-tree[1])**2)
  function ground(x,z){
    if(data.heightAt)return data.heightAt(x,z)
    const d=radius(x,z)
    return data.rise*smooth(38,7,d)+smooth(6,11,d)*smooth(2,8,Math.abs(x)+Math.abs(z))*
      (.068*Math.sin(x*.44+z*.32)*Math.cos(.27*z)+.07*Math.sin(.25*x-.12*z))
  }
  const snow=data.snowCover||((x,z)=>smooth(38,35.5,radius(x,z)+.42*Math.sin(.92*x-z*.6)+.22*Math.cos(3.2*z+1.7*x)))
  const tall=(x,z)=>smooth(-8,-3,z-.11*x+.55+.35*Math.sin(x*.7+.1*z))
  for(let i=1;i<path.length;i++){
    const p=path[i],q=path[i-1]
    arc.push(arc[i-1]+Math.hypot(distance(p,q),ground(...p)-ground(...q)))
  }
  const end=arc.at(-1), stops=waits.map(i=>arc[(i+1)*16])
  const reveal=arc[(data.reveal+1)*16]
  function at(d){
    let left=0,right=arc.length-1
    while(left+1<right){
      const m=left+right>>1
      if(arc[m]>d)right=m
      else left=m
    }
    return between(path[left],path[right],clamp((d-arc[left])/(arc[right]-arc[left])))
  }
  function near(x,z,step=1){
    let best=Infinity,index=0
    for(let i=0;i<path.length;i+=step){
      const d=(x-path[i][0])**2+(z-path[i][1])**2
      if(d<best){best=d;index=i}
    }
    return {s:arc[index],d:Math.sqrt(best),p:path[index]}
  }
  // Two small stands beyond the bend screen the snowy face from the meadow.
  const screens=data.screens||[[-10.95,-37.7,3.66,5.8],[2.6,-32.1,3.18,4.9]]
  const obstacles=[...banks,...screens,[...tree,.92]]
  function slide(p,body=.29){
    let [x,z]=p
    for(let pass=0;pass<2;pass++)for(const [u,v,r] of obstacles){
      const dx=x-u,dz=z-v,b=r+body,d2=dx*dx+dz*dz
      if(d2<b*b){
        const k=b/Math.sqrt(d2||1)
        x=u+(d2?dx*k:b);z=v+dz*k
      }
    }
    return [clamp(x,-60,44),clamp(z,-68,6)]
  }
  function clear(p,q,margin=.28,shapes=obstacles){
    const dx=q[0]-p[0], dz=q[1]-p[1], sum=dx*dx+dz*dz||1
    for(const [x,z,r] of shapes){
      const k=clamp(((x-p[0])*dx+(z-p[1])*dz)/sum)
      if((p[0]+dx*k-x)**2+(p[1]+dz*k-z)**2 < (r+margin)**2)return false
    }
    return true
  }
  return {...data,yaw,path,arc,end,stops,reveal,radius,ground,snow,tall,at,near,obstacles,screens,slide,clear}
}

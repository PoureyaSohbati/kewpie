// S01–02 · All measurements are fractions of the height of the plant.
// The same curved leaf and seed meshes are instanced around each root.
// The shader bends each vertex at its own height in the same spring field.
import {V,rgb} from './shapes.js'
import {rng} from './land.js'

// Start with two rails down each blade. Within arm's reach the same
// rails curve smoothly and a folded vein rises between them. Store the
// two enclosing joints as well. Interpolating them *after* the wind and
// hand bend keeps both versions on the same surface at the join.
export function wildStems(v,idx,uv,lite,rails){
  function blade(n,steps,central,section){
    const count=n*steps,cols=rails?3:2
    const controls=Array.from({length:n+1},(_,j)=>section(j/n))
    function point(row,k){
      const [p,edge]=row
      return p.clone().addScaledVector(edge,k)
    }
    for(let j=0;j<=count;j++){
      const i=v.length/3,u=j/count,last=j===count,row=section(u)
      const a=Math.min(n-1,Math.floor(j/steps))
      for(const k of last?[0]:(rails?[-1,0,1]:[-1,1])){
        const q=point(row,k)
        if(rails){
          if(k===0&&!last)q.add(row[2])
          const lo=point(controls[a],k),hi=point(controls[a+1],k)
          rails.lo.push(lo.x,lo.y,lo.z,j/steps-a)
          rails.hi.push(hi.x,hi.y,hi.z)
        }
        v.push(q.x,q.y,q.z)
        uv.push(.5+.5*k,central?-u-.01:u)
      }
      if(!j)continue
      for(let l=i;l<i+cols-1;l++){
        idx.push(l-cols,l-cols+1,last?i:l)
        if(!last)idx.push(l,l-cols+1,l+1)
      }
    }
  }
  const heights=lite?[0,.21,.46,.665,.794,.897,1]:[0,.105,.326,.493,.668,.794,.897,1]
  const n=heights.length-1
  blade(n,rails&&!lite?2:1,true,u=>{
    const j=Math.min(n-1,Math.floor(u*n))
    const t=heights[j]+(heights[j+1]-heights[j])*(u*n-j)
    const w=(.0038-.00313*t)*(1-Math.max(0,(t-.897)/.103))
    return [V(0,t,0),V(w,0,0),V(0,0,w*.83)]
  })
  // Flag leaves spiral round the stem. Roll the transverse axis about
  // the tangent as the leaf curls over under its own weight.
  const leaves=lite?[[.21,.47,.339,.0105],[.46,.308,.188,.0088]]:
    [[.105,.473,.359,.0116],[.326,.417,.272,.0102],[.493,.264,.173,.0086]]
  for(const [j,[base,length,reach,width]] of leaves.entries()){
    const a=.2+2.39*j,axis=V(Math.cos(a),0,Math.sin(a))
    const side=V(-axis.z,0,axis.x)
    blade(lite?3:4,rails?(lite?2:3):1,false,f=>{
      const u=f*(1.42-.42*f),s=u*u,angle=u*(1.76+.18*j)
      const w=width*(.345+.66*Math.sin(2.54*u+.16))*(1-s)
      const p=V(0,base+length*Math.sin(angle),0).addScaledVector(axis,reach*(.12*u+.88*s))
        .addScaledVector(side,.031*s*(.76-u))
      const tangent=V(0,length*(1.76+.18*j)*Math.cos(angle),0)
        .addScaledVector(axis,reach*(.12+1.76*u)).normalize()
      const edge=side.clone().applyAxisAngle(tangent,-.56+1.68*u+.47*j)
      const keel=edge.clone().cross(tangent).multiplyScalar((.55-.32*u)*w)
      return [p,edge.multiplyScalar(w),keel]
    })
  }
}

function vertex(v,c,p,col,k){
  v.push(p.x,p.y,p.z)
  c.push(col.r*k,col.g*k,col.b*k)
}
export function filament(v,idx,c,a,b,side,w,h,col){
  const j=v.length/3
  vertex(v,c,a.clone().addScaledVector(side,-w),col,.57)
  vertex(v,c,a.clone().addScaledVector(side,w),col,.95)
  vertex(v,c,b.clone().addScaledVector(side,-h),col,.73)
  vertex(v,c,b.clone().addScaledVector(side,h),col,1.17)
  idx.push(j,j+1,j+2,j+2,j+1,j+3)
}

// Closed husks. Stagger the widest part of the grain toward its base,
// with a darker seam and pale outward face that remain fixed as we walk.
export function kernel(v,idx,c,a,b,out,w,col,sides=3){
  const dir=b.clone().sub(a).normalize()
  const wing=dir.clone().cross(out).normalize(),rib=wing.clone().cross(dir)
  const i=v.length/3
  vertex(v,c,a,col,.26)
  vertex(v,c,b,col,1.17)
  // A slightly arched, uneven envelope. The larger rye kernels have
  // a second shoulder where the husk narrows into the awn.
  const rings=sides===3?[[.38,1]]:[[.26,.93],[.63,.82]]
  for(const [j,[t,width]] of rings.entries()){
    const mid=a.clone().lerp(b,t).addScaledVector(rib,w*(.32+j*.23))
    for(let k=0;k<sides;k++){
      const phi=(k+.16*j)*Math.PI*2/sides
      const q=mid.clone().addScaledVector(wing,Math.sin(phi)*w*width)
        .addScaledVector(rib,Math.cos(phi)*w*width*.79)
      vertex(v,c,q,col,(k===0?1.38:.65+.29*Math.sin(phi))*(.73+.55*t))
      const l=i+2+j*sides+k,m=i+2+j*sides+(k+1)%sides
      if(!j)idx.push(i,m,l)
      else idx.push(m,l,l-sides,m,l-sides,m-sides)
      if(j===rings.length-1)idx.push(l,m,i+1)
    }
  }
}

// A loose oat spray. The secondary stems leave the stalk in a helix,
// each ending in a pointed grain and (on the fuller tier) a fine awn.
export function oatSpray(v,idx,c,lite){
  const r=rng(636),straw=rgb(0xb49248),grain=rgb(0xe3c389)
  const n=lite?6:9
  for(let j=0;j<n;j++){
    const u=(j+.31*r())/n,h=.794+.176*u,phi=2.4*j+.46*r()
    const radial=V(Math.sin(phi),0,Math.cos(phi))
    const side=V(-radial.z,0,radial.x)
    const extent=(.034+.017*r())*(1.-.76*u*u)
    const base=V(0,h,0),crown=base.clone().addScaledVector(radial,extent)
    crown.y+=.016+.024*r()*(1-u)
    const tip=crown.clone().addScaledVector(radial,.008+.009*r())
    tip.y+=.024*(u-.63)+.009*r()
    const hue=grain.clone().lerp(straw,r()*.56)
    if(lite)filament(v,idx,c,base,crown,side,.00092,.00062,straw)
    else{
      const mid=base.clone().lerp(crown,.51)
      mid.y+=.0085*(1-u)
      filament(v,idx,c,base,mid,side,.00081,.00054,straw)
      filament(v,idx,c,mid,crown,side,.00054,.00041,straw)
      const hair=tip.clone().addScaledVector(radial,.008+r()*.011)
      hair.y+=.026*(u-.8)
      filament(v,idx,c,tip,hair,side,.00042,.000065,hue)
    }
    kernel(v,idx,c,crown,tip,side,(lite?.00358:.003)*(.82+.33*r()),hue)
  }
}

// Small distant umbels keep their own stems and cupped white florets.
// The more intricate yarrow at hand height stays in rye.js.
export function smallYarrow(v,idx,c,lite){
  const stalk=rgb(0x73702b),petal=rgb(0xffefca)
  const n=lite?5:9
  for(let j=0;j<n;j++){
    const u=Math.sqrt(j/n),phi=j*2.4
    const axis=V(Math.sin(phi),0,Math.cos(phi)),side=V(-axis.z,0,axis.x)
    const bud=V(0,.992-.017*u*u,0).addScaledVector(axis,u*.039)
    filament(v,idx,c,V(0,.91,0),bud,side,.001,.0007,stalk)
    for(let k=0;k<3;k++){
      const angle=phi+k*2.094
      const wing=V(Math.cos(angle),0,Math.sin(angle))
      const lip=bud.clone().add(V(-.012*Math.sin(angle),.007,.012*Math.cos(angle)))
      filament(v,idx,c,bud,lip,wing,.0027,lite?.0086:.0077,petal)
    }
  }
}

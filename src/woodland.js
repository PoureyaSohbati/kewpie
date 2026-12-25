// Coordinates in metres. Tree locations, bark, limbs, shade and the
// collision footprint all come from the same final point on the soil.
import {rng,smooth} from './land.js'
import {treeHeight,meadowBank} from './daylight.js'

export function bankGap(land,x,z){
  let gap=Infinity
  for(const list of [land.banks,land.screens]){
    for(const [a,b,r] of list)gap=Math.min(gap,Math.hypot(x-a,z-b)-r)
  }
  return gap
}

function soil(land,x,z,margin){
  // All tiers and loose stones on a bank fit in its footprint. The
  // western shelves overlap, so check the result against every shelf.
  for(let i=0;i<4;i++){
    let moved=false
    for(const list of [land.banks,land.screens])for(const [a,b,r] of list){
      const dx=x-a,dz=z-b,d=Math.hypot(dx,dz)
      if(d>=r+margin)continue
      x=a+(dx||.00001)*(r+margin+.003)/(d||.00001)
      z=b+dz*(r+margin+.003)/(d||.00001)
      moved=true
    }
    if(!moved)break
  }
  return [x,z]
}

// Same rolling edge that carries the ground mesh past the playable meadow.
export function woodlandGround(land,x,z){
  const edge=smooth(8,41,Math.hypot(Math.max(x-43,0,-62-x),Math.max(z-6,0,-72-z)))
  return land.ground(x,z)+meadowBank(x,z)+edge*(-3.5+.95*Math.cos(x*.13+z*.13)+1.45*Math.sin(z*.26))
}

// Omit clipped trees entirely in the sight lines to the sun and the lit
// fir. The short vegetation in these openings has its own growth habit.
export const minFirHeight=3.15
export function planting(land,requests){
  // Establish the old hill, path and Christmas approach with their original
  // seeds first. New meadow trees only compete for space in their own wood.
  const original=requests.filter(p=>!p.kind)
  const additions=requests.filter(p=>p.kind)
  const before=resolve(land,original,4475)
  if(!additions.length)return before
  const anchors=resolve(land,additions.filter(p=>p.force),8716)
  const kept=before.filter(t=>!anchors.some(a=>crowded(t,a)))
  return resolve(land,additions.filter(p=>!p.force),97258,[...kept,...anchors])
}

const crowded=(t,a)=>Math.hypot(a.x-t.x,a.z-t.z)<1.04+.077*(t.h+a.h)
function resolve(land,requests,seed,result=[]){
  const occupied=new Map(),r=rng(seed)
  function mark(tree){
    const key=Math.floor(tree.x/3)*1000+Math.floor(tree.z/3)
    if(!occupied.has(key))occupied.set(key,[])
    occupied.get(key).push(tree)
  }
  for(const tree of result)mark(tree)
  for(const req of requests.sort((a,b)=>Number(b.force)-Number(a.force))){
    const {wide,crown}=req
    const h=treeHeight(req.x,req.z,req.h)
    if(h<minFirHeight||req.kind&&h<req.h-.01)continue
    const radius=(.041+h*(.015+.0045*r()))*(req.kind==='oak'?1.61:1)
    const margin=radius*1.74+.24
    const [x,z]=soil(land,req.x,req.z,margin)
    if(bankGap(land,x,z)<margin-.001)continue
    const near=land.near(x,z,4)
    const lane=near.d<6?land.near(x,z).d:near.d
    if(lane<2.48||land.radius(x,z)<10)continue
    const u=Math.floor(x/3),v=Math.floor(z/3)
    let taken=false
    const test={x,z,h}
    const cells=req.kind?2:1
    for(let i=-cells;i<=cells;i++)for(let k=-cells;k<=cells;k++){
      const group=occupied.get(1000*(u+i)+v+k)
      if(group&&group.some(t=>crowded(t,test)))taken=true
    }
    if(taken)continue
    const y=woodlandGround(land,x,z)
    const kind=req.kind||(h<7.2&&crown==='full'?'young':'fir')
    const tree={x,z,h,radius,wide,y,crown,lane,kind,snow:land.snow(x,z),seed:Math.floor(r()*2147483647)}
    result.push(tree)
    mark(tree)
  }
  return result
}

// Clip only the branch that points into a bank. A crown above the bank
// can still grow freely on that side. Keep the eye-level path open.
export function branchSpace(land,t,dx,dz,alt,span){
  if(alt-span*.57<2.57)span=Math.min(span,(t.lane-1.25)*.84)
  for(const list of [land.banks,land.screens])for(const [x,z,r,h] of list){
    const u=x-t.x,v=z-t.z
    const along=dx*u+dz*v
    if(along<=0||along>r+span+.75)continue
    const dist=dx*v-dz*u
    const reach=r+.18+.12*span
    if(Math.abs(dist)>=reach)continue
    if(t.y+alt-.62*span>land.ground(x,z)+h*1.21)continue
    const gap=along-Math.sqrt(reach*reach-dist*dist)
    span=Math.min(span,Math.max(0,gap))
  }
  return span
}

// Low plants replace the old field of miniature adult-tree silhouettes.
// Identical patch centres on all devices, fewer fronds and blades on Lite.
export function meadowClumps(land,trees=[]){
  const r=rng(24827),patches=[]
  function scatter(x,z,strength){
    if(strength<.1||land.snow(x,z)>.36||bankGap(land,x,z)<.18)return
    if(land.near(x,z,3).d<2.6)return
    const moss=.32+.68*r()
    patches.push({x,z,h:(.375+.42*r())*strength,fern:moss>.62,seed:Math.floor(r()*2147483647)})
  }
  for(let i=0;i<190;i++){
    const strand=r()
    let x=r()*51-3,z=-29+r()*4
    if(strand>.38){x=43.1+r()*7;z=r()*39-31}
    if(strand>.74){x=r()*46;z=4.35+r()*6}
    // Keep the run-in across the valley clear behind Kewpie.
    const height=smooth(2.9,10.8,Math.abs(z+x*.375))
    const count=2+Math.floor(r()*5)
    for(let j=0;j<count;j++){
      const a=6.28*r(),d=2.36*r()
      scatter(x+Math.sin(a)*d,z+Math.cos(a)*d,height)
    }
  }
  // Tufts gather in the hollows between roots. Keep them on the
  // meadow side of the snow line, away from the walking lane.
  for(const t of trees){
    if(t.snow>.16||t.x< -24||t.x>45||t.z>7||t.z< -36)continue
    const n=t.crown==='sweep'?14:3+Math.floor(r()*4)
    const turn=r()*6.28
    for(let j=0;j<n;j++){
      const angle=turn+j*2.4+r()*.41
      const d=t.radius*1.65+.14+r()*.83
      scatter(t.x+Math.sin(angle)*d,t.z+Math.cos(angle)*d,.34+r()*.48)
    }
  }
  // Small fern colonies continue behind the meadow lip. Keep the
  // gaps irregular and leave room beside the actual trunk flares.
  const cover=rng(8257)
  for(const t of trees){
    if(t.x<4||t.x>45||t.z> -30||t.z< -69||cover()<.47)continue
    const a=cover()*6.28
    for(let j=0;j<5;j++){
      const angle=a+.36*j
      const d=t.radius*2.4+.287+cover()*.84
      scatter(t.x+Math.sin(angle)*d,t.z+Math.cos(angle)*d,.46+.38*cover())
    }
  }
  return patches
}

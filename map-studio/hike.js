// The dog's rehearsed route stays consistent through edits. Walking alone
// remains available even when a prop blocks her path or the fir is missing.
import {visibleItems} from './kit/map.js'
import {groundFor} from './kit/sculpt.js'
import {bounds,route,passGround,corridor,summit} from './pass-land.js'
import {heroFir} from './summit.js'

// Use the actual floor, including sculpts. Trace only the boundary of
// impassable slopes. The same rim works for the sticks, taps and recalls.
// Creative is deliberately free to inspect both sides of the ravine.
function steepRim(height,visit){
  const [west,north,east,south]=bounds,step=.65
  const w=1+Math.ceil((east-west)/step),h=1+Math.ceil((south-north)/step)
  const blocked=new Uint8Array(w*h)
  for(let z=0;z<h;z++)for(let x=0;x<w;x++){
    const u=west+x*step,v=north+z*step
    const dx=height(u+.5,v)-height(u-.5,v)
    const dz=height(u,v+.5)-height(u,v-.5)
    if(dx*dx+dz*dz>.79**2)blocked[z*w+x]=1
  }
  for(let z=0;z<h;z++)for(let x=0;x<w;x++){
    const i=z*w+x
    if(!blocked[i]||blocked[i+1]&&blocked[i-1]&&blocked[i+w]&&blocked[i-w])continue
    visit(west+x*step,north+z*step,.425)
  }
}
export function guardSlopes(land){
  steepRim(land.ground,(x,z,r)=>land.obstacles.push([x,z,r]))
  land.grid=null
}

// The collision test and the preview need to agree about the ends of logs.
export function logEnds(o,visit){
  const t=o.yaw*Math.PI/180
  for(const d of [-.89,-.54,.54,.89])
    visit(o.x+d*o.scale*Math.cos(t),o.z+d*o.scale*Math.sin(t),.245*o.scale)
}

export function checkHike(doc,library){
  if(doc.template!=='pass')throw Error('Choose Granite pass to play this story.')
  const items=visibleItems(doc),fir=heroFir(items)
  if(!fir||Math.hypot(fir.x-summit[0],fir.z-summit[1])>3.75)
    throw Error('Place a Christmas fir in the summit clearing and show its layer to play this route.')
  const floor=groundFor(doc,passGround)
  const reach=items.reduce((r,o)=>Math.max(r,(library.get(o.asset).radius||0)*o.scale+.5),2)
  const lane=corridor(route,reach)
  for(const o of items){
    const a=library.get(o.asset)
    const radius=(a.radius||0)*o.scale
    if(!radius||o.lift>=1.8)continue
    function check(x,z,r){
      if(lane.nearest(x,z).d<r+.46)
        throw Error(a.label+' blocks Kewpie’s trail near X '+o.x.toFixed(1)+', Z '+o.z.toFixed(1)+'. Move it aside or hide that layer to play.')
    }
    check(o.x,o.z,radius)
    if(o.asset==='log')logEnds(o,check)
  }
  if(doc.terrain){
    const steep=(x,z)=>{throw Error('The climb is too steep for Kewpie near X '+x.toFixed(1)+', Z '+z.toFixed(1)+'. Use Smooth or Restore, then try again.')}
    // A narrow trench can hide between two path nodes. Check the tread
    // every 25 cm and the same side slopes used by the collision system.
    steepRim(floor,(x,z,r)=>{if(lane.nearest(x,z).d<r+.39)steep(x,z)})
    for(let i=1;i<route.length;i++){
      const [u,v]=route[i-1],[x,z]=route[i]
      const length=Math.hypot(x-u,z-v),n=Math.ceil(length*4)
      let y=floor(u,v)
      for(let j=1;j<=n;j++){
        const a=u+(x-u)*j/n,b=v+(z-v)*j/n,next=floor(a,b)
        if(Math.abs(y-next)>.82*length/n+.015)steep(a,b)
        y=next
      }
    }
  }
  return fir
}

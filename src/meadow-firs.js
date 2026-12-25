// Local Creative only. The fetch route and summit keep their own scenery.
import {along,bearing,clamp,smooth} from './land.js'

const centre=[25.2,-10.55],yaw=.93
export const firHeight=2.10
export const meadowFirs=['bells','frost','bow'].map((id,i)=>({
  id,base:along(centre,yaw+Math.PI/2,(i-1)*2.16),turn:-yaw,
  // Clearance to the underside of each tree's own lowest branches.
  apron:[.856,.804,.81][i]
}))
export const giftScale=.8
export function giftSite({base,turn,apron}){
  // The rows point in +Z in the workshop. Keep the three tags on
  // the approach side and the stacked boxes against the lower boughs.
  const centre=along(base,-turn,-apron)
  const across=offset=>along(centre,Math.PI/2-turn,offset)
  const footprint=[-.277,0,.277].map(offset=>[...across(offset),.228])
  return {centre,turn,footprint}
}

export function pressedTurf(sites){
  // Only press down the meadow where a pile actually loaded. Keep
  // full height in the lanes and feather the edges around the paper.
  return (x,z,h)=>{
    if(x<21||x>29||z< -15||z> -6)return h
    let nearest=.65**2
    for(const {footprint} of sites)for(const [a,b] of footprint)
      nearest=Math.min(nearest,(x-a)**2+(z-b)**2)
    if(nearest>=.65**2)return h
    const soft=smooth(.315,.50+Math.min(.148,.31*h),Math.sqrt(nearest))
    return Math.min(h,.032+h*soft)
  }
}

// Fit the full row on tall screens by taking a few steps back at arrival.
// Walking, looking and subsequent resizes keep the normal first-person lens.
export function firView(aspect){
  const half=Math.tan((aspect<1?71:58)*Math.PI/360)
  const back=clamp(3.22/(aspect*half)+.95,3.94,14)
  const eye=along(along(centre,yaw,-back),yaw+Math.PI/2,.17)
  return [eye,bearing(eye,centre),-Math.atan(.765/back)]
}

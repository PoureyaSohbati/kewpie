// P01–P06. Metres in the same patch of ground as the original story.
// The first six scenes keep the original clearing, the ring and the run-in.
// A separate route keeps the smaller summit and its delays out of old saves.
import {bearing,clamp,curve,distance,makeLand,mix,smooth} from '../src/land.js'
import {relief,resolution} from './kit/sculpt.js'
export const bounds=[-60,-68,44,6]
export const summit=[-48,-56],rise=14
export const waypoints=[
  [13.58,-7.82],[10.55,-10.26],[10.1,-12.83],[12.85,-15],[17.1,-15.9],
  [22.35,-16.6],[23.4,-20.89],[20.5,-24.45],[22.2,-28.7],[26.6,-31.6],
  [28.1,-35.75],[26.15,-39.4],[22.1,-41.75],[18.7,-43.55],[17.3,-47.55],
  [18.95,-51.2],[15.35,-55.06],[10.7,-55.55],[6.7,-53.8],[1.9,-53.72],
  [-3.3,-56.45],[-8.1,-56],[-12.2,-53.4],[-17.2,-52.45],[-21.75,-52.3],
  [-24.48,-54.6],[-24.87,-59.84],[-27.52,-63.08],[-33.65,-63.5],[-37.3,-62.04],
  [-40.85,-57.1],[-44.2,-55.65]
]
export const waits=[7,17,28]
export const clearing=[16,-6],overlook=waypoints[1],bowl=waypoints[23]
const length=distance(overlook,summit)
const ax=(summit[0]-overlook[0])/length,az=(summit[1]-overlook[1])/length
export function ravine(x,z){
  x-=overlook[0];z-=overlook[1]
  return {along:x*ax+z*az,across:z*ax-x*az}
}
// Index continuous line segments by local tile. Editing a path changes the
// soil mask, not the slope of its hillside.
export function corridor(points,reach){
  const bins=new Map(),side=4
  const key=(i,j)=>i*65536+j
  let length=0
  const distances=[0]
  for(let k=1;k<points.length;k++){
    const [x,z]=points[k-1],[u,v]=points[k]
    const dx=u-x,dz=v-z,n=Math.hypot(dx,dz)
    distances.push(length+n)
    if(n<1e-8)continue
    const edge={x,z,dx,dz,n,inv:1/(n*n),s:length}
    length+=n
    for(let i=Math.floor((Math.min(x,u)-reach)/side);i<=Math.floor((Math.max(x,u)+reach)/side);i++){
      for(let j=Math.floor((Math.min(z,v)-reach)/side);j<=Math.floor((Math.max(z,v)+reach)/side);j++){
        const b=key(i,j)
        if(!bins.has(b))bins.set(b,[])
        bins.get(b).push(edge)
      }
    }
  }
  function nearest(x,z){
    let best=Infinity,s=0
    const bin=bins.get(key(Math.floor(x/side),Math.floor(z/side)))
    if(bin)for(const e of bin){
      const i=x-e.x,j=z-e.z,t=clamp((i*e.dx+j*e.dz)*e.inv)
      const d=(i-e.dx*t)**2+(j-e.dz*t)**2
      if(d<best){best=d;s=e.s+e.n*t}
    }
    return {d:Math.sqrt(best),s}
  }
  return {nearest,distances,length}
}
export const route=curve([clearing,...waypoints],6)
const lane=corridor(route,9)
export const gradeAt=i=>lane.distances[(i+1)*6]
function pathHeight(s){
  // Ease in and out of the climb. The snow bowl is a level 14 m play space.
  const x=clamp((s-13)/(gradeAt(21)-13))
  const gentle=x-Math.sin(2*Math.PI*x)*.044
  // The path gains its elevation around the sheltered bend, before
  // traversing an almost level shelf. The play bowl stays at 12.37 m.
  const level=12.37-.021*Math.max(0,gradeAt(21)-s)
  return mix(12.37*gentle,level,smooth(48,75,s))+1.63*smooth(gradeAt(25),gradeAt(30),s)
}
// P03. The exposed side of the shelf follows the actual switchback.
// Interpolate on the same samples as the path mask. No second walk mesh.
export function valleySection(x){
  const last=6*22
  for(let k=6*16;k<last;k++){
    const [a,b]=route[k],[c,d]=route[k+1]
    if(x>=c||k===last-1){
      const t=clamp((a-x)/(a-c))
      return {z:mix(b,d,t),s:mix(lane.distances[k],lane.distances[k+1],t)}
    }
  }
}
export function openFlank(x,z){
  return smooth(15.35,11.66,x)*smooth(-18,-5,x)*smooth(-21,-31,z)
}
function shape(x,z){
  const {d,s}=lane.nearest(x,z)
  const summitDistance=Math.hypot(x-summit[0],z-summit[1])
  const snowPlay=Math.hypot(x-bowl[0],z-bowl[1])
  const {along,across}=ravine(x,z)
  const uphill=smooth(-11,-57,z)
  const ground=.084*Math.sin(x*.44+z*.32)*Math.cos(.27*z)+.07*Math.sin(.25*x-.12*z)
  const rocks=.91*Math.cos(z*.41+x*.15)+.64*Math.sin(x*.47+z*.19)+.27*Math.cos(1.1*x+.7*z)
  const crest=13.2*uphill+(.28+1.18*uphill)*rocks+2.7*smooth(-60,-68,z)
  const cut=smooth(2,21,along)*smooth(length-5,length-33,along)*smooth(22,6,Math.abs(across))
  const meadow=smooth(-12,-24,z)
  let h=mix(ground*smooth(1,9,Math.hypot(x,z)),crest,meadow)
  h=mix(h,-10.84+1.6*rocks,cut)
  // Frame the silhouette across the gorge with a low, descending lip.
  if(along>2&&along<length){
    const ceiling=1.23+along*(rise-1.23)/length
    h=mix(h,Math.min(h,ceiling-1.8),smooth(12,5,Math.abs(across))*smooth(2,8,along)*smooth(length-1,length-10,along))
  }
  // Continuous granite shoulders under the fractured faces. Give them
  // distinct summits and keep them outside the corridor of the reveal.
  if(z< -24){
    const ridge=(x0,z0,rx,rz)=>smooth(1,0,Math.hypot((x-x0)/rx,(z-z0)/rz))
    const peaks=19*ridge(8,-64,20,13)+15*ridge(5,-40.5,21,13)+
      16*ridge(33,-48,12,21)+15*ridge(-15,-66,17,10)+
      11*ridge(-33,-53.7,10,12)+13*ridge(-45,-66,11,9)
    const lip=smooth(5.2,12,Math.abs(across))
    h+=lip*(peaks*(.87+.1*rocks)+smooth(1.7,5,d)*smooth(-31,-43,z)*2.41)
  }
  if(d<8.5){
    const path=pathHeight(s)+ground*(.48+.33*smooth(0,1.9,d))
    const bank=(.49+1.42*smooth(42,56,s))*smooth(1.44,4.3,d)*smooth(8,32,s)
    h=mix(path+bank,h,smooth(1.86,8.5,d))
    // Cut a bed for the slanting stack on the uphill side, leaving a
    // hollow behind its foot. The walking line keeps its exact elevation.
    if(s>75&&s<93&&d>1.12&&z<valleySection(x).z){
      const c=smooth(75,81,s)*smooth(93,87,s)*smooth(1.12,2.94,d)*smooth(6.4,3.34,d)
      const base=path+.082*rocks+.416*Math.max(0,d-2.)**2
      h=mix(h,Math.min(base,h),c)
    }
  }
  // A low, broken sill on the valley side. Drop the far shoulder into
  // the existing gorge, preserving the distant sightline from the meadow.
  if(x<15.35&&x> -18&&z> -58&&z< -21){
    const side=valleySection(x),out=z-side.z,window=openFlank(x,z)
    if(out>1.06){
      const t=smooth(1.06,2.25,out)
      const roll=ground+.047*rocks+.038*Math.sin(3.13*x+.74*z)
      const rim=pathHeight(side.s)-.02*t+roll
      const fall=smooth(2.31+.1*rocks,8.55,out)
      const lip=mix(rim,-5.3+rocks*1.39+Math.sin(x*1.4-z*.26),fall)
      h=mix(h,Math.min(h,lip),window*smooth(1.06,1.98,out))
    }
  }
  // Powder heals sharp transitions on the tread and piles up against
  // protruding stone. Give it centimetres of actual changing silhouette.
  if(d<3.9&&s>49){
    const ripple=.016*Math.sin(x*3.2+z*1.27+.7*Math.sin(2*z))+.021*Math.sin(z*4.07-x*1.44)
    const drift=.029+.103*(.5+.5*Math.cos(2.03*x+1.9*z))+.037*Math.cos(3.7*z-.67*x)
    h+=smooth(49,65,s)*smooth(3.9,2.35,d)*(ripple*(.24+.76*smooth(.3,1.65,d))+drift*smooth(.82,1.98,d))
    // Heavier wind drifts stop at the feet of the cliffs. Let a few
    // scalloped fingers creep over the rim without moving the tread.
    const comb=x*1.45+.75*z+.67*Math.sin(1.16*z-.385*x)
    const lip=Math.cos(comb)+.58*Math.cos(x*3.18-z*.751)+.35*Math.sin(4.176*z+1.68*x)
    const bank=smooth(1.145,1.914+.119*lip,d)*smooth(2.83,1.94,d)
    const ledge=smooth(3.88,2.94,d)*smooth(1.96,3.26,d)
    const gust=.146*lip+.153*Math.sin(.74*x-z*.869)+.124*Math.cos(1.46*x+.9*z)
    h+=smooth(49,59,s)*(bank*(.132+.067*lip)+ledge*gust)
  }
  h=mix(12.37+ground*.26,h,smooth(6.9,10,snowPlay))
  h=mix(rise+ground*.19*smooth(1.3,5.6,summitDistance),h,smooth(5.8,10,summitDistance))
  const open=(1-smooth(1.3+.058*along,3.4+.086*along,Math.abs(across)))*smooth(6,13,along)*smooth(length-6,length-16,along)
  h=mix(h,Math.min(h,.13+along*.18),open)
  return h
}
// Use the same triangle corners for the terrain, objects and feet. The
// original mountain stays the restore target, even after exporting a copy.
let sample
export function passGround(x,z){
  if(!sample){
    const [nx,nz]=resolution(bounds),[a,b,r,d]=bounds
    const cm=new Array((nx+1)*(nz+1))
    for(let j=0;j<=nz;j++)for(let i=0;i<=nx;i++){
      cm[j*(nx+1)+i]=Math.round(100*shape(a+(r-a)*i/nx,b+(d-b)*j/nz))
    }
    sample=relief({terrain:{nx,nz,cm},bounds})
  }
  const y=sample(x,z)
  if(z>=bounds[1])return y
  // The north apron is scenery beyond the map. Extend each shoulder into
  // a broken crest, fading in from exactly the height on the editable edge.
  const depth=bounds[1]-z
  const ridge=1.04*Math.sin(.74*x+.58*z)+.67*Math.cos(.41*x-.47*z)+.38*Math.sin(1.93*x-.91*z)
  return y+smooth(0,5.8,depth)*(.87+ridge)-smooth(7,22,depth)*5.5
}
export function snowLine(x,z){
  const alt=passGround(x,z)
  return smooth(6.18,8.5,alt+.24*Math.sin(.93*x-z*.3)+.18*Math.sin(z*1.74+x*.4))
}
function night(x,z){
  return clamp(.023*(1-smooth(2,7,Math.hypot(x-10.2,z+11)))+
    .296*smooth(.1,11.6,passGround(x,z))+.398*smooth(4,-18,x)*smooth(-13,-47,z)+.306*smooth(-16,-40,x))
}
export function makePass(base,ground=passGround,fir){
  const crown=fir?[fir.x,fir.z]:summit
  const source={start:base.start,clearing,sighting:base.sighting,ring:base.ring,
    waypoints,waits,tree:crown,rise:ground(...crown),fir:2.1*(fir?.scale||1),banks:[],screens:[],
    reveal:0,heightAt:ground,snowCover:snowLine}
  const l=makeLand(source)
  l.pass=true;l.nightAt=night
  l.steep=(x,z)=>Math.hypot(ground(x+.29,z)-ground(x-.29,z),ground(x,z+.29)-ground(x,z-.29))>.36
  l.station=i=>l.arc[(i+1)*16]
  l.chapters={S07:l.station(0),S08:l.station(14),S09:l.station(22)-2.2,S10:l.end-.67,S11:l.end}
  l.places=[
    ['view','First glimpse',l.chapters.S07,.035],
    ['spur','Pine bend',l.station(4)-1,.012],
    ['notch','Granite pass',l.station(16)+3.7,-.052],
    ['basin','Snow play',l.station(22)-2.2,.03],
    ['last','Last bend',l.station(26)+2.39,.06],
    ['top','Summit',l.end,-.17],
    ['stars','Shooting stars',l.end,1.47]
  ].map(([id,name,s,pitch])=>{
    const p=l.at(s),aim=id==='view'||s>=l.end-.1?l.tree:l.at(s+(id==='notch'?8:4))
    return {id,name,x:p[0],z:p[1],yaw:bearing(p,aim)*180/Math.PI,pitch}
  })
  return l
}

// Authored version of the mountain pass. Geometry, plantings, trail and
// parcels are ordinary catalogue objects, in layers that can be edited.
import {newMap,item,layer,round,angle,seedRandom,inside} from './kit/map.js'
import {bounds,passGround,snowLine,summit,bowl,clearing,overlook,makePass,ravine,route,corridor,openFlank,valleySection} from './pass-land.js'
import {stoneTypes} from './granite.js'
import {heights} from './catalog.js'
import {along,bearing,clamp,distance} from '../src/land.js'

const rot=a=>angle(a*180/Math.PI)
export const locations=[
  ['view','P01 · First glimpse',11,-11,309,48,16],
  ['spur','P02 · Pine bend',21,-22,10,55,27],
  ['notch','P03 · Granite pass',6,-54,253,40,17],
  ['basin','P04 · Snow play',-17,-53,199,68,23],
  ['last','P05 · Last bend',-32,-63.1,325,75,28],
  ['top','P06 · Summit',-48.85,-56,273,37,7.9],
  ['meadow','Play meadow',16,-6,63,38,21],
  ['grass','Tall grass',1,-1,248,38,12],
  ['tulips','Tulips',29,.35,84,44,10]
].map(([id,name,x,z,yaw,tilt,distance])=>({id,name,view:{x,z,yaw,tilt,distance}}))
const initial={x:-8,z:-38,tilt:77,yaw:0,distance:176,fitWidth:166}
export function mountainTemplate(base){
  return {id:'pass',label:'Granite pass',bounds,initial,locations,ground:passGround,trim:true,
    previews:[{id:'climb',label:'Climb with Kewpie',detail:'Start at the first glimpse with this draft.'},
      {id:'story',label:'Story from the meadow',detail:'Start in tall grass and play through to the new climb.'}],
    snow:snowLine,startHint:'Wind through granite to a small tree on the snowy summit.',
    description:'A separate mountain route. Sculpt a slope or unlock the cliffs and trees to rearrange them.',
    create:()=>designPass(makePass(base))}
}
export function designPass(land){
  const d=newMap({library:'kewpie',template:'pass',title:'Granite pass',bounds})
  d.description='Wind up through the granite after fetch. Keep the snow pocket flat for a game of catch. The tree should be a surprise again after the last bend.'
  d.layers.push(layer('top','Summit & parcels'),layer('granite','Granite walls',true),
    layer('trees','Mountain forest',true),layer('fringe','Trail edges',true))
  const first=land.places[0]
  d.spawn={x:round(first.x),z:round(first.z),yaw:angle(first.yaw)}
  d.paths.push({id:'switchback',kind:'trail',width:3.1,name:'Meadow to summit',
    points:route.map(([x,z])=>({x:round(x),z:round(z)}))})
  const random=seedRandom(3722912)
  const dist=corridor(route,16)
  function put(asset,x,z,group,scale=1,yaw=360*random(),lift=0,id){
    const o=item(asset,x,z,group,{id:id||group+'-'+d.items.length,
      yaw:angle(yaw),scale:round(scale),lift:round(lift)||0})
    d.items.push(o)
    return o
  }
  const turn=bearing(land.at(land.end),summit)
  put('bow',...summit,'top',1,rot(turn),0,'summit-fir')
  const gifts=along(summit,turn,-.67)
  for(const [i,id] of ['michelle','steven','cj'].entries()){
    const [x,z]=along(gifts,turn+Math.PI*.5,(i-1)*.391)
    put('gift-'+id,x,z,'top',1,rot(turn)+[7,-4,-12][i],0,'parcel-'+id)
  }
  const banks=[]
  function wall(asset,x,z,r,manual=false){
    if(!inside(bounds,x,z))return
    const p=[x,z],near=dist.nearest(x,z),kind=stoneTypes[asset]
    const width=Math.min(near.d-1.88,r,distance(p,bowl)-7.03,distance(p,summit)-5.76)
    if(width<1.33||!manual&&banks.some(([u,v,w])=>Math.hypot(x-u,z-v)<.64*(width+w)))return
    // Preserve the underside within the ground while seating the large
    // buttresses against the road cut. Never place a stone in the tread.
    const sight=ravine(x,z)
    if(sight.along>2&&sight.along<78&&Math.abs(sight.across)<width+1.5+.074*sight.along&&
       passGround(x,z)+kind.h*width/kind.r>1+sight.along*.166)return
    const margin=near.d<10?passGround(...land.at(near.s))-passGround(x,z):0
    const scale=width/kind.r
    const lift=clamp(margin,-Math.min(width*1.19,kind.h*scale*.45),Math.min(1.45,width*.34))
    banks.push([x,z,width])
    put(asset,x,z,'granite',scale,random()*360,lift)
  }
  // Foreground framing and three overlapping bends. They determine the
  // silhouettes, so place them before the supporting ribs and boulders.
  for(const [id,x,z,r] of [
    ['shelf',4,-8.2,2.19],['spur',11.9,-20.6,2.85],['needle',18.65,-20.24,3.96],
    ['shelf',31.1,-24.5,4.71],['spur',16.26,-29.45,4.54],
    ['needle',20.75,-35.69,4.19],['rampart',31.74,-44.84,5.2],
    ['rampart',23.62,-48.8,4.54],['needle',12.04,-45.29,3.9],['rampart',13.43,-50.86,3.58],
    ['rampart',12.37,-60.68,4.43],['needle',3.29,-60.67,4.07],
    ['shelf',-4.45,-46.81,4.21],['needle',-11.38,-63.24,4.51],
    ['needle',-18.74,-64.02,4.39],['rampart',-23.4,-43.78,4.12],
    ['rampart',-33.8,-56.15,6.54],['spur',-29.15,-59.05,2.48],['shelf',-41.69,-45.67,2.33],
    ['shelf',-42.55,-65.24,3.31],['needle',-28.44,-67.31,3.7],
    ['shelf',-51.4,-46.24,4.47],['shelf',-53.75,-65.91,2.49]
  ])wall(id,x,z,r,true)
  for(const side of [-1,1]){
    for(let s=32+random()*5;s<land.end-7;s+=3.1+random()*2.19){
      const a=bearing(land.at(s-.37),land.at(s+.37))
      const r=2.6+random()*2.45
      const [x,z]=along(land.at(s),a+side*Math.PI/2,r+1.95+random()*1.83)
      const id=s<47?'spur':random()<.4?'shelf':random()<.62?'rampart':'needle'
      wall(id,x,z,r)
    }
  }
  // Broken outer ridge above the valley. Keep the sightline to the bow.
  for(let i=0;i<44;i++){
    const t=i/43,x=4-51*t,z=-25-30*t-(random()*3.8+5.6)
    if(Math.abs(ravine(x,z).across)<12)continue
    wall(i%4?'shelf':'rampart',x,z,2+random()*4.1)
  }

  // Cut the window after seeding the walls so the other two switchbacks
  // retain their original framing. The central path and waits stay put.
  const keep=(x,z)=>!(openFlank(x,z)>.21&&z>valleySection(x).z+1&&x<12.9)
  d.items=d.items.filter(o=>o.layer!=='granite'||keep(o.x,o.z))
  for(let i=banks.length-1;i>=0;i--)if(!keep(...banks[i]))banks.splice(i,1)
  const trees=[]
  const incline=(x,z)=>Math.hypot(passGround(x+.4,z)-passGround(x-.4,z),
    passGround(x,z+.4)-passGround(x,z-.4))/.8
  const rockGap=(x,z)=>banks.every(([a,b,r])=>(a-x)**2+(b-z)**2>(r+.3)**2)
  function plant(kind,x,z,h){
    const [u,v]=summit,p=[x,z],{along:s,across:t}=ravine(x,z)
    const d=dist.nearest(x,z).d
    if(!keep(x,z)||x<0&&x> -20&&z> -53&&z< -27)return
    if(d<3.19||distance(p,bowl)<7.65||distance(p,summit)<7.1||!rockGap(x,z))return
    if(x>-2&&z> -14.47||x>20&&z> -18.6||x>8&&z> -19&&x<15) return
    if(x>22&&x<29&&z> -28||x>9&&x<20&&z> -27){
      if(Math.hypot(x-17.8,z+18)<5.4)return
    }
    if(s>0&&s<76&&Math.abs(t)<2.11+s*.106&&passGround(x,z)+h>1+s*.159)return
    // No tall point directly behind the distant tree.
    if(x<u-2&&z<v&&Math.abs(t)<9)h=Math.min(5.42,h)
    if(trees.some(([a,b,k])=>(a-x)**2+(b-z)**2<(1.18+.069*(h+k))**2))return
    if(incline(x,z)>.72)return
    put(kind,x,z,'trees',h/heights[kind])
    trees.push([x,z,h])
  }
  for(const row of [
    ['pine',4.07,-6.91,12.2],['fir',9.92,-19.5,10.5],['pine',5.29,-16,13.33],
    ['cedar',6.2,-18.3,14.44],['pine',8.85,-21.6,15.17],['fir',26.72,-19.2,8.67],
    ['pine',29.15,-19.62,12.37],['fir',20.29,-32,8.47],
    ['pine',-46.75,-63.66,12.1],['fir',-51.44,-62.56,9.7],['cedar',-53.38,-50.6,7.51]
  ])plant(...row)
  for(let i=0;i<5000&&trees.length<302;i++){
    const x=random()*104-60,z=random()*74-68
    const ice=snowLine(x,z),n=random()
    const kind=n<.23?'cedar':n<.4?'pine':n<.55&&ice<.1?'oak':n<.59?'young':'fir'
    const h=heights[kind]*(.634+.55*random())
    if(z< -35&&x> -42&&random()<.51)continue
    plant(kind,x,z,h)
  }
  // Separate, individually editable clumps beside the dry approach. No
  // scattered boulders on the snow play surface or on the walking line.
  for(let i=0;i<235;i++){
    const s=10+random()*54,heading=bearing(land.at(s),land.at(s+.65))
    const p=along(land.at(s),heading+(random()<.5?-1:1)*1.57,1.77+random()*1.58)
    if(dist.nearest(...p).d<1.67||!rockGap(...p))continue
    if(snowLine(...p)>.14||incline(...p)>.48)continue
    const id=random()<.21?'fern':random()<.18?'moss':random()<.32?'sedge':'grass'
    const scale=(.55+random()*.72)*(id==='moss'?.46:1.09)
    if(id==='moss'&&s>27)put('fern',...p,'fringe',scale*1.77)
    else put(id,...p,'fringe',scale)
  }
  // Low, broken rim beyond the last turn. Leave a window of sky visible.
  wall('shelf',-33.41,-67.76,2.03,true)
  wall('spur',-36.12,-67.51,2.28,true)
  // Use the same laden branches on both sides of the snow bowl.
  for(const o of d.items){
    if(o.layer!=='trees'||o.z> -45||o.x< -38||o.x> -19)continue
    o.scale=round(o.scale*heights[o.asset]/8.56)
    o.asset='snowfir'
    o.lift=-.19
  }
  swordFerns(land,put)
  dressShelf(land,put,d)
  scarp(land,put,dist)
  shoulders(land,put,dist)
  put('joint',31.58,-35.52,'granite',1.081,89,4.117-passGround(31.58,-35.52),'outside-bend')
  put('joint',-4.42,-60.381,'granite',1.072,357,12.23-passGround(-4.42,-60.381),'basin-scarp')
  return d
}

// Split shelves beside the two switchbacks and the final cut. Always
// embed the back face in the bank, without obstructing the tread or
// the flat clearing where the dog can chase snowballs.
function shoulders(land,put,lane){
  for(const [s,side,k,yaw,depth] of [
    [47.8,3.67,1.038,-7,.076],[53.6,-3.15,.899,-26,.079],[55.1,3.449,1.134,7,.194],
    [59.48,3.56,1.32,-1,.347],[61.01,3.07,.69,22,.176],[64.5,3.19,1.09,9,.18],
    [67.75,3.575,1.21,17,.363],[69.78,2.86,.856,-9,.418],[71.25,3.12,1.094,-23,.386],
    [73.93,3.48,1.168,-14,.379],[75.773,3.029,.764,0,.137],
    [92.6,3.59,1.275,19,.223],[94.01,3.087,.746,-23,.147],[97.54,3.59,1.311,3,.236],
    [99.04,3.38,.896,23,.111],[100.58,3.28,.751,-12,.068],
    [118.48,-2.891,.718,26,.143],[120.24,-3.52,1.0,8,.193],[124.8,3.348,1.004,18,.29],
    [128.82,3.46,1.199,3,.268],[130.8,3.08,.892,28,.091],[134.144,-3.11,.873,-22,.162]
  ]){
    const a=bearing(land.at(s-.52),land.at(s+.52)),face=a+Math.sign(side)*Math.PI/2
    const p=along(land.at(s),face,Math.abs(side))
    if(lane.nearest(...p).d<1.35+k*1.23||distance(p,bowl)<7.32+k*1.31)continue
    const y=passGround(...land.at(s))+depth*k
    put('talus',...p,'granite',k,rot(face)+yaw,y-passGround(...p))
  }
}

// P03 pieces are independent placements. The shelf origin is its foot on
// the inside bank. Its outermost lip is high enough to walk underneath.
function dressShelf(land,put,d){
  const r=seedRandom(39471)
  const slope=s=>bearing(land.at(s-.38),land.at(s+.38))
  const here=(s,d)=>along(land.at(s),slope(s)+Math.PI/2,d)
  const {x,z,yaw}=land.places.find(p=>p.id==='notch')
  const theta=yaw*Math.PI/180
  const seat=(d,w)=>along(along([x,z],theta,d),theta+Math.PI/2,w)
  const [u,v]=seat(8.56,3.86)
  put('canopy-rock',u,v,'granite',1.053,yaw,passGround(...land.at(86))-.13-passGround(u,v),'cantilever')
  const [a,b]=seat(5.863,-4.271)
  put('windpine',a,b,'trees',.938,yaw-11,passGround(...land.at(83))-.895-passGround(a,b),'sentinel')
  // Measure from the terrain, varying their leaders relative to the rim.
  // All are below the second reveal and outside the play bowl.
  for(const [x,z,h] of [
    [11.08,-51,13.02],[10.14,-50.16,12.07],[9.17,-48.83,13.74],
    [7.33,-49.27,11.65],[6.22,-47.83,12.66],[5.24,-48.25,11.06],
    [4.12,-48.84,13.375],[3.05,-47.89,14.124],[2.05,-48.93,13.573],
    [.63,-49.22,13.1],[-.26,-47.08,11.63],[-1.72,-48.59,12.3],
    [-2.63,-49.63,12.69],[-3.97,-50.76,13.39],[-5.81,-49.14,12.02],
    [-6.28,-51.07,12.75],[-7.99,-50.19,13.11],[-9.32,-48.49,12.86],
    [-10.71,-46.98,11.73],[-11.8,-45.64,12.4],[-14.16,-44.52,13.16],
    [-15.57,-43.5,12.89],[-17.28,-44.19,12.12],[-19.59,-45.69,12.93],
    [-22.26,-46.53,13.15],[-23.68,-48.14,13.28],[-24.91,-46.95,12.57]
  ]){
    const scale=(h-passGround(x,z)+.145)/8.56
    if(scale>.27)put('snowfir',x,z,'trees',scale,360*(.5+.5*Math.sin(9*x-7*z)),-.145)
  }
  // Leave a cleft between treetops across the drop. Re-site the two
  // far trees down the slope so the sunset still shows from the turn.
  for(const tree of d.items)if(tree.asset==='snowfir'&&tree.x< -20&&tree.z> -49&&tree.z< -45){
    tree.scale=round(Math.max(.3,Math.min(tree.scale,(13.03-passGround(tree.x,tree.z)) / 8.56)))
  }
  // Western face of the distant shoulder, seen looking back uphill.
  // Keep the stand on the flatter crown and break up the slope below it.
  const cedar=d.items.find(o=>o.asset==='cedar'&&Math.hypot(o.x-15.28,o.z+37.83)<.35)
  if(cedar){cedar.scale=.686;cedar.x=16.626;cedar.z=-36.933}
  put('joint',13.811,-37.583,'granite',1.223,116,9.718-passGround(13.811,-37.583),'across-the-cut')
  put('spur',13.779,-41.819,'granite',.861,236,6.753-passGround(13.779,-41.819),'broken-brow')
  put('fir',16.191,-39.106,'trees',.549,34,-.184)
  put('pine',15.289,-34.744,'trees',.654,164,-.197)
  // Fragments that survive on the outer lip stand higher in groups and
  // taper to scree between groups. These cast the stripes across the snow.
  for(const [depth,offset,scale,turn,lift,kind] of [
    [2.608,-1.978,1.386,27,.064,'rim'],[3.227,-2.01,.937,21,.037,'flake'],
    [4.163,-2.311,1.373,-31,.085,'rim'],[4.996,-2.381,1.13,-33,-.046,'rim'],
    [5.714,-2.265,.61,37,-.088,'shale'],[6.55,-2.351,1.487,27,.178,'rim'],
    [7.227,-2.364,1.219,24,.098,'flake'],[7.92,-2.266,1.546,19,.274,'rim'],
    [8.613,-2.518,1.491,-39,.15,'shale'],
    [9.015,-2.092,1.632,-29,.283,'rim'],[9.772,-1.88,1.57,8,.173,'rim'],[10.509,-1.43,1.173,8,.07,'flake']
  ]){
    const [px,pz]=seat(depth,offset)
    put(kind,px,pz,'fringe',scale,yaw+turn,passGround(...seat(depth,0))+lift-passGround(px,pz))
  }
  for(let s=74.8;s<100;){
    const size=.49+.61*r(),[x,z]=here(s,-1.99-r()*.4)
    const grade=passGround(...land.at(s))
    const kind=r()<.6?'rim':'flake',rotation=.35*360*r()+rot(slope(s))-63,jitter=.09*r()
    if(s<80.9||s>89.9)put(kind,x,z,'fringe',size*(s<91?1.13:1),rotation,grade-.04+jitter-passGround(x,z))
    else put('shale',x,z,'fringe',size*.62,rotation,grade-.19+jitter-passGround(x,z))
    s+=.78*size+.15*r()
  }
  for(let s=68;s<101;){
    const size=.48+r()*.941,[x,z]=here(s,1.78+r()*.464)
    const offset=Math.min(-.045,passGround(...land.at(s))+.296*size-passGround(x,z))
    const facing=r()*360
    if(s<73.7){
      const shale=s<68.7||s>69.85&&s<72.31
      put(shale?'shale':'flake',x,z,'fringe',size*(shale?.747:.909),
        rot(slope(s))+(shale?14:69)+facing*.17,offset-.093)
    }else if(s<80.5||s>88.9)put('flake',x,z,'fringe',size,facing,offset)
    else put('shale',x,z,'fringe',size*.55,facing,Math.min(-.067,offset))
    s+=.63+r()*1.41
  }
  // Two pockets of straw and shale break the blanket at the inner
  // foot. Angle a large unburied flake so one rough edge catches the sun.
  for(const [depth,offset,scale] of [[2.34,1.405,1.17],[2.815,1.377,.84],[2.23,1.637,.782],
    [3.073,1.582,1.27],[3.46,1.496,1.12],[4.074,1.567,.97],[6.59,1.724,.909],
    [2.11,-1.721,1.14],[1.992,-1.536,.786],[4.57,-1.68,.67]]){
    put('oat',...seat(depth,offset),'fringe',scale,depth*47,.004)
  }
  put('shale',...seat(3.007,1.904),'fringe',1.048,yaw-4,-.057)
  put('shale',...seat(3.539,2.132),'fringe',.688,yaw+19,-.142)
  put('shale',...seat(4.71,1.978),'fringe',.882,yaw+29,-.084)
  put('scree',...seat(2.716,1.462),'fringe',1.51,177,.018)
  put('scree',...seat(4.17,1.642),'fringe',1.88,17,.018)
  for(let i=0;i<119;i++){
    const s=65+r()*36,edge=r()<.27?-1:1
    const [x,z]=here(s,edge*(1.4+r()*.66))
    const straw=r()<.42
    put(straw?'oat':'scree',x,z,'fringe',.49+r()*.78,r()*360,-.018)
  }
}

// Small falls of fractured bedrock give way to the bank in groups. Keep
// the open play area, upper clearing, and the two views of the fir clear.
function scarp(land,put,lane){
  const r=seedRandom(85231)
  function place(kind,p,scale,yaw,lift){
    if(!inside(bounds,...p)||distance(p,bowl)<7.57||distance(p,summit)<6.31)return
    const near=lane.nearest(...p)
    if(near.d<1.26+scale*.71)return
    // A high wall can rise over a metre across a small shard. Slide
    // the shard to the toe, then bury its downhill edge. Avoid placing
    // pebbles part way up a vertical face.
    if(kind==='shale'||kind==='flake'){
      const q=land.at(near.s),grade=passGround(...q)
      const low=1.26+.69*scale
      let d=near.d
      while(d>low+.085&&passGround(...p)>grade+.49*scale){
        const t=.082/d
        p=[p[0]+(q[0]-p[0])*t,p[1]+(q[1]-p[1])*t]
        d-=.082
      }
      if(distance(p,bowl)<7.02+.74*scale||distance(p,summit)<6.09)return
      const t=Math.min(.52*scale/d,.74)
      const y=passGround(p[0]+(q[0]-p[0])*t,p[1]+(q[1]-p[1])*t)
      const h=Math.min(grade+.46*scale,y+.18*scale)-passGround(...p)
      if(h<-.617*scale)return
      lift+=Math.min(0,h)
    }else if(passGround(...p)-passGround(...land.at(near.s))>.51)return
    put(kind,...p,'fringe',scale,yaw,lift)
  }
  function fall(s,d,scale,h){
    const a=bearing(land.at(s-.35),land.at(s+.35))
    const sign=Math.sign(d)
    const point=(run,w)=>along(along(land.at(s),a,run),a+Math.PI/2,d+sign*w)
    const yaw=rot(a)+(sign<0?180:0)+59*r()-28
    const snow=s>57
    place('shale',point(0,0),scale,yaw,-scale*.058)
    for(let i=0;i<h;i++){
      const run=(r()*2-1)*1.74
      const p=point(run,r()-.595)
      const size=(.30+.456*r())*Math.min(scale,1.82)
      place(snow&&r()<.531?'flake':'shale',p,size,yaw+r()*117-55,-size*.084)
    }
    for(let i=0;i<4;i++){
      const n=point(r()*4.5-2.25,-.73-r()*.48)
      if(i%2===0)place('scree',n,.81+.52*r(),r()*360,-.005)
      else place(snow?'oat':r()<.43?'sedge':'fern',n,.93+.45*r(),r()*360,-.021)
    }
  }
  for(const cell of [
    [29,-2.98,1.68,3],[32.3,3.16,1.82,3],[36.3,-2.61,1.21,3],
    [38.7,2.83,1.86,3],[42.5,-3.14,2.38,4],[46.6,-2.823,1.33,3],
    [49,2.83,1.22,3],[53.5,3.02,1.82,3],[54.3,-2.775,1.651,4],
    [58,-3.11,2.162,3],[60.48,2.67,1.341,3],[63.4,-2.911,1.71,4],
    [66.6,3.001,1.553,4],[68.8,-2.847,1.435,3],[71.9,-2.804,1.586,4],
    [90.8,2.96,1.818,4],[94.3,3.5,2.79,5],[97.38,2.941,1.894,4],
    [99,-2.947,1.253,3],[100.6,2.61,1.617,3],
    [117.64,-3.31,2.19,4],[120.56,-2.865,1.82,3],[123.58,3.407,2.185,4],
    [125.6,2.591,1.45,3],[128,-3.031,1.78,3],[130.67,3.343,1.619,3],
    [132.8,-3.132,2.179,5],[136.6,2.86,1.497,4],[139.1,-2.718,1.303,3]
  ])fall(...cell)
  for(const [x,z,scale] of [
    [-13.79,-60.2,1.413],[-18.4,-61.99,1.31],[-21.48,-60.65,.946],
    [-24.24,-47.57,.941],[-23.211,-48.025,1.25],[-29.497,-49.819,1.52],[-22.16,-46.1,1.264],[-27.437,-51.11,.734],
    [-27.491,-58.325,.723],[-31.37,-60.05,1.17],[-36.372,-59.684,.887]
  ]){
    if(lane.nearest(x,z).d>3.055&&Math.hypot(x-bowl[0],z-bowl[1])>7.95)
      put('snowfir',x,z,'trees',scale,r()*360,-.16)
  }
}

// South-facing pockets between broken granite, down below the snow line.
// Inward clearance leaves a narrow apron of green at the trail edge.
function swordFerns(land,put){
  const r=seedRandom(20261317)
  const place=(s,d,id,scale)=>{
    const a=bearing(land.at(s-.29),land.at(s+.29))
    const p=along(land.at(s),a+1.570796,d)
    if(passGround(...p)>6.41)return
    put(id,...p,'fringe',scale,r()*360,-.022)
  }
  for(const [s,d,k] of [
    [29.77,1.81,1.18],[30.29,1.68,.693],[31.91,-1.96,1.264],
    [33.83,-1.76,1.43],[34.14,-1.6,.83],[35.61,1.94,1.17],
    [37.555,1.76,.92],[39.317,-1.68,1.461],[39.78,-1.57,.881],
    [39.14,1.756,1.363],[39.52,1.609,.747],[41.27,1.768,.693],
    [42.926,2.176,1.74],[43.46,2.034,1.223],[44.31,1.899,.89],
    [46.54,1.86,1.48],[47.114,1.626,.772],[48.936,1.834,1.114],
    [49.76,-1.694,1.46],[50.717,1.773,1.414],[51.24,1.574,.642],
    [52.87,-1.97,.923],[53.371,1.87,1.01]
  ])place(s,d,'fern',k)
  for(let i=0;i<86;i++){
    const s=26+27*r(),side=r()<.5?-1:1
    place(s,(1.257+.605*r())*side,'sedge',.53+.682*r())
  }
}

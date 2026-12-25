// Kewpie adapter. Everything in kit/ can run without this file or the game.
import {mountainTemplate} from './pass-map.js'
import {makeLand,smooth} from '../src/land.js'
import {planLandscape} from '../src/landscape.js'
import {planting} from '../src/woodland.js'
import {meadowFirs,giftScale,giftSite,firView} from '../src/meadow-firs.js'
import {newMap,layer,item,inside,round,angle} from './kit/map.js'
import {assets,heights} from './catalog.js'
export const bounds=[-60,-68,44,6]
const locations=[
  ['trees','Christmas grove',24.65,-10.2,42,35,9.6],
  ['meadow','Meadow',17,-6,63,40,21],['grass','Tall grass',1,-1,60,40,12],
  ['tulips','Tulips',29,.35,84,44,10],['firs','Fir grove',6,-20,340,48,22],
  ['ferns','Ferns',18,-24,2,36,12],['path','Woodland path',-7,-23,332,62,29],
  ['snow','Snow line',-24,-35,309,49,24],['tree','Summit',-48,-56,327,42,46]
].map(([id,name,x,z,yaw,tilt,distance])=>({id,name,view:{x,z,yaw,tilt,distance}}))
export const treesView=locations[0].view
treesView.fitWidth=9.6
export function getInlays(land){
  const requests=[],rocks=[]
  planLandscape(land,false,{add(x,z,h,wide,force=false,crown='full',kind){requests.push({x,z,h,wide,force,crown,kind})}},
    {add(p,sx,sy,sz,tone,q){
      if(inside(bounds,p.x,p.z)&&sx>.22)rocks.push({x:p.x,y:p.y,z:p.z,sx,sy,sz,tone,q})
    }},()=>{})
  const trees=planting(land,requests).filter(t=>inside(bounds,t.x,t.z))
  return {trees,rocks}
}
export function groundAt(land,x,z){
  const [cx,cz,radius]=land.banks[2],d2=Math.hypot(x-cx,z-cz)/radius
  return land.ground(x,z)+smooth(1.01,.20,d2)*(2.37+.16*Math.cos(x*1.21+z)+.08*Math.sin(z*1.63))
}
export function hostFor(land,game=false,lite=true){
  let layout
  const base=()=>layout??=getInlays(land)
  const templates=[
    {id:'meadow',label:'Kewpie’s meadow',bounds,locations,initial:treesView,trim:true,
      description:'Terrain, original ground cover, cliffs and the summit are part of the base map. The woodland can be unlocked.',
      ground:(x,z)=>groundAt(land,x,z),
      create(){
        const doc=newMap({library:'kewpie',template:'meadow',title:'Kewpie’s meadow',bounds})
        doc.layers.push(layer('grove','Christmas grove'),layer('forest','Woodland',true))
        const [p,a]=firView(16/9)
        doc.spawn={x:round(p[0]),z:round(p[1]),yaw:angle(a*180/Math.PI)}
        for(const f of meadowFirs){
          const site=giftSite(f),yaw=angle(-f.turn*180/Math.PI)
          doc.items.push(item(f.id,...f.base,'grove',{yaw}),item('gifts',...site.centre,'grove',{scale:giftScale,yaw}))
        }
        base().trees.forEach((t,i)=>doc.items.push(item(t.kind,t.x,t.z,'forest',{id:'native-'+i,scale:round(t.h/heights[t.kind])})))
        return doc
      }},
    {id:'blank',label:'Blank map',bounds,surfaces:['grass','sand','snow'],ground:()=>0,
      initial:{x:-8,z:-31,yaw:16,tilt:44,distance:22},locations:[],
      create(){const d=newMap({library:'kewpie',title:'New landscape',bounds});d.spawn.z+=6;return d}}
  ]
  templates.push(mountainTemplate(land))
  return {library:'kewpie',templates,assets:assets(game,lite),base,land,
    featured:['grass','fir','fern','tulip-mix','bells','gifts','tall','pine','duck','ball','rock','clover']}
}
export async function meadowHost(){
  const route=await fetch(new URL('../config/route.json',import.meta.url))
  return hostFor(makeLand(await route.json()))
}

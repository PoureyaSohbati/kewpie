// Map Studio • versioned scene data. No DOM, Three, game or persistence dependencies.
// Coordinates are metres. North is -Z. Positive angles turn clockwise from above.
import {readTerrain,RELIEF_VERSION} from './sculpt.js'
export const VERSION=1, MAX_ITEMS=6000, MAX_MODEL_BYTES=16*1024*1024, MAX_FILE=60*1024*1024
export const clamp=(x,a,b)=>Math.max(a,Math.min(b,x))
export const round=x=>Math.round(x*1000)/1000
export const angle=x=>round(((x%360)+360)%360)%360
export const uid=()=>crypto.randomUUID()
export const inside=([a,b,c,d],x,z)=>x>=a&&x<=c&&z>=b&&z<=d
export const visibleItems=d=>{
  const layers=new Set(d.layers.filter(l=>l.visible).map(l=>l.id))
  return d.items.filter(o=>layers.has(o.layer))
}
export const item=(asset,x,z,layer,values={})=>({id:uid(),asset,layer,x:round(x),z:round(z),yaw:0,scale:1,lift:0,...values})
export const layer=(id,name,locked=false)=>({id,name,locked,visible:true})
export function newMap({library,template='blank',title='Untitled map',bounds=[-40,-40,40,40],surface='grass'}){
  const [l,t,r,b]=bounds
  return {format:'map-studio',version:VERSION,library,template,title,description:'',bounds:[...bounds],surface,
    spawn:{x:(l+r)/2,z:(t+b)/2,yaw:0},layers:[layer('main','My placements')],
    items:[],paths:[],pins:[],views:[],imports:[]}
}

function check(ok,label){if(!ok)throw Error('Check '+label+' in this map.')}
function number(n,a,b){check(Number.isFinite(n)&&n>=a&&n<=b,'a coordinate or size');return n}
function str(t,max=160,min=0){check(typeof t==='string'&&t.trim().length>=min&&t.length<=max,'the text length');return t}
const validId=s=>typeof s==='string'&&/^[a-z0-9][a-z0-9_.-]{0,79}$/i.test(s)
const array=(a,max,label)=>{check(Array.isArray(a)&&a.length<=max,label);return a}
const flag=v=>{check(typeof v==='boolean','layer settings');return v}
export function validView(v,bounds){
  const [l,t,r,b]=bounds
  return {x:number(v.x,l,r),z:number(v.z,t,b),yaw:angle(number(v.yaw,-3600,3600)),
    tilt:number(v.tilt,12,90),distance:number(v.distance,.6,2000)}
}
// Limit both the visible ribbons and the sampled ground mask. Counting
// points alone does not bound work when a route zigzags across the map.
export function checkPaths(paths){
  let points=0,metres=0,samples=0
  check(paths.length<=128,'the number of paths')
  for(const p of paths){
    points+=p.points.length
    check(p.points.length>=2&&p.points.length<=1200&&points<=12000,'the number of route points')
    for(let i=1;i<p.points.length;i++){
      const length=distance(p.points[i-1],p.points[i])
      metres+=length
      if(p.kind!=='guide')samples+=(1+Math.ceil(length/Math.min(.35,p.width*.25)))*(p.width+2)**2
      if(metres>3000||samples>750000)throw Error('Shorten the routes or reduce the path width.')
    }
  }
}
// Import builds a fresh object from permitted fields. Text never becomes markup.
// The host owns the asset allowlist and template bounds, not the map file.
export function readMap(src,host){
  const d=typeof src==='string'?JSON.parse(src):src
  if(d?.format!=='map-studio'||![VERSION,RELIEF_VERSION].includes(d.version))throw Error('Choose a Map Studio v1 or v2 file.')
  if(d.library!==host.library)throw Error('This map uses a different asset library.')
  const template=host.templates.find(t=>t.id===d.template)
  if(!template)throw Error('This game does not have that terrain.')
  const bounds=template.bounds
  check(array(d.bounds,4,'map bounds').length===4&&bounds.every((n,i)=>d.bounds[i]===n),'map bounds')
  check((template.surfaces||['grass']).includes(d.surface),'the ground material')
  const [l,t,r,b]=bounds
  const pos=o=>({x:number(o.x,l,r),z:number(o.z,t,b)})
  const yaw=o=>angle(number(o.yaw,-3600,3600))
  const names=new Set()
  const key=k=>{check(validId(k)&&!names.has(k),'duplicate or missing IDs');names.add(k);return k}
  const out=newMap({library:host.library,title:str(d.title,72,1),template:template.id,bounds,surface:d.surface})
  if(d.version===RELIEF_VERSION){out.terrain=readTerrain(d.terrain,bounds);out.version=RELIEF_VERSION}
  else check(d.terrain===undefined,'the terrain format version')
  out.description=str(d.description,4000)
  out.spawn={...pos(d.spawn),yaw:yaw(d.spawn)}
  out.layers=array(d.layers,32,'layer count').map(o=>({id:key(o.id),name:str(o.name,44,1),visible:flag(o.visible),locked:flag(o.locked)}))
  check(out.layers.length,'layers')
  const layerIds=new Set(out.layers.map(o=>o.id))
  const ids=new Set(host.assets.map(a=>a.id))
  let size=0
  out.imports=array(d.imports,32,'model count').map(o=>{
    check(validId(o.id)&&o.id.startsWith('glb-')&&!ids.has(o.id),'the model ID')
    ids.add(o.id)
    check(typeof o.data==='string'&&o.data.length<Math.ceil(MAX_MODEL_BYTES*4/3)+4&&/^[A-Za-z0-9+/]+={0,2}$/.test(o.data),'embedded model data')
    size+=o.data.length
    check(size<34*1024*1024,'the total size of embedded models')
    return {id:o.id,name:str(o.name,50,1),data:o.data}
  })
  out.items=array(d.items,MAX_ITEMS,'placement count').map(o=>{
    check(ids.has(o.asset),'an asset ID')
    check(layerIds.has(o.layer),'an item layer')
    const it={id:key(o.id),asset:o.asset,layer:o.layer,...pos(o),yaw:yaw(o),scale:number(o.scale,.05,12),lift:number(o.lift,-12,60)}
    return it
  })
  let shots=0
  out.pins=array(d.pins,100,'pin count').map(o=>{
    const pin={id:key(o.id),...pos(o),text:str(o.text,800),radius:number(o.radius,0,60)}
    if(o.view){
      const {image,pitch,crouched}=o.view
      check(++shots<=12&&typeof image==='string'&&image.length<=500000&&/^\/9j\/[A-Za-z0-9+/]+={0,2}$/.test(image),'the attached view')
      pin.view={image,yaw:yaw(o.view),pitch:number(pitch,-90,90),crouched:flag(crouched)}
    }
    return pin
  })
  out.paths=array(d.paths,128,'route count').map(o=>{
    check(['trail','guide','clear'].includes(o.kind),'route type')
    check(o.kind!=='clear'||template.trim,'ground trimming support')
    check(array(o.points,1200,'stroke length').length>=2,'a route with too few points')
    return {id:key(o.id),kind:o.kind,name:str(o.name,120),width:number(o.width,.2,12),points:o.points.map(pos)}
  })
  checkPaths(out.paths)
  out.views=array(d.views,40,'saved view count').map(o=>({id:key(o.id),name:str(o.name,60,1),...validView(o,bounds)}))
  return out
}

// Commands are immutable snapshots. Reuse unchanged items (and model data) on
// each stroke. A long drag is one undo, regardless of frame rate.
export class History {
  constructor(map,limit=70){this.doc=map;this.before=[];this.after=[];this.limit=limit}
  change(doc,label='Edit',merge=null){
    if(doc===this.doc)return false
    if(!merge||merge!==this.merge)this.before.push({doc:this.doc,label})
    this.merge=merge
    if(this.before.length>this.limit)this.before.shift()
    this.after.length=0;this.doc=doc;return true
  }
  move(redo=false){
    this.merge=null
    const from=redo?this.after:this.before,to=redo?this.before:this.after
    if(!from.length)return
    const {doc,label}=from.pop()
    to.push({doc:this.doc,label});this.doc=doc;return label
  }
}

export const seedRandom=seed=>()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)
export const distance=(a,b)=>Math.hypot(b.x-a.x,b.z-a.z)
export function surfacePoint(bounds,x,z,snap=0){
  const q=v=>round(snap?Math.round(v/snap)*snap:v)
  return {x:clamp(q(x),bounds[0],bounds[2]),z:clamp(q(z),bounds[1],bounds[3])}
}
export function alongStroke(last,next,step){
  if(!last)return [next]
  const n=Math.min(500,Math.floor(distance(last,next)/step))
  if(!n)return []
  const dx=(next.x-last.x)*step/distance(last,next),dz=(next.z-last.z)*step/distance(last,next)
  return Array.from({length:n},(_,i)=>({x:last.x+(i+1)*dx,z:last.z+(i+1)*dz}))
}

// Scatter against the actual placements, with a local spatial index. No seeds
// need to be replayed in the game. Every individual plant remains editable.
export function makeBrush(doc,{assets,layer,scale=1,density=.65,radius=2,variation=.2,yaw=0,randomYaw=true,seed=1,erase=false,only=null,limit=MAX_ITEMS}){
  const random=seedRandom(seed)
  const family=new Map(assets.map(a=>[a.id,a]))
  const width=(a,s)=>Math.max(.11,(a.spacing||1)*s*(1.46-density))
  const gap=Math.min(...assets.map(a=>width(a,scale)))
  const existing=erase?[]:doc.items.filter(it=>it.layer===layer&&family.has(it.asset))
  // Different species share a brush, but each keeps its own spacing. Big
  // trees should not pack shoulder to shoulder just because grass is small.
  const cell=Math.max(.11,...assets.map(a=>width(a,scale*(1+variation)+.001)),
    ...existing.map(o=>width(family.get(o.asset),o.scale)))
  const cells=new Map()
  const bin=(x,z)=>Math.floor(x/cell)+','+Math.floor(z/cell)
  const put=(o,w)=>{const k=bin(o.x,o.z);if(!cells.has(k))cells.set(k,[]);cells.get(k).push({o,w})}
  for(const it of existing)put(it,width(family.get(it.asset),it.scale))
  const occupied=(p,diameter)=>{
    for(let i=-1;i<=1;i++)for(let k=-1;k<=1;k++){
      const arr=cells.get(bin(p.x+cell*i,p.z+cell*k))
      if(arr?.some(({o,w})=>distance(p,o)<(w+diameter)*.5))return true
    }
    return false
  }
  let items=doc.items,previous=null,first=true
  return point=>{
    if(!erase&&(!assets.length||items.length>=limit))return items
    const stamps=alongStroke(previous,point,Math.max(.16,radius*.37))
    previous=stamps.at(-1)||previous
    if(!stamps.length)return items
    if(erase){
      const kept=items.filter(o=>o.layer!==layer||(only&&only!==o.asset)||!stamps.some(c=>distance(c,o)<=radius))
      if(kept.length!==items.length)items=kept
    }else{
      const added=[],count=Math.min(400,Math.max(1,Math.round(3.7*radius*radius/gap**2)))
      for(const c of stamps){
        if(items.length+added.length>=limit)break
        for(let i=0;i<count&&items.length+added.length<limit;i++){
          const a=random()*Math.PI*2,r=first?0:radius*Math.sqrt(random())
          first=false
          const p={x:round(c.x+r*Math.cos(a)),z:round(c.z+r*Math.sin(a))}
          const k=assets[Math.floor(random()*assets.length)]
          const s=round(clamp(scale*(1+variation*(2*random()-1)),.05,12)),w=width(k,s)
          if(!inside(doc.bounds,p.x,p.z)||occupied(p,w))continue
          const o=item(k.id,p.x,p.z,layer,{scale:s,yaw:angle(randomYaw?360*random():yaw)})
          put(o,w);added.push(o)
        }
      }
      if(added.length)items=items.concat(added)
    }
    return items
  }
}

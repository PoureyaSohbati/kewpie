// Static Granite Pass walk. Only use the bundled scene.
import * as T from '../lib/three.module.min.js'
import {GLTFLoader} from '../lib/loaders/GLTFLoader.js'
import {hostFor,bounds} from './meadow.js'
import {heights,texture} from './catalog.js'
import {lastLight,underCliff} from './alpine-light.js'
import {filterPlacements} from '../src/visibility.js'
import {flurries} from './flurries.js'
import {boughWidth} from '../src/mixed-forest.js'
import {grove} from '../src/forest.js'
import {cover} from '../src/ground.js'
import {maps} from '../src/materials.js'
import {smooth,bearing} from '../src/land.js'
import {treeScale,treeSkirt,decorate} from '../src/christmas.js'
import {inside,readMap,visibleItems,angle} from './kit/map.js'
import {loadLibrary,checkLimit} from './kit/project.js'
import {mountMap} from './kit/scene.js'
import {surface,withRelief} from './surface.js'
import {makePass,corridor} from './pass-land.js'
import {heroFir,dressSummit} from './summit.js'
import {checkHike,guardSlopes,logEnds} from './hike.js'
import {graniteMaps} from './rock-surface.js'
import {mountainFloor} from './pass-shader.js'
import {relightPass} from './pass-light.js'

export function trimCover(items,paths,library){
  // Index strokes in metre cells once instead of testing every meadow blade
  // against the full map. Dots and adjacent spans overlap at the edges.
  const bins=new Map()
  function add(x,z,r){
    const feather=Math.min(.25,r*.52)
    const pad=r+feather
    for(let u=Math.floor(x-pad);u<=x+pad;u++)for(let v=Math.floor(z-pad);v<=z+pad;v++){
      const k=u*1024+v
      if(!bins.has(k))bins.set(k,[])
      bins.get(k).push([x,z,r,pad])
    }
  }
  for(const o of items){
    if(o.lift>.25)continue
    const a=library.get(o.asset)
    if(a.tree)continue
    const r=a.plant?0:a.radius||Math.min(.72,a.spacing*.62)
    if(r)add(o.x,o.z,r*o.scale)
  }
  for(const p of paths){
    if(p.kind==='guide')continue
    for(let i=1;i<p.points.length;i++){
      const a=p.points[i-1],b=p.points[i]
      const n=Math.ceil(Math.hypot(b.x-a.x,b.z-a.z)/Math.min(.35,p.width*.25))
      for(let j=0;j<=n;j++){
        const k=j/(n||1)
        add(a.x+(b.x-a.x)*k,a.z+(b.z-a.z)*k,p.width*.5)
      }
    }
  }
  return (x,z,h)=>{
    const bin=bins.get(Math.floor(x)*1024+Math.floor(z))
    if(!bin)return h
    let t=1
    for(const [u,v,r,p] of bin)t=Math.min(t,smooth(r,p,Math.hypot(x-u,z-v)))
    return Math.min(h,.017+t*h)
  }
}
export function spawnNear(land,point){
  const clear=(x,z)=>inside(bounds,x,z)&&land.clear([x,z],[x,z],.31)
  if(clear(point.x,point.z))return [point.x,point.z]
  for(let ring=1;ring<=95;ring++){
    const r=ring*.27
    for(let k=0;k<28;k++){
      const a=k*2.4+ring
      const x=point.x+r*Math.sin(a),z=point.z+r*Math.cos(a)
      if(clear(x,z))return [x,z]
    }
  }
  return land.slide([point.x,point.z])
}
export async function readDraft(land,lite,params){
  const key=null
  const host=hostFor({...land},true,lite)
  const row={doc:host.templates.find(t=>t.id==='pass').create()}
  const doc=readMap(row.doc,host),blank=doc.template==='blank',pass=doc.template==='pass'
  if(params.has('mountain')&&!pass)throw Error('Choose a Granite pass map for a story preview.')
  const library=await loadLibrary(T,GLTFLoader,host,doc)
  const template=host.templates.find(t=>t.id===doc.template)
  const ground=withRelief(doc,template.ground)
  const items=visibleItems(doc),native=items.filter(o=>library.get(o.asset).tree)
  const marked=new T.Group()
  const fir=pass?heroFir(items):null
  const festive=!!(fir&&!key&&pass)
  const trail=pass&&doc.paths.find(p=>p.id==='switchback')
  if(pass){
    if(!params.has('creative'))checkHike(doc,library)
    if(festive)fir.scale*=treeScale
    land=makePass(land,ground,fir)
    if(festive){
      land.festive=true
      land.places.find(p=>p.id==='top').pitch=-.047
      decorate(library)
    }
    land.surface=()=>surface(doc)
    const [rock,panorama]=await Promise.all([graniteMaps(texture,lite),texture(lite?'alpine-lite':'alpine')])
    land.floorShader={...mountainFloor,maps:rock}
    panorama.wrapS=panorama.wrapT=T.ClampToEdgeWrapping
    land.lastLight=lastLight(marked,lite,panorama)
    land.snowfall=flurries(marked,lite)
    land.obstacles.length=0
    if(fir)land.obstacles.push([fir.x,fir.z,.27*fir.scale])
    if(!params.has('creative'))guardSlopes(land)
    for(const o of items){
      const a=library.get(o.asset)
      if(a.cliff)land.banks.push([o.x,o.z,a.radius*o.scale,a.height*o.scale+o.lift])
    }
    relightPass(land)
    // Use the map trail in the native grass/soil/snow shader. Its width
    // and physical imprint on the meadow come from the same editable path.
    const lane=trail&&corridor(trail.points.map(p=>[p.x,p.z]),trail.width)
    land.trailAt=(x,z)=>!lane||trail.kind!=='trail'?0:
      smooth(.61*trail.width,.155*trail.width,lane.nearest(x,z).d)*smooth(-7.1,-11,z)
  }
  const updateTree=pass?await dressSummit(marked,library,land,fir):null
  const layout={...doc,paths:trail?doc.paths.filter(p=>p!==trail):doc.paths}
  if(festive){
    const turn=bearing(land.at(land.end),land.tree)
    layout.items=layout.items.filter(o=>!['parcel-michelle','parcel-steven','parcel-cj'].includes(o.id))
      .concat(treeSkirt(land.tree,turn,'top',0))
  }
  const mounted=await mountMap({T,parent:marked,library,doc:layout,ground,filter:o=>o!==fir&&!library.get(o.asset).tree})
  if(pass)for(const [id,batch] of mounted.batch.batches){
    if(!['grass','sedge','fern'].includes(id))continue
    for(const mesh of batch.meshes)underCliff(mesh.material,id)
  }
  checkLimit(doc,library)
  let spawn=doc.spawn
  const [x,z,yaw,tilt,stance]=(params.get('here')||'').split(',').map(Number)
  if([x,z,yaw].every(Number.isFinite)&&inside(bounds,x,z))spawn={x,z,yaw:angle(yaw),
    pitch:Number.isFinite(tilt)&&Math.abs(tilt)<=90?tilt*Math.PI/180:-.22,crouched:stance===1}
  // Optional map spawn has a horizontal angle only. Use the lookout's
  // pitch for the original viewpoint to include the distant crown.
  if(pass&&Math.hypot(spawn.x-land.places[0].x,spawn.z-land.places[0].z)<.1&&spawn.pitch==null)
    spawn={...spawn,pitch:land.places[0].pitch}
  const original=blank||pass?[]:host.base().trees
  if(blank){
    // Keep Creative controls and world units. Drop every story obstacle.
    land.obstacles.length=0
    Object.assign(land,{banks:[],screens:[],ground,tree:[0,-100],tall:()=>0,
      radius:()=>100,snow:()=>doc.surface==='snow'?1:0,grid:null})
  }else if(!pass&&doc.terrain){
    land.ground=withRelief(doc,land.ground)
    land.surface=()=>surface(doc)
    land.rise=land.ground(...land.tree)
  }
  function forest(seeded){
    const result=seeded.filter(o=>!inside(bounds,o.x,o.z))
    for(const o of native){
      const {x,z,asset:kind}=o
      const old=o.id.startsWith('native-')?original[Number(o.id.slice(7))]:null
      const h=heights[kind]*o.scale
      const ref=old?.kind===kind?old:null
      const radius=ref?ref.radius*h/ref.h:(.04+h*.018)*(kind==='oak'?1.61:1)
      const seed=ref?.seed??Array.from(o.id).reduce((n,c)=>(Math.imul(n,31)+c.charCodeAt(0))>>>0,17)
      const roots=pass&&o.lift<=.01?Math.min(.29,radius*.9):0
      result.push({x,z,h,y:ground(x,z)+o.lift-roots,radius,wide:ref?.wide||boughWidth[kind],kind,
        lane:ref&&Math.abs(ref.x-x)<.005&&Math.abs(ref.z-z)<.005?ref.lane:1000,
        snow:land.snow(x,z),crown:ref?.crown||'full',rotation:-o.yaw*Math.PI/180,seed})
    }
    return result
  }
  function plant(field,world,shade){
    if(pass){
      for(const bank of land.banks)shade(...bank)
      if(fir)shade.contact(fir.x,fir.z,.71*fir.scale,.9)
    }
    for(const {x,z,radius} of mounted.obstacles){
      shade.contact(x,z,radius*1.38,.77)
      world.obstacles.push([x,z,radius])
    }
    for(const o of items)if(o.asset==='log'&&o.lift<1.8)
      logEnds(o,(x,z,r)=>world.obstacles.push([x,z,r]))
    world.grid=null
    field.add(marked)
    if(pass)for(const {meshes} of mounted.batch.batches.values()){
      for(const mesh of meshes)filterPlacements(field,mesh)
    }
  }
  function flat(field){
    const shade=cover()
    const map=(doc.surface==='sand'?maps.sand:maps.turf).clone()
    map.repeat.set(100,85);map.needsUpdate=true
    const mat=new T.MeshStandardMaterial({color:doc.surface==='snow'?0xe0edff:doc.surface==='sand'?0xfee6d3:0x9cda8b,
      roughness:.92,map:doc.surface==='snow'?null:map})
    const geo=doc.terrain?surface(doc,true):new T.PlaneGeometry(278,236).rotateX(-Math.PI/2).translate(-8,-.009,-31)
    if(doc.terrain){
      const p=geo.attributes.position
      for(let i=0;i<p.count;i++)p.setY(i,ground(p.getX(i),p.getZ(i))-.009)
      geo.computeVertexNormals()
    }
    const plane=new T.Mesh(geo,mat)
    plane.receiveShadow=true;field.add(plane)
    if(native.length)grove(field,land,lite,shade).finish(forest)
    plant(field,land,shade)
    return plane
  }
  function arrive(g,name){
    const place=land.places?.find(q=>q.id===name)||spawn
    const p=spawnNear(land,place)
    const night=blank?0:pass?land.nightAt(...p):smooth(66,9,land.radius(...p))
    // In portrait include the valley side of the old pine when arriving.
    // Only the initial creative viewpoint changes, so mouse and touch look
    // remain free and the story camera is untouched.
    const turn=place.id==='notch'?-12.7*smooth(.88,.46,innerWidth/Math.max(1,innerHeight)):0
    Object.assign(g,{pos:p,yaw:(place.yaw+turn)*Math.PI/180,pitch:place.pitch??-.22,night,targetNight:night,
      crouched:!!place.crouched,stance:Number(!!place.crouched),place:place.id||'draft'})
    g.goto(land.snow(...p)>.42?'S08':'S07')
    g.fx.toast((place.name||doc.title)+(Math.hypot(p[0]-place.x,p[1]-place.z)>.1?' · Moved to open ground':''),2.4)
  }
  const mow=trimCover(items,doc.paths,library)
  const trim=pass?(x,z,h)=>land.snow(x,z)>.32||land.steep(x,z)?0:mow(x,z,h):mow
  land.trimCover=trim
  const draft={key,doc,blank,pass,land,plant,flat,forest,arrive,trim,updateTree,
    giftBatch:festive?mounted.batch:null}
  return draft
}

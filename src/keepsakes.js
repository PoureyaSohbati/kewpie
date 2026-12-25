// Each entry fixes a real ornament to the bow fir, in local metres.
// Subject, centre, yaw, roll, size and the actual needle on each export.
import * as T from '../lib/three.module.min.js'
import {GLTFLoader} from '../lib/loaders/GLTFLoader.js'
import {mergeGeometries} from '../lib/utils/BufferGeometryUtils.js'
const rad=Math.PI/180
export const boughs=[
  ["puppy",[-0.01842,1.234,0.52734],1,-3,1.27,[-0.00722,1.41174,0.45129],[-0.00722,1.41174,0.45129]],
  ["woods",[-0.31101,1.386,0.26097],-25,-4,1,[-0.27627,1.55858,0.22033],[-0.27627,1.55858,0.22033]],
  ["smile",[-0.22736,1.054,0.53562],-5,3,1.105,[-0.13416,1.18933,0.47631],[-0.13416,1.18933,0.47631]],
  ["watermelon",[0.26265,1.305,0.42033],15,-4,1.13,[0.20727,1.51032,0.3629],[0.2013,1.51238,0.3601]],
  ["ring",[0.13168,0.97,0.52815],11,4,1.16,[0.11187,1.12196,0.47629],[0.10838,1.12559,0.47522]],
  ["tinsel",[0.42076,0.602,0.50144],28,-6,1.02,[0.37588,0.79866,0.46264],[0.37308,0.79927,0.46741]],
  ["co-pilot",[0.30522,0.834,0.50797],14,-4,1.037,[0.17911,0.98557,0.41834],[0.16726,0.98603,0.42414]],
  ["pillow",[-0.4097,0.594,0.43935],-20,-5,1.05,[-0.38434,0.71562,0.39375],[-0.38434,0.71562,0.39375]],
  ["sprawl",[0.55979,0.504,0.19275],72,1,1.25,[0.48223,0.62468,0.21777],[0.47626,0.61922,0.22859]],
  ["wave",[-0.48489,1.021,-0.12993],-101,-3,1.11,[-0.39988,1.20142,-0.13013],[-0.3964,1.18747,-0.13052]],
  ["hood",[0.44218,1.172,-0.12679],98,5,1.08,[0.4182,1.34234,-0.12616],[0.4182,1.34234,-0.12616]],
  ["cape",[-0.25116,1.217,-0.47237],-156,-3,1.01,[-0.20336,1.35186,-0.41152],[-0.20336,1.35186,-0.41152]],
  ["camp",[0.39169,0.911,-0.34049],133,5,1.14,[0.37866,1.06272,-0.26247],[0.37866,1.06272,-0.26247]],
  ["feathers",[-0.43054,0.583,-0.34864],-124,-11,1.14,[-0.43594,0.7627,-0.19598],[-0.43971,0.76373,-0.18322]],
  ["kiss",[0.21502,0.513,-0.5322],165,2,1.01,[0.34208,0.65056,-0.46022],[0.34208,0.65056,-0.46022]],
  ["boop",[-0.10591,0.905,-0.45874],-170,1,1.1,[-0.14611,1.09272,-0.38251],[-0.15235,1.08818,-0.38118]]
]

// Four separate dies with emerald studs. The last two coordinates on
// each line sit on actual needles of the full and reduced bow fir.
export const kiraBoughs=[
  ["kira-patio",[0.04794,0.558,0.54791],2,-2,1.135,[0.09842,0.68782,0.51035],[0.11229,0.68735,0.50619]],
  ["kira-brush",[-0.15811,0.58,-0.51715],-170,-4,1.13,[-0.21915,0.69858,-0.46939],[-0.22097,0.69315,-0.47202]],
  ["kira-bath",[-0.45315,0.848,0.21131],-43,-2,1.11,[-0.34329,0.96894,0.24673],[-0.34329,0.96894,0.24673]],
  ["kira-daisies",[-0.18782,0.774,0.51604],-9,4,1.17,[-0.22677,0.9469,0.41571],[-0.22967,0.95655,0.40516]]
]
const cache=new Map()
async function unpack(lite,kira){
  const name=(kira?'kira-charms':'keepsakes')+(lite?'-lite':'')+'.glb'
  const response=await fetch(new URL('../art/'+name,import.meta.url),{redirect:'error'})
  if(!response.ok)throw Error('Missing '+name)
  const mgr=new T.LoadingManager()
  mgr.setURLModifier(path=>{
    if(path.startsWith('blob:'))return path
    throw Error('The collection must be self-contained.')
  })
  const {scene}=await new GLTFLoader(mgr).parseAsync(await response.arrayBuffer(),'')
  const result=new Map()
  for(const o of scene.children){
    const {id,loopAt,title,number}=o.userData
    if(!id||!loopAt||result.has(id))throw Error('Invalid charm')
    const parts=[]
    o.traverse(m=>{if(m.isMesh)parts.push(m)})
    if(parts.length!==2||!parts[0].material.map)throw Error('Missing inlay')
    result.set(id,{id,parts,loopAt,title,number})
  }
  if(result.size!==(kira?kiraBoughs:boughs).length)throw Error('Incomplete collection')
  return result
}
export function collection(lite=false,kira=false){
  const key=(lite?1:0)+(kira?2:0)
  if(!cache.has(key))cache.set(key,unpack(lite,kira).catch(e=>{cache.delete(key);throw e}))
  return cache.get(key)
}

function enamel(mat,lite){
  const m=mat.clone()
  m.map.anisotropy=lite?2:6
  m.color.setScalar(.41)
  m.emissive.setRGB(.63,.6,.56)
  m.roughness=.47
  // Pale fur sits beside very bright warm buds on the summit. Give the
  // printed enamel a satin response with a soft shoulder for local lamps.
  m.customProgramCacheKey=()=>'photo-enamel'
  m.onBeforeCompile=s=>{
    s.fragmentShader=s.fragmentShader.replace('#include <opaque_fragment>',`
      vec3 bounce=reflectedLight.directDiffuse+reflectedLight.indirectDiffuse;
      vec3 glint=reflectedLight.directSpecular+reflectedLight.indirectSpecular;
      float hot=max(bounce.r,max(bounce.g,bounce.b));
      vec3 enamel=pow(max(totalEmissiveRadiance,vec3(0.)),vec3(.85))*vec3(1.022,1.,.97);
      outgoingLight=enamel+bounce/(1.+hot*2.1)+min(glint,vec3(.039));
      #include <opaque_fragment>`)
  }
  return m
}

const V=(...a)=>new T.Vector3(...a)
function loop(start,end,width,lite){
  const parts=[]
  function tube(points,radius,color,steps){
    const path=new T.CatmullRomCurve3(points)
    const g=new T.TubeGeometry(path,lite?Math.ceil(steps*.54):steps,radius,lite?4:6,false)
    g.deleteAttribute('uv')
    const data=new Float32Array(g.attributes.position.count*3)
    for(let j=0;j<data.length;j+=3)data.set(color,j)
    g.setAttribute('color',new T.BufferAttribute(data,3))
    parts.push(g)
  }
  // A bent brass hook reaches out of the needles. Silk drops vertically
  // from the end, under gravity, and loops through the crown of the ring.
  const top=V(end.x,start.y,end.z),reach=top.distanceTo(start)
  if(reach>4*width){
    const unit=top.clone().sub(start).normalize()
    const tip=top.clone().addScaledVector(unit,-width*2)
    top.y-=width*2
    const rise=Math.min(7*width,.2*reach)
    const mid=start.clone().lerp(tip,.47);mid.y+=rise
    tube([start,mid,tip,top,top.clone().addScaledVector(unit,-width*2.1).add(V(0,-width,0))],
      width*1.19,[.55,.226,.039],lite?7:12)
  }else top.copy(start)
  const side=V(1,0,.46).normalize().multiplyScalar(width*1.96)
  for(const sign of [-1,1]){
    tube([top,top.clone().lerp(end,.19).addScaledVector(side,sign),
      top.clone().lerp(end,.86).addScaledVector(side,.72*sign),end],
      width,sign>0?[1,.56,.11]:[.68,.036,.018],6)
  }
  return parts
}

export async function stringPhotos(lite,plan=boughs){
  const kira=plan===kiraBoughs,who=kira?'Kira':'Kewpie'
  const set=await collection(lite,kira)
  const group=new T.Group(),bins=[[],[]],marks=[]
  group.name=who+' • photographs'
  let face=0
  for(const [id,p,yaw,roll,scale,branch,reduced=branch,pitch=-4] of plan){
    const {loopAt,parts,title,number}=set.get(id)
    const q=new T.Quaternion().setFromEuler(new T.Euler(pitch*rad,yaw*rad,roll*rad,'YXZ'))
    const pose=new T.Matrix4().compose(V(...p),q,V().setScalar(scale))
    const bail=V(...loopAt).applyMatrix4(pose),knot=V(...(lite?reduced:branch))
    for(const [i,m] of parts.entries())bins[i].push(m.geometry.clone().applyMatrix4(pose))
    bins[1].push(...loop(knot,bail,.00136*scale,lite))
    // The two sided cutouts share a draw call. Keep the index range of
    // each photo so a click on the actual silhouette can select it.
    const first=face
    face+=parts[0].geometry.index.count/3
    marks.push({id,title,number,p,yaw,roll,pitch,scale,first,last:face,branch:knot.toArray(),bail:bail.toArray()})
  }
  group.userData.keepsakes=marks
  // One draw for all the prints, one for all the metal and cord.
  const {parts}=set.values().next().value
  for(const [i,geos] of bins.entries()){
    const mat=i?parts[i].material.clone():enamel(parts[i].material,lite)
    if(!i&&kira)mat.emissive.setRGB(.94,.91,.89)
    const geo=mergeGeometries(geos,false)
    if(!geo)throw Error('Invalid charm geometry')
    const mesh=new T.Mesh(geo,mat)
    mesh.name=i?'Rolled gold, clasps and cord':who+' • photo inlays'
    mesh.castShadow=false;mesh.receiveShadow=true
    group.add(mesh)
    for(const g of geos)g.dispose()
  }
  return group
}

export async function trimVelvet(scene,lite){
  const sets=await Promise.allSettled([stringPhotos(lite),stringPhotos(lite,kiraBoughs)])
  for(const s of sets){
    if(s.status==='fulfilled')scene.add(s.value)
    else console.warn('Could not hang a set of photographs.',s.reason)
  }
  return scene
}

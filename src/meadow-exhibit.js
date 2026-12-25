// Local Creative only. A failed model leaves its patch open for walking.
import * as T from '../lib/three.module.min.js'
import {GLTFLoader} from '../lib/loaders/GLTFLoader.js'
import {trimVelvet} from './keepsakes.js'
import {lightSurface} from './daylight.js'
import {meadowFirs,firHeight,giftSite,giftScale,pressedTurf} from './meadow-firs.js'

// Two warm clusters in the lower canopy, evaluated only on the wrapping.
// The standard BRDF gives the satin and foil a moving reflection without
// adding six point lights to every surface in the world.
function giftLight(shader){
  lightSurface(shader)
  const vary='varying vec3 lampA,lampB; varying float paperHeight;\n'
  shader.vertexShader=vary+shader.vertexShader.replace('#include <project_vertex>',`
    #include <project_vertex>
    mat3 frame=mat3(modelViewMatrix)*mat3(instanceMatrix);
    lampA=frame*(vec3(-.42,.89,-.46)-position);
    lampB=frame*(vec3(.35,.73,-.39)-position);
    paperHeight=position.y;`)
  shader.fragmentShader=vary+shader.fragmentShader.replace('#include <aomap_fragment>',`
    #include <aomap_fragment>
    for(int l=0;l<2;l++){
      vec3 v=l==0?lampA:lampB;
      directLight.direction=normalize(v);
      directLight.color=vec3(.153,.092,.042)/(.127+dot(v,v));
      directLight.visible=true;
      RE_Direct(directLight,geometryPosition,geometryNormal,geometryViewDir,geometryClearcoatNormal,material,reflectedLight);
    }
    reflectedLight.indirectDiffuse*=.62+.38*smoothstep(.0,.112,paperHeight);
  `)
}

export async function sculpture(id,lite){
  const name='meadow-'+id+(lite?'-lite':'')+'.glb'
  const response=await fetch(new URL('../art/'+name,import.meta.url))
  if(!response.ok)throw Error('Could not load '+name)
  const manager=new T.LoadingManager()
  manager.setURLModifier(path=>{
    if(path.startsWith('blob:')||path.startsWith('data:'))return path
    throw Error('Meadow textures must be embedded')
  })
  const {scene}=await new GLTFLoader(manager).parseAsync(await response.arrayBuffer(),'')
  const box=new T.Box3().setFromObject(scene,true)
  const gifts=id==='gifts'
  const valid=gifts?
    Math.abs(box.max.y-.494)<.02&&Math.abs(box.max.x-box.min.x-1.366)<.02&&scene.children[0]?.userData.parcels?.length===10:
    Math.abs(box.max.y-firHeight)<.02&&box.max.z-box.min.z>.8
  if(!valid||Math.abs(box.min.y)>.02)throw Error('Unexpected dimensions in '+name)
  scene.name='meadow-'+id
  scene.traverse(mesh=>{
    if(!mesh.isMesh)return
    const m=mesh.material
    const bulb=m.emissiveIntensity>1
    mesh.receiveShadow=!bulb
    mesh.castShadow=!bulb&&mesh.geometry.index.count>(gifts?300:6000)
    if(m.map)m.map.anisotropy=lite?2:4
    if(!bulb){
      m.customProgramCacheKey=()=>gifts?'meadow-paper':'meadow-fir'
      m.onBeforeCompile=gifts?giftLight:shader=>lightSurface(shader)
    }
  })
  return id==='bow'?trimVelvet(scene,lite):scene
}

async function load(id,lite){
  try{return await sculpture(id,lite)}
  catch(error){
    console.warn('Meadow exhibit',error)
    if(!lite)try{return await sculpture(id,true)}catch(e){console.warn('Meadow exhibit',e)}
    return null
  }
}

// Use a tangent plane at the centre of the pile. Lean the entire stack
// together so lids, tags and bows keep their contact on the rolling turf.
export function giftTransform({centre:[x,z],turn},ground){
  const dx=ground(x+.4,z)-ground(x-.4,z)
  const dz=ground(x,z+.4)-ground(x,z-.4)
  const up=new T.Vector3(0,1,0)
  const normal=new T.Vector3(-dx,.8,-dz).normalize()
  const rotation=new T.Quaternion().setFromUnitVectors(up,normal)
    .multiply(new T.Quaternion().setFromAxisAngle(up,turn))
  return new T.Matrix4().compose(new T.Vector3(x,ground(x,z)-.016,z),
    rotation,new T.Vector3().setScalar(giftScale))
}

function layGifts(field,land,shade,gifts,sites){
  const transforms=sites.map(site=>{
    for(const [x,z,r] of site.footprint){
      shade.contact(x,z,.376,.81)
      land.obstacles.push([x,z,r])
    }
    return giftTransform(site,land.ground)
  })
  const piles=new T.Group()
  piles.name='Meadow gift piles'
  gifts.traverse(mesh=>{
    if(!mesh.isMesh)return
    const batch=new T.InstancedMesh(mesh.geometry,mesh.material,sites.length)
    batch.name=mesh.name
    batch.castShadow=mesh.castShadow
    batch.receiveShadow=true
    transforms.forEach((m,i)=>batch.setMatrixAt(i,m))
    piles.add(batch)
  })
  field.add(piles)
}

export async function loadMeadowFirs(lite){
  const [gifts,...art]=await Promise.all(['gifts',...meadowFirs.map(f=>f.id)].map(id=>load(id,lite)))
  const sites=gifts?meadowFirs.filter((f,i)=>art[i]).map(giftSite):[]
  return {
    trim:sites.length?pressedTurf(sites):null,
    plant(field,land,shade){
      if(sites.length)layGifts(field,land,shade,gifts,sites)
      for(const [i,model] of art.entries()){
        if(!model)continue
        const {base:[x,z],turn}=meadowFirs[i]
        model.position.set(x,land.ground(x,z)-.026,z)
        model.rotation.y=turn
        field.add(model)
        shade.contact(x,z,.68,.94)
        shade(x,z,.38,firHeight*.77)
        land.obstacles.push([x,z,.28])
      }
      land.grid=null
    }
  }
}

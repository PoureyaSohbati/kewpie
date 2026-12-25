// Only static self-contained assets. Map data is never a URL or executable code.
import {MAX_MODEL_BYTES,uid} from './map.js'
function requireModel(ok,detail){
  if(!ok)throw Error(detail||'Choose a self-contained static GLB 2.0 model.')
}
export function checkGLB(buffer){
  requireModel(buffer.byteLength<=MAX_MODEL_BYTES,'Use a GLB below 16 MB.')
  requireModel(buffer.byteLength>=28)
  const v=new DataView(buffer),n=i=>v.getUint32(i,true)
  requireModel(n(0)===0x46546c67&&n(4)===2&&n(8)===buffer.byteLength&&n(16)===0x4e4f534a&&n(12)<2e6&&20+n(12)<buffer.byteLength)
  const info=JSON.parse(new TextDecoder().decode(new Uint8Array(buffer,20,n(12))))
  requireModel(info.asset?.version==='2.0'&&info.buffers?.length===1&&info.meshes?.length&&info.nodes?.length)
  requireModel(!info.buffers[0].uri&&!info.images?.some(o=>o.uri||!['image/png','image/jpeg','image/webp'].includes(o.mimeType)),
    'Embed all textures and buffers in one GLB, using PNG, JPEG or WebP.')
  requireModel(!info.skins?.length&&!info.animations?.length&&!info.meshes.some(m=>m.primitives.some(p=>p.targets||p.mode!=null&&p.mode!==4)),
    'Export a static pose using triangles, without animation or a rig.')
  const allowed=['KHR_materials_unlit','KHR_materials_emissive_strength','KHR_materials_specular','KHR_texture_transform','KHR_materials_ior','KHR_materials_clearcoat','EXT_texture_webp','KHR_materials_sheen','KHR_mesh_quantization']
  requireModel(!info.extensionsUsed?.some(k=>!allowed.includes(k)),'Export a static, uncompressed model with embedded materials.')
  requireModel(info.nodes.length<=500&&info.meshes.length<=300&&(info.images?.length||0)<=32,'Simplify the model before importing.')
  let samples=0
  for(const a of info.accessors||[]){
    requireModel(!a.sparse&&Number.isInteger(a.count)&&a.count>=0)
    samples+=a.count
  }
  requireModel(samples<6000000,'Simplify the model before importing.')
  const seen=new Set()
  function visit(i,depth){
    requireModel(Number.isInteger(i)&&info.nodes[i]&&!seen.has(i)&&depth<64)
    seen.add(i)
    for(const child of info.nodes[i].children||[])visit(child,depth+1)
  }
  for(const i of info.scenes?.[info.scene||0]?.nodes||[])visit(i,0)
  requireModel(seen.size)
  return info
}
function fromBase64(data){
  const raw=atob(data),bytes=new Uint8Array(raw.length)
  for(let i=0;i<raw.length;i++)bytes[i]=raw.charCodeAt(i)
  return bytes.buffer
}
export async function fromFile(file){
  requireModel(file.size<=MAX_MODEL_BYTES,'Use a GLB below 16 MB.')
  const buffer=await file.arrayBuffer()
  checkGLB(buffer)
  const a=new Uint8Array(buffer)
  const parts=[]
  for(let i=0;i<a.length;i+=24576)parts.push(btoa(String.fromCharCode(...a.subarray(i,i+24576))))
  return {id:'glb-'+uid(),name:file.name.replace(/\.glb$/i,'').trim().slice(0,50)||'Custom model',data:parts.join('')}
}
export async function parseGLB(T,Loader,bytes){
  const manager=new T.LoadingManager()
  manager.setURLModifier(url=>{
    if(url.startsWith('blob:'))return url
    throw Error('External resources are disabled.')
  })
  const {scene}=await new Loader(manager).parseAsync(bytes,'')
  return scene
}
export async function importModel(T,Loader,record){
  const buffer=fromBase64(record.data)
  checkGLB(buffer)
  const scene=await parseGLB(T,Loader,buffer)
  let triangles=0
  scene.traverse(o=>{
    if(!o.isMesh)return
    requireModel(!o.isInstancedMesh&&!o.isSkinnedMesh)
    triangles+=(o.geometry.index?.count||o.geometry.attributes.position.count)/3
  })
  requireModel(triangles>0&&triangles<400000,'Please use fewer than 400,000 triangles.')
  const box=new T.Box3().setFromObject(scene,true),size=box.getSize(new T.Vector3())
  const extent=Math.max(size.x,size.y,size.z)
  requireModel(Number.isFinite(extent)&&extent>.000001,'The model has no visible geometry.')
  const scale=extent>15||extent<.05?1/extent:1
  const root=new T.Group(),offset=new T.Group()
  offset.position.set(-(box.min.x+box.max.x)/2,-box.min.y,-(box.min.z+box.max.z)/2)
  offset.add(scene);root.add(offset);root.scale.setScalar(scale)
  return {id:record.id,label:record.name,imported:true,group:'Imported',spacing:Math.max(.18,Math.max(size.x,size.z)*scale),
    radius:0,root,triangles,cost:Math.max(1,Math.ceil(triangles/1800))}
}

// The GLB loader creates a separate set of resources for each import.
// Game-owned assets remain reusable when switching drafts.
export function releaseImports(library){
  const resources=new Set()
  for(const asset of library.values()){
    if(!asset.imported)continue
    for(const p of asset.parts){
      resources.add(p.geometry)
      for(const m of [].concat(p.material)){
        resources.add(m)
        for(const x of Object.values(m))if(x?.isTexture)resources.add(x)
      }
    }
  }
  for(const obj of resources)obj.dispose()
}

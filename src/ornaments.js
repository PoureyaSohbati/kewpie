// S10 · The branch generator and the ornament catalogue share these 192 tips.
import * as T from '../lib/three.module.min.js'
import {clamp,mix} from './land.js'
import {V} from './shapes.js'
export const firRadius=h=>.19+7.02*Math.pow(clamp((26.1-h)/23.15),.83)
const pad=n=>String(n).padStart(2,'0')
export function sockets(tree){
  const spots=[]
  for(let tier=0;tier<tree.rings;tier++){
    const f=tier/(tree.rings-1),h=mix(tree.lowestM,tree.highestM,f)
    for(let k=0;k<tree.socketsPerRing;k++){
      const phase=(k+(tier%2)*.5)*Math.PI*2/tree.socketsPerRing+.033*Math.sin(k*52+tier)
      const radius=firRadius(h)
      const p=[radius*Math.sin(phase),h,radius*Math.cos(phase)]
      spots.push({id:'T'+pad(tier+1)+'-'+pad(k+1),p,phase,tier,limit:Math.min(.29,radius*Math.PI/tree.socketsPerRing*.71)})
    }
  }
  return spots
}
function local(item){
  const file=item.kind==='model'?/\.glb$/i:/\.(png|jpe?g|webp)$/i
  return /^ornaments\/[\w-]+\.[\w]+$/.test(item.src)&&file.test(item.src)
}
function rank(id,seed){
  let h=seed
  for(let i=0;i<id.length;i++)h=(Math.imul(31,h)+id.charCodeAt(i))>>>0
  return h
}
export function placeOrnaments(cfg,spots=sockets(cfg.tree)){
  const plan=[],occupied=new Set(),ids=new Set(),skipped=[]
  const fixed=v=>v?.socket&&v.socket!=='auto'
  for(const item of [...cfg.items.filter(fixed),...cfg.items.filter(v=>!fixed(v))]){
    if(!item||typeof item.id!=='string'||!item.id||ids.has(item.id)||!['photo','model'].includes(item.kind)||
       !local(item)||!Number.isFinite(item.sizeM)||item.sizeM<=0||item.sizeM*.5>cfg.maxRadiusM){
      skipped.push(item?.id);continue
    }
    const options=spots.filter(p=>!occupied.has(p.id)&&p.limit*2>=item.sizeM&&(!fixed(item)||p.id===item.socket))
    // Reserve explicit requests, then begin on the approach side below eye-up.
    const order=p=>Math.cos(p.phase-.74)*2-p.tier*.13+rank(item.id+p.id,cfg.tree.seed)%303/303
    options.sort((a,b)=>order(b)-order(a))
    if(!options.length){skipped.push(item.id);continue}
    const slot=options[0]
    occupied.add(slot.id);ids.add(item.id)
    plan.push({item,slot})
  }
  return {plan,skipped}
}
async function ornament(item){
  const group=new T.Group()
  const url=new URL('../'+item.src,import.meta.url)
  if(item.kind==='photo'){
    const map=await new T.TextureLoader().loadAsync(url.href)
    map.colorSpace=T.SRGBColorSpace
    const {width:w,height:h}=map.image,k=item.sizeM/Math.max(w,h)
    const rim=new T.Mesh(new T.BoxGeometry(k*w+.012,k*h+.012,.007),new T.MeshLambertMaterial({color:0xc58938}))
    group.add(rim)
    for(const sign of [1,-1]){
      const panel=new T.Mesh(new T.PlaneGeometry(w*k,h*k),new T.MeshBasicMaterial({map}))
      panel.position.z=.005*sign
      if(sign<0)panel.rotation.y=Math.PI
      group.add(panel)
    }
  }else{
    const response=await fetch(url,{redirect:'error'})
    if(!response.ok)throw Error('Missing ornament')
    const bytes=await response.arrayBuffer()
    if(bytes.byteLength>8*1024*1024)throw Error('Use a small ornament')
    const manager=new T.LoadingManager()
    manager.setURLModifier(path=>{
      if(path.startsWith('blob:')||path.startsWith('data:'))return path
      throw Error('Embed all resources in the GLB')
    })
    const {GLTFLoader}=await import('../lib/loaders/GLTFLoader.js')
    const {scene}=await new GLTFLoader(manager).parseAsync(bytes,'')
    const box=new T.Box3().setFromObject(scene)
    const span=Math.max(...box.getSize(V()).toArray())
    if(!Number.isFinite(span)||span<=0)throw Error('Empty ornament')
    scene.position.sub(box.getCenter(V()))
    group.add(scene);group.scale.setScalar(item.sizeM/span)
  }
  const radius=new T.Box3().setFromObject(group).getBoundingSphere(new T.Sphere()).radius
  return {group,radius}
}
export async function hang(root,cfg,tips){
  const {plan,skipped}=placeOrnaments(cfg,tips)
  for(const {item,slot} of plan){
    try{
      const {group,radius}=await ornament(item)
      const max=Math.min(cfg.maxRadiusM,slot.limit)
      if(radius>max)group.scale.multiplyScalar(max/radius)
      const length=.13+Math.min(radius,max)
      group.rotation.y=slot.phase;group.position.fromArray(slot.p);group.position.y-=length
      const cord=new T.Mesh(new T.CylinderGeometry(.003,.003,length,5),new T.MeshLambertMaterial({color:0xd8b674}))
      cord.position.copy(group.position);cord.position.y+=length*.5
      root.add(group,cord)
    }catch{skipped.push(item.id)}
  }
  if(skipped.length)console.warn('Skipped ornament IDs',skipped)
  return skipped
}

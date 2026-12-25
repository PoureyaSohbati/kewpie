// Gives Kewpie's fitted mesh a back, neck and ears that bend. The original
// 23 joints keep their places and numbers, and these are added after them:
// the loin and the ribs between hip and shoulders, the middle of the neck,
// and a soft tip for each ear. Only the coat between the old joints is
// shared out again, along her length. The mesh file doesn't change.
import * as T from '../lib/three.module.min.js'
import {smooth,mix} from './land.js'

export const extra={loin:23,ribs:24,nape:25,tipL:26,tipR:27,count:28}
// Each joint's parent. The front legs hang from the ribs.
export const parents=[-1,24,0,25,3,3,3, 24,7,8,9, 0,11,12,13, 24,15,16,17, 0,19,20,21, 0,23,1,4,5]
const loin=-.085,ribs=.045,soft=.062

export function flexible(meshes){
  const old=meshes[0].skeleton,bones=old.bones.slice()
  const bind=bones.map((b,i)=>new T.Vector3().setFromMatrixPosition(old.boneInverses[i].clone().invert()))
  const at=z=>new T.Vector3().lerpVectors(bind[0],bind[1],(z-bind[0].z)/(bind[1].z-bind[0].z))
  // Her ears fold forward and hang, so the tips are below and outside.
  const tip=(i,s)=>bind[i].clone().add(new T.Vector3(.028*s,-.040,.012))
  bind.push(at(loin),at(ribs),new T.Vector3().lerpVectors(bind[1],bind[3],.5),tip(4,-1),tip(5,1))
  const inverses=old.boneInverses.map(m=>m.clone())
  for(let i=23;i<extra.count;i++){
    const b=new T.Bone()
    b.name=['Loin','Ribs','Nape','EarTip.R','EarTip.L'][i-23]
    bones.push(b)
    inverses.push(new T.Matrix4().makeTranslation(-bind[i].x,-bind[i].y,-bind[i].z))
  }
  for(let i=1;i<extra.count;i++)bones[parents[i]].add(bones[i])
  const neck=bind[3].clone().sub(bind[1]),long=neck.lengthSq()
  const v=new T.Vector3()
  const done=new Map()
  for(const mesh of meshes){
    const geo=mesh.geometry
    if(!done.has(geo.attributes.skinIndex)){
      const at=geo.attributes.skinIndex,w=geo.attributes.skinWeight,p=geo.attributes.position
      const index=new Uint8Array(4*at.count),weight=new Float32Array(4*at.count)
      for(let i=0;i<at.count;i++){
        v.fromBufferAttribute(p,i)
        const slot=[0,1,2,3].map(k=>[at.getComponent(i,k),w.getComponent(i,k)])
        // The biggest share stays in the slot it had. The lip's shader
        // looks for the jaw in the first two.
        const share=(k,parts)=>{
          const total=slot[k][1]
          parts=parts.filter(x=>x[1]>.004).sort((a,b)=>b[1]-a[1])
          slot[k]=[parts[0][0],parts[0][1]*total]
          for(const [bone,part] of parts.slice(1)){
            const same=slot.find(x=>x[0]===bone&&x[1]>0)
            const free=same||slot.find(x=>x[1]===0)
            if(!free){slot[k][1]+=part*total;continue}
            free[0]=bone;free[1]+=part*total
          }
        }
        // A split may put the smaller share back into a later slot under
        // the old joint's name. Split the original influences exactly once.
        const source=slot.map(([bone,amount])=>[bone,amount])
        for(let k=0;k<4;k++){
          const [bone,amount]=source[k]
          if(!amount)continue
          if(bone===0){
            const front=smooth(ribs-soft,ribs+soft,v.z),back=1-smooth(loin-soft,loin+soft,v.z)
            share(k,[[0,back],[extra.ribs,front],[extra.loin,Math.max(0,1-back-front)]])
          }else if(bone===1){
            const up=smooth(.22,.80,v.clone().sub(bind[1]).dot(neck)/long)
            share(k,[[1,1-up],[extra.nape,up]])
          }else if(bone===4||bone===5){
            const low=smooth(.012,.062,bind[bone].y-v.y)
            share(k,[[bone,1-low],[bone===4?extra.tipL:extra.tipR,low]])
          }
        }
        const sum=slot.reduce((a,x)=>a+x[1],0)||1
        slot.forEach(([bone,amount],k)=>{index[4*i+k]=bone;weight[4*i+k]=amount/sum})
      }
      done.set(at,[new T.BufferAttribute(index,4),new T.BufferAttribute(weight,4)])
    }
    const [index,weight]=done.get(geo.attributes.skinIndex)
    geo.setAttribute('skinIndex',index);geo.setAttribute('skinWeight',weight)
  }
  const skeleton=new T.Skeleton(bones,inverses)
  for(const mesh of meshes)mesh.bind(skeleton,mesh.bindMatrix)
  return {skeleton,bind}
}

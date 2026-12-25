// S12–S13 · A palm-sized hinged case. The ribbon Kewpie grasps, the
// inset note and the switch share one moving box in world coordinates.
import * as T from '../lib/three.module.min.js'
import {V,quat} from './shapes.js'
import {clamp,mix,smooth,ramp,rng} from './land.js'
import {addressRows} from './dedication.js'
import {poseHand,restHands} from '../motion/src/motion/expressions.js'

import {caseModel,switchModel} from './wrapping.js'

const finger=poseHand(restHands(),1)[8].clone()
function paper(lines){
  const c=document.createElement('canvas');c.width=1024;c.height=656
  const p=c.getContext('2d')
  // Warm stippled rag paper. Printing stays at a constant contrast
  // even during a burst or a change of colour temperature.
  const fibres=rng(3036)
  const sheet=p.createLinearGradient(0,0,793,626)
  for(const [stop,col] of [[0,'#ebcf9e'],[.19,'#fff0d5'],[.7,'#fff5dd'],[1,'#efd8b3']])sheet.addColorStop(stop,col)
  p.fillStyle=sheet;p.fillRect(0,0,1024,656)
  p.fillStyle='rgba(90,42,9,.085)'
  for(let j=0;j<47000;j++)p.fillRect(1024*fibres(),656*fibres(),1+fibres()*4,1+fibres()*1.7)
  const edge=p.createLinearGradient(0,0,0,656)
  for(const [stop,col] of [[0,'#5e240c42'],[.10,'#73391100'],[.94,'#73391100'],[1,'#60250830']])edge.addColorStop(stop,col)
  p.fillStyle=edge;p.fillRect(0,0,1024,656)
  p.strokeStyle='#bd8548';p.lineWidth=4;p.strokeRect(22,22,980,612)
  p.lineWidth=1.8;p.strokeRect(32,32,960,592)
  p.fillStyle='#793526'
  // Tiny paw impression, with four toes on the paper.
  const oval=(x,y,a,b,r=0)=>{p.beginPath();p.ellipse(x,y,a,b,r,0,Math.PI*2);p.fill()}
  p.save();p.translate(512,81);p.scale(.72,.72);p.rotate(-.19)
  oval(0,13,27,20);oval(-17,20,15,12);oval(17,20,15,12)
  for(const h of [-1,1]){oval(h*15,-23,11,15,.15*h);oval(h*39,-6,10,14,.42*h)}
  p.restore()
  p.save();p.translate(0,-29)
  p.strokeStyle='#cb8b42';p.lineWidth=4
  for(const side of [-1,1]){
    p.beginPath();p.moveTo(512+side*72,110);p.lineTo(512+side*171,110);p.stroke()
    for(let i=0;i<4;i++){
      p.fillStyle=i%2?'#50766a':'#30574d'
      oval(512+side*(99+i*20),101,13,5,-.72*side)
      oval(512+side*(99+i*20),119,13,5,.72*side)
    }
  }
  p.restore()
  p.textAlign='center';p.textBaseline='middle'
  const type=size=>'italic '+size+'px Georgia, "Times New Roman", serif'
  const width=line=>p.measureText(line).width
  const draw=(line,y,size,color)=>{
    p.font=type(size)
    const fit=Math.min(1,884/Math.max(1,width(line)))
    p.font=type(Math.max(54,Math.floor(size*fit)))
    p.fillStyle=color
    p.fillText(line,508,y,884)
  }
  p.font=type(78)
  const address=addressRows(lines[0],width,884)
  const long=address.length===2
  if(long){
    draw(address[0],157,74,'#1a4e42')
    draw(address[1],234,74,'#1a4e42')
  }else draw(address[0],180,101,'#1a4e42')
  draw(lines[1],long?323:295,long?87:105,'#893322')
  draw(lines[2],long?420:408,long?86:96,'#41271f')
  draw(lines[3],long?510:507,long?86:96,'#41271f')
  p.save();p.translate(512,588);p.scale(.72,.72);p.translate(-512,-563)
  p.fillStyle='#b23b2a'
  p.beginPath();p.moveTo(512,589);p.bezierCurveTo(441,547,497,521,512,549)
  p.bezierCurveTo(527,521,583,547,512,589);p.fill()
  p.restore()
  const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace;map.anisotropy=4
  return map
}
function frame(g,width,h){
  const s=g.shore,k=s.stage,t=s.t
  const lift=k==='lift'?smooth(0,.89,t):['ready','push','ocean','show','rest','again'].includes(k)?1:0
  const take=k==='take'?smooth(0,.84,t):g.section>='S13'?1:0
  const show=k==='show'?1-smooth(.08,.81,t):k==='rest'?0:k==='again'?smooth(0,.73,t):1
  const reach=k==='push'?ramp(0,.26,.46,.83,t):0
  const push=k==='push'?ramp(.25,.35,.46,.61,t):0
  const compact=clamp(width/(h*.93),.68,1)
  const z=Math.max(.534,.115+.175/width)
  const position=V(0,-.075-.036*s.open+.018*(1-s.open)-.69*smooth(.23,1,lift),-z)
  const turn=quat(.56+.126*s.open,.018,.013*Math.cos(g.time))
  const handZ=clamp(.094+.123/width,.36,.54)
  const button=V(-Math.min(.083,width*.148),-.041-(1-show)*.59,-handZ)
  return {position,turn,button,take,lift,show,reach,push,compact}
}
export function giftHand(g,i,wrist,q,width,h){
  const s=g.shore
  if(!s||g.section<'S13')return
  const f=frame(g,width,h),side=i?1:-1
  const {position,turn,button,take,lift,show,compact}=f
  const target=V(side*(.129+.019*compact),-.014-.054*compact,.11+.019*compact).applyQuaternion(turn).add(position)
  const open=s.stage==='open'&&i===1?ramp(0,.18,.52,.92,s.t):0
  target.y+=open*.204;target.x-=open*.026;target.z+=open*.026
  // Palms support the case. The left then takes the switch, right points.
  const rot=turn.clone().multiply(quat(-.049,-side*1.711,side*.76))
  if(!i){
    const rest=quat(-.102,.117,-.146)
    const hand=button.clone().sub(V(0,.079,.037).multiplyScalar(compact).applyQuaternion(rest))
    target.lerp(hand,lift);rot.slerp(rest,lift)
  }else{
    // Turn the nail towards the player. Solve back from the same point
    // on the button so the fingertip tracks the cap as it depresses.
    const press=quat(-.628,.12,.753).multiply(quat(0,Math.PI))
    const fingertip=button.clone().add(V(.097*(1-f.reach),-.055*(1-f.reach),.095-.061*f.reach-.011*f.push))
    const hand=fingertip.sub(finger.clone().multiplyScalar(compact).applyQuaternion(press))
    target.lerp(hand,lift);rot.slerp(press,lift)
  }
  const weight=take*show
  wrist.lerp(target,weight);q.slerp(rot,weight)
  return {curl:mix(.034,i?.764:.37,lift),tracking:1-weight,index:i?lift:0}
}
export class Parcel {
  constructor(parent){
    this.root=new T.Group();parent.add(this.root)
    this.case=caseModel()
    this.switch=switchModel()
    this.root.add(this.case.root,this.switch.root)
    const warm=new T.PointLight(0xffad50,.14,1.3,1.34)
    this.warm=warm
    this.root.add(warm)
  }
  update(g,cam,model){
    const s=g.shore
    this.root.visible=!!s&&!g.skyOnly&&!g.creative
    if(!this.root.visible)return
    if(this.card!==g.card){
      const material=this.case.note.material
      material.map?.dispose()
      material.map=paper(g.card.lines)
      material.needsUpdate=true
      this.card=g.card
    }
    const box=this.case.root,button=this.switch.root
    const h=Math.tan(cam.fov*Math.PI/360)
    const f=frame(g,Math.min(1.8,cam.aspect)*h,h)
    const place=(obj,p,q)=>{
      obj.position.copy(p).applyMatrix4(cam.matrixWorld)
      obj.quaternion.copy(cam.quaternion).multiply(q)
    }
    const t=s.t,stage=s.stage
    box.visible=f.lift<1
    button.visible=f.show>0
    if(box.visible){
      // The handle is 14 cm above the centre. Leave just enough give
      // to feel the weight of the case under her jaw.
      const onSand=V(s.gift[0],.066,s.gift[1]),inMouth=g.dog.carry==='gift'
      if(inMouth||g.section==='S12'){
        const w=inMouth?(s.lifted==null?1:smooth(0,.32,g.time-s.lifted)):0
        const orient=quat(.024,Math.PI-g.dog.yaw,(.031+.18*g.dog.pace)*Math.sin(g.time*8.1))
        const target=model.mouth.clone().sub(V(0,model.studio?.132:.14,0).applyQuaternion(orient))
        target.y=Math.max(target.y,.078)
        box.position.lerpVectors(onSand,target,w)
        box.quaternion.copy(quat(0,.69)).slerp(orient,w)
        this.attachment=box.position.clone()
        this.rotation=box.quaternion.clone()
      }else{
        place(box,f.position,f.turn)
        if(stage==='take'&&this.attachment){
          box.position.lerp(this.attachment,1-f.take)
          box.quaternion.slerp(this.rotation,1-f.take)
        }
      }
      this.case.hinge.rotation.x=-1.964*s.open
    }
    if(button.visible){
      const local=f.button.clone().applyMatrix4(cam.matrixWorld)
      const target=cam.quaternion.clone().multiply(quat(.06,.122,-.057))
      if(f.lift<1){
        button.position.copy(V(0,.025,0).applyQuaternion(box.quaternion).add(box.position)).lerp(local,f.lift)
        button.quaternion.copy(box.quaternion).multiply(quat(-Math.PI/2)).slerp(target,f.lift)
      }else{
        button.position.copy(local);button.quaternion.copy(target)
      }
      button.scale.setScalar(mix(1,.744+.19*f.compact,f.lift))
      this.switch.button.position.z=-.0095*f.push
    }
    this.warm.visible=box.visible||button.visible
    this.warm.position.copy(button.position).addScaledVector(V(-.12,.21,.22).applyQuaternion(cam.quaternion),f.take)
    this.warm.intensity=f.take*.295+(1-f.take)*.21
    if(f.take<1)this.warm.position.addScaledVector(V(.25,.36,.36).applyQuaternion(cam.quaternion),1-f.take)
  }
}

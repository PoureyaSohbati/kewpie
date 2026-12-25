// S01 · A wrist, five independent chains, a soft palm pad and nails.
// X follows the knuckles, Y points toward the fingers and Z faces the palm.
import * as T from '../lib/three.module.min.js'
import {V,quat} from './shapes.js'
import {walkingMotion} from './footfalls.js'
import {HandSkin} from './skin.js'
import {clamp,mix,smooth,ramp} from './land.js'
import {restHands,poseHand} from '../motion/src/motion/expressions.js'

const rest=[poseHand(restHands(),0),poseHand(restHands(),1)]
const flip=quat(0,Math.PI)
const across=V(1,0,0),normal=V(0,0,1)
const bend=[0,1.47,2.58,3.41]
const thumb=[-1,1].map(s=>[V(.004*s,.025,.019),V(-.011*s,.023,.008),V(-.018*s,.006,-.003)])

// Bend each segment about the preceding joint, including the thumb.
// Keeping a fingertip the same distance from its knuckle at every curl
// stretches the middle bone and makes the hand look rubbery.
export function fingerPose(side,curl,point=0,oppose=0,relax=0,hand=rest[side].map(()=>V())){
  const src=rest[side],sign=side?1:-1
  for(let i=0;i<src.length;i++)hand[i].copy(src[i])
  if(oppose){
    for(let j=2;j<=4;j++){
      // Opposition brings the thumb pad over the folded middle finger.
      const v=hand[j].sub(src[j-1]),distance=v.length()
      v.lerp(thumb[side][j-2],oppose).setLength(distance).add(hand[j-1])
    }
  }
  for(let k=0;k<4;k++){
    const root=5+4*k,amount=curl*(k===0?1-point:1+.036*k)+relax*(.72+.126*k)
    if(!amount)continue
    for(let n=1;n<=3;n++){
      const j=root+n
      hand[j].sub(src[j-1]).applyAxisAngle(across,amount*bend[n])
        .applyAxisAngle(normal,sign*(1.5-k)*Math.min(.076,.084*amount+.29*relax)).add(hand[j-1])
    }
  }
  return hand
}
export class Palms {
  constructor(camera,lite){
    this.root=new T.Group()
    camera.add(this.root)
    this.skins=[0,1].map(hand=>new HandSkin(this.root,lite,hand))
    this.points=rest.map(hand=>hand.map(()=>V()))
    this.worldPoints=[]
    this.centres=[V(),V()]
    this.grips=[V(),V()]
  }
  update(cam,g,poses,model){
    const r=this.root
    if(model)model.coat.touch.value.w=0
    r.visible=g.playing&&!g.skyOnly
    if(!r.visible)return []
    const brush=smooth(0,.36,g.sweep)*smooth(1.25,.48,g.sweep)
    const inGrass=g.section==='S01'||g.section==='S02'
    const lowered=g.handsDown??(inGrass?0:1)
    const viewH=Math.tan(cam.fov*Math.PI/360)
    const frame=Math.min(1.8,cam.aspect)*viewH
    const compact=clamp(cam.aspect/.93,.68,1)
    const stride=walkingMotion(g)
    const clock=g.time*(g.quiet?.25:1)
    for(let i=0;i<=1;i++){
      const s=poses[i],w=s.weight,side=i?1:-1,k=clock+i*2.7
      const f=clamp((frame-.22)/.77)
      const z=.342+.02*f+Math.sin(k*1.3)*.006+.024*brush-.061*f*(1-lowered)+.019*i
      const x=z*frame*(side*(.55+.091*f*(1-lowered)-.187*brush+.032*Math.sin(k*.86))+.46*g.brushX)
      const y=z*viewH*(-.778-.982*lowered+.13*brush+(.425*i-.126*f)*(1-lowered))+.009*Math.sin(1.18*k)
      // On portrait the camera is wider and the resting hands sit above
      // the oat heads. Reach into the same patch they touch in landscape.
      const part=inGrass?(1-lowered)*smooth(.91,.55,cam.aspect):0
      const wrist=V(x,y-.036*part,-z-.075*part)
      const rot=quat(-.65+.042*Math.sin(k)-.161*f*(1-lowered),-side*(.082+.175*f-.128*i*(1-lowered)),side*(.136+.334*f+.13*brush+.06*f*(1-lowered))).multiply(flip)
      // The hand opposite the landing foot leads. Let tracked hands
      // replace this loose arm swing, and yield to every object socket.
      const freeArms=!g.snow&&g.stroke>1.72
      const strolling=g.walking&&freeArms
      const swing=stride&&freeArms?side*stride.swing:0
      if(stride&&freeArms){
        const guide=inGrass?mix(.29,.85,lowered):1
        const weight=stride.weight*guide
        const reach=swing*guide*(1-.44*Math.abs(stride.right))
        const leading=Math.max(0,reach)**1.36
        const lift=leading*(.043+.018*stride.run)
        // Leave the centre clear. The shorter arm on portrait screens
        // needs a little extra lift to clear the bottom of the frame.
        wrist.x+=side*(.028*weight-.009*reach)*compact
        wrist.y+=compact*(lift+.011*reach-stride.lift*.28)+.176*(1-compact)*leading
        wrist.z-=compact*.049*reach
        rot.multiply(quat(.154*reach,side*.754*weight,-side*.092*reach))
      }
      const tz=clamp(.437+s.z,.29,.63)
      const target=V(s.x*tz*frame,clamp(s.y-.19,-.88,.5)*tz*viewH,-tz)
      wrist.lerp(target,w)
      rot.slerp(flip.clone().multiply(s.q),w)
      const pose=g.poseHand?.(i,wrist,rot,frame,viewH)??{}
      // The left hand brushes the near ear on the same moving head
      // as the eyes. Coordinates stay in metres, even on a tall phone.
      const pair=g.reunion?.together&&g.playtime?.stage==='choose'
      const pet=model&&i===(pair?g.reunion.selected:0)&&(g.section==='S04'||pair)&&model.group.visible&&model.face.head.visible
        ?ramp(.021,.43,1.22,1.699,g.stroke):0
      if(pet)rot.slerp(quat(-.646,.174,-.5).multiply(flip),pet)
      const local=(p)=>p.clone().multiplyScalar(compact).applyQuaternion(rot).add(wrist)
      const at=(a,b,c)=>local(V(a,b,c))
      const curl=pose.curl||0,point=pose.index||0
      const relax=strolling&&!curl ? .198+.047*(stride?.run||0)+.023*swing : 0
      const oppose=pose.oppose??(point*.93+relax*1.77)
      const free=w*(pose.tracking??1)
      const joints=fingerPose(i,curl,point,oppose,relax,this.points[i])
      // The ring socket was authored against the original pinch midpoint.
      // Keep its release point even as the fingers bend around its rim.
      if(g.section==='S05'){
        const tip=rest[i][8].clone().sub(rest[i][5]).applyAxisAngle(across,2.4*curl).add(rest[i][5])
        tip.lerp(s.joints[8],free)
        this.grips[i].copy(local(tip.lerp(rest[i][4].clone().lerp(s.joints[4],free),.5)))
      }
      joints.forEach((p,j)=>{
        if(inGrass&&j>0&&j<=4){
          p.x+=side*.004*j
          p.z-=.0026*j
        }
        if(inGrass&&j>4){
          const digit=Math.floor((j-1)/4)
          const knuckle=rest[i][1+4*digit]
          const reach=p.y-knuckle.y
          p.x-=(digit-2.28)*reach*side*.024
          p.z-=Math.max(0,reach)*(.012+.021*(digit-1))
          const u=clamp(reach/.092)
          p.z+=u*u*(.022+.003*Math.sin(k*1.84+j*.26))-.006*u
          p.y-=u*u*.012
        }
        p.lerp(s.joints[j],free).multiplyScalar(compact).applyQuaternion(rot).add(wrist)
      })
      if(pose.loop){
        // Close the inner arc of the index and middle fingers on the rope.
        const socket=joints[6].clone().lerp(joints[10],.61).lerp(joints[8],.45)
        const delta=pose.loop.clone().sub(socket).multiplyScalar(pose.reach)
        wrist.add(delta)
        for(const joint of joints)joint.add(delta)
      }
      if(pet){
        // A small second pass goes from the fold towards the copper cheek.
        // Anchor between the index and middle pads, leaving their lengths
        // and the player's tracked articulation intact.
        const sweep=.5-.5*Math.cos(8.9*(g.stroke-.4))
        const p=V((i?-1:1)*(-.076-.023*sweep),.082-.049*sweep,.061+.014*sweep)
        const target=model.face.head.localToWorld(p).applyMatrix4(cam.matrixWorldInverse)
        const pads=V().lerpVectors(joints[8],joints[12],.5)
        const move=target.sub(pads).multiplyScalar(pet)
        wrist.add(move)
        for(const joint of joints)joint.add(move)
        pads.add(move).applyMatrix4(cam.matrixWorld)
        model.group.worldToLocal(pads)
        model.coat.touch.value.set(pads.x,pads.y,pads.z,pet)
      }
      const edge=V(wrist.x+side*(.084+.062*f)*(1-.56*free),
        Math.min(-viewH*.38,wrist.y-.157-.046*free),wrist.z+.155-.085*free)
      // A prop held high needs an elbow below it. Carry a little of the
      // wrist's axis into the forearm so it never folds back on itself.
      if(g.section>='S13'){
        const support=local(V(0,-.246,0))
        support.y=Math.min(wrist.y-.13,support.y)
        support.z=Math.max(wrist.z+.029,support.z)
        edge.lerp(support,(1-free)*(i?.34:.52))
      }
      this.skins[i].mesh.receiveShadow=inGrass
      this.skins[i].deform(wrist,rot,edge,joints,compact,viewH)
      this.centres[i].copy(at(0,.065,0))
      if(g.section!=='S05')this.grips[i].lerpVectors(joints[4],joints[8],.5)
      this.worldPoints[i*2]=joints[12].clone().applyMatrix4(cam.matrixWorld)
      this.worldPoints[i*2+1]=at(0,.063,0).applyMatrix4(cam.matrixWorld)
    }
    return this.worldPoints
  }
}

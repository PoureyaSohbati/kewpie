// Spatial v1. The first playable frame uses the exact last host pose.
// Michelle is stationary at the opening. No movement from the hub carries
// into the meadow. An ordinary standalone launch starts at her own eyes.
import * as T from '../lib/three.module.min.js'
import {smooth,mix,distance,damp,ramp} from './land.js'
import {walkingMotion} from './footfalls.js'
import {sunAzimuth} from './materials.js'

function blend(camera,previous,t){
  if(t>=1)return
  camera.position.lerp(previous.position,1-t)
  camera.quaternion.slerp(previous.quaternion,1-t)
  const p=camera.projectionMatrix.elements,from=previous.projectionMatrix.elements
  for(let i=0;i<16;i++)p[i]=mix(from[i],p[i],t)
  camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert()
  camera.fov=360/Math.PI*Math.atan(1/p[5])
  camera.aspect=p[5]/p[0]
  camera.near=p[14]/(p[10]-1)
  camera.far=p[14]/(p[10]+1)
  camera.updateMatrixWorld()
}

export function entrance(camera,apply){
  let mode,latest,entry,exit,age,attention,lean=0
  function state(view){
    const next=view?.mode||'play'
    if(next==='play'&&mode!=='play'){
      const space=view?.space||latest
      if(space){
        entry=new T.PerspectiveCamera()
        apply(entry,space)
        age=0
      }
    }
    if(next==='leave'&&mode!=='leave')exit=camera.clone(false)
    if(next!=='leave')exit=null
    if(next!=='play')entry=null
    if(view?.space)latest=view.space
    mode=next
  }
  function draw(g,aspect,dt){
    if(mode!=='play'&&latest){
      apply(camera,latest)
      if(exit)blend(camera,exit,latest.rejoin??1)
      return
    }
    // Relax the lens during the greeting. Feet and eye position stay at
    // their story coordinates, so the hand and the toy keep meeting.
    const hello=g.section==='S03'||g.section==='S04'||g.section==='S05'
    const near=hello&&!g.quiet&&g.dog.visible?smooth(4.9,1.53,distance(g.pos,g.dog.pos)):0
    // Start the focus gently while she recognises Michelle, then
    // hold a little of the return shot while she stretches out. By the
    // first voluntary steps or a manual look, ease back to the walk lens.
    const watch=g.auto&&!g.quiet&&g.section==='S03'?.367*smooth(.04,2.1,g.elapsed):0
    const settle=!g.quiet&&g.section==='S06'&&(g.auto||g.levelAfterSploot)
      ?.66*smooth(2.02,2.98,distance(g.pos,g.dog.pos)):0
    const jump=g.section==='S04'&&g.auto&&g.dog.id==='jump'
    const open=jump&&!g.quiet?ramp(.016,.472,1.056,1.729,g.dog.age):0
    const target=jump?.11*near:Math.max(near,watch,settle)
    attention=mix(attention??target,target,damp(dt,jump?.289:.46))
    // A small bend at the waist when Kewpie stops. Back out before a
    // jump, a live throw or the sploot. Do not displace a tracked hand,
    // the player's path, the camera handed over by the hub or any socket.
    const greet=g.section==='S04'||g.section==='S05'&&['found','keep','notice'].includes(g.fetch)
    const listening=greet&&g.auto&&!g.quiet&&g.dog.id!=='jump'
    const room=smooth(.95,1.31,distance(g.pos,g.dog.pos))
    const aim=listening?near*room:0
    lean=g.quiet?0:mix(lean,aim,damp(dt,aim>lean?.34:.19))
    const close=lean*(1-.79*smooth(.03,.32,g.config.eyeHeight-g.eyeHeight))
    camera.fov=aspect<1?71-14*attention-6*close:58-15*attention-5.8*close
    if((g.land.pass||g.land.firstHill)&&!g.beach&&aspect<.64&&g.walk){
      const frame=smooth(.64,.46,aspect)*smooth(12,5,g.land.radius(...g.pos))
      const wide=Math.min(99,Math.max(71,360/Math.PI*Math.atan(.425/aspect)))
      camera.fov=mix(camera.fov,wide,frame)
    }
    // Keep the backward kick inside a tall screen, even after Come.
    // Only the view has to make room. The dog pushes off where she stood.
    camera.fov+=open*(aspect<1?7:3)
    // Reduced motion uses one wide greeting frame from arrival to fetch.
    // Neither a jump nor a tug triggers a dolly in this mode.
    let quietFrame=0
    if(g.quiet&&hello){
      const settleIn=smooth(4.85,1.75,distance(g.pos,g.dog.pos))
      const toFetch=g.section==='S05'?1-smooth(0,1.6,g.elapsed):1
      quietFrame=settleIn*toFetch
      const wide=Math.min(103,Math.max(89,360/Math.PI*Math.atan(.484/aspect)))
      camera.fov+=quietFrame*(aspect<1?wide-71:15)
    }
    if(g.land.festive&&g.walk&&!g.beach){
      const around=smooth(8,4.36,g.land.radius(...g.pos))
      const wide=Math.min(110,Math.max(81,360/Math.PI*Math.atan(.587/aspect)))
      camera.fov=mix(camera.fov,wide,around)
    }
    let pairJump=0
    if(g.playtime){
      const p=g.playtime
      const choosing=p.stage==='choose'
      const boxes=Math.min(118,Math.max(47,360/Math.PI*Math.atan(.854/aspect)))
      const play=Math.min(100,Math.max(p.kind==='duck'?65:59,360/Math.PI*Math.atan(.481/aspect)))
      const k=choosing?smooth(.03,.85,p.age):p.stage==='take'?1-smooth(.21,1.08,p.t):0
      camera.fov=mix(choosing?camera.fov:play,boxes,k)
      if(p.pairView){
        const peek=1-smooth(2.18,3.55,g.reunion?.age??9)
        const both=Math.min(110,Math.max(50+4*peek,360/Math.PI*Math.atan((.599+.185*peek)/aspect)))
        // Include both dogs through a whole jump. A tall screen already
        // sees enough sky, and reduced motion holds a single wide shot.
        let arc=g.quiet?.9:0
        if(!g.quiet&&g.reunion)for(const d of g.reunion.dogs){
          if(d.id==='jump')arc=Math.max(arc,ramp(0,.425,.86,1.56,d.age))
        }
        pairJump=arc*smooth(73,51,both)*p.pairView
        camera.fov=mix(camera.fov,both,p.pairView)+9*pairJump
      }
    }
    camera.aspect=aspect;camera.near=.024;camera.far=410
    camera.updateProjectionMatrix()
    camera.position.set(g.pos[0],g.height(...g.pos)+g.eyeHeight,g.pos[1])
    // A tall phone crops the west light out of the opening. Frame the
    // sun inside the left edge until the glide turns us towards Kewpie.
    // Leave the path, aim input and spatial handoff in their own frames.
    let framing=.084*quietFrame*smooth(.65,.47,aspect)
    // In portrait, give her nose a little room on the return step.
    if(jump&&!g.quiet)framing+=.078*smooth(.61,.403,aspect)*ramp(1.31,1.807,1.996,2.49,g.dog.age)
    if(g.section==='S01'||g.section==='S02'){
      const t=g.section==='S01'?0:g.elapsed/g.config.driftSeconds
      const remaining=g.quiet?Number(t<.5):1-smooth(.01,.61,t)
      const margin=.68+.114*smooth(1,1.7,aspect)
      const side=Math.atan(margin*aspect*Math.tan(camera.fov*Math.PI/360))
      framing=Math.max(0,g.land.yaw-sunAzimuth-side)*remaining
    }
    const stride=walkingMotion(g)
    if(stride){
      const {lateral,lift,surge}=stride,s=Math.sin(g.yaw),c=Math.cos(g.yaw)
      camera.position.x+=c*lateral+s*surge
      camera.position.z+=s*lateral-c*surge
      camera.position.y+=lift
    }
    camera.position.y-=.15*close
    if(pairJump){
      camera.position.x-=.23*pairJump*Math.sin(g.yaw)
      camera.position.z+=.23*pairJump*Math.cos(g.yaw)
      camera.position.y+=.065*pairJump
    }
    if(open){
      const clearance=Math.max(1.54,Math.min(2.27,.706/(aspect*.78)))
      const back=open*Math.max(0,clearance-distance(g.pos,g.dog.pos))
      camera.position.x-=back*Math.sin(g.yaw)
      camera.position.z+=back*Math.cos(g.yaw)
    }
    if(g.section==='S04'&&!g.quiet&&g.auto&&g.stroke<1.72){
      // Follow the crouch just far enough to put her ear within arm's reach.
      const reach=.222*ramp(0,.56,1.12,1.71,g.stroke)*room
      camera.position.x+=Math.sin(g.yaw)*reach
      camera.position.z-=Math.cos(g.yaw)*reach
      camera.position.y-=.078*reach
      framing-=.237*reach*smooth(.93,.43,aspect)
    }
    camera.rotation.set(g.pitch+.137*pairJump+.094*close+(stride?.nod||0),-g.yaw+framing,stride?.roll||0,'YXZ')
    camera.updateMatrixWorld()
    if(entry){
      const k=g.quiet?1:smooth(0,.68,age)
      blend(camera,entry,k)
      age+=dt
      if(k===1)entry=null
    }
  }
  return {state,draw}
}

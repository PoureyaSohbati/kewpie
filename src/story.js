import {mix,clamp,smooth,between,damp,ramp,wrap,distance} from './land.js'

import {push,landing,jumpEnd} from './jump.js'
import {arrival,greeting,interact} from './greeting.js'
import {startFetch,hold,fetchReview,canDrop,askDrop,askCloser,fetchAction,fetchGesture,fetchLabel,ringHand,fetchStep} from './fetch.js'
import {reachable} from './tug.js'
import {beginWalk,walkCommand,walkStep,walkReview} from './walk.js'
import {movePlayer} from './controls.js'
import {advanceFeet} from './footfalls.js'
import {snowAction,snowCommand,snowGesture,snowHand,snowLabel,snowStep,canScoop,finishSnow} from './snow.js'
import {abandon,disarm,gazeStep,join,liftEyes,lookLabel} from './gaze.js'
import {ashore,shoreStep,shoreAction,shoreReview,shoreGesture,shoreLabel} from './shore.js'
import {giftHand} from './parcel.js'
import {Companion} from './companion.js'
import {Reunion} from './reunion.js'
import {dedication} from './dedication.js'
// Named sections double as deterministic review entry points. No persistent save.
export class Story {
  constructor(land,config,fx,behaviours){
    this.land=land;this.config=config;this.fx=fx
    this.card=dedication(config)
    this.coastReady=false
    this.time=0;this.elapsed=0;this.section='S01'
    this.pos=land.start.slice();this.yaw=land.yaw;this.pitch=-.168
    this.night=0;this.walking=false;this.sweep=2;this.advance=false;this.brushX=0;this.veil=0
    this.handsDown=0;this.playing=false;this.idle=0;this.quiet=false
    this.auto=true;this.ready=false
    this.poseHeight=config.eyeHeight;this.stroke=3;this.stay=false;this.beach=false
    this.crouched=false;this.stance=0
    this.timer=0;this.reach=3;this.throws=0;this.catches=0;this.hand=1
    this.dog=new Companion(land,behaviours)
    if(land.festive)this.reunion=new Reunion(this,behaviours)
    this.dog.end(.05,this)
  }
  address(name){
    const card=dedication(this.config,name)
    if(card.recipient===this.card.recipient)return
    this.card=card
    if(this.shore?.stage==='note')this.fx.note?.(card.text)
  }
  height(x,z){return this.beach?0:this.land.ground(x,z)}
  get canCrouch(){
    return this.walking&&!this.playtime&&!this.skyOnly&&!this.gaze?.assist&&this.section!=='S11'&&this.shore?.stage!=='stars'
  }
  toggleCrouch(){
    if(this.canCrouch)this.crouched=!this.crouched
  }
  get crouch(){return smooth(0,1,this.stance)}
  get eyeHeight(){
    // A scoop, a stroke and a tug set their own absolute reach. Take the
    // lower pose so a second bend never takes us through the ground.
    return Math.min(this.poseHeight,mix(this.config.eyeHeight,this.config.crouchHeight,this.crouch))
  }
  review(id,options={}){
    if(['S12','S13','S14'].includes(id)){shoreReview(this,id,options.gift);return}
    if(['S07','S08','S09','S10','S11'].includes(id)){
      walkReview(this,id,options.bend)
      return
    }
    if(['S05','S06'].includes(id)){
      this.ready=true;this.handsDown=1
      fetchReview(this,id)
      if(id==='S05'&&options.tug){hold(this);this.dog.age=1;this.dog.do('listen');for(let i=0;i<10;i++)this.dog.end(.05,this)}
      return
    }
    if(!['S02','S03','S04'].includes(id))return
    this.ready=true
    this.handsDown=1
    if(id==='S02'){
      this.sweep=0;this.advance=true;return
    }
    this.pos=this.land.clearing.slice()
    this.pitch=-.068;this.dog.visible=true
    if(id==='S04'){
      this.dog.pos=[this.pos[0]+Math.sin(this.yaw)*1.41,this.pos[1]-Math.cos(this.yaw)*1.41]
      this.pitch=-.74
      this.dog.do('listen')
      for(let k=0;k<15;k++)this.dog.end(.05,this)
    }
    this.goto(id)
  }
  command(id){
    if(this.creative||!this.ready||this.section<'S04')return false
    if(id==='stopPlaying')return this.stopPlaying()
    if(this.playtime)return this.playtime.command(id)
    if(id==='cantReach')return askCloser(this)
    if(this.section==='S05'||this.section==='S06'){
      if(id==='leaveIt')return askDrop(this)
      // Wait for a pause in play so a question can't interrupt a catch or release.
      if(id==='tilt'&&(canDrop(this)||['ground','held','done'].includes(this.fetch)))return this.dog.do(id)
      return false
    }
    // Incidental speech or a button press must not restart a sky hold.
    if(this.beach||this.gaze?.hold)return false
    if(this.snow)return snowCommand(this,id)
    // Remember just the newest cue. A second jump, a release from Stay
    // or a new posture must not snap the dog round in mid-air.
    if(this.dog.id==='jump'&&this.dog.age<jumpEnd&&
       ['jump','sit','down','stay','come','letsGo'].includes(id)){
      this.afterJump=id
      return true
    }
    if(this.gaze){
      disarm(this)
      if(!['tilt','pet','leaveIt'].includes(id))abandon(this)
    }
    if(this.walk)return walkCommand(this,id)
    if(this.section==='S04'&&id==='letsGo'&&this.elapsed>4){startFetch(this);return true}
    return interact(this,id)
  }
  poseHand(i,wrist,rotation,frame,h){
    if(this.playtime)return this.playtime.poseHand(i,wrist,rotation,frame,h)
    if(this.tug?.side===i&&this.tugSocket){
      const k=this.tug.k
      wrist.x=mix(wrist.x,this.tugSocket.x+(i?.036:-.036),k)
      wrist.y=mix(wrist.y,this.tugSocket.y-.049,k)
      wrist.z=mix(wrist.z,this.tugSocket.z+.112,k)
      return {curl:.61*k,tracking:1-k}
    }
    if(this.beach&&!this.creative)return giftHand(this,i,wrist,rotation,frame,h)
    if(this.snow)return snowHand(this,i,wrist,rotation,frame,h)
    if(this.section==='S05')return ringHand(this,i,wrist,rotation,frame,h)
    if(i===0&&this.stroke<1.72){
      const t=ramp(0,.45,1.23,1.7,this.stroke)
      wrist.x=mix(wrist.x,-.079+.016*Math.sin(10*this.stroke),t)
      wrist.y=mix(wrist.y,-.043+.018*Math.sin(7*this.stroke),t)
      wrist.z=mix(wrist.z,-.49,t)
      return {curl:.15*t}
    }
  }
  goto(section){
    this.section=section;this.elapsed=0;this.idle=0
    this.fx.section(section)
  }
  begin(tracking=false){
    this.ready=true;this.elapsed=0;this.tracking=tracking
    if(!tracking)this.fx.hint(this.config.mouseLook?'Click to look around. Press Space to brush the grass and begin.':this.config.touch?'Drag through the grass. Tap when you’re ready.':'Drag through the grass. Press Space when you’re ready.',4)
  }
  aim(dx,dy){
    if(!this.ready||this.playtime||this.section==='S02')return
    this.auto=false
    if(dy)this.levelAfterSploot=false
    if(this.gaze)this.gaze.assist=null
    this.yaw+=dx;this.pitch=clamp(this.pitch+dy,-1.5,1.555)
  }
  gesture(event){
    if(!this.ready)return
    if(this.playtime)return this.playtime.gesture(event)
    const {id,values}=event
    if(this.beach&&!this.creative)return shoreGesture(this,event)
    if(this.section==='S05'||this.section==='S06')return fetchGesture(this,event)
    if(this.snow||id==='scoop'&&canScoop(this))return snowGesture(this,event)
    if(id==='brush')this.brushSpeed=clamp(values.speed*.3)
    if((this.section==='S04'||this.walk)&&id==='stroke'&&Math.abs(values.x)<.42&&values.y<.18&&values.speed>.58&&this.stroke>2)this.command('pet')
  }
  action(power=.67,aim=0){
    if(!this.ready)return
    if(this.playtime)return this.playtime.action(power,aim)
    if(this.section==='S01'&&this.sweep>1.35){
      this.sweep=0;this.advance=true;this.fx.hint('');this.fx.sound.puff(2450,.09,1.08)
      return
    }
    if(this.beach&&!this.creative)return shoreAction(this)
    if(this.gaze&&lookLabel(this))return liftEyes(this)
    if(this.snow||canScoop(this))return snowAction(this,this.snow?this.hand:1,power,aim)
    if(this.walk&&this.stay)this.command('letsGo')
    else if(this.section==='S04'||this.walk)this.command('pet')
    if(this.section==='S05'||reachable(this))fetchAction(this,1,power,aim)
  }
  get canStopPlaying(){
    return !!(this.playtime||this.snow||!this.creative&&this.ready&&['S04','S05','S06'].includes(this.section))
  }
  stopPlaying(){
    if(!this.canStopPlaying)return false
    if(this.playtime){this.playtime.leave();return true}
    // A pause can arrive mid-throw, during a jump or with both grips held.
    // Release both ends of the toy before resuming the route.
    this.dog.carry=this.dog.brace=this.dog.leap=this.dog.biteLow=null
    this.goal=this.gait=this.afterJump=this.tug=this.tugSocket=this.shot=this.item=this.grasp=null
    this.auto=this.stay=false
    this.fx.hint('');this.fx.toast('')
    this.poseHeight=this.config.eyeHeight;this.stroke=3
    if(this.snow){finishSnow(this);return true}
    this.fetch='done'
    this.pitch=clamp(this.pitch,-.26,.23)
    if(this.land.pass)this.revealed=true
    this.startWalk();this.fx.unlock()
    return true
  }
  startWalk(){
    beginWalk(this)
  }
  cross(){ashore(this)}
  summit(){
    join(this)
  }
  get label(){
    if(this.playtime)return this.playtime.label
    if(this.beach&&!this.creative)return shoreLabel(this)
    if(this.section==='S05'||reachable(this))return fetchLabel(this)
    if(this.walk&&this.stay)return 'Let’s go'
    if(this.gaze)return lookLabel(this)
    if(this.snow||canScoop(this))return snowLabel(this)
    return this.section==='S01'&&this.ready&&this.sweep>1.35?'Glide forward':
      this.section==='S04'&&!this.dog.overlay&&this.dog.id!=='jump'?'Pet Kewpie':''
  }
  step(dt,controls,elapsed=dt){
    this.time+=dt;this.stroke+=dt
    if(!this.ready)return
    this.elapsed+=dt
    if(!this.creative){
      this.dog.begin(dt)
      this.reunion?.begin(dt,this)
    }
    if(this.playtime){
      this.playtime.step(dt)
      this.reunion?.end(dt,this)
      this.dog.end(dt,this)
      this.paws(dt)
      return
    }
    if(this.afterJump){
      if(this.dog.id!=='jump')this.afterJump=null
      else if(this.dog.age>=jumpEnd){
        const cue=this.afterJump
        this.afterJump=null
        this.command(cue)
      }
    }
    if(!this.canCrouch)this.crouched=false
    this.stance=this.quiet?Number(this.crouched):clamp(this.stance+(this.crouched?dt:-dt)/this.config.crouchSeconds)
    if(this.walking)movePlayer(this,dt,controls)
    this.sweep+=dt
    this.brushX=mix(this.brushX,0,damp(dt,.25))
    this.brushSpeed=Math.max(ramp(0,.18,.55,1.2,this.sweep),mix(this.brushSpeed||0,0,damp(dt,.13)))
    if(this.creative)return this.creative(this,dt)
    if(this.section==='S01'){
      if(this.sweep>=1.16&&this.advance||this.tracking&&this.elapsed>9){
        this.goto('S02');this.startYaw=this.yaw;this.startPitch=this.pitch
      }
    }else if(this.section==='S02'){
      const t=this.elapsed/this.config.driftSeconds,k=smooth(0,1,t)
      this.veil=this.quiet?ramp(.34,.49,.51,.66,t):0
      const f=this.quiet?Number(t>.5):k
      const next=between(this.land.start,this.land.clearing,f)
      // The guided walk follows the same curve, with no steering. In
      // reduced motion the fade jumps the full distance in one frame.
      if(!this.quiet)advanceFeet(this,next,distance(this.pos,next),dt)
      this.pos=next
      this.yaw=this.startYaw+wrap(this.land.yaw-this.startYaw)*f
      this.pitch=mix(this.startPitch,-.066,this.quiet?f:smooth(.18,.88,t))
      this.handsDown=smooth(.45,.88,t)
      this.dog.visible=t>.64
      this.brushSpeed=.66*Math.sin(Math.PI*f)
      if(t>=1){
        this.pos=this.land.clearing.slice()
        this.gait=null
        this.goto('S03');this.auto=true
      }
    }else if(this.section==='S03')arrival(this,dt)
    else if(this.section==='S04'){
      greeting(this,dt)
      if(this.fx.isAsking())this.elapsed=Math.max(0,this.elapsed-dt)
      if(this.elapsed>=this.config.playSeconds&&this.idle>2&&!this.stay&&!this.fx.isAsking())startFetch(this)
    }else if(this.section==='S05'||this.section==='S06')fetchStep(this,dt)
    else if(this.beach)shoreStep(this,dt)
    else if(this.walk){
      walkStep(this,dt)
      if(this.snow)snowStep(this,dt)
      gazeStep(this,dt,elapsed)
    }
    this.reunion?.end(dt,this)
    this.dog.end(dt,this)
    this.paws(dt)
  }
  paws(dt){
    const d=this.dog
    if(!d.visible||this.silence>.98&&!this.beach)return
    const range=Math.hypot(d.pos[0]-this.pos[0],d.pos[1]-this.pos[1])
    if(d.id==='jump'){
      // The pad scuff on launch and two staggered thumps on landing.
      // Count contacts once, including at low display rates.
      const level=1/(1+range*.31)
      if(d.age>=push&&d.age-dt<push)this.fx.sound.puff(850,.071*level,.15)
      if(d.age>=landing&&d.age-dt<landing){
        this.fx.sound.puff(275,.19*level,.179)
        this.fx.sound.puff(473,.126*level,.152,.052)
      }
      this.foot=null
      return
    }
    if(d.pace>.22){
      const foot=d.landings??Math.floor(d.stride*4)
      if(this.foot!==foot){
        this.fx.sound.puff(347+(foot%2)*250,.15/(1+range*.31),.147)
        this.foot=foot
      }
    }else{
      this.foot=null
      if(range<2.8&&d.pose.jaw>.55&&(this.time-(this.pantAt||0))>.61){
        this.fx.sound.puff(1570,.022,.295)
        this.pantAt=this.time
      }
    }
  }
}

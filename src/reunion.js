// The present is the only reveal trigger. Kira has her own Companion, feet,
// pose clock and steering state, even while the other dog holds the toy.
import {Companion} from './companion.js'
import {along,bearing,between,clamp,curve,distance,mix,smooth,wrap} from './land.js'
import {routeTo} from './paths.js'
import {jumpEnd} from './jump.js'

function route(points){
  const path=curve(points,12),s=[0]
  for(let i=1;i<path.length;i++)s.push(s[i-1]+distance(path[i-1],path[i]))
  return t=>{
    const d=clamp(t)*s.at(-1)
    let i=1
    while(i<s.length-1&&s[i]<d)i++
    return between(path[i-1],path[i],(d-s[i-1])/(s[i]-s[i-1]))
  }
}

export class Reunion {
  constructor(g,table){
    const l=g.land
    this.kewpie=g.dog
    this.kira=new Companion(l,table,'Kira')
    this.dogs=[this.kewpie,this.kira]
    this.front=bearing(l.at(l.end),l.tree)
    this.at=(x,z)=>along(along(l.tree,this.front,-z),this.front+Math.PI/2,x)
    this.spots=[this.at(-.455,2.46),this.at(.455,2.46)]
    this.wings=[this.at(-1.62,1.05),this.at(1.62,1.05)]
    this.camera=this.at(0,4.14)
    this.approach=route([[0,-1.65],[.93,-1.47],[1.56,-.84],[1.8,.22],
      [1.65,1.19],[1.2,1.94],[.78,2.35],[.455,2.46]].map(([x,z])=>this.at(x,z)))
    const k=this.kira
    k.pos=this.approach(0)
    k.targetYaw=k.yaw=bearing(k.pos,this.approach(.03))
    k.do('sit')
    k.end(.05,g)
    this.met=false
    this.selected=0
    this.age=0
    this.routes=new Map()
  }
  get together(){return this.met&&this.age>=this.duration}
  open(p,i){
    this.unlocked=i
    if(this.met)return
    this.met=true
    this.age=p.age-p.openedAt
    this.duration=p.g.quiet?2.55:3.93
    this.kira.do('come')
  }
  begin(dt,g){
    if(!this.met)return
    this.age+=dt
    const k=this.kira
    if(g.beach){k.visible=false;return}
    if(g.dog===k)this.kewpie.begin(dt)
    if(this.age>.46){
      k.visible=true
      if(g.dog!==k)k.begin(dt)
      if(!this.arrived){
        const t=clamp((this.age-.46)/(g.quiet?1.64:2.87))
        // Accelerate out of the back boughs and ease down to a walk.
        const u=t-.68*Math.sin(2*Math.PI*t)/(2*Math.PI)
        k.move(this.approach(u),dt)
        if(t>.81)k.face(g.pos)
        if(t>=1){
          this.arrived=true
          k.do('listen')
          k.glad=1
          k.hello=g.playtime?.stage==='choose'
          if(g.playtime?.stage==='choose'&&!g.quiet)g.fx.sound.bark?.({volume:.15,pitch:1.16})
        }
      }
    }
  }
  // Secondary steering is deliberately separate from the active dog's
  // walk, fetch and snow routes. In particular she cannot claim a catch.
  settle(g,d,point,dt,speed,pose='listen'){
    if(d.id==='jump'&&d.age<jumpEnd)return
    if(distance(d.pos,point)>.054){
      if(d.id!=='come')d.do('come')
      let r=this.routes.get(d)
      if(!r||r.goal!==point||!r.path.length||r.until<g.time){
        r={goal:point,path:routeTo(g.land,d.pos,point),until:g.time+.72}
        this.routes.set(d,r)
      }
      if(d.chase(r.path[0]||point,speed,dt,.046))r.path.shift()
      return
    }
    this.routes.delete(d)
    if(d.id==='come'||d.id==='jump'||d.id==='gaze'||d.id==='fetch'||d.id==='sniff')d.do(pose)
    d.face(g.pos)
  }
  returnToTree(p){
    // The clearing is on Kewpie's side. Kira loops around her on the
    // way back, even if a throw was interrupted far from the player.
    const d=this.kira.pos
    if(distance(d,this.spots[0])<distance(d,this.spots[1]))p.bend=this.at(.02,3.24)
  }
  // Once the lid has lifted, pull back to make room for both dogs.
  frame(p,dt){
    const g=p.g
    if(!this.met||this.age<.43)return false
    const meet=g.quiet?1:smooth(.43,2.02,this.age)
    const returning=p.returnView
    const k=returning?(g.quiet?1:smooth(0,1.14,p.t)):meet
    const from=returning||{pos:p.seat,yaw:p.front,pitch:-.526,height:.78}
    g.pos=between(from.pos,this.camera,k)
    g.yaw=from.yaw+wrap(this.front-from.yaw)*k
    const close=g.quiet?1:smooth(2.13,3.62,this.age)
    g.pitch=mix(from.pitch,mix(-.158,-.267,close),k)
    g.poseHeight=mix(from.height,mix(.77,.89,close),k)
    p.pairView=k
    if(this.age>.93){
      const away=distance(this.kewpie.pos,this.spots[0])
      this.settle(g,this.kewpie,this.spots[0],dt,mix(1.66,5.65,smooth(2.1,4.9,away)))
    }else this.kewpie.face(g.pos)
    if(this.arrived){
      if(p.bend&&distance(this.kira.pos,p.bend)<.29)p.bend=null
      const target=p.bend||this.spots[1]
      const speed=mix(2.48,5.65,smooth(1.9,4.3,distance(this.kira.pos,target)))
      this.settle(g,this.kira,target,dt,speed)
    }
    // Tapping a waiting dog from the walk brings her back first. A pet
    // starts only when the dog is close enough for the hand to reach.
    if(this.pendingTrick&&this.inReach(p)){
      const id=this.pendingTrick
      this.pendingTrick=null
      this.trick(g,id)
    }
    return true
  }
  inReach(p){
    const d=this.dogs[this.selected]
    return this.together&&(!p.returnView||p.t>=.92)&&
      distance(d.pos,this.spots[this.selected])<.09&&d.pace<.2
  }
  choose(g,index){
    if(!this.together||g.playtime?.stage!=='choose'||!this.dogs[index])return false
    if(this.selected!==index){g.stroke=3;this.pendingTrick=null}
    this.selected=index
    g.dog=this.dogs[index]
    return true
  }
  trick(g,id,index=this.selected){
    if(!this.choose(g,index))return false
    const d=g.dog
    if(!['sit','down','tilt','pet','jump','come','listen'].includes(id))return false
    if(d.id==='jump'&&d.age<jumpEnd)return false
    if(!this.inReach(g.playtime)){
      this.pendingTrick=id
      return true
    }
    if(id==='pet'){
      g.stroke=0
      d.glad=.9
      g.fx.sound.puff(570,.037,.18)
    }
    return d.do(id==='come'?'listen':id)
  }
  end(dt,g){
    if(!this.met)return
    const other=g.dog===this.kira?this.kewpie:this.kira
    if(g.beach){this.kira.visible=false;return}
    if(!other.visible)return
    if(this.arrived&&g.playtime?.stage!=='choose'){
      const wing=this.wings[other===this.kira?1:0]
      this.settle(g,other,wing,dt,2.15,'sit')
      if(other.id==='listen'&&other.age>1.15&&distance(other.pos,wing)<.09)other.do('sit')
    }
    other.end(dt,g)
    if(other.pace>.28&&distance(other.pos,g.pos)<6){
      const beat=other.landings??Math.floor(other.stride*4)
      if(this.lastFoot!==beat&&!g.quiet)g.fx.sound.puff(450+(beat%2)*183,.049,.132)
      this.lastFoot=beat
    }else this.lastFoot=null
  }
  leave(g){
    if(g.dog===this.kira)this.kira.do('come')
    g.dog=this.kewpie
    this.selected=0
    this.pendingTrick=null
    this.routes.clear()
  }
}

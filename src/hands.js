// Motion hands v1 in, filtered poses and configured gesture edges out.
// No world, UI or permission dependencies. No camera images reach this module.
import {Quaternion} from '../lib/three.core.min.js'
import {handPoints,poseHand,restHands} from '../motion/src/motion/expressions.js'
import {clamp,damp,mix} from './land.js'
const compare={'>':(x,n)=>x>n,'>=':(x,n)=>x>=n,'<':(x,n)=>x<n,'<=':(x,n)=>x<=n,'==':(x,n)=>x===n}
const matches=(rules,features)=>rules.every(([key,op,x])=>compare[op]?.(features[key],x))
export class GestureTable {
  constructor(rows){this.rows=rows;this.states=new Map()}
  reset(){this.states.clear()}
  test(hands,side,t,values,emit){
    for(const rule of this.rows){
      if(rule.hands!==hands)continue
      const id=side+'-'+rule.id,s=this.states.get(id)||{last:-Infinity,latched:false}
      this.states.set(id,s)
      const hit=values&&matches(rule.all,values)&&(!rule.withinMs||(values[rule.id+'Ms']??0)<=rule.withinMs)
      if(!values||(rule.reset?matches(rule.reset,values):!hit))s.latched=false
      if(!hit){s.since=null;continue}
      s.since??=t
      if(t-s.since<(rule.holdMs||0)||t-s.last<(rule.cooldownMs||0))continue
      if(s.latched&&rule.emit!=='continuous')continue
      s.last=t;s.latched=true
      emit({id:rule.id,side,values})
    }
  }
}
const mean=a=>a.reduce((x,y)=>x+y,0)/a.length
function newSide(side){
  return {side,weight:0,valid:false,x:side?.44:-.44,y:-.41,z:0,confidence:0,
    q:new Quaternion(),joints:handPoints(),history:[],seen:-Infinity,poseAt:-Infinity,
    rest:{x:0,y:0,size:0,count:0},closed:false}
}
function valid(a,n){
  if(a[n]<0||a[n]>1||Math.abs(a[n+1])>1.25||Math.abs(a[n+2])>1.25||a[n+3]<.01||a[n+3]>2)return false
  const q=Math.hypot(...a.slice(n+4,n+8))
  if(q<.92||q>1.08)return false
  for(let i=n+8;i<n+68;i+=3){
    const d=Math.hypot(a[i],a[i+1],a[i+2])
    if(d<.8||d>1.2)return false
  }
  return true
}
export class Hands {
  constructor(config,emit=()=>{}){
    this.config=config;this.emit=emit;this.table=new GestureTable(config.gestures)
    this.reset()
  }
  reset(){
    this.sides=[newSide(0),newSide(1)];this.last=-Infinity;this.table.reset()
    this.far=[];this.row=restHands()
  }
  recenter(){for(const s of this.sides)s.rest={x:0,y:0,size:0,count:0}}
  release(s,t){
    s.valid=false;s.confidence=0;s.closed=false;s.low=null;s.history.length=0
    this.table.test(1,s.side,t,null,this.emit)
  }
  read(a,time,now,aspect=1.333){
    if(!Number.isFinite(time)||time<=this.last||!Array.isArray(a)||a.length!==136||!a.every(Number.isFinite))return false
    if(!Number.isFinite(now)||!Number.isFinite(aspect)||aspect<=0)return false
    this.last=time
    const {filter:f,calibration:c}=this.config
    for(const s of this.sides){
      const n=s.side*68
      if(s.valid&&now-s.seen>f.missingGraceMs+50)this.release(s,now)
      if(!valid(a,n)||a[n]<(s.valid?f.minKeepConfidence:f.minEnterConfidence)){
        this.release(s,now);continue
      }
      const gap=clamp(now-s.seen,1,160),first=!s.valid
      const x=-a[n+1],y=a[n+2],size=a[n+3],h=s.history,prev=h.at(-1)
      const unit=clamp(size,.09,.52)
      const speed=prev?Math.hypot((x-prev.x)*aspect*.5,(y-prev.y)*.5,(size-prev.size)*1.65)*1000/(gap*unit):0
      const alpha=first?1:damp(gap,mix(f.lowSpeedSmoothingMs,f.fastSmoothingMs,clamp(speed/5)))
      const q=new Quaternion().fromArray(a,n+4).normalize()
      s.q.slerp(q,alpha)
      for(let i=8;i<68;i++)this.row[n+1+i]=mix(this.row[n+1+i],a[n+i],alpha)
      const j=poseHand(this.row,s.side,1,s.joints)
      const curls=[5,9,13,17].map(k=>clamp((.054-(j[k+3].y-j[k].y))/.073))
      const curl=mean(curls),pinchGap=j[4].distanceTo(j[8])/c.palmWidthMetres
      const openness=1-curl
      const base=s.rest
      if(openness>.6&&(!base.count||now-base.first<c.neutralOpenMs)){
        if(!base.count)base.first=now
        const factor=1/++base.count
        for(const [key,v] of Object.entries({x,y,size}))base[key]=mix(base[key],v,factor)
      }
      const scale=base.size||.23
      const reach=clamp(.43+(size/scale-1)*.22,...c.reachMetres)
      const sx=clamp(x-(base.count?.4*(base.x-(s.side?.44:-.44)):0),-1.16,1.16)
      s.x=mix(s.x,sx,alpha);s.y=mix(s.y,y,alpha);s.z=mix(s.z,reach-.43,alpha)
      s.valid=true;s.confidence=a[n];s.seen=now
      const current={x,y,size,t:now,speed}
      h.push(current)
      while(h.length&&now-h[0].t>f.historyMs)h.shift()
      const anchor=h[0]
      const peakSpeed=Math.max(...h.map(p=>p.speed)),sweep=Math.max(...h.map(p=>Math.hypot((x-p.x)*aspect*.5,(y-p.y)*.5,(size-p.size)*1.65)))/unit
      const releaseEdge=!!prev&&s.closed&&pinchGap>.46&&curl<.44
      if(curl>=.55||pinchGap<=.31)s.closed=true
      else if(releaseEdge)s.closed=false
      const normal=j[0].clone().set(0,0,1).applyQuaternion(s.q)
      if(y<-.4&&(!s.low||s.low.y>y||now-s.low.t>470))s.low=current
      if(!s.low||now-s.low.t>470)s.low=null
      const values=s.features={x,y,aspect,size,speed,normal,curl,openness,pinchGap,releaseEdge,peakSpeed,sweep,palmUp:normal.y,
        enteredLowZone:!!s.low,upTravel:s.low?(y-s.low.y)*.5/unit:0,scoopMs:now-(s.low?.t??now),tossMs:now-anchor.t,
        dx:(x-anchor.x)*aspect,dy:y-anchor.y,forward:(size-anchor.size)/unit,
        indexExtended:curls[0]<.2&&mean(curls.slice(1))>.33,
        inwardTravel:(size-Math.min(...h.map(p=>p.size)))/unit}
      this.table.test(1,s.side,now,values,this.emit)
    }
    const [u,v]=this.sides
    if(u.valid&&v.valid){
      const a=u.features,b=v.features
      const sep=Math.hypot((a.x-b.x)*aspect,a.y-b.y)/Math.max(.16,a.size+b.size)
      this.far.push({sep,t:now});this.far=this.far.filter(p=>now-p.t<650)
      this.table.test(2,2,now,{palmSeparation:sep,closingTravel:Math.max(...this.far.map(p=>p.sep))-sep,
        facing:-a.normal.dot(b.normal)},this.emit)
    }else{this.far=[];this.table.test(2,2,now,null,this.emit)}
    return true
  }
  sample(now,dt){
    const f=this.config.filter
    for(const s of this.sides){
      const age=now-s.seen // Keep one brief lost frame visually continuous.
      if(age>f.missingGraceMs&&s.valid)this.release(s,now)
      const target=age<=f.missingGraceMs?1:0
      s.weight=mix(s.weight,target,damp(dt*1000,(target?f.returnBlendMs:f.easeHomeMs)/3.6))
    }
    return this.sides
  }
}

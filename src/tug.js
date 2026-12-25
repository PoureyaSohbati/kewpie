// S05b · The rim stays at her teeth. Releasing a hand yields to Kewpie.
// Saying the release phrase ends the game, even in the middle of a pull.
import {clamp,damp,distance,mix,ramp,smooth} from './land.js'
export function reachable(g){
  if(g.playtime)return g.playtime.tuggable&&g.dog.carry==='duck'
  return g.dog.carry==='ring'&&(g.fetch==='keep'||g.walking&&['found','sploot'].includes(g.fetch))&&distance(g.dog.pos,g.pos)<1.63
}
export function grasp(g,source,side=1,values){
  if(!reachable(g)||g.tug?.active)return false
  if(g.section==='S06')g.goal=null
  g.tug={source,side,active:true,age:0,k:g.tug?.k||0,offset:0,pull:.34,
    base:values&&{x:values.x,y:values.y,size:values.size},lastSeen:g.time}
  g.dog.do('tug')
  g.fx.hint('')
  g.fx.sound.puff(720,.068,.28)
  g.auto=true
  return true
}
export function pull(g,source,sideways,tension){
  const grip=g.tug
  if(!grip?.active||grip.source!==source)return
  grip.offset=clamp(sideways,-1,1)
  grip.pull=clamp(tension)
  grip.lastSeen=g.time
}
export function yieldGrip(g,source){
  const grip=g.tug
  if(grip&&(!source||source===grip.source))grip.active=false
}
export function tugStep(g,dt){
  const t=g.tug,d=g.dog
  if(t?.active&&(!reachable(g)||t.source==='hands'&&g.time-t.lastSeen>.35||t.source==='tap'&&t.age>1.46))yieldGrip(g)
  if(!t&&!reachable(g)){d.brace=null;return}
  if(t){
    t.age+=dt
    // A quick click gives her one answering pull. Holding keeps it going.
    const on=reachable(g)&&(t.active||t.age<.96)
    t.k=mix(t.k,on?1:0,damp(dt,on?.128:.16))
    if(!on&&t.k<.013){
      g.tug=null
      if(d.id==='tug'){d.do(g.playtime||g.fetch==='keep'?'listen':'sploot');d.age=1.2}
    }
  }
  const k=t?.k||0
  if(!reachable(g)){d.brace=null;return}
  const a=t?.age||0
  const rhythm=ramp(.23,.52,.79,1.21,a%1.52)
  const invitation=ramp(1.4,1.93,2.14,2.74,g.timer%5.6)
  const strength=clamp(k*(.34+.37*(t?.pull||0)+.51*rhythm))
  d.brace={amount:strength,k,wag:Math.sin(6.8*a),prone:g.section==='S06'&&g.fetch!=='keep',
    pitch:invitation*.159*(1-k),side:k*((t?.offset||0)*.34+.22*Math.sin(a*5.6))+.12*invitation}
  if(t&&rhythm>.81&&Math.floor(a/1.52)!==t.lastRustle){
    t.lastRustle=Math.floor(a/1.52)
    g.fx.sound.puff(1060,.047,.23)
    g.fx.sound.puff(220,.097,.31,.05,1.9)
  }
}

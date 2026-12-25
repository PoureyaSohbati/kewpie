// S13–S14 · Wall-clock cues are shared by the beach, the sky, Kewpie
// and the captions. A frame that straddles a word still fires it once.
import {along,bearing,clamp,distance,ramp,smooth,wrap} from './land.js'
export const shells=[
  // Burst time, fraction of half-width, elevation, radius, linear RGB.
  [1.34,-.29,.368,.137,[1,.48,.16]],
  [1.95,.38,.331,.118,[.44,.78,1]],
  [2.45,.09,.413,.143,[1,.35,.24]],
  [3.05,-.69,.218,.106,[.95,.61,.3]],
  [3.39,.72,.269,.122,[1,.77,.36]],
  [4.56,-.44,.438,.088,[1,.69,.41]],
  [5.41,.4,.425,.102,[1,.41,.26]],
  [6.85,-.73,.205,.132,[.54,.67,1]],
  [6.67,.154,.44,.097,[1,.67,.27]],
  [7.11,-.42,.398,.148,[1,.54,.21]],
  [7.45,.044,.51,.143,[1,.36,.18]],
  [7.62,.73,.233,.153,[1,.52,.13]],
  [7.77,.402,.414,.126,[1,.88,.62]],
  [8.73,-.32,.417,.163,[1,.36,.22]],
  [9.42,.19,.44,.162,[.52,.75,1]],
  [10.25,.59,.354,.136,[1,.75,.3]],
  [11.33,-.64,.324,.136,[1,.68,.44]],
  [12.08,.04,.473,.111,[1,.58,.34]],
  [13.21,-.42,.404,.14,[.49,.81,1]],
  [13.56,.47,.434,.149,[1,.39,.2]],
  [14.48,-.046,.445,.168,[1,.75,.42]],
  [14.87,.71,.245,.105,[.52,.63,1]],
  [15.12,-.73,.218,.098,[1,.63,.31]]
]
export function stageExtent(g){
  const w=g.frameWidth||.83
  const narrow=w<.56
  const centre=clamp(.192+.39*(g.shore.axis.pitch-.128),.155,.292)
  return {narrow,w,centre}
}
export function firePosition(g,e){
  const {narrow,w,centre}=stageExtent(g)
  const x=e[1]*Math.min(.99,w)
  const y=e[2]+(centre-.157)+(narrow?(Math.abs(e[1])>.63?-.101:.086):0)
  return [x,y,e[3]*Math.min(1.24,w*2.56)]
}
export function launch(g){
  const s=g.shore
  if(s.count>=2||s.stage!=='push')return
  s.count++
  s.stage='show';s.t=0;s.last=-.01;s.axis={pos:g.pos.slice(),yaw:g.yaw,pitch:g.pitch}
  s.spoken=false;s.words=[]
  g.goto('S14')
  g.dog.do('come')
  g.fx.note?.('')
}
export function skipToWords(g){
  const s=g.shore
  if(s?.stage!=='show'||s.t>=g.config.wordSeconds.at(-1))return
  s.last=s.t;s.t=g.config.wordSeconds.at(-1)+.42
  s.skip=true
  skyCues(g)
}
function sitBy(g,dt){
  const d=g.dog,s=g.shore
  const yaw=s.axis.yaw
  const at=along(along(g.pos,yaw,.34),yaw-Math.PI/2,.568)
  if(d.id!=='lean'||distance(d.pos,at)>.87){
    const a=bearing(g.pos,d.pos),turn=wrap(bearing(g.pos,at)-a)
    const next=Math.abs(turn)>.99?along(g.pos,a+clamp(turn,-.78,.78),.89):at
    if(d.id!=='come')d.do('come')
    if(d.chase(next,2.48,dt,.076)&&next===at)d.do('lean')
  }
  if(d.id==='lean')d.targetYaw=yaw+.11
}
export function skyCues(g){
  const s=g.shore,t=s.t,c=g.config
  const sound=g.fx.sound
  const cue=at=>s.last<at&&at<=t
  for(let j=0;j<c.message.length;j++){
    if(!cue(c.wordSeconds[j]))continue
    s.words.push(c.message[j])
    if(j===c.barkWord&&!s.spoken){
      s.spoken=true
      g.dog.do('bark')
      sound.bark()
    }
    g.fx.note?.(s.words.join(' '))
  }
  // Two soft ruffs in the gap after the last shell. Cues use the same
  // clock as the sparks, including after a pause, a skip or a replay.
  for(const bark of c.closingBarks){
    if(cue(c.displaySeconds-bark.beforeEnd)){
      g.dog.do('bark')
      sound.bark(bark)
    }
  }
  const tint=[0,0,0],trails=[]
  for(const e of shells){
    const age=t-e[0]
    if(!s.skip&&!g.quiet&&cue(e[0]-.96))sound.launch?.()
    if(!s.skip&&cue(e[0]+.23))sound.boom?.(e[1],g.quiet)
    if(age<0||age>2.73)continue
    const glow=g.quiet?.16*ramp(0,.48,1.15,2.52,age):(.52+1.52*Math.exp(-age*3.31))*(1-smooth(.78,2.66,age))
    const [x]=firePosition(g,e)
    const light=e[4].map((v,i)=>{tint[i]+=v*glow*.32;return v*glow})
    trails.push([Math.sin(s.axis.yaw+Math.atan(x)),...light])
  }
  if(s.words.length){
    const k=.76*ramp(c.wordSeconds[0],c.wordSeconds.at(-1),c.displaySeconds-3,c.displaySeconds,t)
    trails.push([Math.sin(s.axis.yaw),k,.52*k,.12*k])
    tint[0]+=.14*k;tint[1]+=.061*k;tint[2]+=.02*k
  }
  g.illumination=tint;g.reflections=trails
  s.last=t;s.skip=false
  if(t>=c.displaySeconds){
    s.t=0;s.stage='rest';g.walking=true
    g.illumination=null;g.reflections=null
    g.fx.note?.('')
  }
}
export function displayStep(g,dt){
  sitBy(g,dt)
  if(g.shore.stage==='show')skyCues(g)
}

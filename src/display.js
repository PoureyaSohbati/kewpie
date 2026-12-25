// S13–S14 · Wall-clock cues are shared by the beach, the sky, Kewpie
// and the captions. A frame that straddles a word still fires it once.
import {along,bearing,clamp,distance,ramp,smooth,wrap} from './land.js'
// Expansion and the trailing embers are outside each five-second hold.
// Only slow the outward motion once the whole face is formed. Glints and
// audio keep running on the show clock while the sparks hang in the air.
export const formation=1.2,portraitHold=5
const dissolve=1.55
export const portraitEnd=formation+portraitHold+dissolve
export const breakup=2.11
export function shellTime(seconds){
  if(seconds<=formation)return seconds
  const held=seconds-formation
  if(held<=portraitHold)return formation+(breakup-formation)*held/portraitHold
  return breakup+(4.17-breakup)*(held-portraitHold)/dissolve
}
export const portraits=[
  {at:2.8,asset:'embers',gold:[1,.51,.19],caption:'Golden sparks form Kewpie in her red holiday hat.'},
  {at:10.8,asset:'garden',gold:[.84,.58,1],caption:'Lilac and gold sparks form Kira, her head tilted.'}
]
// One continuous exposure change for the portraits. Return to the
// regular night exposure as the last portrait turns into falling sparks.
export function finale(g){
  const s=g.shore
  if(s?.stage!=='show')return 0
  const last=portraits.at(-1).at
  return ramp(portraits[0].at-1.08,portraits[0].at+.5,last+formation+portraitHold,last+portraitEnd,s.t)
}
export const shells=[
  // Burst time, fraction of half-width, elevation, radius, linear RGB.
  [1.34,-.29,.368,.137,[1,.48,.16]],
  [1.95,.38,.331,.118,[.44,.78,1]],
  [2.45,.09,.413,.143,[1,.35,.24]],
  [18.63,-.69,.218,.106,[.95,.61,.3]],
  [18.97,.72,.269,.122,[1,.77,.36]],
  [19.72,-.44,.438,.088,[1,.69,.41]],
  [20.48,.4,.425,.102,[1,.41,.26]],
  [21.54,.154,.44,.097,[1,.67,.27]],
  [21.72,-.73,.205,.132,[.54,.67,1]],
  [21.98,-.42,.398,.148,[1,.54,.21]],
  [22.32,.044,.51,.143,[1,.36,.18]],
  [22.49,.73,.233,.153,[1,.52,.13]],
  [22.64,.402,.414,.126,[1,.88,.62]],
  [23.18,-.32,.417,.163,[1,.36,.22]],
  [23.6,.58,.373,.12,[.52,.75,1]]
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
  for(const {at,caption} of portraits){
    if(!s.skip&&cue(at+formation))g.fx.note?.(caption)
  }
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
  if(s.words.length&&t<c.displaySeconds){
    const k=.76*ramp(c.wordSeconds[0],c.wordSeconds.at(-1),c.displaySeconds-1.46,c.displaySeconds,t)
    trails.push([Math.sin(s.axis.yaw),k,.52*k,.12*k])
    tint[0]+=.14*k;tint[1]+=.061*k;tint[2]+=.02*k
  }
  for(const {at,gold} of portraits){
    if(!s.skip&&!g.quiet&&cue(at-1.08))sound.launch?.()
    if(!s.skip&&cue(at+.23))sound.boom?.(0,g.quiet)
    if(t<=at||t>=at+portraitEnd)continue
    const age=shellTime(t-at)
    // The shell and muzzle break up on the moving waves below each portrait.
    const flash=g.quiet?.27*ramp(0,.84,1.32,3.5,age):
      ramp(0,.12,.35,3.24,age)*(.76+1.63*Math.exp(-3*age))
    const white=(g.quiet?.46:1)*ramp(.17,1.02,2.64,4.12,age)
    const centre=Math.sin(s.axis.yaw)
    trails.push([centre,2.42*flash+1.69*white,1.16*flash+.83*white,.33*flash+.46*white],
      [centre-.096,.48*white,.09*white,.095*white],
      [centre+.07,.38*white,.24*white,.116*white])
    for(const side of [-1,1])trails.push([centre+side*.231,...gold.map(c=>c*.46*flash)])
    tint[0]+=.37*flash+.123*white
    tint[1]+=.19*flash+.083*white
    tint[2]+=.08*flash+.064*white
  }
  // Six reflection bands fit in the water shader. Discard the oldest,
  // dimming trails first during a volley.
  g.illumination=tint;g.reflections=trails.length>6?trails.slice(-6):trails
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

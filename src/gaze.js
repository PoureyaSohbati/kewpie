// S10–S11 · The whole sky over the summit is a doorway. Kewpie can
// settle beside the player independently of their three-second look.
import {along,bearing,clamp,distance,mix,smooth} from './land.js'
import {navigate} from './walk.js'

const deg=Math.PI/180,skyPitch=50*deg
export function lookSpot(g){
  if(g.land.pass||g.land.firstHill){
    // Stand beside the parcels at the depth of the trunk. Even a narrow
    // phone can then frame both the dog and the top bow from the path.
    const toTrail=bearing(g.land.tree,g.land.at(g.land.end))
    if(g.land.festive){
      const side=along(g.land.tree,toTrail+Math.PI/2,1.58)
      return g.land.slide(along(side,toTrail,.1),.39)
    }
    const side=along(g.land.tree,toTrail+Math.PI/2,1.08)
    return g.land.slide(along(side,toTrail,.25),.4)
  }
  const centre=bearing(g.pos,g.land.tree)
  // Sit a step ahead on the shade line. Leave a clear upward view.
  const forward=g.land.radius(...g.pos)<3?g.yaw:centre
  const offset=clamp((g.frameWidth||.45)*.195,.045,.156)
  return g.land.slide(along(g.pos,forward-offset,2.39),.4)
}
export function join(g){
  if(g.gaze||g.stay||g.snow||g.beach)return
  g.walk.route=null
  g.walk.index=g.land.stops.length
  g.gaze={phase:'near',target:lookSpot(g),player:g.pos.slice(),time:0,hold:0}
  g.targetNight=1
  g.dog.do('come')
  g.goto('S10')
}
export function disarm(g,fade=true){
  const v=g.gaze
  if(!v)return
  v.hold=0;v.assist=null
  if(fade&&g.section==='S11')g.goto('S10')
  g.skyOnly=false
}
export function abandon(g){
  disarm(g)
  g.gaze=null
  g.walk.mode='summit';g.walk.time=0
  g.goto('S08')
}
export function lookLabel(g){
  const v=g.gaze
  return v?.phase==='sat'&&v.time>6.2&&!v.assist&&g.section==='S10'?'Look up':''
}
export function liftEyes(g){
  if(!lookLabel(g))return
  g.goal=null
  const v=g.gaze
  v.assist={t:0,from:g.pitch}
}

// Use active view time for this hold. The capped physics step can run
// slower than real time on a phone or when rendering a dense map.
export function gazeStep(g,dt,elapsed=dt){
  const here=g.land.radius(...g.pos)
  if(!g.gaze&&here<=(g.land.pass||g.land.firstHill?5.17:8.94)&&g.pitch>=skyPitch&&!g.snow){
    // Looking up at the tree also works during a trick or a Stay.
    g.stay=false
    g.walk.mode='summit'
    join(g)
  }
  const v=g.gaze,d=g.dog
  if(!v){
    g.silence=Math.max(0,(g.silence||0)-dt*.88)
    g.skyBlend=Math.max(0,(g.skyBlend||0)-dt*1.64)
    return
  }
  if(here>(g.land.pass||g.land.firstHill?6.25:9.61)){abandon(g);return}
  v.time+=dt
  if(distance(v.player,g.pos)>1.19){
    v.target=lookSpot(g);v.player=g.pos.slice();v.phase='near'
    g.walk.route=null
    d.do('come')
  }
  if(v.phase==='near'){
    g.silence=Math.max(0,(g.silence||0)-dt*.88)
    if(navigate(g,v.target,2.62,dt,.12)&&g.speed<.21){
      v.phase='sat';v.time=0;d.do('gaze')
      d.targetYaw=g.land.pass||g.land.firstHill?bearing(d.pos,g.land.tree)+.32:bearing(d.pos,g.pos)-1.14
    }
  }else g.silence=smooth(.72,3.55,v.time)
  if(g.night>.995)g.night=1
  if(v.assist){
    const a=v.assist
    a.t+=dt
    g.pitch=mix(a.from,87*deg,smooth(0,g.quiet?.4:1.57,a.t))
  }
  if(g.pitch>=skyPitch&&elapsed>0){
    if(!v.hold)g.goto('S11')
    // Never credit a long frame that preceded the upward glance.
    v.hold+=v.hold?elapsed:Math.min(dt,elapsed)
  }else if(v.hold)disarm(g)

  // Hide the ground completely before exchanging the two landscapes.
  const progress=v.hold/g.config.holdSeconds
  const blend=smooth(0,.78,progress)
  g.skyBlend=Math.max(blend,(g.skyBlend||0)-dt*1.64)
  g.skyOnly=g.skyBlend===1
  if(progress>=1-1e-9&&g.coastReady)g.cross()
}

import * as T from '../lib/three.module.min.js'
import {softMap} from './shapes.js'
import {ramp} from './land.js'
export function breath(camera){
  const texture=softMap()
  const wisps=Array.from({length:6},(_,i)=>{
    const w=new T.Sprite(new T.SpriteMaterial({map:texture,transparent:true,color:0xe3ecfb,
      depthTest:false,depthWrite:false,opacity:0,rotation:1.3*i}))
    w.renderOrder=20;camera.add(w);return w
  })
  return g=>{
    const phase=(g.time+2.4)%5.3
    for(let i=0;i<wisps.length;i++){
      const w=wisps[i],t=phase-i*.075
      w.visible=g.night>.42&&!g.beach&&g.playing&&g.ready&&!g.skyOnly&&t>=0&&t<=1.94
      if(!w.visible)continue
      // Keep her upward glance clear as the wind and lights settle.
      const still=g.silence||0
      w.material.opacity=ramp(0,.38,.4,1.94,t)*(g.quiet?.023:.065)*(1-.85*still)
      w.scale.set(.106+t*.135,.062+t*.102,1)
      w.position.set(-.013-.048*still-.078*t+.031*Math.sin(i*5+t*1.4),-.10+t*.111-.05*Math.sin(1.77*t+i),-.23-.21*t)
    }
  }
}

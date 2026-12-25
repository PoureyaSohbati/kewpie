// The full contact is the existing chevron sole. Two more moulds show
// how an uneven load leaves only part of that tread in loose snow.
// The templates face uphill (+V), with the big toe on the inside.
import {rng,smooth} from './land.js'
export const bootPrints=['full','toe','heel']

export function loadedSole(ctx,load){
  const toe=load==='toe'
  ctx.save()
  ctx.beginPath()
  ctx.moveTo(38,53)
  ctx.bezierCurveTo(28,22,45,6,59,6)
  ctx.bezierCurveTo(82,4,97,24,94,44)
  ctx.bezierCurveTo(93,53,90,71,87,77)
  ctx.bezierCurveTo(76,81,60,79,49,76)
  ctx.bezierCurveTo(49,69,42,64,38,53)
  ctx.closePath()
  ctx.moveTo(46,85)
  ctx.bezierCurveTo(55,83,74,83,87,85)
  ctx.bezierCurveTo(94,105,86,120,66,120)
  ctx.bezierCurveTo(47,120,41,105,46,85)
  ctx.closePath()
  ctx.fillStyle='white';ctx.fill()
  ctx.clip()
  ctx.lineCap='round';ctx.lineJoin='round'
  function groove(shade,width,...points){
    ctx.strokeStyle=shade;ctx.lineWidth=width
    ctx.beginPath();ctx.moveTo(...points[0])
    for(const point of points.slice(1))ctx.lineTo(...point)
    ctx.stroke()
  }
  // Snow collects between the broad edge lugs. A rolling toe keeps a
  // clean chevron while the heel leaves more of the split tread.
  for(const y of [25,38,51,64]){
    if(toe)groove('#666',4,[45,y-3],[63,y+3],[84,y-4])
    else{
      groove('#777',4.3,[45,y-3],[58,y+2])
      groove('#777',4.3,[68,y+2],[83,y-4])
    }
    groove('#656565',3.2,[33,y+4],[41,y+2])
    groove('#656565',3.2,[88,y+1],[96,y+5])
  }
  groove('#878787',3.3,[48,11],[62,15],[76,11])
  for(const y of [96,107])groove('#616161',4,[45,y-4],[65,y+1],[87,y-4])
  if(!toe)groove('#757575',4,[65,85],[65,115])
  ctx.restore()
}

export function snowPressure(load,x,y,grit){
  const windrow=2*Math.sin(x*.23)+1.4*Math.cos(y*.34+x*.073)+4*(grit-.5)
  if(load==='toe')return 1-.64*smooth(45,110,y+windrow*2-.24*(x-64))
  return .41+.59*smooth(11,83,y+windrow*2+.29*(x-64))
}

// Draw all three before refilling, without an immediate repeat across
// refills. The sequence advances only on real boot contacts in snow.
export class SnowSteps{
  constructor(){
    this.random=rng(251225);this.remaining=[];this.last=-1
  }
  plant(right){
    if(!this.remaining.length){
      const a=this.last<0?0:(this.last+1+Number(this.random()<.5))%3
      let b=(a+1+Number(this.random()<.5))%3
      if(this.first===a&&this.last===3-a-b)b=this.last
      this.first=a
      this.remaining.push(a,b,3-a-b)
    }
    this.last=this.remaining.shift()
    const side=right?1:-1
    return {tile:this.last,side,turn:side*(.028+.061*this.random())}
  }
}

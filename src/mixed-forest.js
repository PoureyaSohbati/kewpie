// Five growth habits in the evening meadow. Width is the whole span of
// the distant crown relative to tree height, including its clear margin.
// The broad oak's lateral forks occupy the last two atlas columns.
import {rng,smooth} from './land.js'
import {sun} from './daylight.js'

export const species=['young','fir','cedar','pine','oak']
export const span={young:.72,fir:.69,cedar:.435,pine:.762,oak:1.47}
export const boughWidth={young:.226,fir:.204,cedar:.13,pine:.257,oak:.429}
export const heights={young:[4.05,6.92],fir:[8,12],cedar:[10,14],pine:[14,17],oak:[6,10]}

export function mixedForest(add){
  const r=rng(95150)
  function plant(x,z,kind,h,priority=false){
    // Leave both sides of the dog's run and the low sun open. The
    // summit and its timed reveal are on the other side of the wood.
    if(z> -28.68&&x<45.51&&z<7.42)return
    if(x>43&&Math.abs(z+x*.375)<3.71+.04*(x-43))return
    // Preserve grazing light on the hands from the tall-grass starting
    // position. Test the width of the crown at the sun ray, not the trunk.
    const reach=Math.abs(sun.z*x-sun.x*z)
    const depth=sun.x*x+sun.z*z
    const margin=kind==='cedar'?.194:kind==='pine'?.29:kind==='oak'?.61:.287
    if(depth>0&&reach<h*margin+.89&&h>depth*.142)return
    const across=Math.abs((x-16)*sun.z-(z+6)*sun.x)
    const along=(x-16)*sun.x+(z+6)*sun.z
    if(along>7&&across<1.76+along*.025&&h>along*.139)return
    const w=boughWidth[kind]*(.89+.21*r())
    add(x,z,h,w,priority,'full',kind)
  }
  // A few old crowns interrupt the skyline. Ponderosas keep high,
  // open limbs. The single low oak spreads out on the western edge.
  for(const [x,z,kind,h] of [
    [10.67,-30.7,'oak',8.46],[12.46,-42.7,'pine',14.67],
    [18.82,-35.62,'cedar',11.4],[25.1,-53.2,'pine',16.4],[27.88,-33.53,'pine',14.31],
    [32.14,-42.73,'cedar',12.08],[45.35,-34.9,'pine',15.33],
    [47.81,-26.34,'cedar',10.43],[53.9,-13.2,'pine',15.12],
    [53.17,-7.73,'cedar',11.72],[46.4,1.2,'pine',14.1],
    [32.04,9.13,'oak',7.39],[24.89,15.1,'cedar',12.4],
    [14.77,12.61,'pine',14.2],
    [13.31,-31.37,'young',5.5],[16.7,-30.05,'young',4.37],
    [17.34,-33.22,'fir',8.3],[22.46,-29.22,'young',4.17],
    [25.7,-30.75,'fir',8.23],[27.7,-29.44,'young',5.46],
    [37.38,-32.09,'young',4.55],[41.35,-30.31,'fir',10.21]
  ])plant(x,z,kind,h,true)
  // Each stand has a sparse fringe and several ages farther in. Eccentric
  // pockets and a second offset belt prevent a straight wall at the edge.
  function stand(cx,cz,rx,rz,n,old){
    const phase=6.28*r()
    for(let j=0;j<n;j++){
      const a=phase+j*2.39996+.33*r(),reach=Math.sqrt(r())
      const x=cx+rx*reach*Math.cos(a),z=cz+rz*reach*Math.sin(a)
      const chance=r()
      const edge=Math.max(-z-28,x-45,z-7)
      const kind=old&&chance<.075?'pine':chance<.242?'cedar':
        reach>.66&&r()<.55||edge<2.42?'young':'fir'
      const [lo,hi]=heights[kind]
      const height=lo+(hi-lo)*r()*(.81+.19*smooth(0,12,edge))
      plant(x,z,kind,height)
    }
  }
  for(const pocket of [
    [10,-35.6,8.4,5.6,21],[21,-33,8.1,6.2,24],[26.4,-37,5,7,14],
    [39.9,-34,5.5,6,15],[46.4,-27,6,5.1,12],[47,-9.3,5,5,13],
    [47.9,.7,4,7.1,16],[38,10.41,9.2,5.1,12],[12,11.7,11.1,6.4,13],
    [5.6,-50,16,11,52],[20,-53,13,11,59],[35,-53,15,9,51],
    [51,-46,10,12,46],[59.2,-33.3,8,8.6,34],[63,-9,7.1,10,37],
    [56,10,10,8.1,36],[29,18,16,8,35],[9,26,15,10,35],
    [21,-75,28,12,65],[52,-67,22,14,73],[76,-43,12,19,61],
    [77,-4,11,19,50],[46,29,15,11,44]
  ])stand(...pocket,pocket[4]>=30)
}

import * as T from '../lib/three.module.min.js'
import {V,quat} from './shapes.js'
import {rng,mix,smooth} from './land.js'
import {filterBatch,filterGround} from './visibility.js'
import {sun} from './materials.js'
import {ridges} from './ridges.js'
import {makeGround,cover} from './ground.js'
import {woodlandFloor} from './woodland-floor.js'
import {grove,crags} from './forest.js'
import {mixedForest} from './mixed-forest.js'
import {PressedGrass} from './pressed-grass.js'
export function landscape(field,land,lite,pressed=new PressedGrass(lite),exhibit){
  const shade=cover(),terrain=makeGround(field,land,lite)
  const plants=grove(field,land,lite,shade),stones=land.pass?null:crags(field,lite)
  if(land.pass){
    // This route supplies its own cliffs and planted layers. Continue
    // the tree line beyond the editable boundary with the sunset grove.
    mixedForest(plants.add)
  }else planLandscape(land,lite,plants,stones,shade)
  const trees=plants.finish(exhibit?.forest)
  stones?.flush();ridges(field,lite)
  woodlandFloor(field,land,lite,shade,trees,pressed)
  exhibit?.plant(field,land,shade)
  if(stones)filterBatch(field,stones,5)
  filterGround(field,terrain)
  return terrain
}

// The local authoring view reads the same seeded layout without building
// gameplay shaders, loading a character or changing the route.
export function planLandscape(land,lite,plants,stones,shade){
  // Preserve the seeded stand and stone layout before checking root placement.
  const r=rng(97658),tile=lite?1.25:.82
  for(let z=-105;z<64;z+=tile)for(let x=-92;x<108;x+=tile){r();r()}
  function tree(x,z,h,w=.23){
    const snowy=land.snow(x,z)>.35
    r()
    for(let i=0;i<4;i++){
      r()
      if(snowy&&i>0){r();r()}
    }
    // The snow line needs an open view to the fir. Leave space for
    // the snow and stones instead of planting miniature spruces.
    let lane=Infinity
    if(snowy&&x<-28&&z<-36&&land.radius(x,z)<28){
      for(const s of [78,83,88,96]){
        const [u,v]=land.at(s),a=-48-u,b=-56-v
        const k=((x-u)*a+(z-v)*b)/(a*a+b*b)
        if(k>.01&&k<1)lane=Math.min(lane,Math.hypot(u+a*k-x,v+b*k-z)/(.74+5.2*k))
      }
    }
    const growth=smooth(.8,1.62,lane)
    if(growth<.52)stones.add(V(x,land.ground(x,z),z),.409,.376,.41,0xe1ecfd)
    // A natural break in the far crowns above the clearing. Keep the
    // rock banks and the route intact. Limit the skyline using rays
    // from the greeting spot so Lite and full frame the same sunset.
    const dx=x-17.32,dz=z+6.5
    const across=-sun.z*dx+sun.x*dz,along=sun.x*dx+sun.z*dz
    const window=smooth(21,26,along)*smooth(2.44,.12,Math.abs(across+.41))*smooth(-25,-29,z)
    const crown=mix(h,Math.min(h,along*.15+.16),window)
    plants.add(x,z,crown*(.111+.889*growth),w+.118*(1-growth))
  }
  const bluffTrees=[]
  const lichen=rng(1705)
  for(const [x,z,d,height] of [...land.banks,...land.screens]){
    const drift=x===land.banks[2][0]&&z===land.banks[2][1]
    const h=drift?2.25:x>11?height*.55:height
    const y=land.ground(x,z),frost=land.snow(x,z)>.34
    shade(x,z,d,h)
    // Along the western ridge break up the skyline with ledges, sloping
    // away from the path. All three shelves share the original footprint.
    if(x< -12&&x> -17){
      const level=.94+.12*lichen()
      stones.add(V(x,y+h*.052,z),d,h*.38,d,0xb1b5ae,quat(0,z*.37,0))
      stones.add(V(x-d*.121,y+h*.34,z),d*.873,h*.41,d*.873,0xbac2b8,quat(0,z*.14,0))
      stones.add(V(x-d*.269,y+h*.665,z),d*.724,h*.46*level,d*.724,0xbeaea4,quat(0,z*.77,0))
      for(let i=0;i<8;i++){
        const a=(i-3.5)*.29+.11*lichen()
        const radial=d*(.72+.237*lichen())
        const u=x+Math.cos(a)*radial,v=z+Math.sin(a)*radial
        if(land.near(u,v).d>2.42)
          bluffTrees.push([u,v,h*(.35+.77*lichen()),.142+.132*lichen()])
      }
    }else if(!drift)stones.add(V(x,y+h*.14,z),d,h*1.09,d,frost?0xdce3f3:0xc2baa0)
    for(let i=0;i<21;i++){
      const a=i*2.4,rad=d*(.54+r()*.29)
      const u=x+Math.sin(a)*rad,v=z+Math.cos(a)*rad
      // Carve the shoulders to the bank that stops the walker. Even the
      // largest displaced rock stays inside the playable collision rim.
      const height=.5+h*(.38+.6*r()),k=Math.min(d-rad,d*(.23+.148*r()))
      const tone=r()>.56?0x9a9966:0xcaaf91
      const step=Math.min(height,1.74+2.33*k)
      if(!drift)stones.add(V(u,y+step*.12,v),k,step*.83,k,frost?0xd4dae5:tone,quat(0,a,0))
      if(i%3===0&&land.near(u,v,3).d>2.25){
        const tall=h+r()*4.6+.87
        tree(u,v,drift?(i===3?3.37:1.09):tall,.15)
      }
    }
  }
  for(let i=0;i<1030;i++){
    const x=r()*150-81,z=r()*120-86
    if(x>-9&&x<46&&z>-28&&z<10)continue
    if(land.radius(x,z)<12||land.near(x,z,4).d<5.5)continue
    if(x<-8&&x>-44&&Math.abs(.63*(x+10)-32.6-z)<6)continue
    const h=3+r()*7.1
    if(x>40&&z> -34&&z<7){
      // The run-in looks out over the valley, between two stands of pine.
      r();for(let j=0;j<4;j++)r()
      plants.add(x,z,h*(.35+.29*Math.abs(Math.cos(x*.68+z*.16))),.227)
    }else tree(x,z,h)
    // Register only the final surviving trunk positions in grove.finish().
  }
  // The older fir below the second bend faces the setting sun. A gap
  // between the two lower crowns leaves a shaft of light in the oats.
  for(const [x,z,h,w,crown] of [
    [4.59,-20.83,11.8,.213,'sweep'], [6.91,-24.8,8.97,.202], [9.84,-24.6,6.6,.212],
    [7.36,-13.04,12.88,.187,'pruned'], [9.53,-9.59,9.49,.193,'open'],
    [12.91,-8.72,10.55,.194,'open'],
    [1.05,6.7,9,.25], [3.6,7.5,11,.19], [24,7.51,8,.225]
  ])plants.add(x,z,h,w,true,crown)
  const roll=rng(7485)
  for(let i=0;i<288;i++){
    const x=45.3+roll()*14,z=roll()*47-38
    const gap=smooth(.84,10.5,Math.abs(z+x*.375))
    const wide=.158+.094*roll()
    plants.add(x,z,(3.65+roll()**1.65*7.27)*(.32+.68*gap),wide)
  }
  for(const group of bluffTrees)plants.add(...group)
  mixedForest(plants.add)
}

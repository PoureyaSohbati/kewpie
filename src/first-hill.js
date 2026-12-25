// The old eight metre hill with the photographic tree. Preserve the
// meadow, the bends and the old endpoint. Continue over the level snow
// just far enough to see the faces at natural scale.
import * as T from '../lib/three.module.min.js'
import {along,bearing,makeLand} from './land.js'
import {treeScale,treeSkirt,decorate} from './christmas.js'
import {assets} from '../map-studio/catalog.js'
import {catalogue,mountMap} from '../map-studio/kit/scene.js'
import {dressSummit} from '../map-studio/summit.js'

export function winterHill(route){
  const turn=bearing(route.waypoints.at(-1),route.tree)
  const porch=along(route.tree,turn,-3.82)
  const land=makeLand({...route,firstHill:true,fir:2.10*treeScale,waypoints:[...route.waypoints,porch]})
  // The old large root and its drift would bury the presents. The trunk
  // and each parcel now have a separate walkable perimeter.
  land.obstacles.at(-1)[2]=.29*treeScale
  land.festive=true
  land.floorShader={
    shade:`if(dusk>.03&&snow>.015){
      vec2 d=ground.xz-vec2(-48.,-56.);
      float r=length(d);
      float contact=smoothstep(.035,.72,r);
      outgoingLight*=mix(.55,1.,contact)*mix(.56,1.,shade.g);
      float crystals=fract(1331.*sin(dot(floor(ground.xz*354.),vec2(12.113,7.17))));
      float gleam=pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),13.);
      outgoingLight+=vec3(.20,.27,.34)*snow*gleam*smoothstep(.986,1.,crystals);
    }`,
    prepare(){}
  }
  return land
}

export function hillSetting(land){
  const turn=bearing(land.at(land.end),land.tree)
  const yaw=turn*180/Math.PI
  const [x,z]=land.tree
  const fir={id:'hill-fir',asset:'bow',x,z,yaw,scale:treeScale,lift:0}
  const parcels=treeSkirt(land.tree,turn,'hill')
  return {fir,parcels}
}

export async function onHill(land,lite,meadow){
  const summit=new T.Group()
  summit.name='First hill'
  const boxes=new T.Group()
  boxes.name='Christmas presents'
  summit.add(boxes)
  const library=catalogue(assets(true,lite))
  decorate(library)
  const {fir,parcels}=hillSetting(land)
  const [lights,wrapped]=await Promise.all([
    dressSummit(summit,library,land,fir),
    mountMap({T,parent:boxes,library,ground:land.ground,
      doc:{items:parcels,layers:[{id:'hill',visible:true}],paths:[]}})
  ])
  return {
    giftBatch:wrapped.batch,
    trim:meadow?.trim,
    plant(field,world,shade){
      meadow?.plant(field,world,shade)
      field.add(summit)
      shade.contact(fir.x,fir.z,.68*fir.scale,.91)
      for(const {x,z,radius} of wrapped.obstacles){
        shade.contact(x,z,radius*1.55,.84)
        world.obstacles.push([x,z,radius])
      }
      world.grid=null
    },
    updateTree(g,h){
      boxes.visible=!!g.revealed&&!g.beach&&!g.skyOnly
      lights(g,h)
    }
  }
}

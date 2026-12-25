// Both finished walks use the same tree skirt. The editable source map,
// the old giant fir and the little trees in the meadow keep their scale.
import {along} from './land.js'
import {recipientName} from './dedication.js'

export const treeScale=2
export const boxDistance=1.34
export const parcels=[
  {name:'CJ',item:'ball',title:'Ball'},
  {name:'Steven',item:'duck',title:'Duck'},
  {name:'Michelle',item:'leash',title:'Leash'}
]

export function parcelFor(name){
  // Accept a first name in a full display name, including C.J. or CJ.
  const first=recipientName(name).toLowerCase().split(' ')[0]
  if(/^c\.?j\.?$/.test(first))return 0
  return parcels.findIndex(p=>p.name.toLowerCase()===first)
}

export function treeSkirt(tree,turn,layer,lift=-.014){
  const yaw=turn*180/Math.PI
  const row=along(tree,turn,-boxDistance)
  const gifts=parcels.map(({name},i)=>{
    const tag=name.toLowerCase()
    const [x,z]=along(row,turn+Math.PI*.5,(i-1)*.391)
    return {asset:'gift-'+tag,id:'parcel-'+tag,x,z,layer,scale:1,
      yaw:yaw+[7,-4,-12][i],lift}
  })
  // Nest the piles around the trunk. The shallow central rows tuck
  // between the side stacks, behind the sweep of all three hinged lids.
  const stacks=[[0,.48,.75,-2],[.803,.516,.8,-91],[-.808,.53,.785,92],
    [.814,-.55,.768,-88],[-.813,-.534,.774,89],
    [.012,-.431,.81,183],[-.025,-.987,.767,177]]
  for(const [i,[across,front,scale,angle]] of stacks.entries()){
    const centre=along(tree,turn,-front)
    const [x,z]=along(centre,turn+Math.PI*.5,across)
    gifts.push({asset:'winter-piles',id:'winter-pile-'+i,x,z,layer,
      yaw:yaw+angle,lift:lift-.008,scale})
  }
  return gifts
}

// Reuse one instanceable ten-box gift pile. Only the three playable gifts
// carry names so a tag seen through the branches always leads to a toy.
export function decorate(library){
  const pile=library.get('gifts')
  library.set('winter-piles',{...pile,id:'winter-piles',radius:.52,load:async()=>{
    const model=await pile.load()
    model.traverse(m=>{
      if(m.isMesh&&/name card|Cotton card|Bright brass|Twisted cord/i.test(m.material.name))m.visible=false
    })
    return model
  }})
}

// Run from the repo with node tests/phone-pad.mjs. The phone controller's buttons, presses and letting go.
import assert from 'node:assert/strict'
import {phonePad} from '../src/phone-pad.js'
const did=[],keys=new Set(),stick=n=>({drive:(...v)=>{did.push([n,...v])}})
let blocked=false
const feed=phonePad({move:stick('move'),look:stick('look'),keys,blocked:()=>blocked,
  resume:()=>did.push('resume'),use:()=>did.push('use'),release:()=>did.push('release'),trick:()=>did.push('trick')})
const none={use:false,run:false,move:false}
const pad=(left,right,b={})=>{did.length=0;feed({op:'input',left,right,buttons:{...none,...b}});return [...did]}
assert.deepEqual(pad([.5,1],[-1,.2]),[['move',.5,1],['look',-1,.2]])
pad([0,1],[0,0],{run:true});assert.ok(keys.has('ShiftLeft'))
pad([0,1],[0,0]);assert.ok(!keys.has('ShiftLeft'),'Run ends with its button')
assert.ok(pad([0,0],[0,0],{use:true}).includes('use'))
assert.ok(!pad([0,0],[0,0],{use:true}).includes('use'),'Held is one press')
assert.ok(pad([0,0],[0,0]).includes('release'))
assert.ok(pad([0,0],[0,0],{move:true}).includes('trick'))
assert.ok(!pad([0,0],[0,0],{move:true}).includes('trick'))
// A question or a pause: nothing moves, and Use answers the pause once.
pad([0,1],[0,0],{use:true,run:true})
blocked=true
assert.deepEqual(pad([0,1],[1,0],{run:true}),['release',['move',0,0],['look',0,0]])
assert.ok(!keys.has('ShiftLeft'))
assert.ok(pad([0,0],[0,0],{use:true}).includes('resume'))
blocked=false
assert.ok(!pad([0,0],[0,0],{use:true}).includes('use'),'The press that resumed does nothing else')
did.length=0;feed({op:'status',connected:false})
assert.deepEqual(did,['release',['move',0,0],['look',0,0]])
console.log('Phone controller: sticks, run, one press each, letting go, and pauses.')

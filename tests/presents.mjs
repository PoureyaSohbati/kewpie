// Run from the repo with node tests/presents.mjs. No network or WebGL required.
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {Story} from '../src/story.js'
import {Playtime,byTree} from '../src/playtime.js'
import {winterHill,hillSetting} from '../src/first-hill.js'
import {distance} from '../src/land.js'
import {parcels} from '../src/christmas.js'
import {grasp,pull,yieldGrip} from '../src/tug.js'
import {boughs,kiraBoughs} from '../src/keepsakes.js'

const config=id=>JSON.parse(readFileSync(new URL('../config/'+id+'.json',import.meta.url)))
const route=config('route'),story=config('story'),behaviours=config('behaviours')
const noop=()=>{}
function tree({step=1/60,quiet=false,direct=true,name='CJ'}={}){
  const l=winterHill(route)
  for(const p of hillSetting(l).parcels)l.obstacles.push([p.x,p.z,p.asset==='winter-piles'?.33:.168])
  const g=new Story(l,story,{section:noop,toast:noop,hint:noop,sound:{puff:noop,bark:noop},isAsking:()=>false},behaviours)
  g.quiet=quiet;g.playerName=name;g.playing=true
  g.review('S11')
  const dog=g.dog
  assert.ok(byTree(g))
  assert.equal(g.openGift,null)
  const p=new Playtime(g,direct)
  const advance=(seconds=1,until=null)=>{
    for(let n=0;n<Math.ceil(seconds/step);n++){
      g.step(step,{})
      assert.equal(g.dog,dog)
      assert.ok([...dog.pos,dog.yaw,dog.pose.pitch,dog.pose.jaw,dog.pose.tilt].every(Number.isFinite))
      if(dog.visible)assert.ok(distance(dog.pos,l.tree)>.6,'inside trunk')
      if(until?.())return
    }
    if(until)assert.fail('Timed out in '+g.playtime?.stage)
  }
  const wait=s=>advance(16,()=>p.stage===s)
  return {g,p,advance,wait}
}
function clean(g){
  assert.equal(g.playtime,null)
  assert.ok(byTree(g))
  assert.ok(!g.dog.brace&&!g.dog.carry&&!g.dog.leap&&!g.dog.biteLow)
  assert.ok(!g.tug&&!g.item&&!g.shot&&!g.grasp)
}

assert.deepEqual(parcels.map(p=>p.name),['CJ','Steven','Michelle'])
assert.equal(kiraBoughs.length,4)
assert.equal(boughs.length,16)
assert.ok(boughs.some(([id])=>id==='puppy'))
// Both sets are batched. A missing node can hide a whole collection.
for(const detail of ['', '-lite']){
  const ids=new Set(),numbers=new Set()
  for(const [name,plan] of [['keepsakes',boughs],['kira-charms',kiraBoughs]]){
    const file=readFileSync(new URL('../art/'+name+detail+'.glb',import.meta.url))
    assert.equal(file.readUInt32LE(8),file.length)
    const doc=JSON.parse(file.toString('utf8',20,20+file.readUInt32LE(12)))
    assert.equal(doc.nodes.length,plan.length)
    assert.equal(doc.images.length,1)
    assert.ok(Number.isInteger(doc.images[0].bufferView))
    for(const {mesh,extras} of doc.nodes){
      assert.equal(doc.meshes[mesh].primitives.length,2)
      assert.ok(plan.some(([id])=>id===extras.id))
      assert.ok(extras.loopAt.every(Number.isFinite))
      ids.add(extras.id);numbers.add(extras.number)
    }
  }
  assert.equal(ids.size,20)
  assert.equal(numbers.size,20)
}

for(const name of ['','Guest','Kira','StevenX','CJ2','Michelle!']){
  const {g,p,advance}=tree({name})
  for(const n of [-1,0,1,2,3])assert.equal(p.choose(n),false)
  advance(6)
  assert.ok(g.openGift===null&&!p.unwrapped)
  assert.equal(p.choose('0'),false)
  assert.equal(g.stopPlaying(),true)
  clean(g)
}

let rounds=0
for(const step of [1/120,1/30,.055])for(const quiet of [false,true]){
  for(const [i,{item}] of parcels.entries())for(const direct of [false,true]){
    const {g,p,advance,wait}=tree({step,quiet,name:['C.J.','Steven','Michelle'][i],direct})
    advance(1.5)
    assert.equal(p.mine,i)
    assert.equal(p.choose((i+1)%3),false)
    assert.equal(g.openGift,null)
    assert.ok(p.choose(i))
    assert.equal(p.choose(i),false)
    advance(.32)
    assert.equal(p.unwrapped,false)
    advance(.5)
    assert.ok(p.unwrapped&&p.canTake)
    assert.equal(g.openGift,i)
    assert.ok(g.command('pet'))
    advance(5,()=>g.dog.overlay?.id==='pet')
    advance(.55)
    assert.ok(g.dog.pose.shut>.8)
    assert.ok(g.command('sit'))
    advance(.8)
    assert.ok(g.dog.pose.sit>.85)
    assert.ok(g.command('listen'))
    assert.ok(g.command('tilt'))
    advance(.77)
    assert.ok(g.dog.pose.tilt>.29)
    advance(1)
    assert.ok(p.choose(i))
    assert.equal(p.kind,item)
    if(item==='ball'){
      wait('ready')
      assert.ok(p.action())
      wait('flight')
      wait('offer')
      assert.equal(g.dog.carry,'ball')
      assert.ok(p.action())
      wait('ready')
    }else if(item==='duck'){
      wait('tug')
      assert.equal(g.dog.carry,'duck')
      assert.ok(grasp(g,'keyboard'))
      pull(g,'keyboard',.43,.75)
      advance(.51)
      assert.ok(g.dog.brace.k>.5)
      yieldGrip(g,'keyboard')
      advance(2.2)
      assert.ok(!g.tug)
    }else{
      wait('scoop')
      assert.ok(p.waste)
      advance(.85)
      assert.equal(p.bag,1)
      assert.ok(p.action())
      wait('clean')
      assert.equal(p.waste,null)
    }
    p.back()
    assert.ok(!p.canTake)
    assert.equal(p.choose(i),false)
    advance(3)
    assert.equal(p.kind,null)
    assert.equal(p.stage,'choose')
    assert.ok(p.unwrapped&&p.canTake)
    assert.ok(p.choose(i))
    advance(.73)
    assert.ok(g.command('stopPlaying'))
    clean(g)
    advance(.4)
    const q=new Playtime(g)
    assert.ok(q.unwrapped)
    assert.ok(g.command('pet'))
    assert.equal(q.pendingTrick,'pet')
    advance(5,()=>g.dog.overlay?.id==='pet')
    assert.ok(q.inReach)
    assert.equal(q.pendingTrick,null)
    advance(2.5)
    assert.ok(g.command('jump'))
    advance(.2)
    assert.equal(q.canTake,false)
    g.stopPlaying()
    clean(g)
    rounds++
  }
}
for(const after of [.01,.35,.68,1.2,2.3,3.71,5]){
  const {g,p,advance}=tree()
  assert.ok(p.choose(0))
  advance(after)
  assert.ok(g.stopPlaying())
  advance(6)
  clean(g)
}
for(const [i,{name}] of parcels.entries()){
  const {g,p,advance,wait}=tree({name})
  p.choose(i)
  advance(5)
  p.choose(i)
  if(i===0){wait('ready');p.action();wait('flight')}
  if(i===1){wait('tug');grasp(g,'hands',1,{x:0,y:0,size:.4})}
  if(i===2){wait('scoop');p.action();advance(.15)}
  assert.ok(g.stopPlaying())
  clean(g)
}
// The lid must close if a profile arrives after the guest has opened a gift.
{
  const {g,p,advance}=tree()
  g.giftsLoading=true
  assert.equal(p.choose(0),false)
  g.giftsLoading=false
  assert.ok(p.choose(0))
  advance(2)
  g.playerName='Michelle'
  advance(.2)
  assert.equal(p.unwrapped,false)
  assert.equal(p.choose(0),false)
  assert.ok(p.choose(2))
  advance(2)
  assert.ok(p.canTake)
  assert.ok(p.choose(2))
  g.stopPlaying()
  clean(g)
}
console.log('Passed '+rounds+' toy rounds, 20 ornaments, Kewpie’s tricks, name checks, interruptions and return visits.')

// Run from the repo with node tests/reunion.mjs. No network or WebGL required.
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
  const r=g.reunion
  assert.ok(byTree(g))
  assert.equal(r.kira.visible,false)
  assert.equal(g.dog,r.kewpie)
  assert.equal(Math.round(distance(r.kira.pos,l.tree)*100),165)
  assert.ok(distance(g.pos,r.kira.pos)>distance(g.pos,l.tree))
  assert.notEqual(r.kira.pose,r.kewpie.pose)
  const p=new Playtime(g,direct)
  const advance=(seconds=1,until=null)=>{
    for(let n=0;n<Math.ceil(seconds/step);n++){
      g.step(step,{})
      for(const d of r.dogs){
        assert.ok([...d.pos,d.yaw,d.pose.pitch,d.pose.jaw,d.pose.tilt].every(Number.isFinite))
        if(d.visible)assert.ok(distance(d.pos,l.tree)>.6,'inside trunk')
      }
      if(r.kira.visible&&g.playtime){
        const sep=distance(r.kira.pos,r.kewpie.pos)
        assert.ok(sep>.57,'dogs crossed paths during '+g.playtime.stage+' at '+sep.toFixed(2)+'m')
      }
      if(until?.())return
    }
    if(until)assert.fail('Timed out in '+g.playtime?.stage+' with '+g.dog.name)
  }
  const wait=s=>advance(16,()=>p.stage===s)
  return {g,r,p,advance,wait}
}
function clean(g){
  assert.equal(g.playtime,null)
  assert.equal(g.dog,g.reunion.kewpie)
  assert.ok(byTree(g))
  for(const d of g.reunion.dogs)assert.ok(!d.brace&&!d.carry&&!d.leap&&!d.biteLow)
  assert.ok(!g.tug&&!g.item&&!g.shot&&!g.grasp)
}

assert.deepEqual(parcels.map(p=>p.name),['CJ','Steven','Michelle'])
assert.equal(kiraBoughs.length,4)
assert.equal(new Set([...boughs,...kiraBoughs].map(b=>b[0])).size,19)

for(const name of ['','Guest','Kira','StevenX','CJ2','Michelle!']){
  const {g,r,p,advance}=tree({name})
  for(const n of [-1,0,1,2,3])assert.equal(p.choose(n),false)
  advance(6)
  assert.ok(!r.met&&!r.kira.visible&&!p.unwrapped)
  assert.equal(p.choose('0'),false)
  assert.equal(r.choose(g,1),false)
  assert.equal(g.stopPlaying(),true)
  clean(g)
}

let rounds=0
for(const step of [1/120,1/30,.055])for(const quiet of [false,true]){
  for(const [i,{item}] of parcels.entries())for(const index of [0,1]){
    const {g,r,p,advance,wait}=tree({step,quiet,name:['C.J.','Steven','Michelle'][i],direct:index===1})
    advance(1.5)
    assert.equal(p.mine,i)
    assert.equal(p.choose((i+1)%3),false)
    assert.ok(!r.met)
    assert.ok(p.choose(i))
    assert.equal(p.choose(i),false)
    advance(.32)
    assert.equal(r.kira.visible,false)
    advance(.5)
    assert.ok(r.kira.visible&&r.met&&!r.together)
    assert.ok(distance(r.kira.pos,r.approach(0))>.08)
    assert.ok(!p.choose(i))
    advance(.6)
    assert.ok(r.kira.pace>.35,'a running entrance should stride, not glide')
    advance(3.4)
    assert.ok(r.together&&p.unwrapped&&r.arrived)
    assert.ok(distance(r.kira.pos,r.spots[1])<.10)
    assert.ok(distance(r.kewpie.pos,r.spots[0])<.12)
    assert.ok(distance(r.kewpie.pos,r.kira.pos)>.77)
    for(const [j,d] of r.dogs.entries()){
      assert.ok(r.trick(g,'pet',j))
      advance(.55)
      assert.equal(g.dog,d)
      assert.equal(d.overlay?.id,'pet')
      assert.ok(d.pose.shut>.8)
      assert.ok(r.trick(g,'sit',j))
      advance(.8)
      assert.ok(d.pose.sit>.85)
      assert.ok(r.trick(g,'listen',j))
    }
    assert.ok(g.command('tilt'))
    advance(.77)
    assert.ok(r.dogs[0].pose.tilt>.29&&r.dogs[1].pose.tilt<-.29)
    advance(1)
    assert.ok(r.choose(g,index))
    assert.ok(p.choose(i))
    assert.equal(p.kind,item)
    assert.equal(g.dog,r.dogs[index])
    assert.ok(!r.choose(g,1-index))
    if(item==='ball'){
      wait('ready')
      assert.ok(p.action())
      wait('flight')
      wait('offer')
      assert.equal(g.dog.carry,'ball')
      assert.equal(r.dogs[1-index].carry,null)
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
    assert.ok(r.together&&r.arrived)
    assert.ok(r.choose(g,1-index))
    assert.equal(g.dog,r.dogs[1-index])
    assert.ok(p.choose(i))
    advance(.73)
    assert.ok(g.command('stopPlaying'))
    clean(g)
    advance(.4)
    assert.ok(r.kira.visible)
    const q=new Playtime(g)
    // A click from outside the group is remembered until her head is near.
    assert.ok(r.trick(g,'pet',1))
    assert.equal(r.pendingTrick,'pet')
    assert.equal(g.dog.overlay,null)
    advance(4,()=>g.dog.overlay?.id==='pet')
    assert.ok(r.inReach(q))
    assert.equal(r.pendingTrick,null)
    advance(2.5)
    assert.ok(r.together&&q.unwrapped)
    assert.ok(r.trick(g,'pet',1))
    g.stopPlaying()
    clean(g)
    rounds++
  }
}
for(const after of [.01,.35,.68,1.2,2.3,3.71,5]){
  const {g,p,r,advance}=tree()
  assert.ok(p.choose(0))
  advance(after)
  assert.ok(g.stopPlaying())
  advance(6)
  clean(g)
  assert.ok(r.arrived&&r.kira.visible)
  g.beach=true
  g.reunion.begin(.02,g);g.reunion.end(.02,g)
  assert.equal(r.kira.visible,false)
}
for(const [i,{name}] of parcels.entries()){
  const {g,p,r,advance,wait}=tree({name})
  p.choose(i)
  advance(5)
  r.choose(g,1)
  p.choose(i)
  if(i===0){wait('ready');p.action();wait('flight')}
  if(i===1){wait('tug');grasp(g,'hands',1,{x:0,y:0,size:.4})}
  if(i===2){wait('scoop');p.action();advance(.15)}
  assert.ok(g.stopPlaying())
  clean(g)
}
console.log('Passed '+rounds+' toy rounds, both dogs, gift checks, interruptions and return visits.')

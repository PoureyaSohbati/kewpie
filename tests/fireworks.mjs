// Run with node --test tests/fireworks.mjs. Exercises the actual beach story.
import assert from 'node:assert/strict'
import test from 'node:test'
import {readFileSync} from 'node:fs'
import {Story} from '../src/story.js'
import {winterHill} from '../src/first-hill.js'
import {lettering} from '../src/letters.js'
import {portraits,skipToWords,formation,portraitHold,portraitEnd,breakup,shellTime,shells,finale} from '../src/display.js'

const data=path=>readFileSync(new URL('../'+path,import.meta.url))
const config=id=>JSON.parse(data('config/'+id+'.json'))
const story=config('story')
function beach(fps,quiet){
  const notes=[],launches=[],booms=[],barks=[]
  const fx={
    section(){},toast(){},hint(){},isAsking:()=>false,
    note(text){if(text)notes.push(text)},
    sound:{
      puff(){},bark(){barks.push(g.shore.t)},
      launch(){launches.push(g.shore.t)},
      boom(side,soft){assert.equal(soft,quiet);booms.push(g.shore.t)}
    }
  }
  const g=new Story(winterHill(config('route')),story,fx,config('behaviours'))
  g.playing=true;g.quiet=quiet
  g.review('S14')
  const until=check=>{
    for(let i=0;i<fps*(story.displaySeconds+4);i++){
      if(check())return
      g.step(Math.min(1/fps,.055),{},1/fps)
      assert.ok(finale(g)>=0&&finale(g)<=1)
      if(g.reflections){
        assert.ok(g.reflections.length<=6)
        assert.ok(g.reflections.every(r=>r.length===4&&r.every(Number.isFinite)))
      }
    }
    assert.fail('Stuck in '+g.shore.stage)
  }
  return {g,notes,launches,booms,barks,until}
}

test('the first two shells each hold a full portrait for five seconds before the words',()=>{
  assert.deepEqual(portraits.map(p=>p.asset),['embers','garden'])
  assert.equal(portraitHold,5)
  assert.equal(shellTime(formation),formation)
  assert.equal(shellTime(formation+5),breakup)
  assert.ok(shellTime(formation+5.001)>breakup)
  assert.ok(shellTime(formation-.001)<formation)
  assert.ok(portraits[0].at+portraitEnd<=portraits[1].at)
  assert.ok(portraits[1].at+portraitEnd<story.wordSeconds[0])
  assert.deepEqual(story.message,['We','RUFF','U!!:'])
  assert.ok(story.displaySeconds-story.wordSeconds.at(-1)>4)
  for(const narrow of [true,false]){
    const {points,width}=lettering(story.message,narrow)
    assert.ok(width>0&&points.length>0)
    assert.ok(points.every(([x,y])=>Math.abs(x)<=width/2+.001&&Number.isFinite(y)))
    assert.deepEqual([...new Set(points.map(p=>p[2]))],[0,1,2])
  }
})

test('the two particle sets are complete and distinct in both quality modes',()=>{
  const [red,black]=portraits.map(p=>data('art/'+p.asset+'.bin'))
  for(const raw of [red,black]){
    assert.equal(raw.length,49152*8)
    let tongue=0,hat=0
    for(let i=0;i<20480*8;i+=8){
      const r=raw[i+4],g=raw[i+5],b=raw[i+6]
      if(r>183&&g<117&&b>88&&b>g*1.04)tongue++
      if(r>191&&g<80&&b<95&&raw.readUInt16LE(i+2)>46000)hat++
    }
    assert.ok(tongue>100,'Both dogs have pink tongues')
    assert.equal(hat>100,raw===red,'Only the first portrait has a red hat')
  }
})

for(const fps of [16,30,60,120])for(const quiet of [false,true]){
  test('Kewpie, Kira and replay at '+fps+' fps'+(quiet?' with reduced motion':''),()=>{
    const {g,notes,launches,booms,barks,until}=beach(fps,quiet)
    for(let round=1;round<=2;round++){
      if(round===2)g.action()
      until(()=>g.label==='Press button')
      notes.length=launches.length=booms.length=barks.length=0
      g.action();g.action()
      until(()=>g.shore.stage==='show')
      assert.equal(g.shore.count,round)
      for(const [i,shot] of portraits.entries()){
        const start=shot.at+formation
        until(()=>g.shore.t>=start)
        assert.equal(notes.at(-1),shot.caption)
        assert.deepEqual(g.shore.words,[])
        until(()=>g.shore.t>=start+2.5)
        assert.equal(finale(g),1)
        assert.match(notes.at(-1),i===0?/Kewpie/:/Kira/)
        assert.ok(g.illumination[0]>0)
        assert.equal(g.reflections.length,5)
        assert.equal(g.reflections.at(-1)[1]>g.reflections.at(-1)[3],i===0)
        assert.ok(booms.some(t=>Math.abs(t-shot.at-.23)<=1/fps+.001))
        if(!quiet)assert.ok(launches.some(t=>Math.abs(t-shot.at+1.08)<=1/fps+.001))
        until(()=>g.shore.t>=start+5-1/fps)
        assert.ok(shellTime(g.shore.t-shot.at)<=breakup+1e-6)
        assert.equal(notes.at(-1),shot.caption)
        assert.deepEqual(g.shore.words,[])
      }
      until(()=>g.shore.stage==='rest')
      assert.deepEqual(notes,[...portraits.map(p=>p.caption),'We','We RUFF','We RUFF U!!:'])
      assert.equal(barks.length,3)
      assert.equal(booms.length,shells.length+2)
      assert.equal(launches.length,quiet?0:booms.length)
      assert.equal(finale(g),0)
      assert.equal(g.reflections,null);assert.equal(g.illumination,null)
      assert.equal(g.label,round===1?'Play again':'')
    }
    g.action();g.step(.05,{})
    assert.equal(g.shore.stage,'rest')
  })
}

test('skipping to the message does not queue skipped portrait sounds or captions',()=>{
  const {g,until,barks,notes,booms}=beach(60,false)
  g.action();until(()=>g.shore.stage==='show')
  notes.length=0 // Ignore the earlier dedication inside the beach parcel.
  skipToWords(g);skipToWords(g)
  assert.equal(notes.at(-1),story.message.join(' '))
  assert.equal(booms.length,0)
  until(()=>g.shore.stage==='rest')
  assert.deepEqual(notes,['We','We RUFF','We RUFF U!!:'])
  assert.equal(barks.length,3)
})

test('a slow device keeps the five-second hold on the show clock',()=>{
  const {g,until}=beach(10,false)
  g.action();until(()=>g.shore.stage==='show')
  for(const portrait of portraits){
    const start=portrait.at+formation
    until(()=>g.shore.t>=start-.00001)
    for(let frame=0;frame<50;frame++){
      const time=shellTime(g.shore.t-portrait.at)
      assert.ok(time>=formation-.00001&&time<breakup)
      g.step(.055,{},.1)
    }
    assert.ok(Math.abs(g.shore.t-start-5)<.00001)
  }
})

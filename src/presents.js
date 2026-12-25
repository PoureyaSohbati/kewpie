import {V} from './shapes.js'
import {Playtime,byTree} from './playtime.js'
import {parcels} from './christmas.js'
import {presentModels} from './present-models.js'
import {grasp,pull,yieldGrip} from './tug.js'

const svg=path=>'<svg viewBox="0 0 24 24" aria-hidden="true">'+path+'</svg>'
const present=svg('<path d="M3 9h18v4H3zM5 13v8h14v-8M12 9v12M12 9C2 10 5 1 9 4l3 5Zm0 0c10 1 7-8 3-5l-3 5Z"/>')
const back=svg('<path d="m10 5-7 7 7 7M3 12h18"/>')
const $=id=>document.getElementById(id)

export function giftsUI({scene,batch,g,cam,canvas,sound,held,enterName,reset,direct,loadVisitor,dogModels}){
  const bar=document.createElement('section')
  bar.id='presents'
  bar.hidden=true
  bar.setAttribute('aria-label','Christmas presents')
  bar.innerHTML=`
    <button id="openPresents" class="primary" aria-keyshortcuts="G" hidden>${present}<span>Find my present</span><kbd>G</kbd></button>
    <div id="toyPlay" hidden>
      <button id="leaveGifts" aria-keyshortcuts="Escape">${back}Stop playing</button>
      <button id="togetherAgain" type="button" aria-keyshortcuts="B" hidden>${back}Both dogs</button>
      <div id="toyNote" aria-live="polite" aria-atomic="true"></div>
      <div id="toyChoices" role="group" aria-label="Your gift">
        <div id="dogCircle" hidden>
          <div id="playmate" role="group" aria-label="Choose a playmate">
            <button data-dog="0" aria-pressed="true" aria-keyshortcuts="ArrowLeft">Kewpie</button>
            <button data-dog="1" aria-pressed="false" aria-keyshortcuts="ArrowRight">Kira</button>
          </div>
          <div id="dogActions" role="group" aria-label="Dog tricks">
            <button data-trick="pet" aria-keyshortcuts="P">${svg('<path d="M12 20.7 3.8 12C-2 5.6 7.6-.7 12 6c4.4-6.7 14-.4 8.2 6Z"/>')}Pet</button>
            <button data-trick="sit" aria-keyshortcuts="S">Sit</button>
            <button data-trick="tilt" aria-keyshortcuts="H">Tilt</button>
            <button data-trick="jump" aria-keyshortcuts="J">Jump</button>
          </div>
        </div>
        <input id="giftName" aria-label="Your name" placeholder="Your first name" type="text" maxlength="96" spellcheck="false" autocomplete="off" enterkeyhint="go">
        <button id="unwrap" type="button" class="primary">${present}<span>Open my box</span></button>
      </div>
    </div>`
  $('overlay').append(bar)
  const opener=$('openPresents'),play=$('toyPlay'),leave=$('leaveGifts'),note=$('toyNote')
  const choices=$('toyChoices'),name=$('giftName'),unwrap=$('unwrap')
  const circle=$('dogCircle'),again=$('togetherAgain')
  const tabs=[...circle.querySelectorAll('[data-dog]')]
  const sit=circle.querySelector('[data-trick="sit"]')
  const r=g.reunion
  let models,pending,point,auto=direct,failed=false,kit
  const focus=()=>canvas.focus({preventScroll:true})
  function prepare(){
    if(!models)g.giftsLoading=true
    if(!kit)kit=presentModels(scene,batch).catch(e=>{kit=null;throw e})
    if(!pending)pending=Promise.all([kit,loadVisitor()]).then(([v])=>{g.giftsLoading=false;failed=false;models=v}).catch(error=>{
      pending=null;failed=true
      console.warn('The toys could not load.',error)
      if(g.playtime)stopPlaying()
      g.fx.toast('The toys couldn’t load. Select Find my present to retry.',5)
    })
    return pending
  }
  function visit(shortcut=false){
    if(g.playtime||!byTree(g)||held())return
    reset()
    $('commands').hidden=true
    name.value=g.playerName||''
    new Playtime(g,shortcut)
    focus()
    if(!models)prepare()
  }
  opener.onclick=()=>{sound.start();visit()}
  function stopPlaying(){
    point=null
    reset()
    g.stopPlaying()
    focus()
  }
  leave.onclick=stopPlaying
  function backToPair(){
    if(held()||!g.playtime?.kind)return
    point=null
    reset()
    g.playtime.back()
    focus()
  }
  again.onclick=backToPair
  function together(id,index=r.selected){
    if(held()||!r.together)return
    sound.start()
    if(!g.playtime)visit()
    if(id==='sit'&&r.dogs[index].id==='sit')id='listen'
    if(id)r.trick(g,id,index)
    else r.choose(g,index)
    focus()
  }
  circle.addEventListener('click',e=>{
    const b=e.target.closest('button')
    if(!b)return
    if(b.dataset.dog)together('',Number(b.dataset.dog))
    else together(b.dataset.trick)
  })
  function grab(i){
    const p=g.playtime
    if(!p||held()||!models)return
    sound.start()
    if(p.choose(i)||g.profileName||p.opened>=0)focus()
    else{name.focus({preventScroll:true});name.select()}
  }
  name.addEventListener('input',()=>{
    if(g.profileName||g.playtime?.opened>=0)return
    enterName(name.value)
    if(g.playtime)g.playtime.noticeUntil=0
  })
  // Keep the name entirely in this scene, including in a sandboxed portal.
  name.addEventListener('keydown',e=>{
    if(e.key==='Enter'&&!e.isComposing){
      e.preventDefault()
      if(!e.repeat)unwrap.click()
    }
  })
  unwrap.onclick=()=>{
    if(!g.playtime||held())return
    if(!name.hidden&&!g.profileName)enterName(name.value)
    grab(g.playtime.mine)
  }
  // Aim by the projected rim and a generous hit region around the toy.
  // This also covers the open holes in the lattice ball and duck handles.
  const pt=V()
  // Project the head and chest of each animated rig, in the same camera
  // as the gift hit test. A tap on one dog can never stroke the other.
  function dogAt(e){
    if(!r?.together||g.playtime&&g.playtime.stage!=='choose'||!g.playtime&&!byTree(g))return -1
    const locked=document.pointerLockElement===canvas
    const x=locked?innerWidth/2:e.clientX,y=locked?innerHeight/2:e.clientY
    const m=innerHeight*.5/Math.tan(cam.fov*Math.PI/360)
    let best=-1,score=1
    for(const [i,d] of dogModels().entries()){
      if(!d?.group.visible)continue
      for(const head of [true,false]){
        pt.copy(head?d.head:d.group.position)
        if(!head)pt.y+=.32
        pt.applyMatrix4(cam.matrixWorldInverse)
        if(pt.z>-.1)continue
        const radius=Math.max(25,-(head?.257:.34)*m/pt.z)
        const dx=x-(innerWidth*.5-pt.x*m/pt.z),dy=y-(innerHeight*.5+pt.y*m/pt.z)
        const s=Math.hypot(dx,dy)/radius
        if(s<score){score=s;best=i}
      }
    }
    return best
  }
  function target(e){
    if(!byTree(g)&&!g.playtime||!models)return -1
    let best=-1,dist=Infinity
    const locked=document.pointerLockElement===canvas
    const x=locked?innerWidth/2:e.clientX,y=locked?innerHeight/2:e.clientY
    const m=innerHeight*.5/Math.tan(cam.fov*Math.PI/360)
    for(const [i,b] of models.boxes.entries()){
      if(g.playtime)pt.copy(b.itemPos)
      else pt.copy(b.node.position).add(V(0,b.h*.57,0))
      pt.applyMatrix4(cam.matrixWorldInverse)
      if(pt.z>-.12)continue
      const radius=Math.max(23,-.211*m/pt.z)
      const dx=x-(innerWidth*.5-pt.x*m/pt.z),dy=y-(innerHeight*.5+pt.y*m/pt.z)
      const score=Math.hypot(dx,(dy>0?.68:.92)*dy)/radius
      if(score<1.02&&score<dist){dist=score;best=i}
    }
    return best
  }
  function stop(e){e.preventDefault();e.stopImmediatePropagation()}
  addEventListener('keydown',e=>{
    if(held()||e.altKey||e.ctrlKey||e.metaKey)return
    const p=g.playtime
    if(p&&e.code==='Escape'){
      stop(e);if(!e.repeat)stopPlaying();return
    }
    if(e.target.matches('input,select,textarea,[contenteditable=true]'))return
    if(!p){
      if(e.code==='KeyG'&&byTree(g)){stop(e);if(!e.repeat){sound.start();visit()}}
      return
    }
    if(e.code==='KeyG'||e.code==='KeyX'){
      stop(e);if(!e.repeat)stopPlaying();return
    }
    if(p.kind&&e.code==='KeyB'){stop(e);if(!e.repeat)backToPair();return}
    if(p.stage==='choose'&&r?.together){
      const trick={KeyP:'pet',KeyH:'tilt',KeyS:'sit',KeyJ:'jump'}[e.code]
      if(trick||e.code==='ArrowLeft'||e.code==='ArrowRight'){
        stop(e)
        if(!e.repeat)together(trick,trick?r.selected:Number(e.code==='ArrowRight'))
        return
      }
    }
    if(p.stage==='choose'&&/^Digit[123]$/.test(e.code)){
      stop(e);if(!e.repeat)grab(Number(e.code.at(-1))-1);return
    }
    if(e.target instanceof HTMLButtonElement&&['Enter','Space'].includes(e.code))return
    if(['Tab','KeyT','Digit6','Digit7'].includes(e.code))return
    stop(e)
    if(e.repeat)return
    if(['Enter','Space','KeyE'].includes(e.code)){
      sound.start()
      if(p.tuggable)grasp(g,'keyboard',p.hand)
      else if(p.stage==='choose')grab(p.mine)
      else p.action()
    }
  },true)
  canvas.addEventListener('pointerdown',e=>{
    if(held()||!e.isPrimary||e.button!==0)return
    const p=g.playtime
    if(!p){
      const index=dogAt(e)
      if(index>=0){stop(e);together('pet',index);return}
      if(target(e)<0)return
      stop(e);sound.start();visit();return
    }
    stop(e);sound.start();focus()
    point={id:e.pointerId,x:e.clientX,y:e.clientY,s:p.stage,game:p,box:target(e),dog:dogAt(e)}
    canvas.setPointerCapture(e.pointerId)
    if(p.tuggable)grasp(g,'toy',p.hand)
  },true)
  canvas.addEventListener('pointermove',e=>{
    if(held())return
    if(g.playtime?.stage==='choose'||byTree(g)){
      const i=target(e)
      canvas.style.cursor=dogAt(e)>=0?'pointer':i<0?'':'grab'
      if(i>=0&&g.playtime)g.playtime.focus=i
    }
    if(!point||point.id!==e.pointerId)return
    stop(e)
    pull(g,'toy',3.2*(e.clientX-point.x)/innerWidth,.36+2.58*(e.clientY-point.y)/innerHeight)
  },true)
  function up(e){
    if(!point||point.id!==e.pointerId)return
    stop(e)
    const tap=point,p=g.playtime
    point=null
    yieldGrip(g,'toy')
    if(!p||held()||e.type!=='pointerup'||tap.game!==p||p.stage!==tap.s||p.tuggable)return
    const dx=e.clientX-tap.x,distance=Math.hypot(dx,e.clientY-tap.y)
    if(tap.s==='choose'){
      if(tap.dog>=0)together('pet',tap.dog)
      else if(tap.box>=0)grab(tap.box)
    }else if(tap.s==='ready')p.action(distance<8?.67:distance*2.8/innerHeight,
      distance<8?(e.clientX/innerWidth-.5)*.58:dx*1.52/innerWidth)
    else if(distance<24)p.action()
  }
  for(const type of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(type,up,true)
  let previous=''
  return {
    pose(dog){
      if(g.playtime?.kind==='duck')models?.holdDuck(g.playtime,cam,dog)
    },
    frame(dog,hands){
      if(auto&&g.playing&&!held()&&byTree(g)){auto=false;visit(true)}
      const available=byTree(g)
      if(!pending&&!failed&&(available||g.walk&&g.revealed&&!g.beach&&g.land.radius(...g.pos)<18))prepare()
      const title=r?.together?'Play together':'Find my present'
      if(opener.children[1].textContent!==title)opener.children[1].textContent=title
      const p=g.playtime
      opener.hidden=!available||held()
      play.hidden=!p||held()
      bar.hidden=opener.hidden&&play.hidden
      models?.render(g,cam,dog,hands)
      const mode=p?.stage||''
      if(previous!==mode){
        previous=mode
        canvas.style.cursor=p?(p.tuggable?'grab':p.label?'pointer':''):''
        play.dataset.mode=mode
      }
      if(!p){point=null;return}
      const open=p.opened>=0
      const choosing=mode==='choose'
      const both=!!r?.together
      again.hidden=!p.kind||!both
      const text=models?p.prompt:'Gathering the presents…'
      if(note.textContent!==text)note.textContent=text
      circle.hidden=!both||!choosing
      choices.hidden=!models||!choosing||!both&&(open&&!p.unwrapped||!!g.profileName&&p.mine<0)
      unwrap.disabled=open&&!p.canTake
      unwrap.hidden=both&&(!p.unwrapped&&open||!!g.profileName&&p.mine<0)
      if(!circle.hidden){
        for(let i=0;i<tabs.length;i++){
          const selected=String(r.selected===i)
          if(tabs[i].getAttribute('aria-pressed')!==selected)tabs[i].setAttribute('aria-pressed',selected)
        }
        const caption=g.dog.id==='sit'?'Stand':'Sit'
        if(sit.textContent!==caption)sit.textContent=caption
      }
      if(choices.hidden)return
      name.hidden=!!g.profileName||open
      if(!name.hidden&&document.activeElement!==name&&name.value!==(g.playerName||''))name.value=g.playerName||''
      const caption=open?'Take '+parcels[p.opened].title.toLowerCase():g.profileName?'Open my present':'Open my box'
      if(unwrap.lastElementChild.textContent!==caption)unwrap.lastElementChild.textContent=caption
    }
  }
}

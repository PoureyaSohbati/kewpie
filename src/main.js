import * as T from '../lib/three.module.min.js'
import {makeLand,clamp} from './land.js'
import {entrance} from './entrance.js'
import {recipientName} from './dedication.js'
import {landscape} from './landscape.js'
import {cull} from './visibility.js'
import {atmosphere} from './sky.js'
import {loadMaterials,loadMesh,secondDog} from './materials.js'
import {loadStudioDog} from './studio-dog.js'
import {lens} from './lens.js'
import {meadow} from './meadow.js'
import {MeadowWind} from './wind.js'
import {Hands} from './hands.js'
import {HandSource,hubOrigin} from './camera.js'
import {Palms} from './palm.js'
import {Voice} from './voice.js'
import {commandCaptions} from './captions.js'
import {canBringCloser,canDrop} from './fetch.js'
import {Story} from './story.js'
import {breath} from './breath.js'
import {grasp,reachable,yieldGrip,pull} from './tug.js'
import {christmasTree} from './fir.js'
import {Tracks} from './trail.js'
import {PressedGrass} from './pressed-grass.js'
import {Taps} from './controls.js'
import {desktopControls} from './desktop-controls.js'
import {disarm} from './gaze.js'
import {fireworks} from './fireworks.js'
import {skipToWords} from './display.js'
import {Parcel} from './parcel.js'
import {pacific} from './pacific.js'
import {nearSnow} from './snow.js'
import {Objects} from './objects.js'
import {Kewpie} from './kewpie.js'
import {Sound} from './sound.js'
const $=id=>document.getElementById(id)
const params=new URLSearchParams(location.search)
const touch=matchMedia('(pointer:coarse)').matches
const standalone=window===top&&window.isSecureContext
// Through a Rift door she gets the full version too, unless the computer or
// its connection would struggle. Browsers guess a connection’s speed badly,
// so only their plain “this is slow” counts.
function modest(){
  const net=navigator.connection
  return navigator.deviceMemory<8||navigator.hardwareConcurrency<=4||
    !!net&&(net.saveData||['slow-2g','2g','3g'].includes(net.effectiveType))
}
const lite=params.has('lite')||touch||window!==top&&modest()
const freeWalk=false
const mountain=params.has('mountain')
const canvas=$('world')
let origin,applyView,applyName,profileName='',worldHello=false,onWorld
const link=RiftView.connect(v=>applyView?.(v))
addEventListener('message',e=>{
  if(e.source!==parent||!link.embedded)return
  if(e.data?.rift==='view'&&e.data.mode==='play'&&link.latest?.mode==='play'){
    const next=hubOrigin(e.origin)
    if(next&&next!==origin){
      origin=next
      parent.postMessage({rift:'hello'},origin)
    }
  }
  if(origin&&e.origin===origin&&e.data?.rift==='hello'&&link.latest?.mode==='play'){
    profileName=recipientName(e.data.player?.name)
    applyName?.()
    if(!worldHello){worldHello=true;onWorld?.()}
  }
})
async function config(name){
  const r=await fetch('./config/'+name+'.json')
  if(!r.ok)throw Error('Missing '+name+' settings')
  return r.json()
}

async function start(){
  const [route,storyConfig,handConfig,behaviours,voiceConfig,ornaments]=await Promise.all(['route','story','hands','behaviours','voice','ornaments'].map(config))
  storyConfig.touch=touch
  let land=makeLand(route)
  const renderer=new T.WebGLRenderer({canvas,antialias:false,powerPreference:lite?'default':'high-performance'})
  renderer.shadowMap.enabled=true
  renderer.shadowMap.type=T.PCFSoftShadowMap
  const [studio]=await Promise.all([
    loadStudioDog(lite).catch(async error=>{
      console.warn('Using the fallback Kewpie rig',error)
      await loadMesh('kewpie',lite)
      return null
    }),
    loadMaterials(renderer,lite)
  ])
  let draft=null,hill=null
  if(mountain){
    const {readDraft}=await import('../map-studio/runtime.js')
    draft=await readDraft(land,lite,new URLSearchParams('mountain'))
    land=draft.land
  }else{
    const {winterHill,onHill}=await import('./first-hill.js')
    land=winterHill(route)
    hill=await onHill(land,lite)
  }
  const exhibit=draft||hill
  const scene=new T.Scene(),cam=new T.PerspectiveCamera(58,1,.028,410)
  scene.add(cam)
  const primary=freeWalk?null:new Kewpie(scene,lite,studio),objects=new Objects(scene),taps=new Taps(scene)
  let model=primary,visitor,loadingVisitor
  // Don't charge the meadow or Rift thumbnail for a second dog's coat.
  function loadVisitor(){
    if(!loadingVisitor)loadingVisitor=loadStudioDog(lite,true).then(body=>{
      visitor=new Kewpie(scene,lite,body)
      visitor.group.name='Kira'
      visitor.group.visible=false
      return visitor
    }).catch(error=>{loadingVisitor=null;throw error})
    return loadingVisitor
  }
  const present=lens(renderer,lite,model?.group,land.lastLight)
  const field=new T.Group()
  scene.add(field)
  const light=atmosphere(scene,lite),pressed=new PressedGrass(lite)
  const floor=draft?.blank?draft.flat(field):landscape(field,land,lite,pressed,exhibit)
  land.lastLight?.init(renderer,floor)
  const grass=draft?.blank?null:meadow(field,land,lite,pressed,exhibit?.trim)
  if(draft&&land.surface)ornaments.tree.baseM[1]=land.rise
  const tree=hill?hill.updateTree:draft?.pass?draft.updateTree:draft?.blank?()=>{}:christmasTree(field,ornaments,lite)
  const tracks=new Tracks(scene)
  const ocean=pacific(scene,lite)
  const gift=new Parcel(scene)
  const display=fireworks(scene,storyConfig,lite)
  const mist=breath(cam),palms=new Palms(cam,lite),sound=new Sound()
  let modal=false,paused=false,ready=false,preview=link.embedded,focused=true
  let last=performance.now(),view=link.latest,pointer,handState='manual',messageTimer,hintTimer
  const keys=new Set()
  function toast(text,seconds=3){
    clearTimeout(messageTimer)
    $('message').textContent=text;$('message').hidden=!text
    if(text&&seconds)messageTimer=setTimeout(()=>$('message').hidden=true,seconds*1000)
  }
  function hint(text,seconds=3.4){
    clearTimeout(hintTimer)
    $('hint').textContent=text;$('hint').hidden=!text
    if(text&&seconds)hintTimer=setTimeout(()=>$('hint').hidden=true,seconds*1000)
  }
  function section(id){
    document.body.dataset.section=id
    hint('')
    $('commands').hidden=freeWalk||id!=='S04'
    $('tricks').hidden=freeWalk||(id<'S07'||id>'S10')
  }
  function manualVoice(){
    closePrompt()
    voice.stop()
    if(g.section!=='S04')return
    hint(touch?'Tap a trick or stroke her coat':'Use 1–5 for tricks, Space to pet her or T for a head tilt',5)
  }
  function startVoice(){
    closePrompt()
    voice.start({origin})
  }
  function welcome(){
    if(freeWalk)return
    if(link.embedded){
      if(!worldHello){manualVoice();return}
      if(g.playing&&origin&&!document.hidden){
        hint('Kewpie is all ears',2)
        voice.start({origin})
      }
      return
    }
    if(!standalone){manualVoice();return}
    ask('Kewpie listens to you. Let her hear you?',
      'Say “Do you?” for a head tilt or “stop playing” to end a game. Speech stays on this device. First use downloads a 40 MB English model.',
      'Use microphone','Use taps or keys',startVoice,manualVoice)
  }
  function walkHint(){
    if(touch)return 'Left stick to walk, right to look. Tap the ground to walk there.'
    const mouse=canvas.dataset.pointer==='idle'?'Click to look':'Mouse look'
    const look=desktop.mouse?mouse+'  ·  Esc for cursor':'Drag to look  ·  Click to walk'
    return 'WASD  ·  '+look+'  ·  Hold '+(desktop.mac?'Ctrl or ⌘':'Ctrl')+' to crouch'
  }
  function unlock(){
    resetControls(true)
    hint(walkHint(),5)
  }
  const g=new Story(land,storyConfig,{sound,section,hint,toast,welcome,unlock,
    note(text){$('note').textContent=text},
    shore(){voice.stop();resetControls(true);toast('')},
    isAsking:()=>['starting','loading'].includes(voice.state)},behaviours)
  const nameField=$('recipient')
  let chosenName=''
  applyName=()=>{
    // A Rift profile takes precedence over the optional greeting. The
    // card's fallback recipient must never grant somebody a box.
    g.profileName=profileName
    g.playerName=profileName||chosenName
    g.address(chosenName||profileName)
    nameField.placeholder=profileName||(land.festive?'First name':storyConfig.defaultRecipient)
    if(document.activeElement!==nameField)nameField.value=chosenName||profileName||(land.festive?'':g.card.recipient)
  }
  applyName()
  function enterName(value){
    chosenName=recipientName(value)
    applyName()
  }
  nameField.addEventListener('input',()=>enterName(nameField.value))
  nameField.addEventListener('blur',applyName)
  nameField.addEventListener('keydown',e=>{
    if(e.key==='Enter'&&!e.isComposing){e.preventDefault();resume()}
  })
  g.coastReady=true
  const atTree=!link.embedded&&params.get('section')==='S11'
  const commands=freeWalk?[]:behaviours.entries.filter(e=>e.key)
  for(const row of commands){
    if(row.id==='leaveIt'||row.id==='cantReach')continue
    const button=document.createElement('button')
    button.textContent=(touch?'':row.key+'  ')+(row.id==='come'?'Come':row.label)
    if(row.id==='letsGo')button.classList.add('go')
    button.onclick=()=>{sound.start();g.command(row.id);if(g.walk)$('commands').hidden=true;canvas.focus({preventScroll:true})}
    $('commands').appendChild(button)
  }
  section(g.section)
  g.quiet=matchMedia('(prefers-reduced-motion: reduce)').matches
  g.wind=new MeadowWind(freeWalk?params:null)
  const hands=new Hands(handConfig,e=>{if(!paused&&!modal&&g.playing)g.gesture(e)})
  const camera=new HandSource(hands,lite,report)
  const voice=new Voice(voiceConfig),silent=state=>['off','unavailable','blocked'].includes(state)
  $('mic').onclick=()=>{voice.stop();toast('Microphone off')}
  voice.addEventListener('state',({detail:status})=>{
    if(link.embedded&&g.section==='S04'&&status==='starting')g.idle=0
    const mic=$('mic')
    mic.hidden=link.embedded||silent(status)
    mic.classList.toggle('loading',status!=='listening')
    mic.textContent=status==='listening'?'Listening':status==='loading'?'Preparing voice…':'Connecting…'
    mic.title='Stop microphone'
    if(status==='unavailable')toast('Listening unavailable. Use the buttons or keys.',5)
    if(status==='blocked')toast('The hub’s microphone is off. Type /mic in the hub, then come back. Buttons and keys still work.',8)
    if(status==='listening'){
      if(['S05','S06'].includes(g.section))hint('Say “can’t reach” to call her closer or “leave it” to let go',5)
      else if(g.section==='S04')hint('Say “Do you?” to see Kewpie tilt her head',5)
      else hint('Try “jump”, “sit”, “down”, “stay” or “come”',5)
    }
    if(mic.hidden){mic.classList.remove('level');sound.duck?.(false)}
  })
  voice.addEventListener('level',e=>{
    $('mic').classList.toggle('level',e.detail)
    sound.duck(e.detail)
  })
  voice.addEventListener('command',e=>{
    if(held())return
    if(e.detail.id==='stopPlaying'&&g.canStopPlaying)resetControls()
    g.command(e.detail.id)
  })
  voice.addEventListener('unknown',()=>{if(!held())g.command('tilt')})
  function closePrompt(){
    $('ask').hidden=true;modal=false;canvas.focus({preventScroll:true})
  }
  function ask(title,note,yes,no,accept,decline){
    modal=true;resetControls()
    startTree.hidden=true
    $('heading').textContent=title;$('description').textContent=note
    $('yes').hidden=!yes;$('yes').textContent=yes;$('no').textContent=no
    $('yes').onclick=()=>{sound.start();accept()}
    $('no').onclick=()=>{sound.start();decline()}
    $('ask').hidden=false
  }
  function report(status){
    handState=status
    if(g?.ready)g.tracking=['local','shared'].includes(status)
    const live=['local','shared'].includes(status)
    $('camera').hidden=!live
    $('camera').textContent=status==='shared'?'Shared hands':'Stop camera'
    if(live){
      closePrompt();if(!g.ready)g.begin(true)
      hint(g.section==='S01'?'Hold an open hand in view, then sweep through the grass':'Open a hand to centre it, then reach, grip and release',5)
    }
    if(status==='manual'||status==='unavailable'){
      closePrompt();if(!g.ready)g.begin()
      if(status==='unavailable')toast('Camera unavailable. Taps and keys work throughout.')
    }
    if(status==='starting'||status==='request'){
      ask(status==='starting'?'Finding your hands…':'Share hand movements?',
        status==='starting'?'The camera stays on this device. You can continue without it.':'Choose hands in the Dreamspace prompt.',
        '','Use taps or keys',null,manual)
    }
    if(status==='fallback'){
      const policy=document.permissionsPolicy||document.featurePolicy
      if(link.embedded&&policy&&!policy.allowsFeature('camera')){
        ask('Hand tracking is off','You can allow the camera in Dreamspace’s world details before starting, or play with taps and keys.',
          '','Use taps or keys',null,manual)
        return
      }
      ask('Try the camera here?','Dreamspace hand tracking is unavailable. This room can track your hands directly on this device.',
        'Use camera','Use taps or keys',()=>camera.direct(),manual)
    }
  }
  function manual(){
    camera.stop();report('manual')
  }
  let askAtTree=false
  const startTree=document.createElement('button')
  startTree.id='startTree'
  startTree.textContent='Meet Kewpie at the tree'
  startTree.hidden=true
  $('ask').append(startTree)
  startTree.onclick=()=>{
    if(g.ready||!land.festive)return
    sound.start();manual();resetControls()
    g.review('S11')
    // Going straight to her skips the greeting, and with it her question.
    askAtTree=link.embedded&&!worldHello
    if(link.embedded&&worldHello)welcome()
  }
  function askCamera(){
    if(!g.ready&&link.embedded&&!worldHello&&land.festive&&!freeWalk){
      ask('Where she leads','Follow Kewpie through the winter meadow or meet her by the presents.',
        'Meet at the tree','Start walking',startTree.onclick,manual)
      return
    }
    ask('Let the camera see your hands?',
      freeWalk?'Brush the grass and make snowballs with your hands. Video stays on this device. Nothing is recorded.':
      'Brush the grass, pet Kewpie and throw with your hands. Video stays on this device. Nothing is recorded.',
      'Use camera','Use taps or keys',()=>camera.start(origin),manual)
    startTree.hidden=!!(g.ready||!land.festive||freeWalk)
  }
  onWorld=()=>{
    if(!g.ready&&modal&&g.playing&&handState==='manual')askCamera()
    $('showCommand').hidden=freeWalk
    if(askAtTree){askAtTree=false;welcome()}
  }
  let album=null
  const held=()=>modal||paused||draft?.writing||!g.playing||document.hidden||!!album?.active
  $('showCommand').hidden=freeWalk||(!standalone&&!worldHello)
  const clearCaption=commandCaptions(voice,$('showCommand'),$('heard'),held)
  let mouseGrip=false,pullX=0,pullY=0
  const desktop=desktopControls(canvas,{
    player:g,keys,blocked:held,notify:toast,
    changed(mouse,wide){
      storyConfig.mouseLook=mouse
      $('lookOptions').hidden=!wide
      $('mouseLook').setAttribute('aria-pressed',String(mouse))
      $('dragLook').setAttribute('aria-pressed',String(!mouse))
      canvas.setAttribute('aria-label','Where she leads. '+(mouse?'Click to look with the mouse. Escape releases the cursor.':'Drag to look around.'))
      if(paused)help()
    },
    look(dx,dy,down){
      if(mouseGrip){
        pullX+=dx;pullY+=dy
        pull(g,'mouse',3.2*pullX/innerWidth,.25+2.58*pullY/innerHeight)
      }else if(down&&g.section==='S01'&&!g.advance){
        g.sweep=.22;g.brushSpeed=1;g.brushX=clamp(g.brushX+dx*3/innerWidth,-1,1)
      }else g.aim(dx*.0026,-dy*.0026)
    },
    press(){
      mouseGrip=grasp(g,'mouse')
      pullX=pullY=0
    },
    release(cancel){
      if(mouseGrip)yieldGrip(g,'mouse')
      else if(!cancel)g.action()
      mouseGrip=false
    }
  })
  $('mouseLook').onclick=()=>desktop.select('mouse')
  $('dragLook').onclick=()=>desktop.select('drag')
  function resetControls(keepLook=false){
    desktop.reset(keepLook)
    g.windPanel?.hide()
    yieldGrip(g)
    disarm(g)
    pointer=null;$('movePad').reset();$('lookPad').reset()
  }
  function resume(){
    paused=false;$('options').hidden=true
    canvas.focus({preventScroll:true});sound.start()
  }
  function help(){
    const move=touch?'Use the left stick or tap to walk. Drag or use the right stick to look.':
      desktop.mouse?'Click in the world to look with the mouse. Esc releases the cursor. Click or press Space to interact.':
      'Drag to look. Click the ground to walk or press Space to interact.'
    let action=''
    const fetchHelp=touch?'Tap Can’t reach to bring the ring closer. Tap Leave it to let go.':
      'Say “can’t reach” or press 8 to bring the ring closer. Say “leave it” or press 6 to let go.'
    if(g.playtime)action=(g.reunion?.together?'Tap either dog to pet her. Choose a dog before taking your toy.':'Open the box with your name on it.')+' Tap Stop playing or press Esc to return to the walk.'
    else if(g.walking){
      action=touch?'Tap Crouch to lower your view and Stand to rise.':
        'Walk with WASD. Hold Shift to run and '+(desktop.mac?'Control or ⌘':'Control')+' to crouch. C toggles crouch.'
      if(g.creative)action+=' Use Creative to jump between locations.'
      else if(g.section==='S06')action+=' '+fetchHelp
      else if(g.gaze)action+=' '+(gifts?'Open the presents to play with Kewpie. ':'')+'Look up for three seconds to cross to the water.'
      else if(g.walk)action+=' Press 5 to call Kewpie or 7 to set off together.'
    }else if(g.section==='S05'||g.section==='S06')action=fetchHelp
    else if(g.section==='S04')action='Press 1–5 for tricks, T for a head tilt or Space to pet her.'
    else if(g.section==='S01')action=touch?'Sweep the grass, then tap to begin.':'Press Space to brush the grass and begin.'
    if(g.canStopPlaying&&!g.playtime)action+=touch?' Tap Stop playing to continue the walk.':' Press X to stop playing and continue the walk.'
    $('help').textContent=(g.playtime?action:move+' '+action).trim()
  }
  function settings(){
    if(paused){resume();return}
    if(modal||!g.playing)return
    paused=true;clearCaption();resetControls();$('options').hidden=false
    endActivity.hidden=!g.canStopPlaying
    help()
    $('recipientLabel').hidden=!!g.creative||g.section==='S14'
    $('choice-camera').hidden=link.embedded&&!worldHello
    $('choice-mic').hidden=freeWalk||(!standalone&&!worldHello)||g.section<'S04'||g.beach
    $('choice-mic').textContent=silent(voice.state)?(standalone?'Use microphone':'Ask Dreamspace to listen'):'Stop listening'
    $('choice-camera').textContent=$('camera').hidden?'Use camera':'Stop camera'
    $('recenter').hidden=$('camera').hidden
    $('motion').textContent=g.quiet?'Restore motion':'Reduce motion'
  }
  $('motion').onclick=()=>{g.quiet=!g.quiet;resume()}
  $('recenter').onclick=()=>{hands.recenter();resume();hint('Hold open hands in a comfortable position')}
  $('choice-camera').onclick=()=>{resume();if($('camera').hidden)askCamera();else manual()}
  const endActivity=document.createElement('button')
  endActivity.textContent='Stop playing'
  endActivity.onclick=()=>{resume();g.stopPlaying()}
  $('resume').before(endActivity)
  if(link.embedded){
    const leave=document.createElement('button')
    leave.id='backToRift'
    leave.textContent='Return to Rift'
    leave.onclick=()=>{suspend();link.leave()}
    $('resume').before(leave)
  }
  $('resume').onclick=resume;$('settings').onclick=settings
  $('choice-mic').onclick=()=>{resume();if(silent(voice.state))welcome();else voice.stop()}
  $('camera').onclick=manual
  $('sound').onclick=()=>{
    sound.start();sound.mute(!sound.muted);$('sound').classList.toggle('muted',sound.muted)
    $('sound').title=sound.muted?'Unmute':'Mute';$('sound').setAttribute('aria-label',$('sound').title)
  }
  $('tricks').onclick=()=>{$('commands').hidden=!$('commands').hidden;canvas.focus({preventScroll:true})}
  for(const [button,id] of [['drop','leaveIt'],['closer','cantReach']]){
    $(button).onclick=()=>{sound.start();if(!held())g.command(id);canvas.focus({preventScroll:true})}
  }
  $('skip').onclick=()=>{if(!held())skipToWords(g);canvas.focus({preventScroll:true})}
  $('stop').onclick=()=>{
    resetControls()
    if(!g.stopPlaying())g.goal=null
    canvas.focus({preventScroll:true})
  }
  const crouch=$('crouch')
  crouch.onclick=()=>{if(!held()&&!desktop.holding)g.toggleCrouch();canvas.focus({preventScroll:true})}
  function tugDown(e){
    if(held()||e.button!==0||!reachable(g))return false
    sound.start()
    e.currentTarget.setPointerCapture(e.pointerId)
    if(grasp(g,'pointer',g.playtime?.hand??1)){
      g.tug.point={id:e.pointerId,x:e.clientX,y:e.clientY}
      return true
    }
    return false
  }
  function tugMove(e){
    const at=g.tug?.point
    if(at?.id!==e.pointerId)return false
    pull(g,'pointer',3.2*(e.clientX-at.x)/innerWidth,.25+2.58*(e.clientY-at.y)/innerHeight)
    return true
  }
  function tugUp(e){
    if(g.tug?.point?.id!==e.pointerId)return false
    g.tug.point=null;yieldGrip(g,'pointer')
    return true
  }
  $('action').addEventListener('pointerdown',tugDown)
  $('action').addEventListener('pointermove',tugMove)
  for(const type of ['pointerup','pointercancel','lostpointercapture'])$('action').addEventListener(type,tugUp)
  $('action').onclick=e=>{sound.start();if(!held()&&(!reachable(g)||!e.detail))g.action();canvas.focus({preventScroll:true})}
  addEventListener('keydown',e=>{
    if(e.target.id==='creative'||e.target.id==='giftName'||desktop.keyDown(e))return
    if(e.code==='Escape'){
      if(g.windPanel?.hide(true))return
      if(paused)resume()
      else if(link.embedded){suspend();link.leave()}
      else if(modal)$('no').click()
      else settings()
      return
    }
    if(held()||e.altKey||e.ctrlKey||e.metaKey)return
    if(e.target instanceof HTMLButtonElement&&['Space','Enter'].includes(e.code))return
    if(['Space','ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.code))e.preventDefault()
    if(e.repeat)return
    if(e.code==='KeyX'&&g.canStopPlaying){$('stop').click();return}
    if(draft?.attach&&e.code==='KeyN'){$('pinView')?.click();return}
    sound.start()
    const cmd=commands.find(v=>v.key===e.key)
    if(cmd){g.command(cmd.id);return}
    if(e.code==='KeyC'){if(!desktop.holding)g.toggleCrouch();return}
    if(!freeWalk&&e.code==='KeyT'){g.command('tilt');return}
    if(['Space','KeyE'].includes(e.code)){
      if(!grasp(g,'keyboard'))g.action()
      return
    }
    keys.add(e.code)
  })
  addEventListener('keyup',e=>{desktop.keyUp(e);if(['Space','KeyE'].includes(e.code))yieldGrip(g,'keyboard')})
  addEventListener('blur',()=>{focused=false;resetControls()})
  addEventListener('focus',()=>{focused=true;last=performance.now()})
  canvas.addEventListener('pointerdown',e=>{
    if(held()||pointer||e.button!==0)return
    if(desktop.down(e)){sound.start();return}
    if(reachable(g)&&(!g.walking||taps.aim(e,g,cam,model).kind==='dog')&&tugDown(e))return
    canvas.setPointerCapture(e.pointerId)
    sound.start()
    pointer={id:e.pointerId,x:e.clientX,y:e.clientY,x0:e.clientX,y0:e.clientY,d:0,swipe:g.fetch==='held'||g.snow?.phase==='ready'}
  })
  canvas.addEventListener('pointermove',e=>{
    if(held()||tugMove(e)||pointer?.id!==e.pointerId)return
    const dx=e.clientX-pointer.x,dy=e.clientY-pointer.y
    pointer.x=e.clientX;pointer.y=e.clientY;pointer.d+=Math.hypot(dx,dy)
    if(pointer.swipe)return
    if(g.section==='S01'&&e.clientY>innerHeight*.27){
      if(!g.advance){g.sweep=.22;g.brushSpeed=1;g.brushX=2*e.clientX/innerWidth-1}
    }else g.aim(-dx*2.3/innerHeight,dy*2.05/innerHeight)
  })
  addEventListener('pointerup',e=>desktop.up(e))
  addEventListener('pointercancel',e=>desktop.up(e,true))
  canvas.addEventListener('pointerup',e=>{
    if(tugUp(e)||pointer?.id!==e.pointerId)return
    if(!held()){
      const hit=taps.aim(e,g,cam,model)
      if(pointer.swipe){
        const dx=(e.clientX-pointer.x0)/innerWidth
        g.action(pointer.d<8?.68:clamp(pointer.d/innerHeight*2.8),pointer.d<8?(e.clientX/innerWidth-.5)*.7:dx*1.5)
      }else if(pointer.d<8){
        if(!g.walking||g.snow?.phase==='loose'||!g.creative&&hit.p&&nearSnow(g,hit.p))g.action()
        else if(hit.kind==='dog'&&g.shore?.stage==='offer')g.action()
        else if(hit.kind==='dog')g.command('pet')
        else if(hit.p)taps.walk(g,hit.p)
      }
    }
    pointer=null
  })
  canvas.addEventListener('pointercancel',e=>{tugUp(e);pointer=null})
  function controls(dt){
    desktop.step(dt)
    const look=$('lookPad'),axis=(a,b)=>Number(keys.has(a))-Number(keys.has(b))
    const turn=look.right+axis('ArrowRight','ArrowLeft'),tilt=look.forward+axis('KeyI','KeyK')
    if(turn||tilt)g.aim(turn*dt*1.9,tilt*dt*1.1)
    return {keys,move:$('movePad')}
  }
  function suspend(){
    resetControls();camera.stop();g.tracking=false;voice.stop();sound.stop()
    $('camera').hidden=true
    if(handState!=='manual'&&!g.ready)askCamera()
    handState='manual'
  }
  function size(){
    const w=canvas.clientWidth,h=canvas.clientHeight
    if(!w||!h)return
    // Leave explicit Lite at 1x. A touch screen has room for a little
    // extra edge detail inside the original 785k pixel limit.
    const passHD=!!(land.lastLight||land.firstHill)&&!lite
    const density=lite?(params.has('lite')?1:1.33):passHD?2:1.68
    // Behind the door the hub is drawing as well, and most of this is hidden.
    const pixels=lite||preview?785000:passHD?4220000:2120000
    renderer.setPixelRatio(Math.min(devicePixelRatio,density,Math.sqrt(pixels/(w*h))))
    renderer.setSize(w,h,false)
  }
  size()
  new ResizeObserver(size).observe(canvas)
  const doorway=entrance(cam,RiftView.three(T,new T.Matrix4().makeRotationY(-land.yaw)))
  function state(v){
    view=v
    doorway.state(v)
    const was=g.playing
    const outside=preview
    preview=link.embedded&&v?.mode!=='play'
    if(outside!==preview)size()
    g.playing=!preview
    $('overlay').hidden=!g.playing
    if(was&&preview){
      suspend()
      paused=false;$('options').hidden=true
    }
    if(!was&&g.playing&&!g.ready)askCamera()
  }
  if(atTree)g.review('S11')
  const gifts=!freeWalk&&exhibit?.giftBatch?(await import('./presents.js')).giftsUI({
    scene,batch:exhibit.giftBatch,g,cam,canvas,sound,held,enterName,reset:resetControls,
    loadVisitor,dogModels:()=>[primary,visitor],
    direct:atTree&&params.has('gifts')
  }):null
  applyView=state;state(view)
  if(desktop.mouse&&g.walking&&atTree&&!g.beach&&!g.quiet)hint(walkHint(),5)
  document.addEventListener('visibilitychange',()=>{last=performance.now();if(document.hidden)suspend()})
  addEventListener('pagehide',suspend)
  function render(now){
    requestAnimationFrame(render)
    const elapsed=Math.max(0,(now-last)/1000),dt=Math.min(elapsed,.055)
    last=now
    if(document.hidden||view?.mode==='sleep'||!canvas.clientWidth||!canvas.clientHeight)return
    if(ready&&(paused||draft?.writing))return // Suspend local play only. Hub transitions clear pause.
    if(!held())g.step(dt,controls(dt),focused?elapsed:0)
    else if(g.playing){
      g.time+=dt
      if(g.ready&&g.dog.visible)g.dog.end(dt,g)
    }
    const ratio=canvas.clientWidth/canvas.clientHeight
    doorway.draw(g,ratio,dt)
    display(g,cam,canvas.height)
    if(album?.active)album.frame()
    ocean(g)
    field.visible=!g.skyOnly&&!g.beach
    tracks.group.visible=!g.skyOnly
    g.wind.step(dt,g.quiet)
    g.windPanel?.draw()
    light(cam,g,canvas.height)
    land.snowfall?.(g,canvas.height,dt)
    tree(g,canvas.height)
    const pair=g.reunion
    model=visitor&&g.dog===pair?.kira?visitor:primary
    secondDog.amount.value=0
    if(visitor&&pair){
      const watching=model===primary?visitor:primary
      const friend=model===primary?pair.kira:pair.kewpie
      watching.coat.touch.value.w=0
      watching.update(friend,g,cam,secondDog)
      if(friend.visible&&!g.skyOnly)secondDog.amount.value=1-clamp(friend.pose.lift*2.4)
    }
    model?.update(g.dog,g,cam)
    taps.draw(g)
    tracks.update(g,primary?.feet,visitor?.feet)
    mist(g)
    const sampled=hands.sample(now,dt)
    if(g.tug?.active&&g.tug.source==='hands'){
      const h=sampled[g.tug.side],base=g.tug.base
      if(h.valid&&base)pull(g,'hands',(h.features.x-base.x)*2.6,.27+1.8*(base.y-h.features.y)+.98*(1-h.features.size/base.size))
    }
    g.frameWidth=Math.min(1.8,cam.aspect)*Math.tan(cam.fov*Math.PI/360)
    g.frameHands=sampled
    gifts?.pose(model)
    const fingers=palms.update(cam,g,sampled,model)
    if(album?.active)palms.root.visible=false
    objects.update(g,cam,model,palms)
    gift.update(g,cam,model)
    gifts?.frame(model,palms)
    grass?.update(dt,g,fingers)
    cull(field,cam)
    sound.tick(dt,g)
    $('drop').hidden=held()||!canDrop(g)
    $('closer').hidden=held()||!canBringCloser(g)
    $('movePad').hidden=$('lookPad').hidden=!g.walking||!!g.playtime||held()
    crouch.hidden=held()||!g.canCrouch
    if(crouch.getAttribute('aria-pressed')!==String(g.crouched)){
      crouch.setAttribute('aria-pressed',String(g.crouched))
      crouch.lastElementChild.textContent=g.crouched?'Stand':'Crouch'
    }
    const skipGame=!g.playtime&&g.canStopPlaying
    $('stop').hidden=!!g.playtime||(!skipGame&&!g.goal)||held()
    const stopLabel=skipGame?'Stop playing':'Stop'
    if($('stop').textContent!==stopLabel)$('stop').textContent=stopLabel
    $('skip').hidden=held()||g.shore?.stage!=='show'||g.shore.t>=g.config.wordSeconds.at(-1)
    const label=!held()&&g.label
    $('action').hidden=!label
    if(label&&$('action').textContent!==label)$('action').textContent=label
    $('veil').style.opacity=String(g.veil)
    present(scene,cam,g)
    draft?.capture?.(canvas)
    if(!ready){$('loading').hidden=true;ready=true;link.ready()}
  }
  requestAnimationFrame(render)
}
start().catch(error=>{
  console.error(error)
  $('loading').textContent='The meadow could not open. Reload to try again.'
  link.error('Unable to open the meadow.')
})

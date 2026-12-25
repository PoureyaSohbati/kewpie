// A page has one first-person canvas. Only a deliberate mouse click on
// that canvas can capture the pointer. Touch, pen and the editor stay free.
const preference='dreamspace.look.v1'
const movement=new Set(['KeyW','KeyA','KeyS','KeyD','KeyI','KeyK','ArrowLeft','ArrowRight','ArrowUp','ArrowDown','ShiftLeft','ShiftRight'])
export function desktopControls(canvas,{player,keys,blocked,look,notify,changed,press,release}){
  const wide=matchMedia('(min-width:721px) and (pointer:fine) and (hover:hover)')
  const mac=/mac/i.test(navigator.userAgentData?.platform||navigator.platform)
  let preferred='mouse',phase='idle',down=false,escaped=-Infinity
  const modifiers=new Set()
  let edgeX=0,edgeY=0
  function clearEdge(){edgeX=0;edgeY=0}
  try{if(localStorage.getItem(preference)==='drag')preferred='drag'}catch{}
  const mouse=()=>wide.matches&&preferred==='mouse'
  const locked=()=>document.pointerLockElement===canvas
  function draw(){
    canvas.dataset.look=mouse()?'mouse':'drag'
    canvas.dataset.pointer=phase
    changed?.(mouse(),wide.matches)
  }
  function clearKeys(){
    keys.clear()
    if(modifiers.size)player.crouched=false
    modifiers.clear()
  }
  function reset(keepLook=false){
    clearKeys()
    clearEdge()
    if(down)release?.(true)
    down=false
    if(keepLook||phase==='idle')return
    phase='idle'
    if(locked())document.exitPointerLock()
    draw()
  }
  function select(mode){
    reset()
    preferred=mode==='mouse'?'mouse':'drag'
    try{localStorage.setItem(preference,preferred)}catch{}
    draw()
  }
  // Some embedded browsers do not offer pointer lock. Keep ordinary
  // mouse movement working over the canvas, with the cursor accessible.
  function fallback(){
    if(phase!=='pending')return
    if(blocked())return reset()
    phase='free'
    draw()
    notify('Mouse look  ·  Move to an edge to keep turning  ·  Esc to stop')
  }
  function enter(){
    canvas.focus({preventScroll:true})
    phase='pending'
    draw()
    if(!canvas.requestPointerLock)return fallback()
    try{canvas.requestPointerLock()?.catch(fallback)}catch{fallback()}
  }
  document.addEventListener('pointerlockerror',fallback)
  document.addEventListener('pointerlockchange',()=>{
    if(locked()){
      // A prompt or Escape may have cancelled an outstanding request.
      if(phase!=='pending'||blocked()){
        document.exitPointerLock()
        reset()
        return
      }
      phase='locked'
      draw()
      notify('Mouse look  ·  Esc to release the cursor')
    }else if(phase==='locked'){
      escaped=performance.now()
      reset()
    }
  })
  document.addEventListener('mousemove',e=>{
    if(blocked())return
    if(phase==='free'){
      if(e.target!==canvas)return clearEdge()
      // With a visible cursor there is only half a screen of travel from
      // centre. Allow continuous turns in the outermost 24 CSS pixels.
      const edge=(p,size)=>Math.max(0,1-(size-p)/24)-Math.max(0,1-p/24)
      edgeX=edge(e.clientX,innerWidth)
      edgeY=edge(e.clientY,innerHeight)
    }else if(phase!=='locked'||!locked())return
    if(e.movementX||e.movementY)look(e.movementX,e.movementY,down)
  })
  canvas.addEventListener('mouseleave',clearEdge)
  wide.addEventListener('change',()=>{reset();draw()})
  draw()
  return {
    mac,select,reset,
    step(dt){
      if(phase==='free'&&!down&&(edgeX||edgeY)&&!blocked())look(760*edgeX*dt,475*edgeY*dt,false)
    },
    get mouse(){return mouse()},
    get holding(){return modifiers.size>0},
    down(e){
      if(!mouse()||e.pointerType!=='mouse'||e.button!==0||blocked())return false
      clearEdge()
      if(phase==='idle')enter()
      else if(phase!=='pending'&&!down){down=true;press?.()}
      return true
    },
    up(e,cancel=false){
      if(e.pointerType!=='mouse'||!down||!cancel&&e.button!==0)return
      down=false
      release?.(cancel||blocked())
    },
    // Return true when a key belongs to the desktop controller. Keep
    // shortcuts intact in fields, on pause and outside the playable view.
    keyDown(e){
      if(e.code==='Escape'&&(phase!=='idle'||performance.now()-escaped<140)){
        e.preventDefault()
        reset()
        return true
      }
      if(blocked()||e.target?.matches?.('input,textarea,select,[contenteditable=true]')||e.altKey)return false
      if(e.key==='Control'||mac&&e.key==='Meta'){
        if(player.canCrouch!==false&&!e.repeat){
          modifiers.add(e.code||e.key)
          player.crouched=true
        }
        return true
      }
      if(modifiers.size&&movement.has(e.code)){
        e.preventDefault()
        keys.add(e.code)
        return true
      }
      return false
    },
    keyUp(e){
      keys.delete(e.code)
      if(!modifiers.delete(e.code||e.key))return
      // macOS can suppress letter releases while Command is down.
      if(e.key==='Meta'&&!e.metaKey)keys.clear()
      if(!modifiers.size)player.crouched=false
    }
  }
}

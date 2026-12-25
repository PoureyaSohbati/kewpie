// A single short-lived caption, independent of whether a command was acted on.
// Store only the preference. Some embedded rooms can't use localStorage.
const key='kewpie.showCommand.v1'
export function commandCaptions(voice,toggle,caption,held){
  const line=caption.querySelector('span')
  let timer,enabled=false
  function clear(){
    clearTimeout(timer)
    caption.hidden=true
    line.textContent=''
  }
  function set(value){
    clear()
    enabled=value
    toggle.setAttribute('aria-checked',String(enabled))
    voice.setShowCommand(enabled)
  }
  try{enabled=localStorage.getItem(key)==='1'}catch{}
  set(enabled&&!toggle.hidden)
  toggle.onclick=()=>{
    set(!enabled)
    try{localStorage.setItem(key,enabled?'1':'0')}catch{}
  }
  voice.addEventListener('state',e=>{if(e.detail!=='listening')clear()})
  voice.addEventListener('heard',({detail:text})=>{
    if(!enabled||held()||voice.state!=='listening'||typeof text!=='string'||!text.trim()||text.length>500)return
    clearTimeout(timer)
    if(line.textContent!==text.trim())line.textContent=text.trim()
    caption.hidden=false
    timer=setTimeout(clear,Math.min(6500,2700+Math.max(0,text.length-25)*45))
  })
  return clear
}

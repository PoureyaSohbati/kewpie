// S04 · A configurable phrase engine. An embedded room receives words only.
// Direct, opt-in speech needs a secure top-level page. An iframe only receives text.
export const normalize=s=>String(s).normalize('NFKC').toLowerCase().replace(/[’‘]/gu,"'")
  .replace(/[^\p{L}\p{N}'\[\]]+/gu,' ').trim().replace(/\s+/g,' ')
export class Vocabulary {
  constructor(config,locale=config.preferredLocale){
    this.config=config
    this.lang=config.locales[locale]
    if(!this.lang)throw Error('No local speech model for this language')
    this.names=new Map()
    for(const [id,list] of Object.entries(this.lang.phrases)){
      for(const raw of list)this.names.set(normalize(raw),id)
    }
    this.grammar=[...this.names.keys(),this.lang.unknownToken]
    // Punctuation-free transcripts also match. Giving Vosk both spellings
    // of a homophone splits its confidence between them.
    for(const [id,list] of Object.entries(this.lang.textAliases??{})){
      for(const raw of list)this.names.set(normalize(raw),id)
    }
    this.last=-Infinity;this.unknown=-Infinity
  }
  accept(result,time){
    const cfg=this.config.accept
    const best=result.alternatives?.[0]||result
    const text=normalize(best.text??'')
    if(!text)return
    const words=best.result||[]
    const confidence=words.length?Math.min(...words.map(w=>w.conf??0)):best.confidence??0
    const runner=result.alternatives?.[1]
    const lead=runner?confidence-(runner.confidence||0):1
    const id=this.names.get(text)
    if(id&&Number.isFinite(confidence)&&confidence>=cfg.minConfidence&&lead>=cfg.minLeadOverNext){
      if(time-this.last<cfg.repeatGuardMs&&id===this.lastId)return
      this.last=time;this.lastId=id
      return {type:'command',id,confidence,time}
    }
    if(time-this.unknown<cfg.unknownCooldownMs)return
    this.unknown=time
    return {type:'unknown',confidence:Number.isFinite(confidence)?confidence:0,time}
  }
}


// A browser can report the same word for many frames, then revise it or
// finalize it. Keep only a latch, command ID and times, never the transcript.
export class PhraseTurn {
  constructor(config,locale){
    this.words=new Vocabulary(config,locale)
    this.cfg=config.accept
    this.acted=false;this.last=-Infinity
  }
  read({text,final,confidence},time,heard){
    if(typeof text!=='string'||!text.trim()||text.length>500||typeof final!=='boolean')return
    if(confidence!=null&&(!Number.isFinite(confidence)||confidence<0||confidence>1))return
    // Corrections, repeated commands and ordinary speech still get captions.
    heard?.(text.trim())
    const value=normalize(text)
    if(!value)return
    const id=this.words.names.get(value)
    if(time-this.last>this.cfg.utteranceGapMs)this.acted=false
    this.last=time
    const used=this.acted
    if(final)this.acted=false
    if(used)return
    // Many on-device recognizers don't estimate confidence for interim text.
    // Allow exact, complete phrases without it. Ignore low-confidence noise.
    if(confidence!=null&&confidence<this.cfg.minConfidence)return
    if(!id&&!final)return
    if(id){
      if(!final)this.acted=true
      if(id===this.words.lastId&&time-this.words.last<this.cfg.repeatGuardMs)return
      this.words.lastId=id;this.words.last=time
      return {type:'command',id,confidence:confidence??null,time}
    }
    if(time-this.words.unknown<this.cfg.unknownCooldownMs)return
    this.words.unknown=time
    return {type:'unknown',confidence:confidence??null,time}
  }
}

export class Voice extends EventTarget{
  constructor(config){
    super()
    this.config=config;this.run=0;this.state='off'
  }
  emit(type,detail){this.dispatchEvent(new CustomEvent(type,{detail}))}
  change(state){this.state=state;this.emit('state',state)}
  setShowCommand(enabled){
    this.showCommand=enabled
    this.local?.setShowCommand(enabled)
  }
  async start({origin,locale=this.config.preferredLocale,source}={}){
    this.stop()
    const run=this.run,active=()=>this.run===run&&!document.hidden
    if(document.hidden)return
    this.change('starting')
    try{
      if(window!==parent){
        if(!origin)throw Error('Unknown host')
        const turns=new PhraseTurn(this.config,locale)
        const request=crypto.randomUUID()
        const tell=op=>parent.postMessage({rift:'speech',version:1,op,request},origin)
        const receive=e=>{
          const m=e.data
          if(!active()||e.source!==parent||e.origin!==origin||m?.rift!=='speech'||
            m.version!==1||m.request!==request)return
          if(m.op==='status'){
            if(m.listening===true){
              clearTimeout(this.deadline)
              this.change('listening')
            }else if(m.listening===false){
              this.finish=null;this.stop()
              if(m.reason==='unavailable')this.change('unavailable')
              if(m.reason==='off')this.change('blocked')
            }
          }else if(m.op==='text'&&this.state==='listening'){
            const msg=turns.read(m,performance.now(),this.showCommand?text=>this.emit('heard',text):null)
            if(msg)this.emit(msg.type,msg)
          }
        }
        addEventListener('message',receive)
        this.remove=()=>removeEventListener('message',receive)
        this.finish=()=>tell('stop')
        this.deadline=setTimeout(()=>{
          if(active()&&this.state==='starting'){this.stop();this.change('unavailable')}
        },90000)
        tell('start')
        return
      }
      if(!window.isSecureContext)throw Error('Speech needs the hub')
      const {LocalVoice}=await import('../voice/local.js')
      if(!active())return
      const local=this.local=new LocalVoice(this.config)
      local.setShowCommand(this.showCommand)
      for(const type of ['state','level','command','unknown','heard']){
        local.addEventListener(type,({detail})=>{
          if(active()){
            if(type==='state')this.change(detail)
            else this.emit(type,detail)
          }
        })
      }
      await local.start({source,locale})
    }catch{if(active()){this.stop();this.change('unavailable')}}
  }
  stop(){
    this.run++
    clearTimeout(this.deadline)
    this.remove?.();this.finish?.();this.local?.stop()
    this.local=this.finish=this.remove=null
    if(this.state!=='off')this.change('off')
  }
}

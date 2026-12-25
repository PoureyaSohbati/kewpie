// Opt-in, on-device recognition for secure top-level windows only.
import {Vocabulary,normalize} from '../src/voice.js'

// The upper bound on live memory is a short pre-roll and a few counters.
// A steady fan or isolated click cannot by itself trigger a phrase.
export class LevelGate{
  constructor(settings,sampleRate,sink,speech){
    this.cfg=settings;this.hz=sampleRate;this.sink=sink;this.speech=speech
    this.ambient=[];this.pre=[];this.age=0;this.floor=-60
    this.clear()
  }
  clear(){this.active=false;this.above=0;this.duration=0;this.silence=0;this.clipped=0}
  push(block){
    let power=0,clip=0
    for(const x of block){power+=x*x;if(Math.abs(x)>.986)clip++}
    const rms=10*Math.log10(1e-10+power/block.length),ms=1000*block.length/this.hz
    const c=this.cfg
    this.age+=ms
    if(this.age<=c.floorSampleMs){
      this.ambient.push(rms)
      const sorted=this.ambient.slice().sort((a,b)=>a-b)
      this.floor=Math.min(-36,sorted[Math.floor(sorted.length*.3)])
      return
    }
    const voiced=rms>Math.max(-56,this.floor+c.minAboveFloorDb)
    if(!this.active&&!voiced)this.floor+=.046*(rms-this.floor)
    if(!this.active){
      this.pre.push(block)
      while(this.pre.length>1+Math.ceil(c.preRollMs/ms))this.pre.shift()
      if(!voiced)return
      this.active=true;this.speech(true)
    }
    this.duration+=ms;this.silence=voiced?0:this.silence+ms
    if(voiced)this.above+=ms
    if(clip>block.length*.15)this.clipped+=ms
    if(this.above>=c.minSpeechMs){
      if(this.pre.length){
        for(const pre of this.pre)this.sink(pre,false)
        this.pre.length=0
      }
      this.sink(block,false)
    }else if(this.duration>ms)this.pre.push(block)
    if(this.silence>=c.endSilenceMs||this.duration>=c.maxUtteranceMs){
      if(this.above>=c.minSpeechMs)this.sink(new Float32Array(Math.round(this.hz*.126)),true,this.clipped<this.above*.25)
      this.clear();this.pre.length=0;this.speech(false)
    }
  }
}

let dependency
function loadDecoder(){
  if(!dependency){
    const script=document.createElement('script')
    script.src=new URL('./vosk.js',import.meta.url).href
    dependency=new Promise((ok,fail)=>{
      script.onload=ok
      script.onerror=()=>{dependency=null;fail(Error('Decoder missing'))}
      document.head.append(script)
    })
  }
  return dependency
}
export class OfflineDecoder{
  async open(vocabulary,hz,receive,fail){
    await loadDecoder()
    if(this.closed)return
    const id=vocabulary.lang.model
    if(!/^[\w.-]+$/.test(id))throw Error('Invalid local speech model')
    const url=new URL('./'+id+'.tar.gz',import.meta.url).href
    const model=this.model=new window.Vosk.Model(url,-2)
    await new Promise((resolve,reject)=>{
      this.abort=()=>reject(Error('Speech stopped'))
      model.on('load',m=>m.result?resolve():reject(Error('Speech model unavailable')))
      model.on('error',()=>{if(!this.closed){reject(Error('Speech error'));fail()}})
      model.worker?.addEventListener('error',()=>{if(!this.closed)fail()})
    })
    if(this.closed)return
    this.abort=null
    const recog=this.recognizer=new model.KaldiRecognizer(hz,JSON.stringify(vocabulary.grammar))
    recog.setWords(true)
    recog.on('error',()=>{if(!this.closed)fail()})
    recog.on('result',m=>{if(!this.closed&&m.result?.text&&this.allow!==false)receive(m.result)})
    this.hz=hz
  }
  // Reuse the same offline model, input and worker. The command grammar
  // alone collapses anything outside it to [unk]. Dictation is display-only.
  captions(hear){
    this.dictation?.remove()
    this.dictation=null
    if(!hear||this.closed||!this.recognizer)return
    const decoder=this.dictation=new this.model.KaldiRecognizer(this.hz)
    const active=()=>this.dictation===decoder&&!this.closed
    decoder.on('partialresult',m=>{
      if(active()&&m.result?.partial)hear(m.result.partial,false)
    })
    decoder.on('result',m=>{
      if(active())hear(m.result?.text||'',true)
    })
    decoder.on('error',()=>{if(active())this.captions(null)})
  }
  feed(data,final,allow=true){
    if(!this.recognizer||this.closed)return
    this.recognizer.acceptWaveformFloat(data,this.hz)
    if(final){this.allow=allow;this.recognizer.retrieveFinalResult()}
    if(this.dictation){
      this.dictation.acceptWaveformFloat(data,this.hz)
      if(final)this.dictation.retrieveFinalResult()
    }
  }
  close(){
    this.closed=true;this.abort?.();this.captions(null)
    this.recognizer?.remove();this.model?.terminate()
    this.model?.worker?.terminate()
    this.recognizer=this.model=null
  }
}

export class LocalVoice extends EventTarget{
  constructor(config){
    super()
    this.config=config;this.run=0;this.state='off'
  }
  emit(type,detail){this.dispatchEvent(new CustomEvent(type,{detail}))}
  change(state){this.state=state;this.emit('state',state)}
  setShowCommand(enabled){
    this.showCommand=!!enabled
    this.known=false
    if(!this.source?.captions||this.state!=='listening')return
    this.source.captions(enabled?(text,final)=>{
      if(!this.showCommand||this.state!=='listening')return
      // A precise grammar match has priority over a general dictation guess.
      if(!this.known&&text.trim())this.emit('heard',text)
      if(final)this.known=false
    }:null)
  }
  async start({locale,source=new OfflineDecoder()}={}){
    if(window!==window.top||!window.isSecureContext){
      this.change('unavailable')
      return
    }
    this.stop()
    const run=this.run
    const current=()=>run===this.run
    const fail=()=>{if(current()){this.stop();this.change('unavailable')}}
    this.change('starting')
    this.source=source
    try{
      if(document.hidden||this.config.allowRemoteRecognition||!navigator.mediaDevices?.getUserMedia)throw Error('Local microphone unavailable')
      const words=new Vocabulary(this.config,locale)
      const context=this.context=new AudioContext({latencyHint:'interactive'})
      const resume=context.resume()
      this.deadline=setTimeout(fail,35000)
      const stream=await navigator.mediaDevices.getUserMedia({audio:{channelCount:1,echoCancellation:true,noiseSuppression:true,autoGainControl:true},video:false})
      if(!current()){stream.getTracks().forEach(t=>t.stop());return}
      this.stream=stream;stream.getAudioTracks()[0].addEventListener('ended',fail,{once:true})
      this.change('loading')
      const receive=result=>{
        if(!current()||this.state!=='listening')return
        if(this.showCommand){
          const text=(result.alternatives?.[0]||result).text
          this.known=words.names.has(normalize(text))
          if(this.known||!source.dictation)this.emit('heard',text.replaceAll(words.lang.unknownToken,'…'))
        }
        const message=words.accept(result,performance.now())
        if(message)this.emit(message.type,message)
      }
      await Promise.all([resume,context.audioWorklet.addModule(new URL('./mic-samples.js',import.meta.url)),
        source.open(words,context.sampleRate,receive,fail)])
      if(!current())return
      clearTimeout(this.deadline)
      const gate=new LevelGate(this.config.vad,context.sampleRate,(...args)=>source.feed(...args),on=>this.emit('level',on))
      const node=this.node=new AudioWorkletNode(context,'local-voice-frames',{numberOfInputs:1,numberOfOutputs:1,outputChannelCount:[1]})
      node.port.onmessage=e=>{if(current()&&!document.hidden)gate.push(e.data)}
      this.input=context.createMediaStreamSource(stream)
      this.input.connect(node).connect(context.destination)
      this.change('listening')
      this.setShowCommand(this.showCommand)
    }catch{fail()}
  }
  stop(){
    this.run++;clearTimeout(this.deadline)
    this.input?.disconnect();this.node?.disconnect();this.node?.port.close()
    this.stream?.getTracks().forEach(t=>t.stop())
    this.source?.close()
    this.context?.close().catch(()=>{})
    this.node=this.input=this.stream=this.context=this.source=null
    if(this.state!=='off')this.change('off')
  }
}

// A single mono quantum queue. Output is always silent. Each block moves
// to the local level gate immediately and is never written to storage.
class Frames extends AudioWorkletProcessor{
  constructor(){
    super()
    this.data=new Float32Array(Math.round(sampleRate*.032))
    this.index=0
  }
  process(inputs){
    const channel=inputs[0]?.[0]
    if(channel)for(const value of channel){
      this.data[this.index++]=value
      if(this.index===this.data.length){
        this.port.postMessage(this.data,[this.data.buffer])
        this.data=new Float32Array(Math.round(sampleRate*.032))
        this.index=0
      }
    }
    return true
  }
}
registerProcessor('local-voice-frames',Frames)

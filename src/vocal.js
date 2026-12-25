// S05 & S13 · Synthesized fallback if the local MP3 files cannot be decoded.
// No game audio is taken from the private clips.
import {rng,ramp} from './land.js'
const tau=2*Math.PI
export function voiceStudy(hz,kind='growl',variant=0){
  const bark=kind==='ruff',random=rng(1885+variant)
  const duration=bark?.405:1.21+.13*variant
  const out=new Float32Array(Math.floor(hz*duration))
  let phase=0,fuzz=0,period=0,irregular=1,strength=0,peak=.001,low=0,breath=0
  const formants=[[0,0],[0,0],[0,0]]
  const tone=(index,h,bw,x)=>{
    const state=formants[index],r=Math.exp(-Math.PI*bw/hz)
    const y=(1-r)*x+2*r*Math.cos(tau*h/hz)*state[0]-r*r*state[1]
    state[1]=state[0];state[0]=y
    return y
  }
  for(let i=0;i<out.length;i++){
    const t=i/hz,k=t/duration
    const u=bark?ramp(0,.053,.071,.269,t):ramp(.04,.32,.43,.93,k)
    const pitch=bark?154+225*u+48*Math.sin(k*12):92+17*u+4*Math.sin(k*14)+3*Math.sin(t*37)+variant*3
    const breathEnvelope=bark?ramp(0,.028,.085,.401,t):ramp(0,.12,.74,1,k)
    const voiceEnvelope=bark?ramp(.008,.048,.119,.288,t):ramp(.034,.23,.73,.987,k)
    const rnd=random()*2-1
    fuzz+=.117*(rnd-fuzz)
    phase+=pitch*irregular/hz
    if(phase>1||!i){
      phase%=1;period++;irregular=.91+.19*random()
      strength=(period%2?1:bark?.78:.49)*(.8+.29*random())
    }
    const pulse=(Math.sin(tau*phase)*.62+Math.sin(tau*phase*2)*.21+Math.exp(-((phase-.22)**2)*370)*1.17)*strength
    const rough=bark?.19:.31
    const pressure=voiceEnvelope*(pulse*(1+rough*fuzz)+.057*rnd)
    const bass=tone(0,bark?490+240*u:298+70*u,bark?174:93,pressure)
    const body=tone(1,bark?1170+380*u:712+100*u,218,pressure+.084*breathEnvelope*rnd)
    const air=tone(2,bark?2160:1460,357,.097*breathEnvelope*rnd+pressure)
    const shape=bark?1:.87+.13*Math.sin(k*37+variant)
    const mixIn=Math.tanh(.94*bass+1.37*body+.42*air+.68*pressure)*shape
    low+=.003*(mixIn-low)
    breath+=.39*(mixIn-low-breath)
    out[i]=breath
    peak=Math.max(peak,Math.abs(breath))
  }
  for(let i=0;i<out.length;i++)out[i]/=peak
  return out
}

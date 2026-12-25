// Wind bearings point *toward* the receiving part of the meadow. North
// is -Z, clockwise positive, in the same frame as first-person yaw.
import {clamp,damp,mix,wrap} from './land.js'

export const patterns=['steady','gusts','shifting']
export const windDefaults={pattern:'shifting',direction:114,strength:54}
const rad=Math.PI/180
export const degrees=a=>((Math.round(a/rad)%360)+360)%360
export function windSettings(params){
  function number(name){
    const value=params?.get(name)
    return value?.trim()&&Number.isFinite(+value)?+value:windDefaults[name]
  }
  const pattern=params?.get('wind')
  return {
    pattern:patterns.includes(pattern)?pattern:windDefaults.pattern,
    direction:Math.round(number('direction')%360+360)%360,
    strength:Math.round(clamp(number('strength'),0,100))
  }
}

// Integrate the distance the air has travelled. Rotating a direction or
// slowing the breeze won't rotate the entire noise pattern about (0, 0).
export class MeadowWind {
  constructor(params){
    this.settings=windSettings(params)
    this.angle=this.settings.direction*rad
    this.x=0;this.z=0;this.time=0
    this.force=0;this.gust=0
  }
  step(dt,quiet){
    const {strength,direction,pattern}=this.settings
    const k=damp(dt,.29),t=this.time+=dt*(quiet?.23:1)
    const turn=pattern==='shifting'?.92*Math.sin(.46*t)+.35*Math.sin(.93*t):0
    this.angle+=wrap(direction*rad+turn-this.angle)*damp(dt,.37)
    if(Math.abs(this.angle)>Math.PI*2)this.angle=wrap(this.angle)
    this.gust=mix(this.gust,pattern==='gusts'?1:pattern==='steady'?.09:.66,k)
    const swell=.5+.32*Math.sin(t*1.17)+.18*Math.sin(t*1.86+.3)
    const desired=.01*strength*(quiet?.24:1)*(1+this.gust*(swell-.5)*1.33)
    this.force=mix(this.force,desired,k)
    if(!strength&&this.force<.0002)this.force=0
    this.dx=Math.sin(this.angle)
    this.dz=-Math.cos(this.angle)
    const travel=dt*(quiet?.25:1)*(.72+2.85*this.force)
    this.x+=this.dx*travel;this.z+=this.dz*travel
  }
}

// Sample at the root, before contact and level-of-detail changes. All
// joints and the attached flower or grain head see the same displacement.
// xy = tip lean in metres per metre of height. z = local variation in light.
export const windGLSL=`
  uniform vec4 windFlow;
  uniform vec3 windTravel;
  vec3 meadowAir(vec2 root){
    vec2 q=root-windTravel.xy;
    float wave=.53*sin(dot(q,vec2(.94,.59)))+.34*sin(dot(q,vec2(-.49,1.42)))
      +.19*sin(dot(q,vec2(1.92,-.36)));
    float ripple=sin(dot(root,vec2(6.92,4.78))-windTravel.z*4.12);
    float gust=(.14+.86*windFlow.w)*wave+.086*ripple;
    float pressure=windFlow.z*max(.026,.219+.241*gust);
    vec2 crosswind=vec2(-windFlow.y,windFlow.x);
    vec2 bend=windFlow.xy*min(.52,pressure)+crosswind*windFlow.z*(.049*wave+.021*ripple);
    return vec3(bend,windFlow.z*gust*1.63);
  }
`

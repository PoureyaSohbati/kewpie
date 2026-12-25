// S04 · One blink across the coat's original eye markings and the two
// clear corneas. Sample fur from just above each lid on the same atlas.
import {values} from './materials.js'

const glints=`
  vec3 reflected=reflect(-normalize(vViewPosition),normal)*mat3(viewMatrix);
  vec2 light=vec2(eye.x*sign(eyeSpace.x),eye.y)-vec2(-.21,.205)-reflected.xy*.121;
  vec2 fleck=light-vec2(.168,-.091);
  float wet=1.31*exp(-115.*dot(light,light))+.49*exp(-295.*dot(fleck,fleck));
  float sky=pow(max(0.,dot(reflected,normalize(vec3(-.31,.91,-.168)))),90.);
  float lamps=pow(max(0.,dot(reflected,normalize(vec3(.83,.46,.21)))),120.);
  outgoingLight*=1.-.39*smoothstep(.02,.92,eye.y);
  outgoingLight+=vec3(.88,.93,1.)*(wet+.37*sky)*(1.-.78*evening);
  outgoingLight+=lamps*fir*.49*vec3(1.,.59,.19);
`
export function eyelids(shader,cornea,blink,pigment,curl){
  shader.uniforms.tugCurl=curl
  shader.uniforms.eyelids=blink
  shader.uniforms.brow={value:pigment}
  shader.uniforms.evening=values.dusk
  shader.uniforms.fir=values.firLight
  shader.vertexShader='varying vec3 eyeSpace;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
    #include <begin_vertex>
    eyeSpace=position;
  `)
  shader.fragmentShader='varying vec3 eyeSpace;uniform float eyelids,evening,fir,tugCurl;uniform sampler2D brow;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
    if(eyeSpace.z>.382 && abs(eyeSpace.y-.66278)<.014){
      float u=(abs(eyeSpace.x+.000335)-.043655)/.01045;
      float v=(eyeSpace.y-.66278-u*.00059)/.00838;
      vec2 eye=vec2(u,v);
      ${cornea?glints:''}
      if((eyelids>.002 || tugCurl>.002) && abs(u)<1.58){
        float r=length(eye);
        float edge=1.-smoothstep(1.01,1.48,r);
        float crease=-.21+.25*u*u;
        float gap=1.52*(1.-eyelids);
        // A lower inner brow narrows the eye only during a hard pull.
        float line=abs(v-crease);
        float focus=tugCurl*(1.-eyelids);
        float browEdge=1.47-focus*(1.077-.38*u);
        float lid=max(smoothstep(gap-.07,gap+.07,line),smoothstep(.88,.98,eyelids));
        lid=max(lid,smoothstep(browEdge-.08,browEdge+.08,v)*focus);
        vec2 sampleUV=eyeSpace.x<0. ?
          vec2(3167.-u*29.-v*3.,2522.+u*9.-v*10.) :
          vec2(2289.-v*10.,3287.-u*31.+v*2.);
        vec3 tint=texture2D(brow,sampleUV/4096.).rgb;
        float fold=.28+.72*smoothstep(.036,.21,line);
        vec3 cover=(.49*tint+vec3(.004,.005,.008))*fold*(1.-evening*.6);
        outgoingLight=mix(outgoingLight,cover,edge*lid);
      }
    }
    if(tugCurl>.001 && eyeSpace.z>.421 && eyeSpace.y<.625){
      float x=abs(eyeSpace.x),y=eyeSpace.y;
      float pad=smoothstep(.425,.452,eyeSpace.z)*smoothstep(.009,.026,x);
      float fold=smoothstep(.567,.584,y)*(1.-smoothstep(.598,.618,y));
      float ridge=sin(418.*(y-.59+.38*x));
      outgoingLight*=1.+pad*tugCurl*fold*(.26*ridge-.16);
      float corner=smoothstep(.028,.043,x)*(1.-smoothstep(.044,.056,x));
      float curve=abs(y-.559-.36*max(0.,x-.029));
      outgoingLight*=1.-pad*tugCurl*corner*(1.-smoothstep(.001,.005,curve))*.76;
    }
    #include <opaque_fragment>
  `)
}

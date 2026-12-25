// One continuous skin on 21 tracked joints and a forearm. Both mesh
// resolutions retain the original full-resolution surface normals.
import * as T from '../lib/three.module.min.js'
import {lightSurface} from './daylight.js'
import {maps,values} from './materials.js'
import {HandRig,handVertex,handNormal,handPosition} from './hand-rig.js'

export function decodeHand(blob,side){
  const buf=new DataView(blob),n=buf.getUint32(4,true),count=buf.getUint32(8,true)
  if(buf.getUint32(0)!==0x484e4432||blob.byteLength!==12+n*26+count*2)throw Error('Invalid HND2 hand mesh')
  const geo=new T.BufferGeometry(),mirror=side?-1:1
  const attrib=(name,k)=>{
    const a=new T.BufferAttribute(new Float32Array(n*k),k)
    geo.setAttribute(name,a)
    return a
  }
  const point=attrib('position',3),normal=attrib('normal',3),uv=attrib('uv',2),under=attrib('insideUV',2)
  const bone=attrib('bone',4),details=attrib('details',4),nails=attrib('nailUV',2)
  for(let i=0;i<n;i++){
    const o=12+i*26
    point.setXYZ(i,buf.getInt16(o,true)*mirror/128000,buf.getInt16(o+2,true)/128000,buf.getInt16(o+4,true)/128000)
    uv.setXY(i,buf.getUint16(o+6,true)/32768,1-buf.getUint16(o+8,true)/49152)
    under.setXY(i,buf.getUint16(o+10,true)/32768,1-buf.getUint16(o+12,true)/49152)
    const x=mirror*buf.getInt8(o+14),y=buf.getInt8(o+15),z=buf.getInt8(o+16)
    const length=Math.hypot(x,y,z)||1
    normal.setXYZ(i,x/length,y/length,z/length)
    const blend=buf.getUint8(o+20)/255
    bone.setXYZW(i,buf.getUint8(o+17),buf.getUint8(o+18)/255,Math.min(buf.getUint8(o+19)/255,1-blend),blend)
    details.setXYZW(i,buf.getUint8(o+21)/255,buf.getUint8(o+22)/255,buf.getUint8(o+23)/255,side)
    nails.setXY(i,buf.getInt8(o+24)/63,buf.getInt8(o+25)/63)
  }
  const indices=new Uint16Array(count)
  for(let i=0;i<count;i++)indices[i]=buf.getUint16(12+n*26+2*(side?count-1-i:i),true)
  geo.setIndex(new T.BufferAttribute(indices,1))
  return geo
}

function skin(rig){
  const mat=new T.MeshStandardMaterial({map:maps.skin,roughness:.502,metalness:0})
  mat.onBeforeCompile=s=>{
    lightSurface(s)
    Object.assign(s.uniforms,{
      handRot:{value:rig.rotation},handDual:{value:rig.dual},handSize:{value:rig.sizes},
      knuckles:{value:rig.knuckles},tips:{value:rig.tips},palmMap:{value:maps.palm},
      sunset:values.sunset,keyDir:values.keyDir
    })
    s.vertexShader=handVertex+s.vertexShader
      .replace('#include <beginnormal_vertex>',handNormal)
      .replace('#include <begin_vertex>',handPosition)
    s.fragmentShader=skinVaryings+s.fragmentShader
      .replace('#include <map_fragment>',complexion)
      .replace('#include <roughnessmap_fragment>',roughness)
      .replace('#include <normal_fragment_maps>',relief)
      .replace('#include <opaque_fragment>',transmission)
  }
  return mat
}

const skinVaryings=`
  varying vec4 surface;
  varying vec2 underUV,plate;
  uniform sampler2D palmMap;
  uniform float sunset;
  uniform vec3 keyDir;
  // The planes on which the two neutral references were photographed
  // are blue. At texture boundaries use a neutral skin sample instead.
  vec3 skinTex(vec3 rgb,vec3 fallback){
    return mix(fallback,rgb,smoothstep(.12,.29,rgb.r-rgb.b));
  }
  float pore(vec2 p){
    vec2 u=fract(p),i=floor(p);
    u=u*u*(3.-2.*u);
    vec4 n=fract(.1231*(i.x+vec4(0,1,0,1))+.1991*(i.y+vec4(0,0,1,1)));
    n=fract((n*(n+19.17)+.25)*(n*53.79+.41));
    return mix(mix(n.x,n.y,u.x),mix(n.z,n.w,u.x),u.y)-.5;
  }
`
const complexion=`
  vec3 back=skinTex(texture2D(map,vMapUv).rgb,vec3(.635,.285,.17));
  vec3 inside=skinTex(texture2D(palmMap,underUV).rgb,vec3(.69,.297,.185));
  float dorsal=surface.x,occlusion=surface.y,thin=surface.z;
  vec3 skinTone=mix(inside*vec3(.825,.688,.617),back*vec3(.87,.765,.719),dorsal);
  vec2 plateCoord=vec2(plate.x*(1.024+.045*plate.y),plate.y-.025);
  vec2 pxy=plateCoord*plateCoord;
  float rim=mix(sqrt(sqrt(dot(pxy,pxy))),length(plateCoord),.61);
  float valid=smoothstep(.68,.884,thin)*smoothstep(.52,.86,dorsal);
  float nail=(1.-smoothstep(.86,1.04,rim))*valid;
  // Short bare nails with a translucent bed, lunula and ivory free edge.
  float crescent=1.-smoothstep(-.72,-.50,plate.y+pxy.x*.396);
  float edge=smoothstep(.67,.84,plate.y+pxy.x*.23);
  float cuticle=(1.-smoothstep(.012,.126,abs(rim-1.025)))*valid;
  vec3 bed=mix(vec3(.596,.248,.176),vec3(.774,.524,.337),.227*crescent+.836*edge);
  skinTone=mix(skinTone,bed*(.86+.246*back.r-.182*pxy.x),nail);
  skinTone*=1.-.112*cuticle;
  skinTone.gb*=1.-vec2(.046,.062)*thin;
  vec2 uv=mix(underUV,vMapUv,smoothstep(.11,.89,dorsal));
  vec2 grid=uv*vec2(1134.,1762.)+surface.w*13.74;
  float grain=pore(grid)/max(1.,.8*length(fwidth(grid)));
  float grain2=pore(grid*.378)/max(1.,.36*length(fwidth(grid)));
  float grainMix=(grain+.33*grain2)*(1.-nail);
  diffuseColor.rgb*=skinTone*(1.+grainMix*.073)*vec3(occlusion,occlusion*occlusion,occlusion*occlusion);
`
const roughness=`
  float roughnessFactor=mix(.492+.052*(1.-dorsal)+.18*grainMix,.267+.057*pxy.x,nail);
`
const relief=`
  // Skin creases and pores perturb the lighting in the tangent plane.
  // Differentiating the blended plates avoids a seam on the finger sides.
  vec3 stepX=dFdx(-vViewPosition),stepY=dFdy(-vViewPosition);
  float bump=(dot(skinTone,vec3(.45,.5,.05))+.144*grainMix)*.000492;
  vec3 u=cross(stepY,normal),v=cross(normal,stepX);
  float det=dot(stepX,u);
  vec3 grad=(u*dFdx(bump)+v*dFdy(bump))*sign(det)/max(abs(det),1.e-11);
  normal=normalize(normal-grad*(1.-.895*nail)/max(1.,4.*length(grad)));
`
const transmission=`
  vec3 eye=normalize(vViewPosition),sun=mat3(viewMatrix)*keyDir;
  float contour=1.-clamp(dot(normal,eye),0.,1.);
  float rimLight=contour*contour;
  float horizon=smoothstep(.08,.76,dot(-eye,sun));
  float front=smoothstep(-.19,.55,dot(normal,sun));
  float solar=clamp(reflectedLight.directDiffuse.r/(diffuseColor.r+.028),0.,1.);
  // Soft warm transmission at the thin edges of the finger pads.
  float lit=mix(1.,skyPatch.r,afternoon)*sunset*(.14+.86*horizon)*(.34+.66*solar);
  float lightWrap=(.05+.79*front)*(.86+.81*thin);
  float gleam=pow(max(0.,dot(normal,normalize(eye+sun))),31.);
  outgoingLight*=mix(vec3(1.),mix(vec3(.77,.848,.997),vec3(1.07,.985,.921),front),sunset);
  // A warmer, soft reflection from the straw, strongest underneath
  // and on the edges of the fingers. Retain the narrow blade shadows.
  float straw=afternoon*skyPatch.b;
  outgoingLight+=diffuseColor.rgb*vec3(.136,.062,.028)*straw*(.52+.65*thin);
  outgoingLight+=vec3(1.,.668,.362)*lit*gleam*(.47+grainMix*.44);
  outgoingLight+=vec3(1.,.321,.114)*rimLight*(lit*lightWrap+.058+.44*reflectedLight.indirectDiffuse.r);
  outgoingLight+=vec3(1.,.687,.338)*pow(rimLight,3.)*lit*lightWrap*.54;
  #include <opaque_fragment>
`

export class HandSkin extends HandRig {
  constructor(root,lite,side){
    super(side)
    const mesh=new T.Mesh(decodeHand(maps.hands,side),skin(this))
    mesh.frustumCulled=false
    root.add(mesh)
    this.mesh=mesh
  }
}

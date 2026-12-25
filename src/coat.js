// S03–14 · One rest mesh with a family of swept locks. A strand's root
// shares its two joint weights, pigment and normals with the living skin.
import * as T from '../lib/three.module.min.js'
import {rng,smooth} from './land.js'
import {lightSurface} from './daylight.js'
import {values,maps} from './materials.js'
import {V,quat} from './shapes.js'
import {rest,joint as J,tailScale} from './anatomy.js'

export function decodeCoat(bin){
  const b=new DataView(bin),count=b.getUint32(0,true),indices=b.getUint32(4,true)
  if(bin.byteLength!==8+16*count+2*indices||count>65535)throw Error('Invalid coat data')
  const pos=new Float32Array(3*count),colors=pos.slice(),bones=pos.slice(),guides=new Float32Array(4*count)
  const toLight=Array.from({length:256},(_,i)=>T.ColorManagement.colorSpaceToWorking(new T.Color(i/255,0,0),T.SRGBColorSpace).r)
  for(let i=0;i<count;i++){
    const base=8+16*i
    for(let k=0;k<3;k++){
      pos[i*3+k]=b.getInt16(base+2*k,true)/32000
      colors[i*3+k]=toLight[b.getUint8(base+6+k)]
      bones[i*3+k]=b.getUint8(base+9+k)/(k===2?255:1)
      guides[i*4+k]=b.getInt8(base+12+k)/126
    }
    guides[i*4+3]=b.getUint8(base+15)/3000
  }
  const geo=new T.BufferGeometry()
  for(const [name,data,c] of [['position',pos,3],['color',colors,3],['bone',bones,3],['guide',guides,4]])
    geo.setAttribute(name,new T.BufferAttribute(data,c))
  geo.setIndex(new T.BufferAttribute(new Uint16Array(bin,8+count*16,indices),1))
  geo.computeVertexNormals()
  return geo
}

function coatCards(body,lite){
  // A short, tapered strip follows each guard hair. Sample between the
  // guides in the rest mesh once. The GPU bends and lights each hair.
  const geo=new T.InstancedBufferGeometry(),a=body.attributes
  const base=lite?[-1,0,0,1,0,0,-.14,1,0,.14,1,0]:
    [-1,0,0,1,0,0,-.784,.346,0,.784,.346,0,-.412,.709,0,.412,.709,0,-.056,1,0,.056,1,0]
  geo.setAttribute('position',new T.Float32BufferAttribute(base,3))
  geo.setIndex(lite?[0,1,2,2,1,3]:[0,1,2,2,1,3,2,3,4,4,3,5,4,5,6,6,5,7])
  const r=rng(24691),indices=body.index.array
  const density=lite?.43:.87,selected=[]
  for(let i=0;i<indices.length;i+=3){
    const j=indices[i],length=a.guide.getW(j)
    if(length<.0017)continue
    const d=(.65+smooth(.006,.031,length)*.73)*density
    const count=Math.floor(d+r())
    for(let k=0;k<count;k++)selected.push(i)
  }
  const n=selected.length,weights=new Float32Array(3*n)
  // A fixed permutation makes every prefix a sample of the entire coat.
  // Receding from the camera only thins it. The roots, seeds and lengths
  // of the remaining strands stay put, including on the mobile mesh.
  const order=new Uint32Array(n),pick=rng(49208)
  for(let i=0;i<n;i++){
    const j=Math.floor(pick()*(i+1))
    order[i]=order[j];order[j]=i
  }
  for(let i=0;i<n;i++){
    const x=Math.sqrt(r()),y=r()
    weights[3*i]=1-x;weights[3*i+1]=x*y;weights[3*i+2]=x*(1-y)
  }
  for(const [key,name] of [['position','origin'],['normal','normal'],['color','color'],['bone','bone'],['guide','guide']]){
    const attr=a[key],k=attr.itemSize,v=new Float32Array(n*k)
    for(let i=0;i<n;i++){
      const at=selected[i],out=order[i]*k
      for(let j=0;j<k;j++){
        if(key==='bone')v[out+j]=attr.array[indices[at]*k+j]
        else for(let u=0;u<3;u++)v[out+j]+=weights[i*3+u]*attr.array[indices[at+u]*k+j]
      }
    }
    geo.setAttribute(name,new T.InstancedBufferAttribute(v,k))
  }
  const seeds=new Uint8Array(n*4)
  for(let i=0;i<n;i++)for(let k=0;k<4;k++)seeds[order[i]*4+k]=r()*256
  geo.setAttribute('seed',new T.InstancedBufferAttribute(seeds,4,true))
  geo.instanceCount=n
  return geo
}

const preamble=`
  attribute vec3 bone;
  attribute vec4 guide;
  uniform mat4 palette[${J.count}];
  varying vec3 restP;
  mat4 rig(){return palette[int(bone.x)]*(1.-bone.z)+palette[int(bone.y)]*bone.z;}
`
function coatMaterial(matrix,cards,lite,touch,scarf,budget){
  const mat=new T.MeshStandardMaterial({
    vertexColors:true,roughness:.76,metalness:0,
    ...(cards?{side:T.DoubleSide}:{})
  })
  mat.customProgramCacheKey=()=>cards?'groom-strand':'groom-base'
  mat.onBeforeCompile=s=>{
    s.uniforms.palette={value:matrix}
    s.uniforms.brush=touch
    s.uniforms.windTime=values.windTime
    s.uniforms.sunset=values.sunset
    s.uniforms.keyDir=values.keyDir
    s.uniforms.tie={value:scarf}
    if(cards)s.uniforms.budget=budget
    lightSurface(s)
    s.vertexShader=preamble+`
      uniform vec4 brush;
      varying float contact;
      float petting(vec3 p){
        if(brush.w==0.)return 0.;
        vec3 v=(p-brush.xyz)*vec3(1.,.84,.752);
        return (1.-smoothstep(.00016,.0039,dot(v,v)))*brush.w;
      }
    `+(cards?`
      attribute vec3 origin;
      attribute vec4 seed;
      uniform mat4 tie;
      uniform vec2 budget;
      uniform float windTime;
      varying float tip;
      varying vec3 shaft;
    `:'')+s.vertexShader.replace('#include <beginnormal_vertex>',`
      #include <beginnormal_vertex>
      mat4 deform=rig();
      objectNormal=mat3(deform)*objectNormal;
    `).replace('#include <begin_vertex>',cards?`
      vec3 n=normalize(objectNormal);
      vec3 root=(deform*vec4(origin,1.)).xyz;
      vec3 flow=mat3(deform)*guide.xyz;
      // Nearby roots share a parting. A few longer hairs escape the lock.
      float curl=sin(146.*origin.x+58.*origin.y+29.*origin.z+1.04*sin(117.*origin.z-37.*origin.y));
      float loose=smoothstep(.89,1.,seed.y);
      vec3 tangent=flow-n*dot(flow,n)+(.161+.241*loose)*(seed.xyz-.5);
      vec3 side=normalize(cross(n,tangent)+vec3(.00001));
      vec3 t=normalize(tangent);
      // On the turn of the pinna the projected guide can reverse almost
      // vertically. Keep the silky fringe falling over the fold instead.
      float ear=step(3.5,bone.x)*(1.-step(5.5,bone.x));
      float crown=smoothstep(.021,.59,t.y)*ear;
      t=normalize(t+vec3(.07*sign(origin.x),-.87,.27)*crown+.068*flow);
      float y=position.y;
      float len=guide.w*(.802+.417*seed.w+.17*loose+.122*curl);
      float ruff=step(.5,bone.x)*(1.-step(1.5,bone.x));
      float thickness=length(tangent);
      len*=mix(.62,1.,smoothstep(.03,.63,thickness));
      len*=1.-.187*smoothstep(.678,.714,origin.y)*smoothstep(.247,.352,origin.z);
      len*=(1.-.42*crown)*(1.-${lite?'.22':'.11'}*ruff);
      float weight=smoothstep(.007,.034,len);
      float wisp=sin(origin.x*109.+origin.y*121.+origin.z*52.);
      float swing=sin(windTime*4.7+origin.z*17.+root.x*26.);
      vec3 path=t*(.92*y)+n*(y*(.733+.383*seed.z+.115*curl-.569*y)-.029);
      vec3 bend=side*((seed.y-.5)*.196+.19*wisp+.126*curl+.081*swing*weight);
      bend.y-=.153*weight+ear*.052;
      path+=bend*y*y;
      // The actual pads sweep away the longer guards. Let the tips
      // compress and part while each root stays tied to its joint.
      contact=petting(root+path*len);
      vec3 deflect=root-brush.xyz;
      path+=(clamp(deflect-n*dot(deflect,n),vec3(-.04),vec3(.04))*11.
        +vec3(-.13,-.41,-.32)-n*.23)*contact*y;
      vec3 offset=root+path*len;
      // Compress the longer hair beneath the cotton as the collar moves.
      if(bone.x<1.5||bone.x>6.5){
        vec3 p=(tie*vec4(offset,1.)).xyz;
        float r=max(.001,length(p.xz)),z=p.z/r;
        float fromTop=.017-.084*z-p.y;
        float bib=.049+.112*max(0.,1.-abs(atan(p.x,p.z)-.167)/1.18);
        float pressure=smoothstep(-.013,.001,fromTop)*(1.-smoothstep(bib-.006,bib+.019,fromTop))
           *(1.-smoothstep(.198,.275,r));
        vec3 tuck=vec3(p.x,0.,p.z)/r*mat3(tie);
        offset-=tuck*(max(r-.104,0.)*pressure);
      }
      vec3 eye=cameraPosition-(modelMatrix*vec4(offset,1.)).xyz;
      vec3 along=t*.92+n*(.733+.383*seed.z+.115*curl-1.138*y)+2.*bend*y;
      shaft=normalize(mat3(modelViewMatrix)*along);
      vec3 strip=normalize(cross(eye*mat3(modelMatrix),along));
      float crownHair=smoothstep(.68,.72,origin.y)*smoothstep(.242,.34,origin.z);
      float width=(.000246+.0063*len)*(1.-.24*crownHair)*${lite?'1.86':'1.'}*(.73+.71*seed.x);
      // Taper the last 14 percent before the next distance cut.
      float keep=smoothstep(0.,max(1.,budget.x*.14),budget.x-float(gl_InstanceID));
      vec3 transformed=offset+strip*position.x*width*budget.y*keep;
      restP=origin;
      tip=.381+y*.586+seed.x*.458+.119*curl;
      vColor.rgb*=tip;
    `:`
      vec3 transformed=(deform*vec4(position,1.)).xyz;
      contact=petting(transformed);
      restP=position;
    `)
    s.fragmentShader='varying float contact;varying vec3 restP;\n'+(cards?'varying float tip;varying vec3 shaft;uniform float sunset;uniform vec3 keyDir;\n':'')+s.fragmentShader
    if(cards){
      s.fragmentShader=s.fragmentShader.replace('#include <normal_fragment_begin>',`
        #include <normal_fragment_begin>
        normal*=faceDirection;
      `)
    }
    s.fragmentShader=s.fragmentShader.replace('#include <opaque_fragment>',`
      // Anisotropic soft edge scatter in the coat, subtle root variation.
      float hair=fract(5213.*sin(dot(floor(restP*vec3(837.,971.,723.)),vec3(13.,39.,72.))));
      // A slow wave and finer streaks in the brushed undercoat. Sample
      // in the bind pose so the highlights stay attached as she runs.
      float bend=sin(91.*restP.z+42.*restP.y-26.*restP.x);
      float locks=sin(184.*restP.x+92.*restP.y+18.*restP.z+1.34*bend);
      float wisps=sin(551.*restP.x-126.*restP.z+73.*restP.y+3.16*locks);
      float streak=.9+.123*locks+.074*wisps+.126*hair;
      float glancing=1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.);
      float rim=glancing*glancing;
      float black=1.-smoothstep(.011,.087,diffuseColor.r);
      outgoingLight*=streak*(.913+.143*hair)*(1.-.322*black);
      vec3 head=restP-vec3(0.,.637,.323);
      float cheek=smoothstep(.059,.084,abs(head.x))*(1.-smoothstep(.0,.082,abs(head.y-.006)))
        *smoothstep(.007,.032,head.z)*(1.-smoothstep(.054,.091,head.z));
      outgoingLight*=1.-.34*cheek;
      // A denser shadow at the throat, immediately below the mandible.
      float bib=(1.-smoothstep(.047,.125,abs(restP.x)))*smoothstep(.27,.347,restP.z)
        *(1.-smoothstep(.573,.619,restP.y))*smoothstep(.432,.519,restP.y);
      outgoingLight*=1.-.49*bib;
      outgoingLight+=(vec3(.005,.007,.012)+.21*reflectedLight.directDiffuse)*rim;
      ${cards?`
      // Long specular lobe across the fibre instead of along its normal.
      vec3 eye=normalize(vViewPosition);
      vec3 key=mat3(viewMatrix)*keyDir;
      vec3 halfAngle=normalize(eye+key);
      float fibre=dot(normalize(shaft),halfAngle);
      float facing=clamp(.43+.9*dot(normal,key),0.,1.);
      float sheen=exp(-26.*fibre*fibre)*(.29+rim*.8)*facing;
      outgoingLight*=.23+tip*.72;
      vec3 tint=mix(vec3(.008,.014,.025),vec3(.061,.04,.022),sunset);
      float direct=mix(1.,skyPatch.r,afternoon);
      outgoingLight+=tint*sheen*tip*(.56+hair*.69)*(1.-.7*bib)*direct;
      // Silky, blue-tinted skylight on upward-facing strands, and the
      // transmitted sun on very fine tips along the light-facing edge.
      vec3 high=mat3(viewMatrix)*normalize(vec3(.184,.91,.367));
      float skyFibre=dot(normalize(shaft),normalize(high+eye));
      float skyGloss=exp(-17.*skyFibre*skyFibre)*clamp(.47+.68*dot(normal,high),0.,1.);
      float gleam=(.41+rim)*streak*tip*tip*black*(1.-.58*cheek);
      outgoingLight+=vec3(.013,.026,.058)*skyGloss*gleam*skyPatch.g*afternoon;
      float back=clamp(.29-.91*dot(key,eye),0.,1.);
      float glow=back*rim*facing*direct*smoothstep(.762,1.39,tip);
      outgoingLight+=vec3(.481,.215,.061)*glow*afternoon;

      `:''}
      outgoingLight*=1.-.56*contact;
      #include <opaque_fragment>`)
  }
  return mat
}

const origin=V(),axis=V(),target=V(),q=new T.Quaternion(),m=new T.Matrix4()
const a1=V(),a2=V(),one=V(1,1,1)
function segment(out,a,b,p,r,thick=1){
  // Bind along a bone. Flexion changes length without also scaling its radius.
  axis.subVectors(b,a)
  target.subVectors(r,p)
  const stretch=target.length()/axis.length()
  q.setFromUnitVectors(axis.normalize(),target.normalize())
  const {x,y,z}=axis,k=stretch-thick
  m.set(thick+k*x*x,k*x*y,k*x*z,0, k*y*x,thick+k*y*y,k*y*z,0,
    k*z*x,k*z*y,thick+k*z*z,0, 0,0,0,1)
  out.makeRotationFromQuaternion(q).multiply(m)
  out.setPosition(origin.copy(a).applyMatrix4(out).negate().add(p))
}
function rigid(out,ref,to,rotation){
  out.makeRotationFromQuaternion(rotation)
  out.setPosition(origin.copy(ref).applyQuaternion(rotation).negate().add(to))
}
function around(out,pivot,r,head){
  const absolute=a1.copy(rest.head).add(pivot)
  rigid(out,absolute,a2.copy(absolute).applyMatrix4(head),r)
}
export class Coat{
  constructor(parent,lite){
    const matrix=this.matrix=Array.from({length:J.count},()=>new T.Matrix4())
    this.scarf=new T.Matrix4()
    this.touch={value:new T.Vector4(0,0,0,0)}
    const body=decodeCoat(maps.kewpie)
    const mesh=this.base=new T.Mesh(body,coatMaterial(matrix,false,lite,this.touch))
    mesh.customDepthMaterial=new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking})
    mesh.customDepthMaterial.onBeforeCompile=s=>{
      s.uniforms.palette={value:matrix}
      s.vertexShader=preamble+s.vertexShader.replace('#include <begin_vertex>','vec3 transformed=(rig()*vec4(position,1.)).xyz;')
    }
    this.budget={value:new T.Vector2()}
    const fur=this.fur=new T.Mesh(coatCards(body,lite),coatMaterial(matrix,true,lite,this.touch,this.scarf,this.budget))
    this.count=fur.geometry.instanceCount
    fur.receiveShadow=mesh.receiveShadow=mesh.castShadow=true
    mesh.frustumCulled=fur.frustumCulled=false
    parent.add(mesh,fur)
    this.range=lite?2.06:2.84
  }
  pose(s,d,time,dist,gape,follow){
    const ratio=Math.min(1,this.range/Math.max(.01,dist))
    const fraction=1.17*ratio*ratio*smooth(17,10,dist)
    const keep=this.count*fraction
    this.budget.value.set(keep,1+1.37*(1-ratio))
    this.fur.geometry.instanceCount=Math.min(this.count,Math.ceil(keep))
    this.fur.visible=keep>0
    const a=this.matrix
    segment(a[0],rest.hip,rest.chest,s.hip,s.chest,1+.009*d.breath)
    segment(a[1],rest.chest,rest.head,s.chest,s.head,1+.016*d.breath)
    segment(a[J.tail],rest.tail,rest.tip,s.tail,a1.lerpVectors(s.tail,s.tip,tailScale),tailScale)
    rigid(a[3],rest.head,s.head,s.q)
    for(let k=0;k<2;k++){
      const sign=k?1:-1
      const beat=.43*d.pace*Math.sin(d.a+sign*.7)
      const alert=d.ears-.29+.12*sign*Math.sin(4.21*time)+beat
      const flop=follow?.bounce||0
      const roll=follow?.roll||0
      const yaw=follow?.yaw||0
      const rot=s.q.clone().multiply(quat(-.37*alert-.84*flop,-sign*.08*alert+yaw,
        sign*(.32*alert+.51*flop)+roll))
      around(a[J.earL+k],V(.063*sign,.064,-.018),rot,a[J.head])
    }
    around(a[J.jaw],V(0,-.044,.048),s.q.clone().multiply(quat(gape)),a[J.head])
    for(let i=0;i<4;i++){
      const b=rest.legs[i],t=s.legs[i],j=J.legs+i*4
      for(let k=0;k<3;k++)segment(a[j+k],b[k],b[k+1],t[k],t[k+1])
      const roll=(t[4]?-.28:1.19)*d.rear+t[5]*(1-d.rear)
      const q=quat(roll+(t[4]?2.84*d.sploot:0))
      if(t.jump)q.slerp(quat(t.jump.roll,t.jump.yaw),t.jump.weight)
      rigid(a[j+3],b[3],t[3],q)
    }
  }
}

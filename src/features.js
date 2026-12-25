// S03–14 · The wet surfaces move independently of the groom. The iris,
// nose, mouth, teeth, whiskers and tongue are built here, in head space.
import * as T from '../lib/three.module.min.js'
import {lightSurface} from './daylight.js'
import {values} from './materials.js'
import {V,Batch,rgb,quat} from './shapes.js'
import {clamp,rng,smooth,mix} from './land.js'
const {sin,cos,sqrt,abs,exp,PI}=Math
function pixels(n,fn){
  const data=new Uint8Array(n*n*4)
  for(let i=0;i<n*n;i++){
    const u=(i%n+.5)/n,v=((i/n|0)+.5)/n
    const c=fn(u,v)
    for(let j=0;j<3;j++)data[i*4+j]=clamp(c[j],0,255)
    data[i*4+3]=255
  }
  const map=new T.DataTexture(data,n,n)
  map.generateMipmaps=true;map.minFilter=T.LinearMipmapLinearFilter
  map.magFilter=T.LinearFilter;map.needsUpdate=true
  return map
}
function irisMap(sign){
  const map=pixels(256,(u,v)=>{
    const x=(u-.5)*2.46+.054*sign,y=(v-.5)*2.13+.038,r=Math.hypot(x,y)
    const a=Math.atan2(y,x)
    // A narrow, uneven ring of ice blue. Keep all reflection out of
    // the pigment map so a glanced pupil moves beneath a wet surface.
    const rays=a+.015*sin(a*9+4*r)+.008*Math.cos(21*a-6*r)
    const lines=.076*sin(rays*122+r*12)+.092*sin(rays*77+r*7)
        +.085*sin(rays*29+4*sin(r*2+a))+.077*sin(11*a+sign)
    const ring=smooth(1.03,.875,r+.015*sin(a*17)), pupil=smooth(.636,.799,r+.028*sin(a*16))
    const k=ring*pupil*(.798+lines+.096*sin(r*15.-.96)-.33*y)
    const cloud=smooth(.61,.91,r)*smooth(1.,.87,r)*smooth(.18,-.67,y)
    return [4+175*k+24*cloud,4+194*k+24*cloud,6+209*k+25*cloud]
  })
  map.colorSpace=T.SRGBColorSpace
  return map
}
function cornea(sign){
  const eye=new T.MeshPhysicalMaterial({map:irisMap(sign),roughness:.178,
    clearcoat:.23,clearcoatRoughness:.116,specularIntensity:.41})
  const lid=eye.userData.lid={value:1}
  eye.onBeforeCompile=s=>{
    lightSurface(s)
    s.uniforms.lid=lid
    s.uniforms.evening=values.dusk
    s.uniforms.fir=values.firLight
    s.vertexShader='uniform float lid;varying vec2 lensUV;\n'+s.vertexShader.replace(
      '#include <uv_vertex>',`#include <uv_vertex>
      // During the blink the lid travels down over the iris. Only the
      // visible aperture narrows. Keep the pupil at its actual diameter.
      vMapUv.y+=(uv.y-.5)*(lid-1.)-.145*(1.-lid);
      lensUV=uv;`)
    s.fragmentShader='uniform float evening,fir,lid;varying vec2 lensUV;\n'+s.fragmentShader.replace(
      '#include <opaque_fragment>',`
      vec2 v=(lensUV-.5)*2.;
      float edge=dot(v,vec2(v.x,1.59*v.y));
      float socket=(1.-.69*smoothstep(.59,1.12,edge))*(1.-.5*smoothstep(.195,.81,v.y));
      vec3 dir=reflect(-normalize(vViewPosition),normal)*mat3(viewMatrix);
      float sky=smoothstep(.21,.91,dir.y);
      float glint=pow(max(0.,dot(dir,normalize(vec3(-.25,.96,-.13)))),146.);
      float glancing=pow(max(0.,dot(dir,normalize(vec3(-.03,.98,-.226)))),402.);
      float sand=pow(max(0.,dot(dir,normalize(vec3(.83,.48,.19)))),129.);
      vec3 reflected=vec3(.004,.007,.012)*sky*sky+.32*fir*vec3(1.,.42,.11)*sand;
      reflected+=vec3(.76,.87,1.)*(glint*.39+.26*glancing);
      vec2 aperture=v-vec2(-.246+.141*dir.x,.205+.124*dir.y);
      aperture.y*=lid;
      // A second, broad opening in the sky reflects on both corneas,
      // with a small break between the two points of light.
      vec2 fleck=aperture-vec2(.147,-.074);
      float dotA=dot(aperture,aperture);
      float dotB=dot(fleck,fleck);
      float spark=exp(-141.*dotA)*1.61+.71*exp(-513.*dotB);
      reflected+=vec3(.932,.96,1.)*spark;
      // The lower wet line holds a quiet, thin reflection.
      float tear=exp(-440.*pow(abs(v.y+.688*sqrt(max(.002,1.-v.x*v.x))),2.));
      reflected+=.068*tear*vec3(.74,.87,1.);
      reflected+=vec3(.024,.021,.018)*smoothstep(.84,1.,edge)*(1.-smoothstep(-.65,.3,v.y));
      outgoingLight=outgoingLight*socket+reflected*socket*lid*(1.-.73*evening);
      #include <opaque_fragment>`)
  }
  return eye
}
// An almond-shaped convex patch, tilted outwards with the brow bone.
function eyePatch(){
  const mesh=new T.PlaneGeometry(1,1,26,15),p=mesh.attributes.position
  for(let i=0;i<p.count;i++){
    const x=p.getX(i)*2,y=p.getY(i)*2
    const f=sqrt(Math.max(.003,1-x*x))
    const v=y*f*(y>0?.772:.747)+.026*x*(1-x*x)
    mesh.attributes.uv.setXY(i,.5+x*.5,.5+v*.5)
    p.setXYZ(i,.01348*x,v*.01251,.00626*sqrt(Math.max(.001,1-x*x*.91-v*v*.85)))
  }
  mesh.computeVertexNormals()
  return mesh
}
function nose(parent,lite){
  // The pebbled surface of the planum is a network of shallow grooves.
  // Generate it once in UV space, wrapping the grid at the back seam.
  const rand=rng(8551),nx=59,ny=31
  const sites=Array.from({length:nx*ny},()=>[.13+.74*rand(),.13+.74*rand()])
  const map=pixels(lite?128:256,(u,v)=>{
    let first=8,second=9
    const x=u*nx,y=v*ny,i=Math.floor(x),j=Math.floor(y)
    for(let a=i-1;a<=i+1;a++)for(let b=j-1;b<=j+1;b++){
      const site=sites[(a+nx)%nx+nx*((b+ny)%ny)]
      const d=(x-a-site[0])**2+(y-b-site[1])**2
      if(d<first){second=first;first=d}else if(d<second)second=d
    }
    const k=87+76*smooth(.012,.3,second-first)+46*(1-first)+39*rand()
    return [k,k,k]
  })
  const geo=new T.SphereGeometry(1,lite?44:92,lite?30:58)
  const p=geo.attributes.position,color=[]
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),y=p.getY(i),z=p.getZ(i),a=abs(x)
    // Compressed top plane, oblique nostrils and the slit which runs
    // back round each wing. Keep the narrow groove down the philtrum.
    const groove=exp(-x*x*168)*smooth(.35,-.73,y)
    const hole=Math.hypot((a-.496)*1.26,(y+.035+.227*(a-.47))*(1.41+.18*a))
    const wing=.713*exp(-226*(y+.16+.16*(a-.78))**2)*smooth(.5,.73,a)
    const voids=Math.max(smooth(.331,.171,hole),wing)*smooth(.06,.49,z)
    const rim=.077*exp(-63*(hole-.39)**2)*smooth(-.3,.31,y)
    const width=.0254*x*(1+.164*y+.019*smooth(.04,-.59,y))
    const h=.0226*(y-.124*smooth(.21,1.,y)+.051*smooth(-.61,-.98,y))+.0002*x*x+.00048*groove
    p.setXYZ(i,width,h,.0188*(z*(1-.093*groove)+rim-.346*voids-.18*smooth(.73,1.,a)))
    const k=(.73+.24*y)*(1-.998*voids)*(1-.33*groove)
    color.push(.017*k,.015*k,.018*k)
  }
  geo.setAttribute('color',new T.Float32BufferAttribute(color,3))
  geo.computeVertexNormals()
  const mat=new T.MeshStandardMaterial({vertexColors:true,roughness:.693,
    roughnessMap:map,bumpMap:map,bumpScale:.00054})
  mat.onBeforeCompile=s=>{
    lightSurface(s)
    s.fragmentShader=s.fragmentShader.replace('#include <opaque_fragment>',`
      // Damp leather catches broken highlights on the upper plane.
      // Diffuse occlusion in the two nasal recesses stays deep and soft.
      float bead=texture2D(bumpMap,vBumpMapUv).r;
      float cavity=smoothstep(.001,.007,diffuseColor.r);
      vec3 norm=normal*mat3(viewMatrix);
      float sheen=smoothstep(.14,.81,norm.y)*bead*bead;
      outgoingLight=outgoingLight*(.746+.399*bead)*(.25+.75*cavity)
        +vec3(.024,.027,.035)*sheen*cavity*afternoon;
      #include <opaque_fragment>`)
  }
  const nose=new T.Mesh(geo,mat)
  nose.position.set(0,-.015,.175);nose.rotation.x=-.214
  parent.add(nose)
}
// Each side has fewer, thicker guard hairs above the eye and multi-
// coloured whiskers from slightly uneven roots on the muzzle.
function whiskers(parent,lite){
  const pos=[],color=[],r=rng(1127),m=lite?5:9
  for(const k of [-1,1])for(let i=0;i<m+3;i++){
    const above=i>=m
    const root=above?V(k*(.044+r()*.012),.047+r()*.008,.079):
      V(k*(.034+r()*.008),-.026-.022*r(),.119+.035*r())
    const length=above?.024+.011*r():.021+r()*.047
    const bend=above?.035:.042*(r()-.764),dz=.012+.026*r(),bow=.003+.007*r()
    const pigment=rgb(above?0x7a756a:i%4?0xffefd3:0x4b3933)
    function point(t){
      const p=root.clone()
      p.x+=k*length*t;p.y+=bend*t+bow*sin(t*PI);p.z+=dz*t+.0038*t*t
      return p
    }
    let a=point(0)
    for(let j=1;j<6;j++){
      const b=point(j/5)
      pos.push(...a.toArray(),...b.toArray())
      color.push(...pigment.toArray())
      pigment.multiplyScalar(.826)
      color.push(...pigment.toArray())
      a=b
    }
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  geo.setAttribute('color',new T.Float32BufferAttribute(color,3))
  parent.add(new T.LineSegments(geo,new T.LineBasicMaterial({
    transparent:true,opacity:lite?.117:.191,vertexColors:true,depthWrite:false})))
}

export function tongue(parent,lite=false){
  const geo=new T.SphereGeometry(1,lite?24:64,lite?14:39),pos=geo.attributes.position,colors=[]
  for(let i=0;i<pos.count;i++){
    const x=pos.getX(i),y=pos.getY(i),t=(pos.getZ(i)+1)*.5
    // Wide root behind the lower lip, then a thin, downturned blade.
    // Sweep the centre past the lower incisors before letting it sag.
    const furrow=exp(-217*(x+.021*sin(5*t))**2)*smooth(.994,.71,t)
    const w=.0258*(1.04-.072*t+.159*smooth(.52,.941,t))*x*(1+.31*t*t*t)
    const cup=y*(.0094-.005*t)-.0021*furrow-.0023*cos(x*3.47)
    const twist=.0022*x*sin(t*4.71)
    const fall=.0121*t+.0269*t*t*t*t-.0018*exp(-134*x*x)*smooth(.95,1,t)
    const reach=.096*sin(1.42*t)+.005*t
    pos.setXYZ(i,w+.0027*t*t,cup-fall+twist,reach-.0018*furrow)
    geo.attributes.uv.setXY(i,.5+w*17.6,t)
    const blush=.94+.085*sin(8*x+3*y+2.5*t)+.025*cos(37*x-9*t)
    const flushed=.192+.754*smooth(.222,.738,t)+.236*t
    colors.push(...rgb(0xd65c5e).multiplyScalar(blush*flushed*(1-.34*furrow)*(1-.038*sin(27*x+6*y))).toArray())
  }
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  geo.computeVertexNormals()
  const seed=rng(2227)
  const papillae=pixels(128,()=>{const p=75+seed()*175;return [p,p,p]})
  const obj=new T.Mesh(geo,new T.MeshPhysicalMaterial({vertexColors:true,roughness:.393,specularIntensity:.29,
    bumpMap:papillae,bumpScale:.00023,side:T.DoubleSide}))
  obj.material.onBeforeCompile=s=>{
    lightSurface(s)
    s.fragmentShader=s.fragmentShader.replace('#include <opaque_fragment>',`
      float pad=texture2D(bumpMap,vBumpMapUv).r;
      float roll=smoothstep(.29,.91,vBumpMapUv.y);
      float through=smoothstep(.15,.5,abs(vBumpMapUv.x-.5));
      outgoingLight*=.912+.142*pad;
      outgoingLight+=vec3(.043,.012,.004)*afternoon*roll*(.35+.65*through);
      #include <opaque_fragment>`)
  }
  parent.add(obj)
  return obj
}
export class Features{
  constructor(parent,lite){
    const head=this.head=new T.Group()
    parent.add(head)
    const lens=eyePatch()
    this.eyes=[-1,1].map(sign=>{
      const m=new T.Mesh(lens,cornea(sign))
      m.position.set(sign*.0416,.017,.0832)
      m.rotation.set(-.028,sign*.294,sign*.139,'YXZ')
      head.add(m)
      return m
    })
    nose(head,lite)
    whiskers(head,lite)
    this.details=new Batch(head,new T.SphereGeometry(1,lite?12:20,lite?9:14),40,
      new T.MeshStandardMaterial({roughness:.79}),true)
    this.details.mesh.material.onBeforeCompile=s=>lightSurface(s)
    this.tongue=tongue(head)
    this.cut=lite?3.85:6.1
    // Even at the far end of the field the dark nose against her blaze
    // reads clearly. Keep the main marks in a single low-cost draw.
    this.far=new Batch(parent,new T.SphereGeometry(1,8,6),12,
      new T.MeshStandardMaterial({roughness:.47}),true)
  }
  distant(s,d,dog,gape){
    const f=this.far
    f.mesh.position.copy(s.head)
    f.mesh.quaternion.copy(s.q)
    f.reset()
    f.add(V(0,-.015,.175),.025,.019,.019,0x171418,quat(-.214))
    for(let i=0;i<2;i++){
      const k=i?1:-1,open=1-d.shut
      const q=this.eyes[i].quaternion
      f.add(V(k*.0416,.0168,.082),.0142,.002+.0079*open,.0062,0x111118,q)
      if(open>.33){
        f.add(V(k*.0416,.0168,.083),.0108,.0085*open,.0062,0x899cb0,q)
        f.add(V(k*.0413,.0171,.0855),.0084,.0074*open,.0053,0x0b0b10,q)
      }
    }
    f.add(V(0,-.061-.014*gape,.102),.032,.011+gape*.068,.051,0x130f14,quat(gape*.48))
    f.add(V(0,-.056,.145),.032,.0054,.022,0x1d1318,quat(.083))
    const free=dog.carry?0:smooth(.43,.68,d.jaw+d.pant)
    if(free>.015){
      const p=V(0,-.003,.087).applyQuaternion(quat(gape)).add(V(0,-.044,.048))
      const rest=quat(.34+.46*d.pitch,-.111,.053)
      f.add(V(.001,-.005,.033*free).applyQuaternion(rest).add(p),
        .022,.0092,.036*free,0x9d3747,rest)
    }
    f.flush()
  }
  pose(s,d,dog,time,dist,gape){
    const head=this.head
    head.visible=dist<this.cut
    this.far.mesh.visible=!head.visible
    if(!head.visible){this.distant(s,d,dog,gape);return}
    head.position.copy(s.head);head.quaternion.copy(s.q)
    const f=this.details
    f.reset()
    const open=1-d.shut
    const lip=0x1d1318
    for(let j=0;j<2;j++){
      const k=j?1:-1,m=this.eyes[j]
      m.scale.y=.027+(.986+.039*Math.sin(3.52*time+.58*k))*open
      m.material.userData.lid.value=m.scale.y
      const glance=.017*Math.sin(time*.91)+.017*Math.tanh(8.*sin(time*1.44))
      m.material.map.offset.set(clamp(.054*d.turn-glance,-.048,.048),-.003-.042*d.pitch+.009*sin(2.2*time))
      m.visible=open>.047
      m.position.y=.0168-.0036*(1-open)
      f.add(V(k*.0416,m.position.y,.081),.0151,.0026+.0089*open,.0064,0x150d11,m.quaternion)
      // Lip tucks into a higher corner underneath the copper cheek.
      f.add(V(k*.027,-.047,.109),.0158,.0074,.055,lip,quat(.221,-k*.143))
      f.add(V(k*.0325,-.055,.121),.0024,.0075,.0033,0xa89379,quat(.28))
      f.add(V(k*.0279,-.0554,.141),.0084,.0043,.019,lip,quat(.077,-k*.269))
      f.add(V(k*.031,-.055-.034*gape,.078),.0059,.012+.034*gape,.0198,0x25171c,quat(gape*.91,k*.107))
      for(let i=0;i<4;i++)f.add(V(k*.032,-.055,.075+i*.0104),.0021,.0041,.0032,0x877561)
      for(let i=0;i<5;i++){
        const a=1.49*i+2.9*k
        f.add(V(k*(.042-.0024*i),-.035+.009*sin(a),.13+.0089*i),.00123,.00136,.00115,0x523e38)
      }
    }
    const centre=V(0,-.044,.048),q=quat(gape)
    f.add(V(0,-.06-.017*gape,.081),.032,.008+gape*.053,.031,0x160811,quat(gape*.48))
    f.add(V(0,-.0564,.149),.029,.0041,.021,lip,quat(.071))
    f.add(V(0,-.042,.1743),.00053,.0096,.0019,0x6e5d59,quat(.27))
    f.add(V(0,-.017,.069).applyQuaternion(q).add(centre),.032,.01,.048,lip,q)
    // The dark, wet rim of the lower jaw under the tongue.
    f.add(V(0,-.009,.103).applyQuaternion(q).add(centre),.03,.0054,.014,0x140d12,q)
    f.add(V(0,-.011,.061).applyQuaternion(q).add(centre),.029,.007,.043,0x370f1a,q)
    const free=dog.carry?0:smooth(.43,.68,d.jaw+d.pant)
    const t=this.tongue
    t.visible=free>.015
    if(t.visible){
      t.position.copy(V(0,.0092,.061).applyQuaternion(q).add(centre))
      t.position.x=.0017+.003*sin(time*6.3)*d.pace
      t.rotation.set(gape-.066+.039*d.pitch+.02*sin(time*11),-.044-.037*sin(time*2.7),.024+.078*sin(time*3))
      t.scale.set(.83+.17*free,.22+free*.68,.34+free*.619)
    }
    f.flush()
  }
}

// S01 & S02 · Basal joints stay planted. Every living stem samples a
// two-channel field of spring displacements shared by both hands.
import * as T from '../lib/three.module.min.js'
import {rng,clamp,mix,smooth} from './land.js'
import {lawnGLSL} from './pressed-grass.js'
import {clover} from './clover.js'
import {meadowBank} from './daylight.js'
import {rye,yarrow} from './rye.js'
import {tulips} from './tulips.js'
import {wildStems,oatSpray,smallYarrow} from './wild-grass.js'
import {filterPlants} from './visibility.js'
import {values,maps,worldLight,plantLight} from './materials.js'

// Fine blades, the persistent fan and the far texture use the same roots.
// Stagger both transitions in world space. Each root has a different
// fade distance. The renderer keeps it until its last blade has faded.
export function turfRanges(lite){
  return lite
    ? {fine:[3.15,6.1],far:[6.6,11.9],end:25,count:14,fan:4}
    : {fine:[3.75,7.05],far:[8.15,14.9],end:34,count:23,fan:6}
}
const band=([a,b])=>a.toFixed(2)+','+b.toFixed(2)
const turfDistance=`
  float turfDistance(float d,vec4 root,vec4 shape){
    return d+1.5*(shape.z-.5)-.75*smoothstep(.19,.47,root.w);
  }
`
// Same root offset as turfDistance. The blades reach zero width here.
const turfReach=end=>(a,i)=>end-1.5*(a[i+6]-.5)+.75*smooth(.19,.47,a[i+3])

export class GrassContact {
  constructor(lite){
    this.scale=lite?5:8
    this.w=34*this.scale
    this.h=24*this.scale
    this.last=[]
    this.state=new Float32Array(this.w*this.h*4)
    const pixels=new Uint8Array(this.w*this.h*2).fill(128)
    const map=this.map=new T.DataTexture(pixels,this.w,this.h,T.RGFormat)
    map.minFilter=map.magFilter=T.LinearFilter
    map.needsUpdate=true
    this.active=new Set()
  }
  touch(index,p,dt){
    const old=this.last[index]
    if(!p||p.y>1.62||p.y<.28||p.x< -6||p.x>26||p.z< -14||p.z>7){
      this.last[index]=null
      return
    }
    this.last[index]=p.clone()
    const a=old&&old.distanceTo(p)<.55?old:p
    const vx=p.x-a.x,vz=p.z-a.z
    const steps=1+Math.floor(Math.hypot(vx,vz)*this.scale*1.5)
    const r=(index%2?.15:.205)*this.scale
    const k=clamp(1.8*(1.58-p.y),.18,1)
    for(let j=1;j<=steps;j++){
      const x=(mix(a.x,p.x,j/steps)+7)*this.scale-.5
      const z=(mix(a.z,p.z,j/steps)+15)*this.scale-.5
      for(let iy=Math.ceil(z-r);iy<=z+r;iy++)for(let ix=Math.ceil(x-r);ix<=x+r;ix++){
        const dx=(ix-x)/r,dz=(iy-z)/r,f=1-dx*dx-dz*dz
        if(f<=0)continue
        const pos=4*(iy*this.w+ix),s=this.state
        const strength=k*f*dt*135/steps
        s[pos+2]=clamp(s[pos+2]+strength*(dx+clamp(vx*12,-1,1)),-3.8,3.8)
        s[pos+3]=clamp(s[pos+3]+strength*(dz+clamp(vz*12,-1,1)),-3.8,3.8)
        this.active.add(pos)
      }
    }
  }
  step(dt){
    if(!this.active.size)return
    const s=this.state, pixels=this.map.image.data
    const n=Math.ceil(dt/.016)||1,h=dt/n
    for(const i of this.active){
      for(let k=0;k<n;k++)for(let j=i;j<=i+1;j++){
        s[j+2]-=(193*s[j]+18*s[j+2])*h
        s[j]=clamp(s[j]+s[j+2]*h,-.48,.48)
      }
      if(Math.abs(s[i])+Math.abs(s[i+1])+Math.abs(s[i+2])+Math.abs(s[i+3])<.004){
        this.active.delete(i)
        s.fill(0,i,i+4)
      }
      pixels[i/2]=Math.round(128+s[i]*250)
      pixels[i/2+1]=Math.round(128+s[i+1]*250)
    }
    this.map.needsUpdate=true
  }
}
// One flexible root per plant. All profiles share the same wind and
// contact response, including the inflorescences that ride the tall stems.
function patch(field,lite,spring,kind,pressed,trim){
  const vertices=[],indices=[],tex=[],dyes=[]
  const flowers=kind==='YARROW'||kind==='BLOOM'
  const detailed=kind==='FOLD',rails=detailed?{lo:[],hi:[]}:null
  const close=lite?2.45:3.11
  const head=kind==='OATS',tuft=kind==='TUFT',tall=!tuft
  const {far,end}=turfRanges(lite)
  const [shortest,longest]=tuft?[far[1]+1.85,end]:
    flowers?(lite?[8,11]:[10,14]):head?(lite?[9,13]:[11,17]):
    lite?[11,18]:[13,24]
  function ribbon(rows){
    let i=vertices.length/3
    for(let j=0;j<rows.length;j++,i+=2){
      const [x,y,width,v,shade=0]=rows[j]
      vertices.push(x-width,y,shade,x+width,y,shade)
      tex.push(0,v,1,v)
      if(j)indices.push(i-2,i-1,i,i,i-1,i+1)
    }
  }
  if(flowers){
    const bloom=kind==='YARROW'?yarrow:smallYarrow
    bloom(vertices,indices,dyes,lite)
  }else if(head){
    oatSpray(vertices,indices,dyes,lite)
  }else if(tall){
    wildStems(vertices,indices,tex,lite,rails)
  }else{
    ribbon([[0,0,.5,0],[0,1,.5,1]])
    ribbon([[0,0,.5,0,1],[0,.94,.5,1,1]])
  }
  const mat=new T.ShaderMaterial({
    lights:tuft,
    uniforms:{...(tuft?T.UniformsUtils.clone(T.UniformsLib.lights):{}),...pressed?.uniforms,...values,spring:{value:spring.map},pics:{value:maps.tufts}},
    defines:detailed?{STALK:1,FOLD:1}:{[flowers?'YARROW':kind]:1},side:T.DoubleSide,alphaToCoverage:tuft&&!lite,
    vertexShader:plantLight+(tuft?lawnGLSL+turfDistance:'')+`
      attribute vec4 root,shape;
      attribute float reach;
      #if defined(YARROW)||defined(OATS)
        attribute vec3 dye;
      #endif
      #ifdef FOLD
        attribute vec4 lo;
        attribute vec3 hi;
      #endif
      #ifndef TUFT
        vec3 stemAxis(float t,vec2 v,vec2 lean,float drop){
          float arc=max(0.,(t-.68)*3.125);
          vec2 bend=lean+v*drop*arc*arc;
          vec3 axis;
          axis.xz=bend*t*t*root.w;
          axis.y=root.w*t*(1.-min(.54,.35*dot(bend,bend))*t*t)-drop*arc*arc*.62;
          return axis;
        }
        vec3 stemPoint(vec3 q,vec2 v,vec2 lean,float drop,float width,float shoot,float seed,float sf){
          float t=q.y;
          float curl=smoothstep(.35,1.,t);
          vec2 local=q.x*v+q.z*vec2(-v.y,v.x);
          local*=1.+shoot*(1.34+2.45*curl);
          local+=v*shoot*(.058+.169*seed)*curl*curl;
          vec3 offset;
          // The bases of the spikelets follow the very same two segments
          // as their parent, even with a strong finger bend on a Lite stem.
          if(t>=.794&&shape.w>=0.){
            float a=t<.897?.794:.897;
            offset=mix(stemAxis(a,v,lean,drop),stemAxis(a+.103,v,lean,drop),(t-a)/.103);
          }else offset=stemAxis(t,v,lean,drop);
          offset.xz+=local*width;
          offset.y-=shoot*root.w*(.018+.091*sf)*curl*curl;
          return offset;
        }
      #endif
      uniform sampler2D spring;
      varying vec3 colour,wp;
      varying vec2 atlas;
      varying float distanceEye,blade,visible;
      void main(){
        vec3 p=root.xyz;
        float t=position.y;
        float sf=fract(shape.w);
        float seed=fract(shape.w*129.643);
        vec2 axis=shape.xy;
        vec2 v=normalize(axis);
        vec2 side=vec2(-v.y,v.x);
        vec3 view=cameraPosition-p;
        float dist=length(view.xz);
        if(dist>=reach){gl_Position=vec4(3.,3.,3.,1.);return;}
        #ifdef STALK
          // Both batches make the same decision per root. Stagger the
          // join independently of the camera's bearing or the wind.
          float nearLimit=${close.toFixed(2)}-.59*seed;
          #ifdef FOLD
            if(dist>=nearLimit){gl_Position=vec4(3.,3.,3.,1.);return;}
            float detail=1.-smoothstep(nearLimit-${lite?'.85':'1.09'},nearLimit-.13,dist);
          #else
            if(dist<nearLimit){gl_Position=vec4(3.,3.,3.,1.);return;}
          #endif
        #endif
        float weight=1.-smoothstep(reach-${tuft?'4.6':'3.'},reach,dist);
        distanceEye=dist;blade=uv.y;
        vec3 air=meadowAir(p.xz);
        float breeze=air.z;
        float shift=dot(air.xy,windFlow.xy);
        float shade=grove(p);
        float warmth=pow(max(dot(keyDir,-normalize(view)),0.),4.);
        float lum=.69+.35*seed+.13*sin(.42*p.x-.58*p.z)+.13*sin(p.z*1.58+p.x*.88);
        #ifdef TUFT
          // A close blade must have its own root, even looking straight down.
          // The distance band varies with the root, never with a pixel
          // or frame. Tall, broad clumps retain their 3D blades longer.
          distanceEye=turfDistance(dist,root,shape);
          // Distant cover thins plant by plant. The last few metres of
          // each root's fade end before its enclosing tile can be culled.
          if(distanceEye<${far[0].toFixed(2)}){gl_Position=vec4(3.,3.,3.,1.);return;}
          visible=smoothstep(${band(far)},distanceEye)*weight*${lite?'.53':'.595'};
          vec2 across=position.z<.5?axis:vec2(-axis.y,axis.x);
          float patchiness=sin(p.x*.86+p.z*.45+1.88*sin(p.z*.51))*.47+.46*sin(p.z*.96-.27*p.x);
          // The lower ends blend into the live blades underfoot. Splay
          // each side separately so the patch catches the wind and light
          // unevenly, even at distances where individual blades disappear.
          float size=(.93+.16*patchiness)*(.86+.35*shape.z);
          float fan=sin(12.*shape.z+position.z*5.4);
          float roll=.23*fan*position.x;
          p.xz+=across*position.x*(.86+.53*t)+air.xy*t*t*root.w;
          p.xz+=(vec2(.14,.05)*sin(seed*18.8)+side*fan*.49)*t*root.w;
          vec2 printLoad=pawBend(p.xz);
          float dog=localShade(p)*(1.-.74*printLoad.x);
          p.xz+=printLoad.y*across*.13*t;
          p.xz+=.44*t*(1.-dog)*(p.xz-pet.xy);
          p.y-=.116*root.w*(1.-t);
          p.y+=t*root.w*(.72+.28*dog)*(size+roll)*.89*(1.-.84*printLoad.y);
          float tuft=sf<.038?6.:sf>.891?7.:floor(seed*5.999);
          atlas=(uv+vec2(mod(tuft,4.),1.-floor(tuft*.25)))*vec2(.25,.5);
          float hay=smoothstep(.37,.95,sf+.46*patchiness);
          colour=mix(vec3(.79,.92,.84),vec3(1.34,.963,.68),hay);
          colour*=dog*(.78+t*(.43+.27*roll))*lum*(.34+shade*.74);
          colour*=mix(vec3(1.09,.92,.73)+vec3(1.,.53,.15)*warmth,vec3(.19,.35,.61),dusk);
          if(afternoon>0.){
            float sky=leafSun(p,shade)*passingSun(p);
            vec3 diffuse=vec3(.22,.37,.5)+vec3(1.63,.985,.41)*sky*(.69+.91*warmth);
            vec3 tint=mix(vec3(.65,.95,.88),vec3(1.42,1.04,.73),hay);
            colour=mix(colour,tint*diffuse*dog*(.33+t*.94)*lum,afternoon);
          }
        #else
          float flower=step(2.99,mod(floor(shape.w),4.));
          vec2 at=(p.xz+vec2(7.,15.))/vec2(34.,24.);
          vec2 press=(texture2D(spring,at).rg-vec2(128./255.))*1.11;
          vec2 bend=air.xy+v*shape.z+press;
          bend-=normalize(view.xz+.00001)*.33*(1.-smoothstep(.075,.496,dist));
          float droop=(1.-flower)*(.024+.099*seed);
          float spread,shootLeaf=0.;
          #ifdef OATS
            // The whole head, including the awns, stays in plant space.
            float compact=float(mod(floor(shape.w),4.)==1.);
            spread=root.w*(.74+.45*sf)*mix(1.,.53,compact);
            atlas=vec2(0.);
          #elif defined(YARROW)
            spread=root.w*(.79+.32*seed);
            atlas=vec2(0.);
          #else
            shootLeaf=float(uv.y<0.&&shape.w<0.);
            spread=length(axis);
            atlas=vec2(uv.x,t);
          #endif
          spread*=weight;
          vec3 offset=stemPoint(position,v,bend,droop,spread,shootLeaf,seed,sf);
          #ifdef FOLD
            if(detail<1.){
              vec3 start=stemPoint(lo.xyz,v,bend,droop,spread,shootLeaf,seed,sf);
              vec3 end=stemPoint(hi,v,bend,droop,spread,shootLeaf,seed,sf);
              offset=mix(mix(start,end,lo.w),offset,detail);
              t=mix(mix(lo.y,hi.y,lo.w),t,detail);
            }
          #endif
          p+=offset;
          // Light comes through the thin upper third of each stem. Use
          // the bent blade here, so turning it changes the reflected edge.
          vec3 beam=normalize(p-cameraPosition);
          float glancing=pow(max(0.,dot(beam,keyDir)),5.);
          float micro=.74+.26*cos(3.6*sin(p.x*4.3+p.z*7.6)-shift*4.);
          float vein=.5+.5*cos(p.z*3.-p.x*7.+3.25*t+1.7*breeze);
          float pockets=.41+.74*smoothstep(.12,.85,vein*.63+seed*.37);
          vec3 meadowGI=stalkLight(p,shade);
          float stemLight=(.132+1.17*meadowGI.r)*pockets;
          float brdf=.49+.54*abs(dot(side,keyDir.xz))+.35*warmth;
          #ifdef FOLD
            vec3 face=vec3(v*normal.x+side*normal.z,normal.y).xzy;
            face.y-=2.*t*dot(face.xz,bend);
            face=normalize(face);
            float acrossSun=abs(dot(face,keyDir));
            brdf=mix(brdf,.28+1.19*acrossSun+.22*glancing,detail);
          #endif
          float lit=smoothstep(.19,.97,t);
          float highlight=pow(max(dot(side,normalize(normalize(view.xz+.0001)+keyDir.xz*.4)),0.),8.);
          float scatter=(.097+1.08*lit)*(.61+.28*warmth+.97*glancing)*stemLight;
          vec3 skyLight=vec3(.119,.194,.307)*meadowGI.g;
          vec3 returned=vec3(.186,.209,.093)*meadowGI.b;
          vec3 amb=skyLight*(.37+.71*t)+returned*(.95-.61*t)*sunset;
          vec3 light=amb+sunset*scatter*vec3(1.19,.671,.259)*brdf*micro;
          #ifdef OATS
            colour=dye*(light*1.29+vec3(.092,.083,.063))*lum*(.67+.73*sf);
          #elif defined(YARROW)
            float sky=.68+.32*smoothstep(-.042,.032,dot(keyDir.xz,p.xz-root.xz));
            colour=dye*sky*(.79+.38*lum)*(vec3(.27,.36,.51)*meadowGI.g+.79*light);
          #else
            vec3 green=mix(vec3(.058,.078,.026),vec3(.15,.225,.033),seed);
            vec3 hay=mix(vec3(.17,.105,.035),vec3(.44,.328,.12),seed);
            float dryness=smoothstep(.31,.9,sf);
            vec3 albedo=mix(green,hay,dryness);
            float crease=abs(uv.x-.5);
            #ifdef FOLD
              albedo*=.92+.18*detail*exp(-74.*crease);
              albedo*=mix(vec3(1.),vec3(1.43,1.12,.69),detail*smoothstep(.69,1.,abs(uv.y)));
            #else
              albedo*=.92;
            #endif
            colour=albedo*lum*(light+vec3(.072,.093,.105))*(.14+.95*lit);
            // Short wild oats get light bounced from the meadow even below
            // the seed head. Retain the darker sheaths of the tall stands.
            float shoot=max(smoothstep(10.,14.,-root.z),1.-smoothstep(.53,1.07,root.w));
            colour+=shoot*albedo*returned*3.87*mix(1.,.32,dusk)*(.76+.31*t);
            colour+=vec3(1.,.52,.173)*(.012+.21*glancing)*highlight*lit*sunset;
            float flash=pow(max(0.,dot(side,keyDir.xz)),24.)*lit*glancing;
            colour+=vec3(1.,.641,.282)*flash*.57*sunset*pockets;
          #endif
        #endif
        wp=p;
        gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
      }`,
    fragmentShader:worldLight+`
      varying vec2 atlas;
      varying vec3 colour,wp;
      varying float distanceEye,blade,visible;
      uniform sampler2D pics;
      void main(){
        vec3 c=colour;
        float coverage=1.;
        #ifdef TUFT
          vec4 texel=texture2D(pics,atlas);
          float edge=mix(.44,.29,smoothstep(2.,16.,distanceEye));
          coverage=smoothstep(edge-.09,edge+.1,texel.a);
          // Keep the blade taper and the strip threshold stable in the
          // distant short cover as the view moves.
          float base=smoothstep(.054,.69,blade);
          float grain=fract(dot(floor(atlas*vec2(901.,19.)),vec2(.754877,.56984)));
          if(visible<=grain*(1.-.12*base))discard;
          coverage*=.42+.47*base;
          if(coverage<.43)discard;
          c*=texel.rgb;
          float matting=smoothstep(5.,19.,distanceEye);
          vec3 moss=vec3(.098,.101,.029)*(.67+.41*blade);
          if(afternoon>.0)moss*=mix(vec3(1.),vec3(.282,.47,.52)+vec3(.871,.587,.19)*meadowSun(wp),afternoon);
          c=mix(c,moss,(.19*(1.-base)+matting*.56)*sunset);
          c+=vec3(.015,.009,.002)*(1.-matting)*sunset*(1.-base);
        #else
          #ifdef STALK
            float rib=abs(atlas.x-.5);
            // A folded ridge and fine veins along each blade. Dim the
            // veins as soon as the blade projects to just a few pixels.
            float fine=1.-smoothstep(.31,1.85,distanceEye);
            float fold=.686+.463*atlas.x+.23*exp(-62.*rib);
            c*=mix(1.,fold+.064*sin(103.*atlas.x)*(1.-smoothstep(.015,.17,fwidth(atlas.x))),fine);
            float rim=pow(clamp(rib*2.,0.,1.),5.);
            c+=rim*vec3(.131,.069,.018)*sunset*atlas.y*(.36+.78*fine);
          #endif
        #endif
        gl_FragColor=vec4(mist(clamp(c,vec3(.004),vec3(2.92,1.46,.676)),wp),coverage);
      }`
  })
  const list=[],blades=tuft?[]:null
  function add(x,y,z,h,w,a,b,d){
    if(trim){
      const cut=trim(x,z,h)
      if(cut<h){
        if(!tuft||cut<=0)return
        w*=cut/h
        h=cut
      }
    }
    // Stem and seed head share the same random value. The shorter
    // reach for the head ensures it fades before its stem.
    const seed=x*17.17+z*31.41,r=seed-Math.floor(seed)
    const reach=mix(shortest,longest,tuft?r*r:r)
    const dx=w*Math.cos(a),dz=w*Math.sin(a)
    list.push(x,y,z,h,dx,dz,b,d,reach)
    if(tuft&&h>=.055)blades.push(x,y,z,h,dx,dz,b,d)
  }
  function finish(extra){
    const g=new T.InstancedBufferGeometry()
    g.setIndex(indices)
    g.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
    if(flowers||head)g.setAttribute('dye',new T.Float32BufferAttribute(dyes,3))
    else g.setAttribute('uv',new T.Float32BufferAttribute(tex,2))
    if(rails){
      g.setAttribute('lo',new T.Float32BufferAttribute(rails.lo,4))
      g.setAttribute('hi',new T.Float32BufferAttribute(rails.hi,3))
      g.computeVertexNormals()
    }
    const attr=new T.InstancedInterleavedBuffer(new Float32Array(list),9)
    g.setAttribute('root',new T.InterleavedBufferAttribute(attr,4,0))
    g.setAttribute('shape',new T.InterleavedBufferAttribute(attr,4,4))
    g.setAttribute('reach',new T.InterleavedBufferAttribute(attr,1,8))
    g.instanceCount=attr.count
    const mesh=new T.Mesh(g,mat)
    mesh.receiveShadow=tuft
    mesh.frustumCulled=false
    mesh.renderOrder=tall?head?4:2:1
    field.add(mesh)
    filterPlants(field,mesh,attr,tuft?2.6:detailed?.49:1.43,detailed?close:(a,i)=>a[i+8],
      (a,i)=>tuft?1.2+1.3*a[i+3]:.42+1.24*a[i+3],true)
    if(blades){
      extra?.(blades)
      bladePatch(lite,field,blades,pressed,false)
      bladePatch(lite,field,blades,pressed,true)
    }
  }
  return {add,finish}
}
export function meadow(field,land,lite,pressed,trim){
  const r=rng(82213),spring=new GrassContact(lite)
  const make=kind=>patch(field,lite,spring,kind,kind==='TUFT'?pressed:null,trim)
  const tall=make('STALK'),oats=make('OATS'),grass=make('TUFT')
  const folded=make('FOLD')
  const flowers=make('YARROW'),budsLow=make('BLOOM')
  function sow(x,z,h,a,b,d){
    const base=land.ground(x,z)+meadowBank(x,z)-.03
    const width=(.75+r()*.63)*clamp((h-.21)*1.15,.12,1)
    if(h<.27||h<.66&&d<0)return
    tall.add(x,base,z,h,width,a,b,d)
    folded.add(x,base,z,h,width,a,b,d)
    if(d>=0){
      const near=h>.73&&x> -1&&x<13.3&&Math.abs(z+x*.375)<1.41
      const crown=Math.floor(d)%4===3?(near?flowers:budsLow):oats
      crown.add(x,base,z,h,1,a,b,d)
    }
  }
  for(let i=0;i<(lite?19800:31500);i++){
    const x=r()*32-6,z=r()*16-9,h=land.tall(x,z)
    if(h<.05||Math.abs(z+x*.375)>2.92&&r()>.36)continue
    const patch=.5+.26*Math.sin(x*3+z*1.7)+.22*Math.cos(z*5.3-x)
    const flower=r()<.012
    const hasOats=flower||r()<.077+patch*.098
    const id=flower?(r()>.5?3:7):[0,1,2,4,5,6][Math.floor(r()*6)]
    const dye=clamp(.75*r()+.16*patch,.01,.99)
    const height=(.025+h*(.825+r()*.443+.196*patch))*(hasOats?1.106:.938)
    sow(x,z,flower?height*.88:height,r()*6.28,r()*.298-.072,(hasOats?id:-1)+dye)
  }
  // Tawny stands continue past the two edges of the interaction patch.
  for(let i=0;i<(lite?2700:4600);i++){
    const x=r()*10.8-2.1,z=-4.14-r()*6.8
    if(x+z*.45>7.3)continue
    sow(x,z,.92+r()*.66,r()*6.28,r()*.224,(r()>.64?2:-1)+r())
  }
  // Homes for the nearest stems sit between rather than inside her wrists.
  for(const row of [[.72,-.17,1.532,1.76,.069,.66],[.59,-.053,1.513,.66,.139,6.54],[.583,-.42,1.509,3.67,.055,4.73],[.866,-.78,1.502,.84,.146,2.31],[.902,.29,1.387,1.45,.118,3.65],[.80,-.932,1.445,2.6,.12,7.65],[.616,-.255,1.681,.51,.024,4.83],[.694,-.552,1.616,-1.22,.031,2.63],[.86,-.916,1.484,.29,.001,3.47],[.552,-.061,1.491,1.27,.003,3.76],[.574,-.577,1.546,2.15,.057,6.59],[1.197,-.223,1.764,.06,.049,4.49]])sow(...row)
  const n=lite?58300:108200
  for(let i=0;i<n;i++){
    const way=i%3===0
    const k=way?land.at(r()*77):null
    const x=way?k[0]+(r()-.5)*12:r()*49-5
    const z=way?k[1]+(r()-.5)*12:r()*29-29
    if(land.tall(x,z)>.93||land.snow(x,z)>.93)continue
    const trail=x<21&&z< -8?land.near(x,z,4).d:8
    const h=(.077+r()*.135+.032*Math.sin(x*.8-z*1.7))*clamp((trail-.25)*1.14,.18,1)
    const y=land.ground(x,z)-.023
    grass.add(x,y,z,h*(lite?1.07:1),(.241+r()*.145)*(lite?1.23:1),r()*3.14,r(),r())
    if(r()<.009&&trail>1.21&&land.snow(x,z)<.21)sow(x,z,.26+r()*.25,r()*6.28,.085,r()<.49?3.4:6.71)
  }
  // Groups of yarrow and rye grow in pockets away from her approach.
  const buds=rng(439)
  for(let i=0;i<(lite?51:84);i++){
    const x=13+buds()*29,z=-3-buds()*19
    if(Math.abs(z+.375*x)<1.035||z> -6.6&&x<18)continue
    const height=.31+buds()*.21
    const phase=buds()*Math.PI*2
    for(let j=0;j<9;j++){
      const a=phase+2.4*j,d=buds()*.63
      sow(x+d*Math.cos(a),z+d*Math.sin(a),height*(.69+buds()*.51),a,.145,
        (j<5?3:buds()<.6?7:4)+.97*buds())
    }
  }
  // Sparse longer clumps continue into the clearings beyond the path.
  for(let i=0;i<(lite?15400:29900);i++){
    const x=r()*112-62,z=r()*75-66
    if(land.snow(x,z)>.78||land.near(x,z,5).d<3||x>=-4&&x<43&&z> -26&&z<2)continue
    const y=land.ground(x,z)+meadowBank(x,z)-.043
    const height=.208+.182*r()+.09*Math.cos(x*.71+z*.11)
    const forest=smooth(2.,8.,x)*smooth(-23.,-32.,z)
    grass.add(x,y,z,height*(1.-.42*forest),(.53+r()*.37)*(1.-.29*forest),
      r()*3.14,r(),r()*(1.-.57*forest))
  }
  // Broken taller edges in the golden clearing. Mask out the line of
  // Kewpie’s approach and each side of the fetch lane near her ring.
  const border=rng(681)
  for(let j=0;j<(lite?120:224);j++){
    const cx=22+border()*25,cz=border()*31-27
    const lane=Math.abs(cz+.375*cx)
    if(lane<2.5||cz< -3&&cz> -8&&cx<35)continue
    const base=.241+.27*border()
    for(let k=0;k<26;k++){
      const d=border()*1.76,a=k*2.391
      const x=cx+d*Math.cos(a),z=cz+d*Math.sin(a)
      const h=base*(.65+.54*border())*(1.-.31*d)
      grass.add(x,land.ground(x,z)+meadowBank(x,z)-.037,z,h,.45+.23*border(),a,border(),border())
      if(k%3===0)sow(x,z,h*2.17,a,.16,2.4+border()*.42)
    }
  }
  // Loose islands between the playable field and the far tree line.
  // Hold the low lane down the centre of Kewpie’s run clear.
  const edge=rng(10113)
  for(let j=0;j<(lite?91:173);j++){
    const x=18.5+edge()*24,z=-5.6-edge()*19.1
    const gap=Math.abs(z+.375*x)
    if(gap<1.09||Math.abs(z+.15*(x-16)+6)<.75||z< -20.1&&x<23)continue
    const height=.23+.34*edge(),radius=.39+1.09*edge()
    const oatsSeed=edge()>.41
    for(let k=0;k<(lite?11:18);k++){
      const a=k*2.399+edge()*.83,d=radius*Math.sqrt(edge())
      const u=x+Math.cos(a)*d,v=z+Math.sin(a)*d
      const h=height*(.62+edge()*.69)*(1.-.39*d/radius)
      grass.add(u,land.ground(u,v)-.028,v,h,.4+.274*edge(),a,edge(),edge())
      if(k%3===0)sow(u,v,h*1.19,a,.064+.11*edge(),(oatsSeed?2:7)+.38+.62*edge())
    }
  }
  tulips(field,land,lite,spring,grass)
  tall.finish();folded.finish();oats.finish()
  grass.finish(roots=>woodGrass(roots,land,lite))
  flowers.finish();budsLow.finish()
  const ears=rye(field,land,spring,lite)
  const leaves=clover(field,land,lite,pressed)
  const seeds=chaff(field,land,lite)
  return {spring,pressed,update(dt,g,fingers){
    const patchActive=g.dog?.visible&&!g.beach&&g.section<='S08'&&
      Math.hypot(g.pos[0]-g.dog.pos[0],g.pos[1]-g.dog.pos[1])<9
    pressed.step(dt,values.paws.value,patchActive)
    leaves.visible=!g.beach&&g.section<='S08'
    seeds.visible=!g.quiet&&g.section<='S03'&&g.playing&&!g.beach
    const [x,z]=g.pos,near=x>-13&&z>-23&&!g.beach
    ears.castShadow=g.section==='S01'||g.section==='S02'
    if(near){
      for(let i=0;i<4;i++)spring.touch(i,fingers[i],dt)
      spring.step(dt)
    }
  }}
}

// The close forest floor continues past the last dense meadow tile.
// Use the same instanced blades with no new texture cards or draw calls.
function woodGrass(roots,land,lite){
  const r=rng(55264)
  for(let i=0;i<(lite?27900:52300);i++){
    const x=2.64+43.6*r(),z=-26.3-43*r()
    const patch=.5+.27*Math.sin(x*1.16-z*.41)+.22*Math.sin(z*2.1+.78*x)
    if(r()>smooth(-26.3,-31.4,z)*(.52+.48*patch)||land.near(x,z,5).d<3.1)continue
    const a=6.28*r(),height=.06+(.092+.093*patch)*r()
    if(land.pass&&land.trimCover?.(x,z,1)<.88)continue
    roots.push(x,land.ground(x,z)+meadowBank(x,z)-.022,z,height,
      .25*Math.cos(a),.25*Math.sin(a),r(),r()*.827)
  }
}

// Draw two disjoint subsets of one seeded fan. The simpler subset keeps
// its height, lean and lighting while taking up the width of fine leaves.
function bladePatch(lite,field,seeds,pressed,fineOnly){
  const {fine,far,count,fan}=turfRanges(lite)
  const r=rng(1463),vertices=[],offsets=[],indices=[]
  const steps=lite||!fineOnly?2:3
  for(let i=0;i<count;i++){
    const a=r()*6.28,x=Math.cos(a),z=Math.sin(a)
    const root=[r()-.5,r()-.5,r()]
    const persistent=i<fan
    if(persistent===fineOnly)continue
    const segments=i%2?2:steps
    for(let k=0;k<=segments;k++){
      const h=k/segments,w=1-h*h
      const j=vertices.length/3
      for(const side of k<segments?[-w,w]:[0]){
        vertices.push(x,side,z)
        offsets.push(...root,h)
      }
      if(k)indices.push(j-2,j-1,j)
      if(k&&k<segments)indices.push(j-1,j+1,j)
    }
  }
  const pos=new T.Float32BufferAttribute(vertices,3),id=new T.Uint16BufferAttribute(indices,1)
  const off=new T.Float32BufferAttribute(offsets,4)
  const mat=new T.ShaderMaterial({side:T.DoubleSide,lights:true,
    uniforms:{...T.UniformsUtils.clone(T.UniformsLib.lights),...values,...pressed.uniforms},
    vertexShader:plantLight+lawnGLSL+turfDistance+`
      attribute vec4 root,shape,offset;
      varying vec3 albedo;
      void main(){
        vec3 p=root.xyz;
        float h=offset.w;
        vec2 axis=normalize(shape.xy);
        float random=fract(offset.z+shape.z*4.);
        float d=turfDistance(distance(cameraPosition.xz,p.xz),root,shape);
        float blend=smoothstep(${band(fine)},d);
        float width=${fineOnly?'1.-blend':
          `(1.+${(.94*(count-fan)/fan).toFixed(3)}*blend)*(1.-smoothstep(${band(far)},d))`};
        if(width<.0001){
          gl_Position=vec4(4.,4.,4.,1.);return;
        }
        mat2 spin=mat2(axis.x,axis.y,-axis.y,axis.x);
        vec2 forward=spin*position.xz;
        p.xz+=spin*offset.xy*mix(.242,.365,smoothstep(.184,.356,root.w));
        vec2 press=pawBend(p.xz);
        float light=localShade(p)*(1.-.73*press.x);
        float age=fract(offset.z+shape.w);
        float height=min(.414,root.w)*(.49+.56*random);
        float lean=.15+.93*age;
        vec3 air=meadowAir(p.xz);
        p.xz+=height*(forward*lean+air.xy*(.76+.43*random))*h*h;
        p.xz+=vec2(forward.y,-forward.x)*position.y*(.00164+random*.00191)*width*${lite?'1.48':'1.'};
        p.xz+=press.y*h*height*forward*.56;
        float curl=(.277+.55*smoothstep(.78,1.,age))*lean+.41*dot(air.xy,air.xy);
        p.y+=height*(h-min(.94,curl)*h*h*h)*(1.-.83*press.y);
        float sun=leafSun(p,grove(p))*passingSun(p);
        float rim=max(0.,dot(forward+air.xy*h,keyDir.xz));
        float worn=smoothstep(.69,.976,fract(shape.w+offset.z*.31));
        vec3 tint=mix(vec3(.082,.142,.022),vec3(.258,.184,.057),worn);
        vec3 ambient=mix(vec3(.48,.54,.53),vec3(.146,.24,.46),dusk);
        vec3 direct=sunset*vec3(1.22,.79,.34)*sun*(.42+.63*rim);
        float glow=pow(max(0.,dot(normalize(p-cameraPosition),keyDir)),6.);
        vec3 sheen=vec3(.044,.027,.007)*sunset*h*h*(rim+.66*glow);
        albedo=(tint*(ambient+direct)*(.28+h*1.13)+sheen)*light*(.67+.71*random);
        vec3 blade=mix(vec3(.052,.133,.037),vec3(.276,.176,.055),worn);
        vec3 gold=vec3(1.98,1.08,.321)*sun*(.53+.79*rim+.49*glow);
        vec3 grass=blade*(vec3(.215,.353,.513)+gold)*(.17+h*1.26)
          +sheen*sun*(1.27+.85*glow);
        albedo=mix(albedo,grass*light*(.59+.95*random),afternoon)*(1.+.16*h*air.z);
        gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
      }`,
    fragmentShader:`varying vec3 albedo;void main(){gl_FragColor=vec4(albedo,1.);}`
  })
  const g=new T.InstancedBufferGeometry()
  g.setIndex(id);g.setAttribute('position',pos);g.setAttribute('offset',off)
  const roots=new T.InstancedInterleavedBuffer(new Float32Array(seeds),8)
  g.setAttribute('root',new T.InterleavedBufferAttribute(roots,4,0))
  g.setAttribute('shape',new T.InterleavedBufferAttribute(roots,4,4))
  g.instanceCount=seeds.length/8
  const patch=new T.Mesh(g,mat)
  patch.name=fineOnly?'Fine meadow blades':'Meadow fans'
  patch.receiveShadow=true;patch.frustumCulled=false
  field.add(patch)
  const range=turfReach((fineOnly?fine:far)[1])
  filterPlants(field,patch,roots,fineOnly?.91:1.51,range,(a,i)=>.33+1.8*Math.min(a[i+3],.414))
}

// A few drifting seeds in the grazing light. These live in the field,
// disappear in shade and fade before they reach the player's hands.
function chaff(field,land,lite){
  const random=rng(2689),anchors=[],noise=[]
  for(let i=0;i<(lite?163:379);i++){
    const x=random()*32-2,z=(random()-.5)*11-.375*x
    anchors.push(x,land.ground(x,z)+.31+random()*1.66,z)
    noise.push(random(),random())
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(anchors,3))
  geo.setAttribute('seed',new T.Float32BufferAttribute(noise,2))
  const mat=new T.ShaderMaterial({
    uniforms:values,transparent:true,depthTest:true,depthWrite:false,blending:T.AdditiveBlending,
    vertexShader:plantLight+`
      attribute vec2 seed;
      varying float strength;
      void main(){
        float t=windTravel.z*(.47+.63*seed.x)+53.*seed.y;
        vec3 p=position+vec3(.18*sin(t),.173*sin(t*1.37+seed.x*5.),.13*cos(.57*t+seed.y));
        p.xz+=windFlow.xy*(1.48*windFlow.z)*sin(t*.54);
        vec3 view=p-cameraPosition;
        float d=length(view),light=meadowSun(p);
        float toward=max(0.,dot(normalize(view),keyDir));
        strength=light*light*pow(toward,3.)*smoothstep(.56,1.7,d)*(1.-smoothstep(4.,11.,d));
        strength*=.206+.372*seed.y+.168*sin(t*2.7);
        gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
        gl_PointSize=clamp((3.64+4.68*seed.y)/max(d,.7),1.16,4.28);
      }`,
    fragmentShader:`
      varying float strength;
      void main(){
        vec2 p=gl_PointCoord-.5;
        float soft=1.-smoothstep(.006,.25,dot(p,p));
        gl_FragColor=vec4(1.,.685,.315,soft*strength);
      }`
  })
  const seeds=new T.Points(geo,mat)
  seeds.renderOrder=5;field.add(seeds)
  return seeds
}

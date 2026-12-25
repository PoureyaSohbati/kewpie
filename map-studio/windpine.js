// P03's old wind-shaped pine. The head is open on the valley side, with
// broken spurs below and snow carried by clusters of living needle fans.
import * as T from '../lib/three.module.min.js'
import {rng} from '../src/land.js'
import {Pillows,powderMaterial} from './powder-surface.js'
import {shadeShelf} from './alpine-light.js'
const V=(...p)=>new T.Vector3(...p)
export function batch(){
  const p=[],uv=[],idx=[],colors=[]
  return {
    vertex(v,tint,u=0,vv=0){
      p.push(v.x,v.y,v.z)
      uv.push(u,vv);colors.push(...tint)
      return p.length/3-1
    },
    triangle(i,j,k){idx.push(i,j,k)},
    quad(i,j,k,l){idx.push(i,j,k,j,l,k)},
    geometry(){
      const g=new T.BufferGeometry()
      g.setAttribute('position',new T.Float32BufferAttribute(p,3))
      g.setAttribute('color',new T.Float32BufferAttribute(colors,3))
      g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
      g.setIndex(idx);g.computeVertexNormals();return g
    }
  }
}
export function material(options,cast,kind='straw'){
  const mat=new T.MeshStandardMaterial({roughness:.88,vertexColors:true,...options})
  mat.userData.alpineCaster=cast
  mat.userData.volumeSurface=kind==='bark'?'bark':kind==='snow'?'snow':'leaf'
  mat.customProgramCacheKey=()=>'winter-'+kind
  mat.onBeforeCompile=s=>{
    shadeShelf(s,'cameraPosition-vViewPosition*mat3(viewMatrix)')
    // Short-wavelength scatter in shaded needles. The low sun also
    // carries through needle tips and catches the sharp bark furrows.
    const spruce=kind==='spruce'
    // Draw a second broken grain down the trunk UVs. The grain
    // follows the wood even on limbs that grow back around a bend.
    if(kind==='bark')s.fragmentShader=s.fragmentShader.replace('#include <map_fragment>',`
      #include <map_fragment>
      vec2 fibre=vMapUv*vec2(45.,8.);
      float crack=sin(fibre.x+sin(fibre.y*.781+fibre.x*.194)*.86
        +.19*sin(4.11*fibre.y+fibre.x*.3));
      float deep=smoothstep(.31,.915,crack+.27*cos(3.12*fibre.y));
      float crown=smoothstep(.06,.724,-crack-.31*cos(fibre.x*.24+fibre.y));
      diffuseColor.rgb*=vec3(1.12,.958,.884)*(.731-.474*deep+.469*crown);
    `)
    if(spruce)s.fragmentShader=s.fragmentShader.replace('#include <map_fragment>',`
      #include <map_fragment>
      vec3 q=diffuseColor.rgb;
      float dust=smoothstep(.019,.182,q.g+.18*q.r);
      diffuseColor.rgb=mix(vec3(.032,.049,.06)+q*.45,vec3(.57,.649,.815),dust*.74);
    `)
    s.fragmentShader=s.fragmentShader.replace('#include <opaque_fragment>',`
      vec3 facing=normal*mat3(viewMatrix);
      float lightHit=.5+.5*dot(facing,lateSun);
      float fringe=pow(1.-max(0.,dot(normal,normalize(vViewPosition))),2.);
      vec3 point=cameraPosition-vViewPosition*mat3(viewMatrix);
      float visible=underSun(point+.097*lateSun,facing);
      float wrap=pow(clamp(lightHit+.123,0.,1.),3.);
      vec3 edge=vec3(1.,.34,.073)*(visible*.78+.22)*shelfLight;
      ${kind==='bark'?`
        outgoingLight+=diffuseColor.rgb*(vec3(.124,.087,.084)+edge*(.062+2.041*wrap));
        outgoingLight+=edge*(.012+.912*fringe)*wrap;
      `:spruce?`
        outgoingLight+=vec3(.006,.009,.014)+diffuseColor.rgb*.162;
        outgoingLight+=edge*(.021+.169*wrap+.15*fringe)*(.28+1.9*diffuseColor.g);
      `:`
        outgoingLight+=edge*(.078+.259*wrap+.34*fringe)*diffuseColor.rgb;
      `}
      #include <opaque_fragment>`)
  }
  return mat
}
// The tree on the lip is backlit from the valley. Keep the wood opaque.
// Light passing through a needle depends on its tip and the sun depth
// at that needle. The wake of the tree stays cool even at sunset.
function pineMaterial(map,normalMap){
  const bark=!!map
  const mat=new T.MeshStandardMaterial({roughness:bark?.964:.9,vertexColors:true,
    ...bark?{map,normalMap,normalScale:new T.Vector2(1.04,.91)}:{side:T.DoubleSide}})
  mat.userData.alpineCaster=true
  mat.userData.volumeSurface=bark?'bark':'leaf'
  mat.customProgramCacheKey=()=>bark?'windpine-wood':'windpine-needles'
  mat.onBeforeCompile=s=>{
    shadeShelf(s,'(cameraPosition-vViewPosition*mat3(viewMatrix))')
    if(bark)s.fragmentShader=s.fragmentShader.replace('#include <map_fragment>',`
      #include <map_fragment>
      // Alternate split plates and weathered ridges along the actual UV
      // of the branch. Fade fine grooves where they would alias at sunset.
      vec2 woodUV=vMapUv*vec2(1.83,.623);
      vec3 fibre=texture2D(map,woodUV+vec2(.297,.174)).rgb;
      float split=woodUV.x*88.+1.65*sin(woodUV.y*9.+woodUV.x*11.)+fibre.g*4.;
      float groove=smoothstep(.38,.98,cos(split))*(1.-smoothstep(.73,3.,fwidth(split)));
      float plate=smoothstep(.026,.191,fibre.g+.153*diffuseColor.r);
      float value=dot(diffuseColor.rgb,vec3(.27,.62,.11));
      vec3 ash=mix(diffuseColor.rgb,vec3(value),.31+.335*plate);
      diffuseColor.rgb=ash*(.796+.872*plate)*(1.-.48*groove);
    `)
    // Modify incident light before the shared sun and sky visibility test.
    s.fragmentShader=s.fragmentShader.replace('#include <lights_fragment_end>',`
      #include <lights_fragment_end>
      ${bark?`
        // A perturbed normal cannot expose the dark side of a solid limb.
        float horizon=dot(normalize(vNormal)*mat3(viewMatrix),lateSun);
        float exposed=mix(1.,smoothstep(-.085,.216,horizon),passShade);
        float edge=pow(clamp(1.-dot(normalize(vNormal),normalize(vViewPosition)),0.,1.),2.);
        reflectedLight.directDiffuse*=exposed*(1.+edge*shelfLight*1.16);
        // Bark fibres scatter a little light near the grazing angle.
        // This term still goes through the shelf's sun shadow below.
        float facet=dot(normal*mat3(viewMatrix),lateSun);
        float fringe=smoothstep(-.123,.432,.56*horizon+.44*facet)*edge;
        reflectedLight.directDiffuse+=vec3(.612,.263,.109)*shelfLight*fringe*(.36+.64*plate);
        reflectedLight.directSpecular*=exposed*.59;
        // Blue skylight is strongest on the open side of each ridge.
        reflectedLight.indirectDiffuse*=mix(vec3(1.),vec3(.967,1.104,1.292),passShade);
      `:`
        float leafEnd=smoothstep(.049,.238,diffuseColor.g);
        reflectedLight.indirectDiffuse*=vec3(1.28,1.4,1.56);
        vec3 v=normalize(vViewPosition)*mat3(viewMatrix);
        float back=pow(max(0.,dot(-v,lateSun)),4.);
        reflectedLight.directDiffuse+=vec3(.237,.099,.028)*leafEnd*back*shelfLight;
        reflectedLight.directSpecular*=.34;
      `}
    `)
  }
  return mat
}

// On a sloping shoot snow builds up at the protected fork and peels
// away into a few rounded lobes on the outer edge. Join each pole to
// the whole ring to avoid pinholes when looking up through the tree.
function branchSnow(){
  const pile=batch(),ice=[1,1,1]
  function add(x,y,z,rx,h,rz,angle,dip,phase){
    const n=rx>.101?14:11
    const ca=Math.cos(angle),sa=Math.sin(angle)
    const pole=pile.vertex(V(x,y+h,z),ice)
    let last
    for(const [radius,lift] of [[.57,.86],[.935,.48],[1,-.086],[.721,-.627]]){
      let start
      for(let i=0;i<n;i++){
        const a=i*Math.PI*2/n
        const lip=.115*Math.cos(3*a+phase)+.087*Math.sin(5*a+phase*.47)+.11*Math.sin(a-phase)
        const w=radius*(1+lip)
        const u=rx*w*Math.cos(a),v=rz*w*Math.sin(a)
        const fold=.23*Math.sin(4*a-phase)+.12*Math.cos(6*a+phase)
        const hit=h*(lift+(fold-.14*Math.cos(a)-.24*lip)*radius*radius)
        const sy=hit+u*dip-.085*radius*radius*rx
        const k=pile.vertex(V(x+u*ca-v*sa,y+sy,z+u*sa+v*ca),ice)
        if(!i)start=k
      }
      for(let i=0;i<n;i++){
        const j=(i+1)%n
        if(last===undefined)pile.triangle(pole,start+j,start+i)
        else pile.quad(last+i,last+j,start+i,start+j)
      }
      last=start
    }
    const bottom=pile.vertex(V(x,y-h*.884,z),ice)
    for(let i=0;i<n;i++)pile.triangle(bottom,last+i,last+(i+1)%n)
  }
  return {add,geometry:pile.geometry}
}

export async function windpine(texture,lite,game){
  const trunk=batch(),fans=batch(),pillows=lite?new Pillows(true):branchSnow()
  const random=rng(47991),up=V(0,1,0)
  const rings=[]
  function wood(path,radius,tip,detail=1){
    const curve=new T.CatmullRomCurve3(path)
    const n=detail===3?(lite?22:76):detail===2?(lite?7:11):5
    const steps=detail===3?(lite?37:122):detail===2?11:4
    let v=V(0,0,1)
    const length=curve.getLength()
    for(let j=0;j<=steps;j++){
      const t=j/steps,axis=curve.getTangent(t),pos=curve.getPoint(t)
      if(!lite&&detail===3)rings.push([])
      const u=V().crossVectors(axis,v).normalize()
      v=V().crossVectors(u,axis).normalize()
      for(let k=0;k<=n;k++){
        const a=2*Math.PI*k/n
        const twist=a+1.39*t+.173*Math.sin(9*t)+.051*Math.cos(19*t+3*a)
        const rib=Math.sin(8*a+.69*Math.cos(10*t))*.103+Math.cos(5*a-t*3)*.087
        // Model long split bark on the surface itself. Even viewed from
        // underneath, a flake can never pull clear of its parent trunk.
        const fissure=18*a+1.74*Math.sin(5*a+7*t)+.73*Math.cos(16*t+2*a)
        const ridge=detail===3?(.072*Math.cos(fissure)+.036*Math.sin(25*a+1.38*Math.cos(21*t+a))
          +.027*Math.cos(81*t+6*a))*Math.min(1,(1-t)*5):0
        const size=(tip+(radius-tip)*(1-t)**.923)*(1+rib+ridge+.047*Math.cos(31*t+twist))
        const c=pos.clone().addScaledVector(u,size*Math.cos(twist)).addScaledVector(v,size*Math.sin(twist))
        if(!lite&&detail===3)rings[j].push(c)
        const woodgrain=.069*Math.sin(23*a+6*t+.5*Math.sin(29*t+a))+.028*Math.cos(a*16-38*t)
        const m=Math.max(.23,.924+.124*Math.sin(6*a+t)+rib*1.26+woodgrain+ridge*1.9)
        const i=trunk.vertex(c,[1.216*m,1.143*m,1.124*m],k/n*(detail===3?2:.57),length*t*1.437)
        if(k&&j)trunk.quad(i-n-2,i-1,i-n-1,i)
      }
    }
    return curve
  }
  const pine=wood([[.041,-1.58,.004],[-.12,.164,.026],[-.032,.679,.034],
    [.091,1.325,.086],[.291,1.71,.06],[.55,2.31,-.019],[.613,2.67,-.08],
    [.858,3.015,-.099],[1.06,3.51,-.146],[.939,3.897,-.188],[1.186,4.377,-.187],
    [1.55,4.646,-.243]].map(p=>V(...p)),.229,.014,3)
  // The trunk meets a steep bank on the valley side. Keep the upper
  // curve fixed so that every old branch still meets its attachment.
  wood([V(.074,-3.45,.015),V(.052,-2.21,.018),pine.getPoint(0),pine.getPoint(.072)],.36,.199,2)
  // Short broken branches. Keep the lower bole visible above the lip.
  for(const [t,x,y,z] of [[.249,.33,.11,.04],[.311,-.43,.164,.117],
    [.42,.37,.31,-.04],[.456,.165,.138,.275],[.52,.406,.087,-.11],
    [.57,-.259,.11,-.42],[.625,.585,.19,.21]]){
    const a=pine.getPoint(t),d=V(x,y,z),k=a.clone().addScaledVector(d,.63)
    k.y+=.074
    wood([a,k,a.clone().add(d)],.054,.008)
  }
  // Needles grow in pairs along the twig and its side buds. The older
  // sets at the base hang low, while fresh needles open at the tips.
  function spray(root,axis,fat,t,rand){
    const dir=axis.clone().normalize()
    const side=V().crossVectors(dir,up).normalize()
    const cross=V().crossVectors(side,dir).normalize()
    const hue=(.76+.505*t)*(.71+.615*rand()),sag=.14+.35*rand()
    for(let twig=0;twig<3;twig++){
      const sign=twig===1?1:-1,spine=twig===0
      const run=spine?dir:dir.clone().multiplyScalar(.65)
        .addScaledVector(side,sign*(.59+.26*rand())).addScaledVector(cross,rand()*.6-.245).normalize()
      const u=spine?side:V().crossVectors(run,up).normalize()
      const v=spine?cross:V().crossVectors(u,run).normalize()
      const origin=root.clone().addScaledVector(dir,-fat*(spine?.624:.17))
      const stem=run.clone().multiplyScalar(fat*(spine?1.432:1.07))
      const brown=[.066,.052,.037],moss=[.04,.088,.051]
      for(const normal of [u,v]){
        const k=fans.vertex(origin.clone().addScaledVector(normal,-fat*.048),brown)
        fans.vertex(origin.clone().addScaledVector(normal,fat*.048),brown)
        fans.vertex(origin.clone().add(stem),moss)
        fans.triangle(k,k+1,k+2)
      }
      const groups=lite?(spine?10:4):(spine?25:15)
      for(let j=0;j<groups;j++){
        const c=j*2.4+rand()*.54
        const sweep=u.clone().multiplyScalar(Math.cos(c)).addScaledVector(v,Math.sin(c))
        const along=(j+rand())/groups
        const base=origin.clone().addScaledVector(stem,along)
        const len=fat*(.64+.62*rand())*(1-.37*along)
        const lead=len*(.22+.32*rand()+.316*along)
        const reach=len*(spine?.56:.47)*(.69+.596*rand())
        const width=fat*(rand()<.296?.096:.047)*(.65+.76*rand())*(lite?1.52:1.)
        const span=V().crossVectors(run,sweep)
        const q=hue*(.47+.59*rand()),rim=.11+Math.max(0.,sweep.y)*rand()
        const b=[.024,.057,.037]
        const f=[(.157+.164*rim)*q,(.289+.166*rim)*q,(.159+.196*rim)*q]
        for(let lock=0;lock<2;lock++){
          const tip=base.clone().addScaledVector(run,lead*(.87+.27*rand()))
            .addScaledVector(sweep,reach*(.87+.32*rand())).addScaledVector(span,(lock?1:-1)*len*(.044+.181*rand()))
          tip.y+=len*(.072-(1-along)*sag)
          const w=lock?width:width*.712
          const k=fans.vertex(base.clone().addScaledVector(span,-w),b)
          fans.vertex(base.clone().addScaledVector(span,w),b)
          fans.vertex(tip,f)
          fans.triangle(k,k+1,k+2)
        }
      }
    }
  }
  // Attachment, end offset in metres, arch height, foliage load.
  const limbs=[
    [.394,-.78,.24,.19,.068,3],[.454,-1.06,.354,-.246,.06,4],
    [.51,.88,.171,-.47,.16,2],[.57,-1.32,.33,.15,.014,5],
    [.61,1.314,.016,.047,-.038,6],[.649,-.7,.28,.74,.082,4],
    [.69,1.03,.237,-.65,.223,4],[.73,-1.46,.43,.004,.168,6],
    [.749,.9,.43,.49,.212,5],[.81,-.838,.62,-.501,.218,5],
    [.844,1.087,.446,-.26,.095,6],[.877,-.8,.56,.384,.148,4],
    [.95,.86,.42,.308,.16,5],[.987,-.245,.487,-.326,.229,3]]
  const boughs=[]
  let group=0
  for(const [t,x,y,z,h,n] of limbs){
    const a=pine.getPoint(t),delta=V(x,y,z),tip=a.clone().add(delta)
    const elbow=a.clone().addScaledVector(delta,.54);elbow.y+=h;elbow.z+=.079
    const b=a.clone().addScaledVector(delta,.23);b.y+=h*.37-.072
    const limb=wood([a,b,elbow,tip],.06+.012*random(),.015,2)
    boughs.push(limb)
    for(let i=-3;i<n;i++){
      const u=i<0?.42+i*.066:.4+.59*(i+1)/n
      const join=limb.getPoint(u),side=i%2===0?1:-1
      const off=V(x*.197+random()*.12,i<0?-.07+random()*.145:.06+random()*.15,z*.14+side*(.083+.183*random()))
      const at=join.clone().add(off)
      const mid=join.clone().lerp(at,.52);mid.y-=.048
      wood([join,mid,at],i<0?.018:.023,.005)
      if(i<0)continue
      const local=rng(38137+group++)
      for(let k=0;k<5;k++){
        const tilt=V(.161*Math.cos(2.4*k),.063+.083*local(),.131*Math.sin(2.4*k))
        const end=at.clone().add(tilt)
        wood([at,end],.009,.004)
        const fat=.076+.06*local()
        spray(end,tilt,fat,t,rng(group*803+k))
        const weight=local()
        if(weight>.355){
          const pad=fat*(.59+.49*weight)
          const d=Math.atan2(tilt.z,tilt.x)
          const h=fat*(.135+.327*weight)
          const y=end.y+fat*(.416+.173*weight)
          // Settle along the twig with a broken outer lip. The tips
          // project beyond the cap instead of disappearing into a ball.
          pillows.add(end.x,y,end.z,pad*1.212,h*1.043,pad*.79,d,.168,group*.44+k)
          if(weight>.695&&!lite){
            pillows.add(end.x+.54*pad*Math.cos(d),y+h*.286,end.z+.54*pad*Math.sin(d),
              pad*.74,h*.685,pad*.51,d-.541*side,.092,group-2*k)
          }
        }
      }
    }
  }
  // Splintered wood and tufts of exposed needles interrupt the even
  // shelves of snow. Use separate seeds to keep the main silhouette.
  const debris=rng(7413)
  for(let j=0;j<limbs.length;j++){
    const [t,x]=limbs[j]
    for(let k=0;k<3;k++){
      const joint=boughs[j].getPoint(.68+.29*debris())
      const sweep=V(x*(.11+.23*debris()),-.09+.29*debris(),.59*debris()-.28)
      const tip=joint.clone().add(sweep)
      const knee=joint.clone().lerp(tip,.49)
      knee.y-=.05+.08*debris()
      wood([joint,knee,tip],.021,.004)
      const fat=.097+.052*debris()
      const dir=V(sweep.x,.138,sweep.z)
      spray(tip,dir,fat,t,rng(428+j*5+k))
      spray(tip.clone().lerp(knee,.38),V(sweep.x,.088,-sweep.z),fat*.796,t,rng(4545+j*5+k))
      if(debris()>.4) pillows.add(tip.x,tip.y+.044,tip.z,fat*.85,.036,fat*.52,j,.188,j*2.44)
    }
  }
  const rime=batch()
  if(!lite){
    // Snow trapped on the upper side of selected older limbs. Follow the
    // local slope. The patches narrow and disappear into the bark at each end.
    const drift=rng(793769)
    for(const [index,limb] of boughs.entries()){
      const sign=Math.sign(limbs[index][1])
      for(let i=0;i<3;i++){
        const lo=.012+.11*drift()+.201*i,run=.112+.224*drift()
        const twist=drift()*1.6-.72
        if(drift()<.258)continue
        for(let k=0;k<=17;k++){
          const f=k/17,t=lo+run*f,a=limb.getPoint(t),axis=limb.getTangent(t)
          const side=V().crossVectors(axis,up).normalize()
          const sky=V().crossVectors(side,axis).normalize()
          const size=.016+.052*(1-t)**.91
          const pile=Math.sin(Math.PI*f)**.656*(.93+.163*Math.cos(16*f+index)+.074*Math.sin(33*f))
          for(let j=0;j<=6;j++){
            const u=j/3-1,phi=twist+.115*Math.cos(18*f)+u*.844
            const radius=size*(.714+(.78-.62*u*u+.066*Math.sin(4*u+25*f))*pile)
            const p=a.clone().addScaledVector(sky,Math.cos(phi)*radius).addScaledVector(side,Math.sin(phi)*radius)
            const v=rime.vertex(p,[1,1,1])
            if(k&&j)rime.quad(v-8,v-7,v-1,v)
          }
        }
      }
      // Broken secondary shoots and short, downward forks. Branches
      // under a snow load have a different silhouette from the crown.
      for(let j=0;j<5;j++){
        const t=.23+.7*(drift()+j)/5
        const joint=limb.getPoint(t),side=drift()>.5?1:-1
        const drop=.063+.176*drift()
        const mid=joint.clone().add(V(sign*(.059+.095*drift()),-drop*.72,side*(.06+.067*drift())))
        const knee=mid.clone().add(V(sign*(.04+.084*drift()),-drop*.39,side*.025))
        const end=knee.clone().add(V(sign*(.066+.123*drift()),drift()*.148-.04,side*.051))
        wood([joint,mid,knee,end],.014+.007*drift(),.002)
        const twig=end.clone().sub(knee)
        const bud=mid.clone().add(V(.055*sign,-.074+.138*drift(),side*.154))
        wood([mid,bud],.006,.001)
        if(drift()>.222){
          const w=.061+drift()*.066
          spray(end,twig,w,t,rng(270+index*11+j))
          if(drift()>.483)pillows.add(end.x,end.y+w*.365,end.z,w*.825,w*.32,w*.543,j,.12,index+j)
        }
        if(drift()>.48)spray(bud,bud.clone().sub(mid),.071+drift()*.066,t,rng(4515+index*12+j))
      }
    }
    // Use the trunk's actual rings as the bed for streaks of windblown
    // snow. Sink each ragged edge back through the corresponding furrow.
    function barkAt(ring,a){
      const row=rings[ring],n=row.length-1,u=a/(Math.PI*2)
      const k=n*(u-Math.floor(u)),i=Math.floor(k)
      return row[i].clone().lerp(row[i+1],k-i)
    }
    function crust(lo,hi,angle,width){
      const n=rings.length-1,start=Math.round(lo*n),end=Math.round(hi*n)
      for(let i=start;i<=end;i++){
        const f=(i-start)/(end-start),t=i/n,base=pine.getPoint(t)
        const w=width*(.865+.276*Math.sin(14*f+angle)+.23*Math.cos(36*f))
        const depth=Math.sin(f*Math.PI)**.757
        for(let j=0;j<11;j++){
          const k=j/5-1
          const theta=angle+.38*Math.sin(t*12)+w*k+.059*Math.cos(58*f+2*k)
          const v=barkAt(i,theta-1.39*t-.173*Math.sin(9*t))
          const pocket=.042+.013*Math.cos(67*f)+.012*Math.sin(44*f+6*k)-.049*k*k
          const normal=v.clone().sub(base).normalize()
          v.addScaledVector(normal,-.011+depth*pocket)
          const id=rime.vertex(v,[1,1,1])
          if(i>start&&j)rime.quad(id-12,id-1,id-11,id)
        }
      }
    }
    crust(.256,.681,2.403,.481)
    crust(.412,.75,1.81,.263)
    crust(.318,.48,2.983,.473)
    crust(.306,.565,.608,.288)
    crust(.509,.73,1.276,.242)
    crust(.365,.471,1.732,.224)
    // Short secondary limbs on the exposed side. Their broken tips
    // interrupt the light through the gaps in the older branches.
    const frost=rng(354728)
    for(const branch of boughs){
      for(let i=0;i<7;i++){
        const t=.08+.864*frost(),base=branch.getPoint(t),d=branch.getTangent(t)
        const side=i%2?1:-1
        const out=base.clone().addScaledVector(d,.114+.241*frost())
        out.z+=side*(.153+.194*frost())
        out.y+=frost()*.233-.081
        const fork=base.clone().lerp(out,.414)
        fork.y+=frost()*.183-.076
        wood([base,fork,out],.022,.005)
        if(t>.326){
          spray(out,V(.21*d.x,.176,side*.197),.096+.053*frost(),t,rng(25866+i))
          if(frost()>.34)pillows.add(out.x,out.y+.059,out.z,.096,.031,.064,i,.173,44*t)
        }
      }
    }
  }
  const [map,normalMap,ice]=await Promise.all([texture('bark'),texture('bark-n'),texture('snow-n')])
  const result=new T.Group()
  for(const [geometry,mat] of [
    [trunk.geometry(),pineMaterial(map,normalMap)],
    ...lite?[]:[[rime.geometry(),powderMaterial(ice)]],
    [fans.geometry(),pineMaterial()],
    [pillows.geometry(),powderMaterial(ice)]
  ]){
    const m=new T.Mesh(geometry,mat)
    m.castShadow=!game;m.receiveShadow=true;result.add(m)
  }
  return result
}

export function wildOats(lite){
  const leaf=batch(),r=rng(4819)
  for(let i=0;i<(lite?14:26);i++){
    const angle=i*2.4,lean=.068+.24*r(),height=.14+.32*r(),width=.0031+.004*r()
    const s=Math.sin(angle),c=Math.cos(angle),a=.049*r()
    const x=a*c,z=a*s,hue=.36+.64*r()
    for(let j=0;j<=6;j++){
      const t=j/6,f=lean*t**1.38
      const p=V(x+f*c,height*(1.36*t-(.36+.58*lean)*t**3)-.067,z+f*s)
      const w=V(-s,0,c).multiplyScalar(width*(1-.906*t))
      const m=hue*(.42+.58*t)
      const tint=[.51*m,.308*m,.109*m]
      const k=leaf.vertex(p.clone().sub(w),tint)
      leaf.vertex(p.clone().add(w),tint)
      if(j)leaf.quad(k-2,k-1,k,k+1)
    }
  }
  return new T.Mesh(leaf.geometry(),material({side:T.DoubleSide},false))
}

// One stand seen at several scales. Even away from the story route every
// reachable tree gets a trunk, solid limbs and needle clusters. Whole-tree
// cutouts are confined to the distance, beyond the corresponding wood.
import {filterFirTrunks,filterPlants} from './visibility.js'
import * as T from '../lib/three.module.min.js'
import {mergeVertices} from '../lib/utils/BufferGeometryUtils.js'
import {maps,values,worldLight,plantLight} from './materials.js'
import {V,Batch,quat,rgb} from './shapes.js'
import {rng,mix} from './land.js'
import {planting,branchSpace} from './woodland.js'
import {firTrunks} from './fir-trunk.js'
import {firBranches,firRanges} from './fir-branches.js'
import {species,span} from './mixed-forest.js'
import {blackOak} from './black-oak.js'

export function grove(field,land,lite,shade){
  const requests=[],distant=[],limbs=[],tips=[],pineArms=[]
  const [start,end]=firRanges(lite)
  function add(x,z,h,wide,force=false,crown='full',kind){
    requests.push({x,z,h,wide,force,crown,kind})
  }
  function branches(tree,turn,dye){
    const {h,x,y,z,wide,crown,snow,kind}=tree
    const young=kind==='young',cedar=kind==='cedar',pine=kind==='pine'
    const spray=pine?1:cedar?2:0
    const r=rng(tree.seed+9821)
    const thin=crown==='open'||crown==='pruned'
    const base=young?.087+.033*r():pine?.446+.12*r():cedar?.055+.059*r():
      crown==='sweep'?.295:thin?.131:.069+.126*r()
    const groups=pine?7+(tree.seed%4):cedar?27:Math.ceil(7+h*1.46)
    const shape=young?.94:cedar?.62:.7+r()*.26
    let phase=turn
    const reach=h*(cedar?wide*1.07:pine?wide:young?.253:
      Math.max(.211,wide)*(crown==='sweep'?1.01:thin?1.05:1.22))
    function limb(alt,angle,span,tilt,bend,light,seed,dead=false){
      const dx=Math.cos(angle),dz=Math.sin(angle)
      const length=branchSpace(land,tree,dx,dz,alt,span)
      // Whole part chooses the foliage plate. The fraction sets the twist.
      seed=Math.min(.9999,seed)+spray
      if(length<.135)return
      const branches=pine?pineArms:limbs
      branches.push(x,y+alt,z,length, dx,dz,tilt,bend,
        light*dye*(dead?-1:1),alt/h,snow,seed)
      if(!pine&&!dead&&length>.39&&alt-length*.6<5.6){
        tips.push(x,y+alt,z,length, dx,dz,tilt,bend, light*dye,alt/h,snow,seed)
      }
    }
    // One low, sweeping bough reaches over the clearing.
    if(crown==='sweep'){
      limb(2.18,.38,1.92,-.15,.263,1.08,.62)
      limb(2.87,2.04,1.28,-.31,.43,.89,.68)
      limb(2.62,-.83,1.83,-.17,.38,.78,.53)
      limb(1.24,-.53,.68,-.19,.35,.86,.61,true)
    }
    for(let i=0;i<groups;i++){
      const u=(i+r()*(pine?.765:.42))/groups
      const level=mix(base,pine?.97:.999,u)
      const tier=h*level
      const broken=r()<(young?.025:pine?.06:.072)&&i!==0&&u<.76
      const count=(pine?4:cedar?6:4)+Math.floor(r()*3)
      const profile=pine?(.877+.276*Math.sin(u*3.15))*Math.pow(1-u,.19):
        cedar?.051+.96*Math.pow(1-u,shape)*(1.-.22*Math.pow(1.-u,5)):
        .041+Math.pow(1-u,shape)
      const skirt=reach*profile*(.929+r()*.196)
      phase+=2.4+r()*.96
      for(let j=0;j<count;j++){
        const theta=phase+(j+r()*.36)*6.283/count
        const alt=tier+(r()-.5)*h*(pine?.056:.027)
        const dead=broken||u<.45&&r()<.098
        let length=skirt*(.76+.35*r())*(dead?.57:1)
        // Ponderosa scaffolds are irregularly weighted to one side.
        // A few shorter shoulders let the open sky show between tiers.
        if(pine)length*=.921+.168*Math.sin(theta+turn+u*3.27)
        if(crown==='pruned'&&alt>1.78&&alt<4.11)continue
        if(crown==='open'&&alt>2.27&&alt<4.12)length*=.66+.31*r()
        // Gaps, asymmetry and brighter new growth on the outside.
        const rise=pine?-.127+.193*r()+.151*u:cedar?.07+.305*r()+.283*u:
          young?-.16+.43*u+.18*r():-.32+.51*u*u+r()*.206
        const bow=cedar?.55+.39*r():pine?.23+.23*r():(.12+r()*.41)*(1.-u*.71)
        const light=(cedar?.52:.69+.28*u)*(.73+.47*r())
        const pitch=Math.min(rise,(h*1.015-alt)/length)
        limb(alt,theta,length,pitch,bow,light,r(),dead)
      }
    }
    for(let i=0;i<6;i++){
      limb(h*(.945+.045*r()),phase+i*2.4,h*(.027+.035*r()),.46+r()*.59,.08,1.24,r())
    }
    // Short, weathered stubs below the oldest live limbs.
    for(let j=0;j<4;j++){
      limb(h*base*(.32+.58*r()),turn+2.4*j,reach*(.11+r()*.23),-.41+.76*r(),.19,.83,r(),true)
    }
  }
  function finish(editForest){
    const trunks=firTrunks(field,lite,start,end)
    const seeded=planting(land,requests)
    const trees=editForest?editForest(seeded):seeded
    for(const tree of trees){
      const {x,z,y,h,radius,snow,wide,kind}=tree
      const r=rng(tree.seed)
      const turn=r()*6.283+(tree.rotation||0),dye=.87+.31*r(),shadeID=r(),id=Math.floor(r()*3)
      const family=species.indexOf(kind)
      const width=span[kind]*h*(kind==='pine'?.92+.16*shadeID:1.)
      shade(x,z,h*wide,h)
      if(snow<.1)shade.contact?.(x,z,radius*4.6,.82)
      if(x>=-61&&x<=45&&z>=-69&&z<=7){
        land.obstacles.push([x,z,Math.max(radius*1.15,h*.035)])
      }
      const reach=Math.hypot(Math.max(x-44,0,-60-x),Math.max(z-6,0,-68-z))
      if(reach<end+3){
        const trunkH=kind==='oak'?.467*h:h
        const bark=kind==='pine'?0xff9a63:kind==='cedar'?0xd09b74:kind==='oak'?0x988477:0xc5b9af
        trunks.add(V(x,y-.118+trunkH*.5,z),radius,trunkH,radius,rgb(bark).multiplyScalar(dye),quat(0,turn))
        if(kind==='oak')blackOak(field,tree,lite,turn)
        else branches(tree,turn,dye)
      }
      for(let j=0;j<3;j++){
        distant.push(x,y-.082,z,h,turn+j*1.047,width,(id+j)%3+3*family,snow,dye,shadeID)
      }
    }
    trunks.flush()
    filterFirTrunks(field,trunks.mesh,end)
    firBranches(field,limbs,lite,false)
    firBranches(field,tips,lite,true)
    firBranches(field,pineArms,lite,false,true)
    horizon(field,distant,start,end,land.lastLight?.haze)
    return trees
  }
  return {add,finish}
}

function horizon(field,data,start,end,haze){
  const g=new T.InstancedBufferGeometry()
  const plane=new T.PlaneGeometry()
  g.index=plane.index
  g.setAttribute('position',plane.attributes.position)
  g.setAttribute('uv',plane.attributes.uv)
  const attr=new T.InstancedInterleavedBuffer(new Float32Array(data),10)
  for(const [name,size,index] of [['root',4,0],['aim',4,4],['hue',2,8]]){
    g.setAttribute(name,new T.InterleavedBufferAttribute(attr,size,index))
  }
  g.instanceCount=data.length/10
  const mat=new T.ShaderMaterial({
    uniforms:{...values,...haze?.uniforms,sprig:{value:maps.canopy}},side:T.DoubleSide,defines:{},
    vertexShader:plantLight+`
      attribute vec4 root,aim;
      attribute vec2 hue;
      varying vec3 wp,light;
      varying vec2 coord;
      varying float opacity,frost;
      void main(){
        vec3 p=root.xyz;
        float d=distance(cameraPosition.xz,p.xz);
        opacity=smoothstep(${(start-1.5).toFixed(2)},${(end-.5).toFixed(2)},d);
        vec2 f=vec2(cos(aim.x),sin(aim.x));
        // Fade out edge-on planes before the atlas becomes a dark line
        // across the sky. At every angle one face is within 30 degrees.
        vec2 ray=normalize(cameraPosition.xz-root.xz+vec2(.00001));
        float across=abs(dot(f,ray));
        opacity*=1.-smoothstep(.31,.729,across);
        if(opacity<=0.){gl_Position=vec4(3.,3.,3.,1.);return;}
        p.xz+=position.x*aim.y*f;
        p.y+=uv.y*root.w;
        p.xz+=.216*meadowAir(root.xz).xy*uv.y*uv.y;
        wp=p;
        float family=floor(aim.z/3.);
        float width=family>3.5?2.:1.;
        // The clear guard bands prevent a neighbouring row's roots from
        // bleeding through above the treetop in a small mip level.
        coord=vec2((family+width*mix(.008,.992,uv.x))/6.,
          (mix(.008,.973,uv.y)+2.-mod(aim.z,3.))/3.);
        float h=smoothstep(.035,.89,uv.y);
        float sunward=.71+.46*position.x*dot(f,keyDir.xz);
        float rim=pow(max(0.,dot(normalize(p-cameraPosition),keyDir)),11.);
        float side=clamp(h*sunward,0.,1.);
        light=mix(vec3(.34,.53,.74),vec3(.08,.16,.35),dusk)*(.58+.43*h);
        light+=sunset*(vec3(1.14,.697,.297)*side+vec3(.438,.192,.044)*rim);
        light*=hue.x*mix(vec3(.82,.98,1.09),vec3(1.19,1.,.76),hue.y);
        frost=aim.w*(.53+.47*h);
        gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
      }`,
    fragmentShader:worldLight+(haze?.source||'')+`
      uniform sampler2D sprig;
      varying vec3 wp,light;
      varying vec2 coord;
      varying float opacity,frost;
      void main(){
        vec4 c=texture2D(sprig,coord);
        if(c.a<mix(1.013,.31,sqrt(opacity)))discard;
        vec3 base=mix(c.rgb,vec3(.79,.92,1.17),frost*smoothstep(.023,.106,c.g));
        float bark=smoothstep(.009,.063,c.r-c.g)*(1.-frost);
        vec3 edge=vec3(.074,.027,.005)*bark*sunset;
        vec3 col=mist(base*light+edge,wp);
        float d=distance(wp,cameraPosition);
        float valley=smoothstep(29.,79.,d);
        col=mix(col,vec3(.14,.176,.273),afternoon*valley*.29);
        ${haze?'col=forestAir(col,d,frost);':''}
        gl_FragColor=vec4(col,1.);
      }`
  })
  const mesh=new T.Mesh(g,mat)
  mesh.name='Distant firs';mesh.frustumCulled=false
  field.add(mesh)
  filterPlants(field,mesh,attr,13,0,(a,j)=>1.25*a[j+3]+.25)
}
export function crags(field,lite){
  const shape=new T.IcosahedronGeometry(1,lite?3:5)
  shape.deleteAttribute('uv');shape.deleteAttribute('normal')
  const rock=mergeVertices(shape)
  shape.dispose()
  const pos=rock.attributes.position
  for(let i=0;i<pos.count;i++){
    let x=pos.getX(i),y=pos.getY(i),z=pos.getZ(i)
    const n=1+.085*Math.sin(7*x-5*y+z)+.058*Math.cos(x*6+7*z+y)+.033*Math.sin(x*8+y*17-z*3)
    const u=x*n+.17*y,v=z*n
    const radial=Math.min(1,1/Math.max(.001,Math.hypot(u,v)))
    pos.setXYZ(i,u*radial,(y*n)/(1+.24*Math.abs(y)),v*radial)
  }
  rock.computeVertexNormals()
  // Keep just enough of the fractured silhouette for glancing sunlight.
  const mat=new T.MeshStandardMaterial({roughness:.86})
  mat.onBeforeCompile=s=>{
    Object.assign(s.uniforms,values,{rockMap:{value:maps.granite},rockNorm:{value:maps['granite-n']}})
    s.vertexShader='varying vec3 rockPos;varying float slope;\n'+s.vertexShader.replace('#include <project_vertex>',`#include <project_vertex>
      rockPos=(modelMatrix*instanceMatrix*vec4(transformed,1.)).xyz;slope=position.y;
    `)
    s.fragmentShader='uniform sampler2D rockMap,rockNorm;varying vec3 rockPos;varying float slope;\n'+worldLight+s.fragmentShader
    s.fragmentShader=s.fragmentShader.replace('#include <map_fragment>',`
      vec3 n=normalize(inverseTransformDirection(vNormal,viewMatrix));
      vec3 wt=pow(abs(n),vec3(3.));wt/=max(dot(wt,vec3(1.)),.01);
      vec3 p=rockPos*.44;
      vec3 grain=texture2D(rockMap,p.yz).rgb*wt.x+texture2D(rockMap,p.zx).rgb*wt.y+texture2D(rockMap,p.xy).rgb*wt.z;
      // Offset fissures across the grain and patches of old lichen.
      // Use world space so the granite relief stays put when she turns.
      float slopeRock=p.y+p.x*.32+p.z*.17;
      float hueShift=sin(p.x*4.+p.z*7.+p.y*2.1);
      float ledge=slopeRock+grain.g*.122+.025*hueShift;
      float band=sin(ledge*24.);
      float joint=1.-smoothstep(.007,.032,abs(fract(ledge*2.74)-.5));
      float fracture=joint*smoothstep(-.71,.78,hueShift+(grain.g-.14)*6.);
      float moss=smoothstep(.14,.61,n.y+.56*grain.g-.29*abs(band)+.36*(1.-smoothstep(-.12,.19,slope)));
      float snow=smoothstep(.27,.87,n.y+grain.g*.41)*smoothstep(.41,.81,vColor.b);
      float hue=grove(rockPos);
      vec3 stone=grain*vec3(1.17,1.27,1.39)*(.92+.136*band+.09*hueShift-.44*fracture);
      vec3 lichen=vec3(.082,.116,.036)*(.43+grain.r*4.6);
      float algae=smoothstep(.21,.67,grain.g+.29*smoothstep(.03,-.43,slope)+.19*hueShift);
      vec3 rockLight=mix(stone,lichen,max(algae*.79,moss*.93));
      vec3 buried=mix(vec3(.29,.37,.47),vec3(.88,.91,.94),smoothstep(-.19,.26,slope+.13*hue));
      diffuseColor.rgb*=mix(rockLight,vec3(.86+.31*grain.r),snow)*buried;
    `).replace('#include <normal_fragment_maps>',`
      vec2 bx=texture2D(rockNorm,p.yz).xy-.5,by=texture2D(rockNorm,p.zx).xy-.5,bz=texture2D(rockNorm,p.xy).xy-.5;
      vec3 bump=vec3(0.,bx)*wt.x+vec3(by.y,0.,by.x)*wt.y+vec3(bz,0.)*wt.z;
      bump-=n*dot(n,bump);
      normal=normalize(normal+mat3(viewMatrix)*bump*1.29*(1.-.81*snow));
    `)
  }
  return new Batch(field,rock,1250,mat)
}

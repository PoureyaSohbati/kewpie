// Each Motion Studio body owns a skeleton and its own expression, coat
// and contact uniforms. Both dogs use the same articulation and solver.
import * as T from '../lib/three.module.min.js'
import {GLTFLoader} from '../lib/loaders/GLTFLoader.js'
import {lightSurface} from './daylight.js'
import {installRig,studioPose} from './studio-rig.js'
import {flexible} from './spine.js'
import {tongue} from './features.js'
import {smooth} from './land.js'
import {eyelids} from './studio-face.js'
import {expression,upperCanines,liftLip} from './muzzle.js'

// The lamp-lit snow returns warm light from below the boughs. Anchor its
// direction in the world so the rim moves naturally around each collar.
function surface(mesh,part,touch,blink,pigment,curl,flank,tree){
  const mat=mesh.material
  mesh.frustumCulled=false
  mesh.castShadow=part==='base'
  mesh.receiveShadow=true
  mat.customProgramCacheKey=()=>'studio-'+part
  mat.onBeforeCompile=shader=>{
    lightSurface(shader)
    shader.uniforms.winterTree=tree
    shader.fragmentShader='uniform vec3 winterTree;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
      if(winterTree.y>0.){
        vec3 view=normalize(vViewPosition);
        vec3 worldNormal=normal*mat3(viewMatrix);
        vec2 centre=winterTree.xz-meadowPoint.xz;
        vec3 bulbs=normalize(vec3(centre.x,1.17,centre.y));
        float wrapLight=clamp(.27+.73*dot(worldNormal,bulbs),0.,1.);
        float softKey=clamp(.54+.46*dot(normal,normalize(vec3(-.48,.54,.92))),0.,1.);
        float rim=pow(1.-abs(clamp(dot(view,normal),-1.,1.)),2.6)*wrapLight;
        float flakes=max(.0,1.-worldNormal.y*.59);
        vec3 reflected=vec3(.23,.18,.14)*flakes+vec3(.34,.26,.195)*softKey;
        reflected+=vec3(.29,.165,.06)*wrapLight;
        vec3 sheen=vec3(1.,.61,.235)*rim*.125;
        ${part==='eyes'?`
          vec2 point=eyeSpace.xy-vec2(sign(eyeSpace.x)*.04365-.0025,.6658);
          float sparkle=.37*exp(-960000.*dot(point,point));
          sheen+=vec3(1.,.89,.74)*sparkle;
          reflected*=1.36;
        `:''}
        outgoingLight+=winterTree.y*(diffuseColor.rgb*reflected+sheen);
      }
      #include <opaque_fragment>`)
    if(part!=='eyes')liftLip(shader,curl)
    if(part==='fur'||part==='base'){
      // Her ribs and belly swell with each breath, coat and all.
      shader.uniforms.flank=flank
      shader.vertexShader='uniform float flank;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
        #include <begin_vertex>
        float ribs=smoothstep(-.21,-.03,position.z)*(1.-smoothstep(.09,.19,position.z))
          *smoothstep(.22,.30,position.y)*(1.-smoothstep(.47,.55,position.y));
        transformed.xy+=normalize(vec2(position.x*1.4,position.y-.41)+vec2(1e-5))*ribs*flank;
      `)
      // Pressure is measured in the dog's posed space, after skinning.
      shader.uniforms.padTouch=touch
      shader.vertexShader='uniform vec4 padTouch;\n'+shader.vertexShader.replace('#include <skinning_vertex>',`
        #include <skinning_vertex>
        vec3 contact=transformed-padTouch.xyz;
        float stroke=padTouch.w*(1.-smoothstep(.008,.058,length(contact)));
        transformed+=vec3(.001,-.003,-.002)*stroke*${part==='fur'?'2.2':'1.'};
      `)
    }
    if(part==='eyes'||part==='base')eyelids(shader,part==='eyes',blink,pigment,curl)
  }
}

export function dress(body,lite,kira=false){
  const parts={},touch={value:new T.Vector4(0,0,0,0)},blink={value:0}
  const curl={value:0},tree={value:new T.Vector3()}
  const names={'Coat and bandana':'base','Fine whiskers':'whiskers',
    'Glacial blue irises':'eyes','Soft edge fibres':'fur',
    'Kira • winter coat':'base','Amber irises':'eyes'}
  body.traverse(mesh=>{
    if(!mesh.isSkinnedMesh)return
    const part=names[mesh.material.name]
    if(!part)throw Error('Unexpected dog material')
    parts[part]=mesh
  })
  const {base,whiskers,eyes,fur}=parts
  if(!base?.material.map||!base.material.normalMap||!fur||!eyes||!whiskers)
    throw Error('Incomplete dog mesh')
  const rig=installRig(flexible([base,whiskers,eyes,fur]))
  for(const [part,mesh] of Object.entries(parts))surface(mesh,part,touch,blink,base.material.map,curl,rig.mover.flank,tree)
  base.material.map.anisotropy=lite?1:4
  const canines=upperCanines(rig.bones[3])
  const tongueTip=tongue(rig.bones[6],lite)
  tongueTip.material.color.setRGB(.87,.83,.87)
  function detail(distance,d,dog,time,g){
    const l=g?.land
    if(l?.festive&&!g.beach)tree.value.set(l.tree[0],g.night*smooth(8.8,3.3,l.radius(...dog.pos)),l.tree[1])
    else tree.value.y=0
    // Pull the tongue in for the grip and for each short bark.
    const holding=dog.carry||dog.leap!=null||dog.overlay?.id==='bark'
    const open=holding?0:smooth(.42,.69,d.jaw+d.pant)*(1-smooth(.2,.73,d.sniff))
    tongueTip.visible=open>.01&&distance<6
    if(tongueTip.visible){
      tongueTip.position.set(.0005+.0018*d.pace*Math.sin(time*6.3),.001,.026)
      tongueTip.rotation.set(-.026+.097*d.pitch+.012*Math.sin(time*11),-.055,.053+.04*Math.sin(time*3))
      tongueTip.scale.set(.55+.084*open,.34+.34*open,.5+.36*open)
      if(kira){
        // A short, off-centre pant, like her garden portrait.
        tongueTip.position.x+=.0067*open
        tongueTip.rotation.y+=.15
        tongueTip.rotation.z-=.072
        tongueTip.scale.multiplyScalar(.86)
      }
    }
    curl.value=expression(d,dog)
    canines.visible=distance<4&&curl.value>.028
    blink.value=d.shut||0
    fur.visible=distance<(lite?5:9)
    eyes.visible=distance<8
    whiskers.visible=distance<(lite?3:5)
  }
  return {body,pose:rig.pose,mover:rig.mover,prepare:studioPose,detail,face:{head:rig.bones[3],canines,curl},coat:{base,fur,touch}}
}

export async function loadStudioDog(lite,kira=false){
  const file=(kira?'kira':'kewpie-studio')+(lite?'-lite':'')+'.glb'
  const response=await fetch(new URL('../art/'+file,import.meta.url))
  if(!response.ok)throw Error('Could not load '+file)
  const manager=new T.LoadingManager()
  manager.setURLModifier(path=>{
    if(path.startsWith('blob:')||path.startsWith('data:'))return path
    throw Error('Dog textures must be embedded')
  })
  const {scene}=await new GLTFLoader(manager).parseAsync(await response.arrayBuffer(),'')
  return dress(scene,lite,kira)
}

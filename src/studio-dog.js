// The private, game-sized Motion Studio mesh. This module loads a single
// body. Its bones stay in the world, driven by Companion on every frame.
import * as T from '../lib/three.module.min.js'
import {GLTFLoader} from '../lib/loaders/GLTFLoader.js'
import {lightSurface} from './daylight.js'
import {installRig,studioPose} from './studio-rig.js'
import {flexible} from './spine.js'
import {tongue} from './features.js'
import {smooth} from './land.js'
import {eyelids} from './studio-face.js'
import {expression,upperCanines,liftLip} from './muzzle.js'

function surface(mesh,part,touch,blink,pigment,curl,flank){
  const mat=mesh.material
  mesh.frustumCulled=false
  mesh.castShadow=part==='base'
  mesh.receiveShadow=true
  mat.customProgramCacheKey=()=>'studio-'+part
  mat.onBeforeCompile=shader=>{
    lightSurface(shader)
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

export function dress(body,lite){
  const parts={},touch={value:new T.Vector4(0,0,0,0)},blink={value:0}
  const curl={value:0}
  const names={'Coat and bandana':'base','Fine whiskers':'whiskers',
    'Glacial blue irises':'eyes','Soft edge fibres':'fur'}
  body.traverse(mesh=>{
    if(!mesh.isSkinnedMesh)return
    const part=names[mesh.material.name]
    if(!part)throw Error('Unexpected Kewpie material')
    parts[part]=mesh
  })
  const {base,whiskers,eyes,fur}=parts
  if(!base?.material.map||!base.material.normalMap||!fur||!eyes||!whiskers)
    throw Error('Incomplete Kewpie mesh')
  const rig=installRig(flexible([base,whiskers,eyes,fur]))
  for(const [part,mesh] of Object.entries(parts))surface(mesh,part,touch,blink,base.material.map,curl,rig.mover.flank)
  base.material.map.anisotropy=lite?1:4
  const canines=upperCanines(rig.bones[3])
  const tongueTip=tongue(rig.bones[6],lite)
  tongueTip.material.color.setRGB(.87,.83,.87)
  function detail(distance,d,dog,time){
    // Pull the tongue in for the grip and for each short bark.
    const holding=dog.carry||dog.leap!=null||dog.overlay?.id==='bark'
    const open=holding?0:smooth(.42,.69,d.jaw+d.pant)*(1-smooth(.2,.73,d.sniff))
    tongueTip.visible=open>.01&&distance<6
    if(tongueTip.visible){
      tongueTip.position.set(.0005+.0018*d.pace*Math.sin(time*6.3),.001,.026)
      tongueTip.rotation.set(-.026+.097*d.pitch+.012*Math.sin(time*11),-.055,.053+.04*Math.sin(time*3))
      tongueTip.scale.set(.55+.084*open,.34+.34*open,.5+.36*open)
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

export async function loadStudioDog(lite){
  const file='kewpie-studio'+(lite?'-lite':'')+'.glb'
  const response=await fetch(new URL('../art/'+file,import.meta.url))
  if(!response.ok)throw Error('Could not load '+file)
  const manager=new T.LoadingManager()
  manager.setURLModifier(path=>{
    if(path.startsWith('blob:')||path.startsWith('data:'))return path
    throw Error('Kewpie textures must be embedded')
  })
  const {scene}=await new GLTFLoader(manager).parseAsync(await response.arrayBuffer(),'')
  return dress(scene,lite)
}

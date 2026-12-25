// All maps come from the world origin. No network access outside play/.
import * as T from '../lib/three.module.min.js'
import {windGLSL} from './wind.js'
import {sun,daylight,fieldGLSL} from './daylight.js'
export {sunAzimuth,sun} from './daylight.js'
export const maps=Object.create(null)
// Contact data for the observing dog. The original active uniforms also
// feed moving grass, water, the toy solver and the portrait camera.
export const secondDog={
  haunch:{value:new T.Vector3()},withers:{value:new T.Vector3()},
  paws:{value:Array.from({length:4},()=>new T.Vector3())},
  amount:{value:0}
}
export const values={
  ...daylight,
  viewer:{value:new T.Vector3()}, keyDir:{value:sun}, dusk:{value:0}, sunset:{value:1}, windTime:{value:0},
  windFlow:{value:new T.Vector4()},windTravel:{value:new T.Vector3()},
  firLight:{value:0}, pet:{value:new T.Vector3(999,999,0)},
  haunch:{value:new T.Vector3()},withers:{value:new T.Vector3()},
  shadeMap:{value:null}, canopy:{value:null}, paws:{value:Array.from({length:4},()=>new T.Vector3())}
}
export async function loadMesh(model,lite){
  const file=model+(lite?'-lite':'')+'.bin'
  const r=await fetch(new URL('../art/'+file,import.meta.url))
  if(!r.ok)throw Error('Could not load '+file)
  maps[model]=await r.arrayBuffer()
}
export async function loadMaterials(renderer,lite){
  const loader=new T.TextureLoader()
  const list=['ridges','dome','meadow','valley','galaxy','skin','palm','soil','turf','turf-n','granite','granite-n','bark','bark-n','canopy','sprays','bough','grass','tufts','needles','fern','leaves','snow-n','sand','sand-n']
  const base=new URL('../art/',import.meta.url)
  const loads=list.map(async name=>{
    const file=lite&&['ridges','dome','meadow','galaxy','skin','palm','canopy','sprays'].includes(name)?name+'-lite':
      !lite&&['bark','needles'].includes(name)?name+'-full':name
    const map=await loader.loadAsync(new URL(file+'.webp',base).href)
    if(name==='meadow'){
      map.flipY=false
      daylight.meadowMap.value=map
    }else if(name==='dome'||name==='ridges')map.wrapS=T.RepeatWrapping
    else if(!name.endsWith('-n'))map.colorSpace=T.SRGBColorSpace
    map.name=name
    if(!['ridges','dome','meadow','valley','galaxy','skin','palm'].includes(name))map.wrapS=map.wrapT=T.RepeatWrapping
    if(!lite&&['turf','soil','bark','bark-n','needles','sprays','fern','granite','snow-n','sand','skin','palm'].includes(name))map.anisotropy=4
    maps[name]=map
  })
  loads.push(fetch(new URL('surf.bin',base)).then(r=>r.arrayBuffer()).then(raw=>{
    if(raw.byteLength!==256*256*4)throw Error('Invalid surf tile')
    const t=new T.DataTexture(new Uint8Array(raw),256,256)
    t.wrapS=t.wrapT=T.RepeatWrapping
    t.generateMipmaps=true;t.magFilter=T.LinearFilter;t.minFilter=T.LinearMipmapLinearFilter
    t.needsUpdate=true;maps.surf=t
  }))
  loads.push(loadMesh('hands',lite))
  const raw=await fetch(new URL('sunset.bin',base))
  const bytes=new Uint8Array(await raw.arrayBuffer())
  if(bytes.length!==256*128*3)throw Error('Invalid sky probe')
  const hd=renderer.extensions.has('EXT_color_buffer_float')
  const bake=hd?new T.PMREMGenerator(renderer):null
  if(bake){
    // Store the direct light separately. The same HDR sky is integrated
    // with dusk and blue-hour white balance and a darker ground hemisphere.
    for(const night of [0,1]){
      const pixels=new Uint16Array(256*128*4)
      for(let i=0;i<256*128;i++){
        const k=i%256+(127-(i>>8))*256
        for(let j=0;j<3;j++){
          const x=2**(bytes[3*i+j]*16/255-11)
          const v=night?Math.min(x,1.4)*[.13,.24,.53][j]:Math.min(x,6)*[1.04,.94,.91][j]
          pixels[4*k+j]=T.DataUtils.toHalfFloat(v)
        }
        pixels[4*k+3]=T.DataUtils.toHalfFloat(1)
      }
      const source=new T.DataTexture(pixels,256,128,T.RGBAFormat,T.HalfFloatType)
      source.mapping=T.EquirectangularReflectionMapping
      source.minFilter=source.magFilter=T.LinearFilter
      source.needsUpdate=true
      const env=bake.fromEquirectangular(source)
      maps[night?'blue':'amber']=env.texture
      source.dispose()
    }
    bake.dispose()
  }
  await Promise.all(loads)
}
// Soft occlusion between the animal and the receiving surface. Follow
// the full spine when she stretches out and each end's height as she sits.
// Use the same projection on grass, snow, sand and the moving water.
export const dogShade=`
  uniform vec3 pet,haunch,withers;
  float nearPet(vec2 p){
    vec2 offset=p-pet.xy;
    if(pet.z<=0.||dot(offset,offset)>1.82)return 0.;
    vec2 axis=withers.xy-haunch.xy;
    vec2 d=p-haunch.xy;
    float t=clamp(dot(d,axis)/max(.0001,dot(axis,axis)),0.,1.);
    vec2 v=d-t*axis;
    float h=smoothstep(.11,.72,mix(haunch.z,withers.z,t));
    float r2=dot(v,v);
    return pet.z*mix(.92,.33,h)*exp(-mix(32.,9.,h)*r2);
  }
`
export const worldLight=dogShade+fieldGLSL+`
  uniform vec3 keyDir;
  uniform float dusk,sunset,windTime,firLight;
  uniform sampler2D shadeMap;
  float grove(vec3 p){
    return texture2D(shadeMap,(p.xz+vec2(88.,91.))/vec2(168.,132.)).r;
  }
  float leafSun(vec3 p,float base){
    if(afternoon<=0.)return base;
    return mix(base,.085+.915*meadowSun(p),afternoon*fieldEdge(meadowUV(p.xz)));
  }
  // Stalks and ears share the same direct, sky and single ground return
  // as the hands. Beyond the meadow the canopy takes over from the bake.
  vec3 stalkLight(vec3 p,float canopy){
    vec3 light=vec3(canopy,.86,.54);
    if(afternoon>0.){
      vec3 sampleLight=meadowLight(p);
      sampleLight.r=.085+.915*sampleLight.r;
      light=mix(light,sampleLight,afternoon*fieldEdge(meadowUV(p.xz)));
    }
    return light;
  }
  float localShade(vec3 p){
    return 1.-nearPet(p.xz);
  }
  vec3 warmth(vec3 p){
    vec3 d=p-vec3(-44.,10.,-52.);
    float k=1./(1.+dot(d,d)*.093);
    return firLight*(k*.92+.18*exp(-.011*dot(d.xz,d.xz)))*vec3(1.,.484,.145);
  }
  vec3 mist(vec3 c,vec3 p){
    #ifdef CANOPY_PLATE
      return c;
    #else
    vec3 rel=p-cameraPosition;
    float z=length(rel);
    float forward=max(0.,dot(rel/max(z,.01),keyDir));
    float density=(.0054+.002*pow(forward,5.))*(1.-.29*dusk);
    vec3 fog=mix(vec3(.144,.169,.244)+vec3(.42,.193,.083)*pow(forward,7.)*sunset,vec3(.039,.06,.107),dusk);
    return mix(c,fog,1.-exp(-max(0.,z-2.)*density));
    #endif
  }
`
export const plantLight=worldLight+windGLSL

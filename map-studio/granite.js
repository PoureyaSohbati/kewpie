// Four editable cliff footprints and the common exposed granite surface.
import * as T from '../lib/three.module.min.js'
import {values} from '../src/materials.js'
import {graniteMaps,graniteGLSL} from './rock-surface.js'
import {shadeCracks} from './rock-relief.js'
import {shadeShelf} from './alpine-light.js'
import {cliffGeometry} from './strata.js'
import {shelfGeometry,trailStone} from './shelf.js'
import {drift} from './deposition.js'
import {Pillows,powderMaterial} from './powder-surface.js'

export const stoneTypes={
  rampart:{label:'Granite wall',r:3.84,h:10.6,seed:1420},
  needle:{label:'Split pinnacle',r:3.05,h:12.3,seed:1097},
  shelf:{label:'Snow ledge',r:3.51,h:5.8,seed:170},
  spur:{label:'Pine bluff',r:3.24,h:6.9,seed:2149},
  talus:{label:'Weathered shoulder',r:1.284,h:2.26,seed:1717},
  joint:{label:'Split granite face',r:1.796,h:6.12,seed:1423}
}
export async function graniteSurface(texture,lite,edge=false){
  const [maps,grain]=await Promise.all([graniteMaps(texture,lite),texture('granite')])
  const mat=new T.MeshStandardMaterial({roughness:.887,vertexColors:true})
  mat.userData.alpineCaster=true
  mat.customProgramCacheKey=()=>edge?'cantilever-v1':'granite-v1'
  mat.onBeforeCompile=s=>{
    Object.assign(s.uniforms,maps,{mica:{value:grain},blueHour:values.dusk})
    s.fragmentShader=graniteGLSL+`uniform sampler2D mica;
      uniform float blueHour;\n`+s.fragmentShader
    if(edge){
      s.vertexShader='varying float rimLight;\n'+s.vertexShader.replace('#include <begin_vertex>',`
        #include <begin_vertex>
        // Sky reflected onto the mitred edges from the open valley.
        float lip=smoothstep(3.33,4.977,-position.x);
        float hem=smoothstep(2.63,3.553,position.y);
        rimLight=lip*(.19+.81*hem)*(.062+.938*max(0.,-normal.x+.045*normal.z));
      `)
      s.fragmentShader='varying float rimLight;\n'+s.fragmentShader
    }
    shadeShelf(s,'P')
    s.fragmentShader=s.fragmentShader.replace('#include <map_fragment>',`
      vec3 P=cameraPosition-vViewPosition*mat3(viewMatrix);
      vec3 wn=normalize(inverseTransformDirection(vNormal,viewMatrix));
      vec3 facet=normalize(cross(dFdx(P),dFdy(P)));
      vec3 face=normalize(mix(facet,wn,.79*smoothstep(.43,.95,dot(facet,wn))));
      Granite g=readGranite(P,face);
      vec3 salts=texture2D(mica,vec2(P.x*.093-P.z*.091,P.y*.087+P.z*.038+P.x*.063)).rgb;
      float pore=g.cavity;
      vec3 pigment=g.pigment;
      float moss=smoothstep(.213,.47,salts.g+pigment.g*.53+max(0.,wn.y)*.18)*(1.-smoothstep(3.,9.,P.y));
      float carpet=(1.-smoothstep(4.54,6.96,P.y))*
        smoothstep(.18,.403,salts.g+.46*pigment.g+.093*wn.y+.061*sin(P.z*2.-P.x*.781));
      vec3 chalk=minerals(g,salts.g,max(moss,carpet*.914));
      chalk*=mix(vec3(.924,.974,1.14),vec3(1.),smoothstep(6.1,8.8,P.y));
      float ice=smoothstep(6.3,10.3,P.y+2.*salts.g);
      float shelf=face.y+.22*(salts.g-.163)+.366*(pigment.g-.162);
      // Cold powder holds on narrow terraces, leaving seams of
      // exposed rock between pockets on steeper faces.
      float grit=smoothstep(.109,.331,salts.r+.38*pigment.g);
      float ledge=max(0.,dot(g.slope,vec3(0.,1.,0.)));
      float deposit=shelf+min(.133,.646*ledge)+.124*(grit-.45);
      float cover=smoothstep(.496,.893,deposit)*ice;
      float powder=cover*(.306+.68*smoothstep(.119,.372,pigment.r+.343*salts.g));
      diffuseColor.rgb*=mix(chalk,vec3(.83,.875,.99)*(.84+.56*pigment.g),powder);
    `).replace('#include <normal_fragment_maps>',`
      normal=normalize(mat3(viewMatrix)*(face+g.slope*(2.18-1.87*powder)));
    `).replace('#include <opaque_fragment>',`
      // Snow bounces into downward-facing flake edges even on the dark
      // side of the cut. Suppress this return in the deepest pores.
      vec3 returnLight=vec3(.108,.135,.19)*ice*(.26+.74*max(0.,-face.y));
      outgoingLight+=returnLight*diffuseColor.rgb*(.3+.7*pore)*(.52+.48*shelfLight);
      // Warm edge reflection over a cooler skylight. Read the exposed
      // normal, never an angle tied to the view of the opening.
      vec3 surface=normalize(normal*mat3(viewMatrix));
      float bounce=.57+.43*dot(surface,normalize(vec3(.32,.45,.854)));
      float grazing=pow(max(0.,dot(surface,lateSun)*.754+.434),2.);
      vec3 under=vec3(.192,.264,.39)*(.335+1.287*bounce);
      under+=vec3(.163,.102,.061)*grazing;
      float access=smoothstep(.13,.947,vColor.g);
      under*=mix(.059,1.06,access);
      float skyAccess=dot(lightVolume.rg,vec2(.41,.59));
      under*=.364+.738*skyAccess;
      under+=vec3(.37,.155,.054)*lightVolume.g*max(0.,-face.y);
      outgoingLight*=mix(vec3(1.),vec3(.763,.897,1.021),shelfLight);
      outgoingLight*=mix(vec3(.786,.921,1.),vec3(1.),ice);
      outgoingLight+=shelfLight*min(chalk,vec3(.55))*under*(.24+.76*pore)*(1.-powder);
      ${edge?`outgoingLight+=shelfLight*vec3(6.847,1.746,.579)*rimLight*
        min(chalk,vec3(.51))*(.17+.83*access)*(.32+.68*pore);`:''}
      outgoingLight+=vec3(.023,.03,.051)*powder*(.63+.43*blueHour);
      #include <opaque_fragment>
    `)
  }
  return mat
}
function cornice(type,lite){
  const p=new Pillows(lite)
  if(type==='canopy-rock'){
    p.add(-4.738,4.088,2.278,.588,.115,.568,-.085,.694,.7,true)
    p.add(-4.094,4.284,3.013,.639,.166,.646,.189,.848,.67,true)
    p.add(-5.025,3.997,1.53,.467,.091,.683,.027,.532,.51,true)
    p.add(-4.347,4.528,2.147,.562,.137,.597,.056,.796,.78,true)
    p.add(-3.723,5.334,2.119,.72,.116,.513,.003,.834,1.56,true)
    p.add(-1.317,.421,4.872,.452,.094,1.008,-.106,.655,1.14,true)
    p.add(-.658,1.139,5.72,.435,.097,.703,.116,1.137,.72,true)
  }else return null
  return p.geometry()
}
export async function cliff(type,texture,lite,game=false){
  const shape=stoneTypes[type]?cliffGeometry(type,stoneTypes[type],lite):
    type==='canopy-rock'?shelfGeometry(lite):trailStone(type,lite)
  if(type!=='scree')shadeCracks(shape,lite)
  const out=new T.Mesh(shape,await graniteSurface(texture,lite,type==='canopy-rock'))
  out.castShadow=!game;out.receiveShadow=true
  const crown=type==='rim'||type==='flake'?drift(shape,type==='rim',lite):cornice(type,lite)
  if(crown){
    const cap=new T.Mesh(crown,powderMaterial(await texture('snow-n')))
    cap.castShadow=!game;cap.receiveShadow=true;out.add(cap)
  }
  return out
}

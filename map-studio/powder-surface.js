// Wind-packed powder shared by the road, caps, and the sheltered tree.
// All spatial frequencies use metres so a small patch retains the same
// crystal size as the broad trail underneath.
import * as T from '../lib/three.module.min.js'
import {snowGrain} from './snow-grain.js'
import {shadeShelf} from './alpine-light.js'

export const powderGLSL=`
  uniform sampler2D dunes;
  vec3 powderBed(sampler2D ice,vec2 p,float depth){
    // Wind combs the snow into wide undulations with much smaller
    // crumbled ridges. Preserve centimetre features beyond arm's reach.
    mat2 wind=mat2(.901,.433,-.433,.901);
    vec2 q=wind*p;
    vec2 bend=texture2D(ice,p*.168,1.9).rg-.5;
    vec4 low=texture2D(dunes,p*.253);
    vec4 ridges=texture2D(dunes,.482*q+vec2(.111,-.106)*(low.a-.5),-.48);
    vec4 lumps=texture2D(dunes,p.yx*1.279-.033*bend,-.52);
    vec2 fleck=texture2D(ice,p*1.614+.034*bend,-.34).rg-.5;
    vec2 n=(ridges.rg-.5)*wind*.872+.467*(lumps.gr-.5)+.385*(low.rg-.5);
    n+=fleck*vec2(.894,-.894)+bend*.473;
    n/=sqrt(1.+6.*dot(n,n));
    float density=1.004+.267*(ridges.b-.585)+.137*(lumps.b-.585)+.092*(low.b-.585);
    return vec3(n,density);
  }
  float snowGrain(vec2 p){
    vec3 t=fract(vec3(p.xyx)*vec3(.1031,.103,.0973));
    t+=dot(t,t.yzx+33.33);
    return fract((t.x+t.y)*t.z);
  }
  vec3 powderScatter(vec3 P,vec3 n,vec3 p,float depth,float sun){
    // Isolated, very small facet glints. Keep them surface-locked but
    // vary their reflection with the viewing angle. No time-based flashing.
    vec3 eye=normalize(cameraPosition-P);
    float rim=1.-clamp(dot(n,eye),0.,1.);
    float scatter=pow(max(0.,dot(-eye,lateSun)),5.);
    float facet=snowGrain(floor(P.xz*244.+P.y*19.));
    float shimmer=smoothstep(.996,.99998,facet)*(.52+.48*sin(dot(eye,vec3(23.,12.,-11.))+facet*91.));
    shimmer*=1.-smoothstep(2.,6.,depth);
    // A surface in shadow still sees the bright western horizon. Use
    // the same normal field to shape this weaker, diffuse response.
    float side=clamp(dot(p.xy,normalize(lateSun.xz))*2.45,-.51,.72);
    vec3 horizon=vec3(.134,.101,.087)*(side+.12)*(.44+.54*rim);
    vec3 veil=vec3(.016,.027,.064)*(.35+.65*rim);
    return (.5+.5*p.z)*veil+(horizon*(1.-.87*sun)+sun*scatter*vec3(.112,.053,.026))*shelfLight
      +shimmer*vec3(.32,.346,.42)*(.166+sun);
  }
`

export function powderMaterial(ice){
  const mat=new T.MeshStandardMaterial({roughness:.94,color:0xf4f5ff})
  mat.userData.alpineCaster=true
  mat.userData.volumeSurface='snow'
  mat.onBeforeCompile=s=>{
    s.uniforms.fleece={value:ice}
    s.uniforms.dunes={value:snowGrain()}
    s.fragmentShader=`uniform sampler2D fleece;\n`+powderGLSL+s.fragmentShader
    shadeShelf(s,'frostPos')
    s.fragmentShader=s.fragmentShader.replace('#include <map_fragment>',`
      vec3 frostPos=cameraPosition-vViewPosition*mat3(viewMatrix);
      float depth=length(vViewPosition);
      vec3 pile=powderBed(fleece,frostPos.xz+vec2(.167,.023)*frostPos.y,depth);
      diffuseColor.rgb*=pile.z;
    `).replace('#include <normal_fragment_maps>',`
      normal=normalize(normal+mat3(viewMatrix)*vec3(pile.x,0.,pile.y)*.475);
    `).replace('#include <opaque_fragment>',`
      vec3 wn=normal*mat3(viewMatrix);
      float shine=min(1.,reflectedLight.directDiffuse.r*2.1)*shelfLight;
      outgoingLight+=powderScatter(frostPos,wn,pile,depth,shine);
      #include <opaque_fragment>`)
  }
  return mat
}

// A tapering cushion with a curled-under hem. Crown and bottom meet in
// a rounded edge, never a vertical extruded cylinder or a white plane.
export class Pillows{
  constructor(lite=false){this.lite=lite;this.p=[];this.idx=[]}
  add(x,y,z,rx,h,rz,angle=0,dip=0,phase=0,fine=false){
    const n=fine?(this.lite?12:21):(this.lite?6:9)
    const ca=Math.cos(angle),sa=Math.sin(angle)
    const rings=fine?[[.001,.98],[.32,.93],[.69,.73],[.93,.41],[1,.08],[.914,-.39],[.48,-.74],[.001,-.91]]:
      [[.01,.96],[.68,.76],[1,.09],[.72,-.57],[.02,-.73]]
    for(let j=0;j<rings.length;j++){
      const [r,height]=rings[j]
      const start=this.p.length/3
      for(let i=0;i<n;i++){
        const a=i*6.2831853/n
        const w=r*(1+.083*Math.cos(3*a+phase)+.067*Math.sin(5*a+phase*.47)+.031*Math.cos(9*a-phase))
        const u=rx*w*Math.cos(a),v=rz*w*Math.sin(a)
        const sy=h*(height+r*(.123*Math.sin(4*a-phase)+.082*Math.cos(6*a+phase)))
        this.p.push(x+u*ca-v*sa,y+sy+u*dip,z+u*sa+v*ca)
        if(j){
          const k=start+i,m=start+(i+1)%n
          this.idx.push(k-n,m-n,k,k,m-n,m)
        }
      }
    }
  }
  geometry(){
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(this.p,3))
    g.setIndex(this.idx);g.computeVertexNormals()
    return g
  }
}

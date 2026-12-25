// S10–11 · Only the branches Michelle can stand under need loose needles.
// One tapered twig with a spiralling set of blades. The root and end of
// every spray sit in the same frame as the heavier, snow-laden branch.
import * as T from '../lib/three.module.min.js'
import {rng} from './land.js'
import {filterBoughs} from './visibility.js'
import {lanterns} from './fairy-lights.js'

function template(lite){
  const geometry=new T.InstancedBufferGeometry()
  const vertices=[],colors=[],indices=[]
  const {sin,cos,PI}=Math,r=rng(83011)
  // Position along the stem (0–1), then two perpendicular offsets in m.
  function vertex(u,y,z,tone){
    vertices.push(u,y,z)
    colors.push(tone)
    return colors.length-1
  }
  const rings=lite?3:5
  for(let i=0;i<=rings;i++)for(let j=0;j<3;j++){
    const a=2*PI*j/3,t=i/rings,w=.00336-.00258*t
    const v=vertex(t,sin(a)*w,cos(a)*w,-1)
    if(!i)continue
    const b=v-j+(j+1)%3
    indices.push(v-3,b-3,b,v-3,b,v)
  }
  const blades=lite?33:71
  for(let i=0;i<blades;i++){
    const t=(i+r())/(blades+1)
    const a=i*2.4+r()*.42
    const x=cos(a),y=sin(a)
    const len=(.021+r()*.032)*(1.-.44*t)
    const w=(.0016+.00135*r())*(lite?1.21:1)
    const pigment=.37+r()*.57
    const b=vertex(t,-y*w,x*w,pigment*.54)
    vertex(t,y*w,-x*w,pigment*.54)
    // Finer shapes bend in the upper half of the needle.
    if(lite){
      vertex(t+.09,x*len,y*len,pigment*1.36)
      indices.push(b,b+1,b+2)
    }else{
      vertex(t+.029,x*len*.59-y*w*.73,y*len*.59+x*w*.73,pigment)
      vertex(t+.029,x*len*.59+y*w*.73,y*len*.59-x*w*.73,pigment)
      vertex(t+.092,x*len,y*len,pigment*1.37)
      indices.push(b,b+1,b+2,b+2,b+1,b+3,b+2,b+3,b+4)
    }
  }
  geometry.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
  geometry.setAttribute('tone',new T.Float32BufferAttribute(colors,1))
  geometry.setIndex(indices)
  return geometry
}

export function tips(root,caps,uniforms,lite){
  const data=[],r=rng(45296)
  for(let j=0;j<caps.length;j+=12){
    const x=caps[j],y=caps[j+1],z=caps[j+2]
    if(y>4.23)continue
    const ax=caps[j+4]-x,ay=caps[j+5]-y,az=caps[j+6]-z
    const width=Math.hypot(caps[j+8],caps[j+10])
    const inv=1/Math.max(.02,Math.hypot(ax,az))
    const n=lite?1:2+(width>.22)
    for(let k=0;k<n;k++){
      const side=k===2?0:k===1?1:-1
      const u=.21+.26*k+.145*r()
      const reach=.14+.25*r()
      const spread=side*(.45*width+.075+r()*.054)
      const sx=x+u*ax,sy=Math.max(2.223,y+u*ay-width*.36),sz=z+u*az
      const ty=Math.max(2.15,sy-.146-.198*r())
      // Last vector bounds the swept stem and the longest needle.
      data.push(sx,sy,sz,r()*6.28,
        sx+(ax*reach-az*spread)*inv,ty,sz+(az*reach+ax*spread)*inv,.174*r(),
        .23,.23,.23,r())
    }
  }
  const geo=template(lite)
  const buffer=new T.InstancedInterleavedBuffer(new Float32Array(data),12)
  for(const [name,i] of [['start',0],['end',4],['tint',8]])
    geo.setAttribute(name,new T.InterleavedBufferAttribute(buffer,4,i))
  geo.instanceCount=data.length/12
  filterBoughs(root,geo,buffer,false,7)
  const mat=new T.ShaderMaterial({
    uniforms,side:T.DoubleSide,
    vertexShader:`
      attribute vec4 start,end,tint;
      attribute float tone;
      varying vec3 p,dye;
      void main(){
        vec3 axis=normalize(end.xyz-start.xyz);
        vec3 a=normalize(cross(axis,vec3(0.,1.,0.)));
        vec3 b=cross(a,axis);
        vec3 radial=a*cos(start.w)+b*sin(start.w);
        float dist=length(cameraPosition-modelMatrix[3].xyz-start.xyz);
        float size=(1.-smoothstep(3.5,7.,dist))*(.77+.48*tint.w);
        float t=position.x*smoothstep(0.,.031,size);
        vec3 offset=radial*position.y+cross(radial,axis)*position.z;
        p=mix(start.xyz,end.xyz,t)+offset*size;
        p.y-=t*(1.-t)*end.w;
        float rim=clamp(.49+offset.y*8.,0.,1.);
        dye=tone<0.?vec3(.071,.046,.023):
          mix(vec3(.041,.087,.043),vec3(.22,.32,.19),rim)*tone;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
      }
    `,
    fragmentShader:lanterns+`
      varying vec3 p,dye;
      void main(){
        vec3 lit=vec3(.092,.169,.26)+christmas(p)*vec3(1.,.51,.16);
        gl_FragColor=vec4(dye*lit,1.);
      }
    `
  })
  const mesh=new T.Mesh(geo,mat)
  mesh.frustumCulled=false
  root.add(mesh)
  return mesh
}

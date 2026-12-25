// S05–06 · Play-growl. Each canine is fixed to the upper jaw. The skin
// pulls back with the same tension curve as the shoulders and the growl.
import * as T from '../lib/three.module.min.js'
import {clamp,smooth} from './land.js'
import {rgb} from './shapes.js'
import {lightSurface} from './daylight.js'

export function expression(d,dog){
  if(dog.carry!=='ring')return 0
  // Keep a loose hold between pulls. The extra 30% is in the expression,
  // never in the size of the teeth or the force on the player's hand.
  return clamp(1.30*.765*smooth(.386,.918,d.tension)*d.brace*(d.lipCurl??1))
}

// One pair in a single draw. A shaded neck, ivory enamel, curved tip and
// a rounded end. Coordinates are metres in the fitted mesh's bind pose.
export function upperCanines(head){
  const p=[],c=[],tri=[]
  const radial=14,rows=10
  for(const sign of [-1,1]){
    const start=p.length/3
    for(let i=0;i<=rows;i++){
      const u=i/rows
      const radius=.00535*Math.sqrt(1-u)*(.99-.29*u)+.00031
      const x=sign*(.0229-.00125*u*u)
      const y=.5745-.0139*u
      const z=.4668+.0032*Math.sin(Math.PI*u)-.0008*u*u
      const shade=rgb(0x835643).lerp(rgb(0xffedc6),smooth(.08,.631,u))
      for(let j=0;j<radial;j++){
        const a=2*Math.PI*j/radial
        p.push(x+Math.sin(a)*radius,y,z+Math.cos(a)*radius*1.04)
        c.push(...shade.toArray())
        if(i===rows)continue
        const here=start+i*radial+j,next=start+i*radial+(j+1)%radial
        tri.push(here,here+radial,next,next,here+radial,next+radial)
      }
    }
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(p,3))
  geo.setAttribute('color',new T.Float32BufferAttribute(c,3))
  geo.setIndex(tri)
  geo.computeVertexNormals()
  const mat=new T.MeshStandardMaterial({vertexColors:true,roughness:.35})
  mat.onBeforeCompile=s=>lightSurface(s)
  const pair=new T.Mesh(geo,mat)
  pair.position.set(0,-.605,-.283)
  pair.name='Upper canines'
  pair.visible=false
  head.add(pair)
  return pair
}

// Work in bind space, before the head turns. The shader uses existing
// jaw weights so the dark inner lip bridges the moving edge continuously.
export function liftLip(shader,curl){
  shader.uniforms.tugCurl=curl
  shader.vertexShader='uniform float tugCurl;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
    #include <begin_vertex>
    if(tugCurl>0.001 && position.z>.358 && position.y>.665 && position.y<.748){
      float x=abs(position.x);
      float brow=smoothstep(.666,.684,position.y)*(1.-smoothstep(.691,.745,position.y));
      brow*=smoothstep(.012,.029,x)*(1.-smoothstep(.036,.066,x));
      transformed.y-=.009*brow*tugCurl;
      transformed.x-=sign(position.x)*.003*brow*tugCurl;
    }
    if(tugCurl>0.001 && position.z>.396 && abs(position.y-.585)<.064){
      float x=abs(position.x);
      float pad=smoothstep(.399,.441,position.z)*(1.-smoothstep(.042,.065,x));
      float upper=skinIndex.x==6. ? 0. : 1.-(skinIndex.y==6. ? skinWeight.y : 0.);
      float tension=pad*tugCurl*smoothstep(.003,.024,x);
      float lift=tension*(1.-smoothstep(.562,.604,position.y))*smoothstep(.535,.558,position.y);
      transformed.y+=lift*(.0104*upper-.0011)+.0038*lift*upper*smoothstep(.026,.041,x);
      transformed.z-=lift*(.0039+.0021*upper);
      transformed.x+=sign(position.x)*lift*upper*.002;
      // A pair of shallow folds where the whisker pads bunch up.
      float furrow=tension*smoothstep(.569,.59,position.y)*(1.-smoothstep(.598,.628,position.y));
      transformed.z+=furrow*.0018*sin((position.y-.59+.38*x)*418.);
    }
  `)
}

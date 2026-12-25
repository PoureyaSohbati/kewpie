// A common fluted, tapered trunk. Densest rings are near the root where
// you can walk up to the bark and see the buttresses meet the earth.
import * as T from '../lib/three.module.min.js'
import {maps,values,worldLight} from './materials.js'
import {Batch} from './shapes.js'

export function firTrunks(field,lite,start,end){
  const trunk=new T.CylinderGeometry(1,1,1,lite?15:31,lite?9:15,true)
  const {position:p,uv}=trunk.attributes
  for(let i=0;i<p.count;i++){
    const a=Math.atan2(p.getX(i),p.getZ(i)),t=p.getY(i)+.5
    const y=t**2.26
    const ridge=.54*Math.sin(5*a+.8+3*y)+.27*Math.cos(8*a+.34)+.17*Math.cos(3*a+2*y)
    const groove=.039*Math.sin(7*a-y*2)+.037*Math.cos(4*a+y*8)+.029*Math.cos(13*a+.21)
    const toe=Math.max(0,ridge+.15)
    const flare=(.42+.69*toe)*Math.exp(-y*24)+(.31+1.01*toe)*Math.exp(-y*88)
    const r=(1.-y*.987)*(1+groove)+flare
    p.setXYZ(i,Math.sin(a)*r,y-.5,Math.cos(a)*r)
    uv.setXY(i,uv.getX(i)+.009*Math.sin(3*a+y*7),y)
  }
  trunk.computeVertexNormals()
  const mat=new T.MeshStandardMaterial({
    map:maps.bark,normalMap:maps['bark-n']??null,normalScale:new T.Vector2(1.32,1.14),
    roughness:.95,metalness:0
  })
  mat.onBeforeCompile=s=>{
    Object.assign(s.uniforms,values)
    s.vertexShader='varying vec3 firPos;varying float trunkLevel;\n'+s.vertexShader
    s.vertexShader=s.vertexShader.replace('#include <uv_vertex>',`
      #include <uv_vertex>
      float high=length(instanceMatrix[1].xyz);
      float start=fract(instanceMatrix[3].x*.374+instanceMatrix[3].z*.585);
      vec2 grain=vec2(uv.x+start,uv.y*high*.47+start);
      vMapUv=grain;
      vNormalMapUv=grain;
      trunkLevel=high*uv.y;
    `).replace('#include <begin_vertex>',`
      #include <begin_vertex>
      float distanceToFir=distance(cameraPosition.xz,instanceMatrix[3].xz);
      transformed.xz*=1.-smoothstep(${(start+1).toFixed(2)},${end.toFixed(2)},distanceToFir);
      firPos=(instanceMatrix*vec4(transformed,1.)).xyz;
    `)
    s.fragmentShader=worldLight+'varying vec3 firPos;varying float trunkLevel;\n'+s.fragmentShader
    s.fragmentShader=s.fragmentShader.replace('#include <opaque_fragment>',`
      float key=leafSun(firPos,grove(firPos));
      float level=smoothstep(.07,.47,trunkLevel);
      float lichen=(1.-smoothstep(.12,.91,trunkLevel))*smoothstep(.037,.145,
        diffuseColor.g+.043*sin(dot(firPos,vec3(10.,4.,-12.))));
      vec3 n=inverseTransformDirection(normal,viewMatrix);
      float facing=max(0.,dot(n,keyDir));
      float glint=pow(facing,2.)*sunset*(.18+.82*key);
      float cracks=smoothstep(.014,.091,diffuseColor.g);
      vec3 scatter=vec3(.109,.20,.346)*(1.-.79*dusk)+vec3(2.43,1.64,.69)*glint;
      outgoingLight*=vec3(.59,.86,1.1)*(.58+.42*key);
      outgoingLight+=diffuseColor.rgb*scatter;
      outgoingLight*=mix(vec3(1.),vec3(.39,1.42,.32),lichen);
      outgoingLight*=(.22+.78*level)*(.57+.66*cracks);
      outgoingLight=mist(outgoingLight,firPos);
      #include <opaque_fragment>
    `)
  }
  const trunks=new Batch(field,trunk,1630,mat)
  trunks.mesh.name='Fir trunks'
  return trunks
}

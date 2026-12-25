// A spreading black oak at the meadow edge. Build its forks once at
// planting. Wood and folded sprays share the branch tips and one draw.
import * as T from '../lib/three.module.min.js'
import {V,up} from './shapes.js'
import {rng} from './land.js'
import {maps,values,worldLight,plantLight} from './materials.js'
import {firRanges} from './fir-branches.js'

export function blackOak(field,t,lite,turn){
  const [start,end]=firRanges(lite)
  const r=rng(t.seed+517),sprigs=rng(t.seed+361)
  const vertices=[],tex=[],tone=[],index=[]
  const add=(p,u,v,k,light,flex)=>{
    vertices.push(p.x,p.y,p.z)
    tex.push(u,v)
    tone.push(k,light,flex)
    return vertices.length/3-1
  }
  function tube(a,b,ra,rb){
    const axis=b.clone().sub(a).normalize()
    const x=V().crossVectors(axis,up).normalize(),z=V().crossVectors(x,axis)
    const n=ra>.047?(lite?6:9):lite?3:5
    for(let i=0;i<=n;i++){
      const phi=i*6.283185/n
      const d=x.clone().multiplyScalar(Math.cos(phi)).addScaledVector(z,Math.sin(phi))
      const key=.55+.48*d.y+.31*d.x
      const k=add(a.clone().addScaledVector(d,ra),i/n*ra*2,0,-1,key,0)
      add(b.clone().addScaledVector(d,rb),i/n*rb*2,a.distanceTo(b)*.54,-1,key,0)
      if(i)index.push(k-2,k-1,k,k,k-1,k+1)
    }
  }
  function wood(a,b,ra,rb){
    // Slightly overlapping knots keep the crooked elbows closed even when
    // a fork turns sharply. Use the same skeleton at both detail levels.
    const axis=b.clone().sub(a)
    const bend=V(-axis.z,axis.length()*.49,axis.x).multiplyScalar(Math.sin(21*a.y+13*b.z)*.153)
    const knot=a.clone().lerp(b,.53).add(bend)
    const d=axis.normalize().multiplyScalar(ra*.4)
    tube(a.clone().sub(d),knot.clone().add(d),ra,(ra+rb)*.54)
    tube(knot.clone().sub(d),b.clone().add(d),.52*(ra+rb),rb)
  }
  function spray(p,a,s,high){
    const axis=V(Math.cos(a),-.37+1.64*sprigs(),Math.sin(a)).normalize()
    const x=V().crossVectors(axis,up).normalize().applyAxisAngle(axis,sprigs()*3.14)
    const reach=s*(.69+.47*sprigs())
    const y=V().crossVectors(axis,x)
    const row=sprigs()>.5?0:1
    const segments=lite?1:2
    for(let j=0;j<=segments;j++){
      const f=j/segments
      const b=p.clone().addScaledVector(axis,f*reach).addScaledVector(y,s*f*(1.-f)*.53)
      const light=(.67+.4*f)*high
      for(let k=0;k<2;k++){
        const q=b.clone().addScaledVector(x,(k-.5)*reach*.96)
        const i=add(q,(2+k)/3,(f+row)*.5,1,light,f)
        if(j&&k)index.push(i-3,i-2,i,i-3,i,i-1)
      }
    }
  }
  function tuft(p,angle,amount){
    const light=(.38+.76*p.y/t.h)*(.74+.44*r())
    const n=lite?5:8
    for(let k=0;k<n;k++){
      const a=angle+2.4*k
      spray(p,a,amount,light*(.72+sprigs()*.5))
    }
  }
  // A broken leader with low, gnarly scaffold branches. Each terminal
  // branch carries a little corymb of leaves, never an isolated ball.
  function limb(from,angle,len,radius,depth,pitch){
    const side=(r()-.5)*1.2
    const mid=from.clone().addScaledVector(V(Math.cos(angle+side),pitch+r()*.42,Math.sin(angle+side)),len*.49)
    const to=mid.clone().addScaledVector(V(Math.cos(angle),pitch+.084,Math.sin(angle)),len*.51)
    wood(from,mid,radius,radius*.69)
    wood(mid,to,radius*.71,radius*.48)
    if(depth){
      const sign=r()<.5?1:-1
      const balance=to.y<t.h*.71
      limb(to,angle+sign*(.22+.65*r()),len*(.52+r()*.24),radius*.55,depth-1,balance?1.02:.27)
      limb(to,angle-sign*(.56+.76*r()),len*.59,radius*.48,depth-1,.24+.55*r())
      if(depth>1)limb(mid,angle+sign*1.36,len*.53,radius*.49,depth-1,.96+r()*.72)
    }else{
      tuft(to,angle,t.h*(.079+.048*r()))
      tuft(mid,angle+.8,t.h*(.069+.036*r()))
    }
  }
  for(let i=0;i<9;i++){
    const a=turn+2.4*i+r()*.32
    const k=i/9
    const h=t.h*(.23+.174*k)
    const length=t.h*(.202+.028*r()-.094*k)
    limb(V(0,h,0),a,length,t.radius*(.84-.46*k),3,.117+k*1.87)
  }
  const geo=new T.BufferGeometry()
  for(const [key,data,n] of [['position',vertices,3],['uv',tex,2],['tint',tone,3]])
    geo.setAttribute(key,new T.Float32BufferAttribute(data,n))
  geo.setIndex(index)
  const light=new T.ShaderMaterial({
    uniforms:{...values,oakLeaf:{value:maps.sprays},bark:{value:maps.bark}},
    defines:{OAK:1},side:T.DoubleSide,
    vertexShader:plantLight+`
      attribute vec3 tint;
      varying vec2 tex;
      varying vec3 wp,hue;
      varying float leaf,fade;
      void main(){
        vec3 origin=modelMatrix[3].xyz;
        wp=origin+position;
        float d=length(cameraPosition.xz-origin.xz);
        fade=1.-smoothstep(${start}.,${end}.,d);
        if(fade<=0.){gl_Position=vec4(3.,3.,3.,1.);return;}
        wp.xz+=.164*meadowAir(wp.xz).xy*tint.z;
        tex=uv;leaf=tint.x;
        float lit=leafSun(wp,grove(wp));
        float rim=pow(max(dot(normalize(wp-cameraPosition),keyDir),0.),7.);
        vec3 sky=mix(vec3(.43,.57,.71),vec3(.09,.16,.35),dusk);
        vec3 gold=vec3(1.84,1.13,.45)*sunset*(.26+.74*lit)*(.57+.65*rim);
        hue=(sky+gold)*tint.y;
        gl_Position=projectionMatrix*viewMatrix*vec4(wp,1.);
      }`,
    fragmentShader:worldLight+`
      uniform sampler2D oakLeaf,bark;
      varying vec2 tex;
      varying vec3 wp,hue;
      varying float leaf,fade;
      void main(){
        vec3 c;
        if(leaf<0.){
          if(fade<.11)discard;
          c=texture2D(bark,tex).rgb*vec3(.72,.64,.56);
        }else{
          vec4 b=texture2D(oakLeaf,tex);
          if(b.a<mix(1.005,.22,sqrt(fade)))discard;
          c=b.rgb;
        }
        gl_FragColor=vec4(mist(c*hue,wp),1.);
      }`
  })
  const oak=new T.Mesh(geo,light)
  oak.position.set(t.x,t.y,t.z)
  oak.name='Black oak forks'
  field.add(oak)
}

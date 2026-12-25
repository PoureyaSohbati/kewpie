// S12 · A made-up stretch of the San Diego coast. No real building,
// lettering or signs. Draw all the sheet lights from one pool.
import * as T from '../lib/three.module.min.js'
import {Batch,V,rgb,geometry,quat} from './shapes.js'
import {rng,smooth} from './land.js'

function headlands(root,point){
  const r=rng(543),p=[],c=[]
  // Low bluffs and a second, more distant ridge. Leave the centre of
  // the sea completely clear, including from both ends of the beach.
  for(const far of [true,false]){
    const steps=610
    let prev
    for(let i=0;i<=steps;i++){
      const u=i/steps,a=(u-.5)*(far?5.35:5.01)+Math.PI
      const d=(far?190:119)+5*Math.sin(25*a)+4*r()
      const h=(far?19:11)+5*Math.sin(8*a)+2.6*Math.cos(17*a)+1.4*Math.sin(37*a)+r()*.97
      const rim=smooth(0,.09,Math.min(u,1-u))
      const top=h*rim+smooth(0,.012,Math.min(u,1-u))*2
      const v=V(Math.sin(a),0,-Math.cos(a))
      const next=[V(v.x*d,top,v.z*d),V(v.x*(d-15),-.44,v.z*(d-15))]
      if(prev){
        const tint=rgb(far?0x293048:0x141a30).multiplyScalar(.93+r()*.07)
        for(const pt of [prev[0],next[0],prev[1],prev[1],next[0],next[1]]){
          p.push(pt.x,pt.y,pt.z);c.push(tint.r,tint.g,tint.b)
        }
      }
      if(!far&&r()>.46&&rim>.12){
        const y=(1+r()*Math.max(0,top-1))*.81
        const radius=d-19+y/Math.max(.5,top)*12
        point(v.x*radius,y,v.z*radius,.32+r()*.6,r()>.72)
      }
      prev=next
    }
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(p,3))
  geo.setAttribute('color',new T.Float32BufferAttribute(c,3))
  root.add(new T.Mesh(geo,new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide,fog:false})))
}

export function fronds(root,stems,lite){
  const r=rng(7618),p=[],c=[]
  const tri=(a,b,d,color)=>{
    for(const v of [a,b,d]){
      p.push(v.x,v.y,v.z)
      c.push(color.r,color.g,color.b)
    }
  }
  const palm=(x,z,h)=>{
    const tilt=(r()-.61)*h*.25,top=V(x+tilt,h,z)
    const stem=V(x,0,z)
    for(let i=1;i<=9;i++){
      const t=i/9,tip=V(x+tilt*t*t,h*t,z+.35*Math.sin(t*Math.PI))
      stems.line(stem,tip,(.178-.094*t)*(1+smooth(.76,1,t)),0x584239)
      stem.copy(tip)
    }
    for(let i=0;i<18;i++){
      const a=i*2.4+z
      const span=1.46+r()*1.6
      const u=V(Math.sin(a),0,Math.cos(a)),v=V(u.z,0,-u.x)
      const tilt=.39+.97*i/18+r()*.35
      const length=span*(1.03-i*.023)
      const arc=t=>top.clone().addScaledVector(u,t*length).add(
        V(0,span*(t*tilt-t*t*(1.12+rCurve)),0))
      const rCurve=r()*.38
      const tone=rgb(r()>.5?0x264438:0x475133).multiplyScalar(.73+r()*.91)
      const n=lite?10:19
      let base=top
      for(let j=0;j<n;j++){
        const t=(j+1)/n
        const k=arc(t)
        const w=span*Math.sin(.2+t*2.82)*(.121+.048*r())
        for(const side of [-1,1]){
          // Split leaflets following the curved central rib.
          const tip=k.clone().addScaledVector(v,w*side).addScaledVector(u,w*.54)
          tip.y-=w*(.55+r()*.75)
          const mid=base.clone().lerp(k,.79)
          tri(base,mid,tip,tone)
          tri(base,k,k.clone().addScaledVector(v,.038*side),tone)
        }
        base=k
      }
    }
  }
  return {palm,finish(){geometry(root,p,c)}}
}

function lightPool(root){
  const xyz=[],sizes=[],tints=[]
  function point(x,y,z,size,cool=false){
    xyz.push(x,y,z);sizes.push(size)
    tints.push(...(cool?[.48,.71,1]:[1,.492,.146]))
  }
  function build(){
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
    g.setAttribute('size',new T.Float32BufferAttribute(sizes,1))
    g.setAttribute('color',new T.Float32BufferAttribute(tints,3))
    const lights=new T.Points(g,new T.ShaderMaterial({
      transparent:true,depthWrite:false,vertexColors:true,blending:T.AdditiveBlending,
      vertexShader:`
        attribute float size;
        varying vec3 tint;
        void main(){
          vec4 p=modelViewMatrix*vec4(position,1.);
          gl_Position=projectionMatrix*p;
          tint=color;
          gl_PointSize=clamp(size*1410./max(1.,-p.z),4.,76.);
        }`,
      fragmentShader:`
        varying vec3 tint;
        void main(){
          float d=length(gl_PointCoord*2.-1.);
          float f=.29*exp(-d*4.1)+.52*exp(-d*18.)+5.5*exp(-d*d*348.);
          gl_FragColor=vec4(tint*f,1.);
        }`
    }))
    lights.renderOrder=6;root.add(lights)
  }
  return {point,build}
}
export function pier(root,lite){
  const r=rng(821)
  const wood=new T.MeshStandardMaterial({roughness:.84})
  const deck=new Batch(root,new T.BoxGeometry(),1960,wood)
  const piles=new Batch(root,new T.CylinderGeometry(.96,1,1,8),920,wood)
  const glass=new Batch(root,new T.BoxGeometry(),530,new T.MeshBasicMaterial({fog:false}))
  const {point,build}=lightPool(root)
  const {palm,finish}=fronds(root,piles,lite)
  const base=0x453440,oak=0x935639,rail=0x75524a,iron=0x272731
  const box=(x,y,z,a,b,c,h,q)=>deck.add(V(x,y,z),a,b,c,h,q)
  const pane=(x,y,z,w,h,d,light)=>glass.add(V(x,y,z),w,h,d,rgb(0xffac5f).multiplyScalar(light))
  headlands(root,point)
  // Pile bents, diagonal braces, guard rails and caged lamps.
  const x=29
  box(x,3.25,-21,6.54,.38,70,base)
  for(const sign of [-1,1]){
    const xx=x+sign*3.13
    for(const y of [2.79,3.35,3.86,4.43])box(xx,y,-21,.133,y<3?.5:.139,69.97,y<3.34?base:rail)
    for(let i=0;i<=24;i++){
      const z=13.6-i*2.86
      const px=xx-sign*.25
      piles.add(V(px,1.46,z),.184,4.44,.184,base)
      for(const j of [1,-1])piles.line(V(px,0,z),V(px,2.97,z+2.86*j),.069,rail)
      box(xx,3.96,z,.126,1.08,.126,rail)
      for(let j=1;j<5;j++)box(xx,4,z+j*.57,.038,.89,.038,iron)
      if(i%3===1){
        piles.add(V(xx,5.18,z),.063,3.51,.063,iron)
        box(xx,6.31,z,.34,.13,.34,iron)
        pane(xx,6.61,z,.204,.49,.204,2.18)
        box(xx,6.91,z,.49,.122,.49,iron)
        point(xx+sign*.138,6.64,z,1.42)
        point(xx+sign*.179,2.47,z,.84)
        for(const x1 of [-1,1])box(xx+x1*.13,6.56,z,.024,.61,.024,base)
      }else point(xx+sign*.09,3.31,z,.27)
    }
  }
  // A small timber boathouse at the end of the deck.
  box(x,3.2,-54,13.84,.46,9.24,oak)
  for(let i=-3;i<=3;i++){
    for(const z of [-57.8,-54,-50.12]){
      piles.add(V(x+i*2.08,1.55,z),.22,4.09,.22,base)
      piles.line(V(x+i*2.08,.21,z),V(x+i*2.08+2.03,3.22,z),.085,oak)
    }
    const px=x+i*1.64
    box(px,4.77,-54,1.64,2.69,5.52,rail)
    for(const k of [-1,1]){
      pane(px,4.98,-54+k*2.79,1.264,1.3,.06,i===1?.046:.4+.63*r())
      box(px,4.98,-54+k*2.87,.061,1.41,.09,base)
      box(px,4.76,-54+k*2.87,1.31,.064,.09,base)
      box(px+k*.789,4.94,-54+k*4.24,.16,3.24,.16,base)
      point(px,5.97,-54+k*3.87,.41)
    }
  }
  for(const k of [-1,1]){
    for(let i=-2;i<=2;i++){
      pane(x+k*5.77,4.94,-54+i,.097,1.31,.74,.51+r()*.48)
      box(x+k*5.86,4.97,-54+i,.083,.069,.81,base)
    }
    box(x,6.41,-54+k*2.29,13.55,.26,4.9,iron,quat(.23*k))
    for(const h of [3.71,4.4])box(x,h,-54+k*4.27,13.81,.087,.12,rail)
  }
  box(x,7.01,-54,13.64,.11,.19,rail)
  box(x+3,7.18,-54,.76,1.59,.83,oak)
  piles.add(V(x-4.12,7.6,-53),.038,3.62,.038,iron)
  piles.add(V(x-4.12,8.86,-53),.047,1.08,.047,iron,quat(0,0,1.57))
  // Beachfront houses behind the strand. Break up the width, height,
  // eaves and spacing to avoid the look of repeated towers.
  let px=-85
  while(px<84){
    const w=5.7+4.2*r(),z=22+7*r(),h=4.17+r()*4.85
    box(px,h*.5,z,w,h,6,r()>.5?0x928384:0x887262)
    box(px,h,z,w+.61,.28,6.52,iron)
    for(let k=0;k<2;k++){
      const y=h-.93-k*2.37
      if(y<1)continue
      for(let j=-2;j<=2;j++){
        const x1=px+w*j*.17
        pane(x1,y,z-3.06,w*.121,1.02,.09,r()>.58?.018:.18+r()*.72)
        box(x1,y,z-3.128,.042,1.04,.034,base)
      }
      box(px,y-.83,z-3.32,w+.14,.17,1.34,rail)
      box(px,y+.23,z-3.93,w,.04,.04,iron)
      point(px-.41*w,y-.37,z-3.88,.51)
    }
    px+=w+1.21+r()*2.1
  }
  for(let j=-8;j<=8;j++)palm(j*7.51+r()*3,14.63+2.4*r(),7.8+7*r())
  // Empty lookout with stairs, foot rails and open awning.
  const a=-21.6,b=6.82
  for(const i of [-1,1])for(const j of [-1,1]){
    piles.line(V(a+i*1.73,0,b+j*1.52),V(a+i*1.3,2.18,b+j*1.18),.096,rail)
    box(a+i*1.42,3.31,b+j*1.32,.079,2.3,.079,base)
  }
  box(a,2.2,b,3.88,.21,4.02,rail)
  box(a,2.79,b,3.04,1,2.65,0x777b85)
  box(a,4.41,b,3.64,.19,3.4,0x37738b,quat(.08))
  for(let i=0;i<9;i++)box(a+.86,.22+i*.23,b-4.47+.31*i,1.09,.12,.31,rail)
  for(const sign of [-1,1])piles.line(V(a+.86+sign*.53,1.12,b-4.47),V(a+.86+sign*.53,3.22,b-1.91),.045,rail)
  point(a+1.41,4.2,b-1.28,.48)
  finish();build()
  for(const batch of [deck,piles,glass])batch.flush()
}

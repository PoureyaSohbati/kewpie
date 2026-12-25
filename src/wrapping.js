// S12–13 · Cloth-bound case, gilt edges, a double loop of satin, and
// a turned brass switch. All dimensions in metres in the case's frame.
import * as T from '../lib/three.module.min.js'
import {V,quat,Batch,rgb} from './shapes.js'
import {rng} from './land.js'

const gold=0xe5a955,edge=0xffdb96,ink=0x165b53,green=0x247b6b
const ribbon=0xbe241c,red=0xe84424
const pin=.055
function cloth(){
  const n=256,r=rng(1216),bytes=new Uint8Array(n*n*4)
  const tau=Math.PI*2
  for(let j=0;j<n;j++)for(let i=0;i<n;i++){
    const k=4*(i+n*j),x=tau*i/n,y=tau*j/n
    const nap=Math.sin(64*x)*Math.cos(64*y)
    const dye=193+19*Math.cos(x*2+y)+6*Math.sin(29*x+7*y)+49*r()+26*nap
    bytes[k]=bytes[k+1]=bytes[k+2]=Math.min(255,dye);bytes[k+3]=255
  }
  const tex=new T.DataTexture(bytes,n,n)
  tex.wrapS=tex.wrapT=T.RepeatWrapping
  tex.generateMipmaps=true;tex.magFilter=T.LinearFilter
  tex.minFilter=T.LinearMipmapLinearFilter;tex.needsUpdate=true
  return tex
}
function binding(){
  const map=cloth()
  const fabric=new T.MeshStandardMaterial({
    map,bumpMap:map,bumpScale:.00031,vertexColors:true,roughness:.67,side:T.DoubleSide})
  const gilt=new T.MeshStandardMaterial({roughness:.31,metalness:.64,
    vertexColors:true,emissive:0x562b0c,emissiveIntensity:.51})
  return {fabric,gilt}
}
// Aggregate all the wood/fabric pieces and metal edging on each half
// separately. The radius is fixed in mm even on a very long, thin trim.
function panels(parent,mat){
  const cube=new T.BoxGeometry(1,1,1,3,3,3)
  const buffers=[mat.fabric,mat.gilt].map(material=>({material,p:[],n:[],uv:[],c:[],idx:[]}))
  function part(x,y,z,w,h,d,tint,rot=quat()){
    const metal=tint===gold||tint===edge
    const b=buffers[+metal],off=b.p.length/3
    const t=rgb(tint),centre=V(x,y,z)
    const radius=Math.min(metal?.00116:.0033,w*.4,h*.4,d*.4)
    const bounds=V(w/2-radius,h/2-radius,d/2-radius)
    const pt=cube.attributes.position
    for(let i=0;i<pt.count;i++){
      const v=V().fromBufferAttribute(pt,i)
      const m=V(Math.sign(v.x),Math.sign(v.y),Math.sign(v.z)).multiply(bounds)
      const normal=V().copy(v)
      for(const k of ['x','y','z'])normal[k]=Math.abs(v[k])>.42?Math.sign(v[k]):0
      normal.normalize()
      const pos=m.addScaledVector(normal,radius).applyQuaternion(rot).add(centre)
      b.uv.push((pos.x+.68*pos.z)*9.4,(pos.y+.61*pos.z)*12)
      normal.applyQuaternion(rot)
      b.p.push(pos.x,pos.y,pos.z);b.n.push(normal.x,normal.y,normal.z)
      b.c.push(t.r,t.g,t.b)
    }
    for(const j of cube.index.array)b.idx.push(j+off)
  }
  function done(){
    for(const b of buffers){
      const g=new T.BufferGeometry()
      g.setIndex(b.idx)
      for(const [key,values,n] of [['position',b.p,3],['normal',b.n,3],['uv',b.uv,2],['color',b.c,3]])
        g.setAttribute(key,new T.Float32BufferAttribute(values,n))
      parent.add(new T.Mesh(g,b.material))
    }
  }
  return {part,done}
}
function silk(parent,mat){
  const paths=[
    [[0,.028,0],[-.04,.067,-.014],[-.073,.048,-.012],[-.044,.022,.002],[0,.032,.001]],
    [[0,.029,0],[.046,.059,-.002],[.07,.043,.009],[.048,.023,.011],[0,.029,.002]],
    [[0,.027,0],[-.027,.022,.022],[-.066,.032,.048],[-.103,.022,.073]],
    [[0,.026,0],[.037,.024,-.016],[.071,.026,-.056],[.091,.021,-.072]],
    [[-.028,.019,0],[-.022,.075,0],[.003,.086,0],[.026,.075,0],[.029,.022,0]]
  ]
  const p=[],c=[],tex=[],idx=[]
  const bands=[-1,-.93,-.87,-.74,-.43,0,.43,.74,.87,.93,1]
  for(const [j,path] of paths.entries()){
    const curve=new T.CatmullRomCurve3(path.map(a=>V(...a)))
    const w=j===4?.0061:.0147
    for(let i=0;i<=37;i++){
      const t=i/37,line=curve.getPoint(t),tangent=curve.getTangent(t)
      const off=j<2||j===4?V(0,0,1):V(1,0,1).normalize()
      off.applyAxisAngle(tangent,Math.sin(t*Math.PI*2.63+j)*.46)
      const out=off.clone().cross(tangent).normalize()
      for(const [a,m] of bands.entries()){
        const u=p.length/3
        const lift=w*(.196*Math.cos(3.5*m+.52*t)+.061*Math.sin(m*9.7+5.1*t))
        const tip=j===2||j===3?t**18*(1-Math.abs(m))*.011:0
        const v=line.clone().addScaledVector(off,w*m).addScaledVector(out,lift).addScaledVector(tangent,-tip)
        p.push(v.x,v.y,v.z);tex.push(t*2,m*.21)
        const colour=rgb(Math.abs(m)===.93?edge:(j%2?red:ribbon))
        c.push(...colour.multiplyScalar(.74+.42*Math.sin(t*Math.PI)).toArray())
        if(a&&i){
          const prev=u-bands.length
          idx.push(u-1,u,prev,prev,prev-1,u-1)
        }
      }
    }
  }
  const g=new T.BufferGeometry()
  g.setIndex(idx)
  for(const [key,data,count] of [['position',p,3],['color',c,3],['uv',tex,2]])
    g.setAttribute(key,new T.Float32BufferAttribute(data,count))
  g.computeVertexNormals()
  const satin=mat.fabric.clone()
  satin.roughness=.37
  parent.add(new T.Mesh(g,satin))
  const silkKnot=satin.clone();silkKnot.vertexColors=false
  const knot=new Batch(parent,new T.SphereGeometry(1,20,14),3,silkKnot)
  for(let i=-1;i<=1;i++)knot.add(V(i*.006,.033+.002*Math.cos(i),0),.009,.012,.017,i?red:ribbon,quat(.19,.06,.32))
  knot.flush()
}
export function caseModel(){
  const root=new T.Group(),hinge=new T.Group(),lid=new T.Group()
  hinge.position.set(0,pin,-.092);lid.position.z=.092;hinge.add(lid);root.add(hinge)
  const mat=binding()
  const {part,done}=panels(root,mat)
  const leaves=new Batch(root,new T.SphereGeometry(1,10,6),60,mat.gilt.clone())
  leaves.mesh.material.vertexColors=false
  part(0,-.05,0,.252,.023,.19,ink)
  part(0,-.019,0,.234,.053,.179,0x142728)
  part(0,.002,0,.226,.017,.161,0x1f4b45)
  for(const k of [-1,1]){
    part(.121*k,.005,0,.01,.096,.191,green)
    part(0,.005,.09*k,.25,.096,.011,ink)
    for(const y of [-.04,-.031,.042,.055]){
      part(.122*k,y,0,.011,.003,.194,gold)
      part(0,y,.091*k,.254,.003,.012,edge)
    }
    part(k*.119,.005,.095,.009,.094,.004,gold)
    part(k*.119,.005,-.095,.009,.094,.004,gold)
    part(k*.066,.006,.096,.073,.0012,.0015,gold)
    for(let j=0;j<7;j++){
      const x=(.038+j*.01)*k
      for(const side of [-1,1])leaves.add(V(x,.006+side*.006,.097),.008,.00247,.0015,
        j%3?edge:gold,quat(0,0,.68*side*k))
    }
    for(const h of [-1,1]){
      leaves.add(V(k*.118,h*.031,.098),.002,.002,.001,edge)
      part(k*.075,h*.024+.005,.096,.085,.0013,.0015,gold)
    }
    part(k*.071,pin,-.094,.047,.012,.009,gold)
    part(k*.077,-.002,0,.058,.043,.156,0x28574e)
    part(k*.109,.016,0,.004,.005,.153,gold)
  }
  part(0,.01,.096,.027,.095,.003,ribbon)
  part(0,.027,.10,.017,.022,.003,gold)
  part(0,.03,.102,.008,.008,.002,ink,quat(0,0,.77))
  part(0,.026,.104,.006,.006,.002,edge,quat(0,0,.77))
  leaves.flush();done()
  const cover=panels(lid,mat)
  const leaf=new Batch(lid,new T.SphereGeometry(1,10,6),84,leaves.mesh.material)
  cover.part(0,.006,0,.257,.019,.197,green)
  cover.part(0,.002,0,.26,.004,.199,edge)
  cover.part(0,.015,0,.244,.002,.189,gold)
  cover.part(0,.016,0,.239,.002,.184,ink)
  cover.part(0,.0175,0,.027,.002,.198,ribbon)
  cover.part(0,.018,0,.256,.002,.026,ribbon)
  for(const k of [-1,1]){
    cover.part(0,.006,.098*k,.028,.019,.004,ribbon)
    cover.part(k*.128,.006,0,.004,.019,.028,ribbon)
    cover.part(k*.012,.019,0,.001,.001,.198,gold)
    cover.part(0,.019, k*.012,.256,.001,.001,gold)
    for(const h of [-1,1]){
      const x=.106*k,z=.076*h
      cover.part(x,.019,z,.006,.002,.006,gold,quat(0,.785,0))
      for(let m=0;m<5;m++)for(const i of [-1,1]){
        leaf.add(V(x-k*(.011+m*.009),.018,z+i*.004),.0069,.001,.00165,
          m%2?gold:edge,quat(0,i*k*.73))
        leaf.add(V(x+i*.004,.018,z-h*(.011+m*.009)),.0017,.001,.0069,
          m%2?gold:edge,quat(0,-i*h*.73))
      }
    }
  }
  cover.done();leaf.flush();silk(lid,mat)
  const stock=new T.PlaneGeometry(.231,.148,32,16)
  const p=stock.attributes.position
  for(let j=0;j<p.count;j++){
    const x=p.getX(j),y=p.getY(j)
    p.setZ(j,.0016*(1-Math.cos(x*57))+.0005*Math.sin(45*y+19*x))
  }
  const note=new T.Mesh(stock,new T.MeshBasicMaterial())
  note.rotation.x=Math.PI/2;note.rotateZ(-.023);note.position.y=-.005
  lid.add(note)
  return {root,hinge,note}
}
export function switchModel(){
  const root=new T.Group(),button=new T.Group()
  const brass=new T.MeshStandardMaterial({color:0xefaa54,roughness:.245,metalness:.72,
    emissive:0x73340c,emissiveIntensity:.64})
  // Profile in millimetres. Separate machining marks, turned lip,
  // recessed dark gasket and a spring-loaded enamel cap.
  const turn=(group,points,material)=>{
    const curve=points.map(([x,y])=>new T.Vector2(x*.001,y*.001))
    const g=new T.LatheGeometry(curve,72).rotateX(Math.PI/2)
    group.add(new T.Mesh(g,material))
  }
  turn(root,[[0,-8],[43,-8],[48,-7],[50,-6],[51,-4],[51,-3],[50,-2],[49,-2],
    [49,4],[50,5],[50,6],[49,7],[45,9],[44,10],[43,10],[42,9],[41,9],
    [41,11],[40,12],[39,12],[38,11],[37.5,9],[37.5,3],[0,3]],brass)
  turn(root,[[37.6,7],[36.8,9],[34,9],[34,1],[0,1]],
    new T.MeshStandardMaterial({color:0x241a17,roughness:.68}))
  const grain=new Batch(root,new T.BoxGeometry(),108,brass)
  for(let j=0;j<108;j++){
    const a=2*Math.PI*j/108
    grain.add(V(.0496*Math.cos(a),.0496*Math.sin(a),.0006),.0015,.0012,.0053,gold,quat(0,0,a))
  }
  grain.flush()
  const studs=new Batch(root,new T.SphereGeometry(1,9,6),54,new T.MeshStandardMaterial({
    metalness:.48,roughness:.29,emissive:0x97471c}))
  for(let i=0;i<54;i++){
    const a=2*Math.PI*i/54
    studs.add(V(Math.cos(a)*.0466,Math.sin(a)*.0466,.0089),.00116,.00116,.0011,edge)
  }
  studs.flush()
  const cap=new T.MeshStandardMaterial({color:0xe52a15,metalness:.19,roughness:.212,emissive:0x721204})
  turn(button,[[36,-2],[36,12],[35,15],[34,17],[31.7,19.2],[28,21],[23,22.7],[18,23.6],[10,24.7],[0,25]],cap)
  turn(button,[[35.72,13.1],[35.61,14.1],[35,15.42]],brass)
  root.add(button)
  return {root,button}
}

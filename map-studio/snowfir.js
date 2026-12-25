// A grove below the trail. Branches fork in three dimensions. The
// last 20 cm of each branch carries bent fans of real twig detail and
// small scalloped ridges of snow. No camera-facing trees on the shelf.
import * as T from '../lib/three.module.min.js'
import {rng,mix} from '../src/land.js'
import {batch,material} from './windpine.js'
const V=(...p)=>new T.Vector3(...p),up=V(0,1,0)
const twigs=[
  [.302,.225,.650,.606,.482],[.629,.17,.966,.55,.787],
  [.648,.631,.953,.968,.808],[.184,.687,.434,.96,.305]
]
export async function snowFir(texture,lite,game){
  const branches=batch(),r=rng(20231221),h=8.56,caps=batch()
  const stem=t=>V(.025+.024*Math.sin(1.7*t),h*t,.007*Math.sin(4*t))
  const tree=new T.Group()
  const bole=material({color:0x905c48,map:await texture('bark'),normalMap:await texture('bark-n')},true,'bark')
  bole.vertexColors=false
  const log=new T.CylinderGeometry(.008,.113,h+.29,8).translate(.032,h*.5-.169,0)
  const uv=log.attributes.uv
  for(let i=0;i<uv.count;i++)uv.setY(i,uv.getY(i)*7.88)
  tree.add(new T.Mesh(log,bole))
  function twig(start,end,roll,slot,fat,brightness){
    const d=end.clone().sub(start),span=d.length(),axis=d.clone().normalize()
    const side=V().crossVectors(axis,up).normalize().applyAxisAngle(axis,roll)
    const [u,v,U,W,c]=twigs[slot%4]
    for(let i=0;i<=2;i++){
      const t=i/2,q=start.clone().addScaledVector(d,t),k=brightness*(.36+.68*t)
      q.y-=.22*span*t*(1.-t)
      for(const s of [u,U]){
        const pt=q.clone().addScaledVector(side,span*fat*(s-c)/(W-v))
        const j=branches.vertex(pt,[k,k,k],s,mix(v,W,t))
        if(i&&s===U)branches.quad(j-3,j-2,j-1,j)
      }
    }
  }
  function powder(a,b,w){
    const axis=b.clone().sub(a),u=V().crossVectors(axis,up).normalize()
    const n=lite?3:4
    for(let j=0;j<=n;j++){
      const t=j/n,p=a.clone().addScaledVector(axis,t)
      const width=w*Math.sin(.214+2.833*t)**.65*(.62+.58*r())
      p.y+=.57*width-axis.length()*.23*t*(1.-t)
      for(let i=0;i<5;i++){
        const theta=i*1.256637,spare=i>=3
        const v=p.clone().addScaledVector(u,Math.cos(theta)*width)
        v.y+=(Math.sin(theta)*(.57+.181*r()))*width
        const q=(.71+.29*r())*(spare?.32:1)
        const k=caps.vertex(v,[q*.77,q*.86,q])
        if(j){
          const l=i?k-1:k+4
          caps.quad(l-5,l,k-5,k)
        }
      }
    }
  }
  for(let j=0;j<91;j++){
    const t=.084+j/100+r()*.009,a=j*2.399+.43*r()
    const span=(.108+(1-t)**.72)*(1.17+1.017*r())
    const vector=V(Math.cos(a),0,Math.sin(a)),base=stem(t)
    const slope=span*(-.347+.396*t-.13*r())+.074
    const end=base.clone().addScaledVector(vector,span);end.y+=slope
    const light=.519+.56*r()
    // The woody centre is completely wrapped by sprays. Roll the upper
    // spray into the rising curl, leave two irregular skirts underneath it.
    twig(base,end,.17+r()*.4,j,1.49,light*.64)
    const n=lite?3:6
    for(let k=0;k<n;k++){
      const side=k%2?-1:1
      const at=.114+.714*(k+r()*.73)/n
      const p=base.clone().lerp(end,at);p.y-=.19*span*at*(1-at)
      const fork=vector.clone().applyAxisAngle(up,side*(.55+.29*r()))
      const len=span*(.65-.39*at)*(.93+.18*r())
      const q=p.clone().addScaledVector(fork,len);q.y+=slope*.444+.074*r()
      twig(p,q,side*(.36+.91*r()),k+j,1.45+r()*.671,light)
      if(k<n-2&&r()>.558)powder(p,q,Math.min(.175,len*.257))
    }
    twig(base.clone().lerp(end,.5),end.clone().addScaledVector(vector,.176*span),
      (r()-.5)*2.7,j+2,1.566,light)
    if(r()>.18)powder(base.clone().lerp(end,.15),end,Math.min(.139,span*.149))
  }
  const map=await texture('needles')
  const bough=material({side:T.DoubleSide,map,alphaTest:.304},false,'spruce')
  tree.add(new T.Mesh(branches.geometry(),bough),new T.Mesh(caps.geometry(),material({side:T.DoubleSide},true,'snow')))
  for(const mesh of tree.children){
    mesh.castShadow=!game;mesh.receiveShadow=true
  }
  return tree
}

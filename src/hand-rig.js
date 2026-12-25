// The tracking and gesture code supplies 21 points in camera space. The
// renderer follows each rigid phalanx, transporting the previous frame of
// reference along the chain so a closing fist keeps its nails facing out.
import * as T from '../lib/three.module.min.js'
import {V} from './shapes.js'
import {poseHand,restHands,parent} from '../motion/src/motion/expressions.js'

export class HandRig {
  constructor(side){
    this.bind=poseHand(restHands(),side)
    this.rotation=Array.from({length:22},()=>new T.Quaternion())
    this.dual=Array.from({length:22},()=>new T.Vector4())
    this.sizes=new T.Vector2()
    this.knuckles=Array.from({length:5},()=>V())
    this.tips=Array.from({length:5},()=>V())
    this.from=V();this.to=V();this.offset=V()
  }
  anchor(i,origin,end){
    const r=this.rotation[i]
    const t=this.offset.copy(origin).multiplyScalar(-this.sizes.x).applyQuaternion(r).add(end)
    // Dual part = half of the product of a translation quaternion and r.
    this.dual[i].set(
      (r.w*t.x+t.y*r.z-t.z*r.y)*.5,
      (r.w*t.y+t.z*r.x-t.x*r.z)*.5,
      (r.w*t.z+t.x*r.y-t.y*r.x)*.5,
      -(r.x*t.x+r.y*t.y+r.z*t.z)*.5)
  }
  deform(wrist,q,edge,joints,scale,viewH){
    const {from,to,rotation:r,bind}=this
    this.sizes.x=scale
    r[0].copy(q)
    this.anchor(0,bind[0],wrist)
    for(let i=1;i<=20;i++){
      const p=parent(i)
      from.subVectors(bind[i],bind[p]).normalize().applyQuaternion(r[p])
      to.subVectors(joints[i],joints[p]).normalize()
      r[i].setFromUnitVectors(from,to).multiply(r[p]).normalize()
      this.anchor(i,bind[i],joints[i])
    }
    for(let k=0;k<5;k++){
      this.knuckles[k].copy(joints[2+4*k])
      this.tips[k].copy(joints[4+4*k])
    }
    from.set(0,1,0).applyQuaternion(q)
    to.subVectors(wrist,edge).normalize()
    r[21].setFromUnitVectors(from,to).multiply(q)
    this.anchor(21,bind[0],wrist)
    // Stretch only the section below the wrist. Keep the hidden end under
    // the lower edge even for high camera poses and narrow phone screens.
    const reach=(wrist.y-wrist.z*viewH+.065)/Math.max(.16,to.y-viewH*to.z)
    this.sizes.y=Math.max(0,reach/scale-.218)
  }
}

// A normalized blend of unit dual quaternions keeps the bone cross section
// round when a joint rotates. CPU transport keeps neighbours in one hemisphere.
export const handVertex=String.raw`
  uniform vec4 handRot[22],handDual[22];
  uniform vec2 handSize;
  uniform vec3 knuckles[5],tips[5];
  attribute vec4 bone,details;
  attribute vec2 insideUV,nailUV;
  varying vec4 surface;
  varying vec2 underUV,plate;
  vec3 turnHand(vec3 v,vec4 q){return v+2.*cross(q.xyz,cross(q.xyz,v)+q.w*v);}
  // Estimate occlusion from the other fingers in the actual pose. Use the
  // closest point on each pad to avoid a dark band along a bending joint.
  float fingerShade(vec3 p,vec3 n){
    float shade=0.;
    for(int k=0;k<5;k++){
      if(abs(float(k)*4.+2.-bone.x)<1.6)continue;
      vec3 a=knuckles[k]-p,d=tips[k]-knuckles[k];
      vec3 v=a+d*clamp(-dot(a,d)/max(dot(d,d),.000001),0.,1.);
      float r=(k==0?.0104:k==4?.0067:.0081)*handSize.x;
      float inv=inversesqrt(dot(v,v)+.36*r*r);
      shade+=clamp(dot(n,v)*inv+.04,0.,1.)*min(1.,r*r*inv*inv);
    }
    return 1.-.49*min(shade,1.);
  }
`
export const handNormal=String.raw`
  #include <beginnormal_vertex>
  int j=int(bone.x);
  float p0=max(0.,1.-bone.z-bone.w);
  vec4 q=p0*handRot[0]+bone.z*mix(handRot[j],handRot[j+1],bone.y)+bone.w*handRot[21];
  vec4 d=p0*handDual[0]+bone.z*mix(handDual[j],handDual[j+1],bone.y)+bone.w*handDual[21];
  float inv=inversesqrt(max(.000001,dot(q,q)));
  q*=inv;d*=inv;
  objectNormal=turnHand(objectNormal,q);
`
export const handPosition=String.raw`
  vec3 srcHand=position;
  srcHand.y-=handSize.y*max(0.,(-srcHand.y-.048)/.171);
  vec3 transformed=turnHand(srcHand*handSize.x,q)+2.*(q.w*d.xyz-d.w*q.xyz+cross(q.xyz,d.xyz));
  surface=details;
  surface.y*=fingerShade(transformed,objectNormal);
  underUV=insideUV;
  plate=nailUV;
`

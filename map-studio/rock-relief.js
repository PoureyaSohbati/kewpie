// Sky access inside a single rock, independent of its map placement.
// Project the complete stack from an even spread of directions. At each
// vertex, accumulate the fraction of its outward hemisphere which other
// plates hide. One bake per catalogue shape, shared by every instance.
export function shadeCracks(shape,lite=false){
  const {position,normal,color}=shape.attributes
  const pos=position.array,idx=shape.index.array,n=position.count
  const normalData=normal.array
  const grid=lite?168:276,steps=lite?11:21
  const depth=new Float32Array(grid*grid)
  const visible=new Float32Array(n),weight=new Float32Array(n)
  const xy=new Float32Array(n*3)
  shape.computeBoundingBox()
  const {min,max}=shape.boundingBox
  const cx=(max.x+min.x)*.5,cy=(max.y+min.y)*.5,cz=(max.z+min.z)*.5
  const side=Math.hypot(max.x-min.x,max.y-min.y,max.z-min.z)
  const mag=(grid-3)/side,offset=(grid-1)/2
  for(let k=0;k<steps;k++){
    const theta=2.39996323*k+.381,h=1-2*(k+.5)/steps
    const u=Math.cos(theta),v=Math.sin(theta),r=Math.sqrt(1-h*h)
    const dx=r*u,dy=h,dz=r*v
    depth.fill(-side)
    for(let i=0;i<n*3;i+=3){
      const x=pos[i]-cx,y=pos[i+1]-cy,z=pos[i+2]-cz
      xy[i]=offset+mag*(x*v-z*u)
      xy[i+1]=offset+mag*(r*y-(x*u+z*v)*h)
      xy[i+2]=dx*x+dy*y+dz*z
    }
    for(let i=0;i<idx.length;i+=3){
      const a=3*idx[i],b=3*idx[i+1],c=3*idx[i+2]
      const x0=xy[a],y0=xy[a+1],z0=xy[a+2]
      const bx=xy[b],by=xy[b+1],cx=xy[c],cy=xy[c+1]
      const x1=Math.ceil(Math.min(x0,bx,cx)),x2=Math.floor(Math.max(x0,bx,cx))
      const y1=Math.ceil(Math.min(y0,by,cy)),y2=Math.floor(Math.max(y0,by,cy))
      if(x1>x2||y1>y2)continue
      const dx1=bx-x0,dx2=cx-x0,dy1=by-y0,dy2=cy-y0
      const det=dx1*dy2-dx2*dy1
      if(det<.00001)continue
      const dz1=(xy[b+2]-z0)/det,dz2=(xy[c+2]-z0)/det
      for(let y=y1;y<=y2;y++){
        let p=dy2*(x1-x0)-dx2*(y-y0),q=dx1*(y-y0)-dy1*(x1-x0)
        let j=y*grid+x1
        for(let x=x1;x<=x2;x++,p+=dy2,q-=dy1,j++){
          if(p>=0&&q>=0&&p+q<=det)depth[j]=Math.max(depth[j],z0+p*dz1+q*dz2)
        }
      }
    }
    for(let j=0,i=0;j<n;j++,i+=3){
      const dot=normalData[i]*dx+normalData[i+1]*dy+normalData[i+2]*dz
      if(dot<=0)continue
      const top=depth[Math.round(xy[i+1])*grid+Math.round(xy[i])]
      const occlusion=Math.max(0,(top-xy[i+2])*mag-1/Math.max(.19,dot))
      weight[j]+=dot
      visible[j]+=dot/(1+occlusion*1.37)
    }
  }
  for(let i=0;i<n;i++){
    const light=weight[i]>0?visible[i]/weight[i]:1
    const gain=.189+.869*light**1.38
    color.setXYZ(i,color.getX(i)*gain,color.getY(i)*gain,color.getZ(i)*gain)
  }
  return shape
}

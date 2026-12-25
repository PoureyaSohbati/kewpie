// Local diffuse transport for the pass. Rasterise static surfaces in
// *world space* at mount, after placement, including any edited terrain.
// Geometry, occupancy and energy stay entirely local to this map.
import * as T from '../lib/three.module.min.js'
const origin=new T.Vector3(-32,5,-69)
const pitch=1/6
const sx=384,sy=128,sz=192
const dims=new T.Vector3(sx,sy,sz)
const span=dims.clone().multiplyScalar(pitch)
const step=new T.Vector3(1,sx,sx*sy)
const stride=[step.x,step.y,step.z],size=[sx,sy,sz]

export function voxelize(scene,sun){
  // Store coverage, direct reflectance, diffuse reflectance, sky response.
  const cells=new Uint8ClampedArray(sx*sy*sz*4)
  const m=new T.Matrix4(),bounds=new T.Box3(),extent=new T.Box3(origin,origin.clone().add(span))
  function render(g,matrix,kind){
    if(!g.boundingBox)g.computeBoundingBox()
    if(!bounds.copy(g.boundingBox).applyMatrix4(matrix).intersectsBox(extent))return
    const p=g.attributes.position
    const v=new Float32Array(p.count*3),e=matrix.elements
    for(let i=0,u=0;i<p.count;i++,u+=3){
      const x=p.getX(i),y=p.getY(i),z=p.getZ(i)
      v[u]=(e[0]*x+e[4]*y+e[8]*z+e[12]-origin.x)/pitch-.5
      v[u+1]=(e[1]*x+e[5]*y+e[9]*z+e[13]-origin.y)/pitch-.5
      v[u+2]=(e[2]*x+e[6]*y+e[10]*z+e[14]-origin.z)/pitch-.5
    }
    const faces=g.index?.array,nn=faces?.length||p.count
    const cover=kind==='leaf'?.215:1
    for(let i=0;i<nn;i+=3){
      const a=faces?faces[i]*3:3*i,b=faces?faces[i+1]*3:3*i+3,c=faces?faces[i+2]*3:3*i+6
      const ax=v[a],ay=v[a+1],az=v[a+2]
      const bx=v[b],by=v[b+1],bz=v[b+2],cx=v[c],cy=v[c+1],cz=v[c+2]
      if(Math.max(ax,bx,cx)<0||Math.min(ax,bx,cx)>=sx||
         Math.max(ay,by,cy)<0||Math.min(ay,by,cy)>=sy||
         Math.max(az,bz,cz)<0||Math.min(az,bz,cz)>=sz)continue
      const A=(by-ay)*(cz-az)-(cy-ay)*(bz-az)
      const B=(bz-az)*(cx-ax)-(cz-az)*(bx-ax)
      const C=(bx-ax)*(cy-ay)-(cx-ax)*(by-ay)
      const norm=Math.sqrt(A*A+B*B+C*C)
      if(norm<1e-7)continue
      const z=Math.abs(A)>Math.abs(B)&&Math.abs(A)>Math.abs(C)?0:Math.abs(B)>Math.abs(C)?1:2
      const x=(z+1)%3,y=(z+2)%3
      const x1=Math.max(0,Math.ceil(Math.min(v[a+x],v[b+x],v[c+x])))
      const x2=Math.min(size[x]-1,Math.floor(Math.max(v[a+x],v[b+x],v[c+x])))
      const y1=Math.max(0,Math.ceil(Math.min(v[a+y],v[b+y],v[c+y])))
      const y2=Math.min(size[y]-1,Math.floor(Math.max(v[a+y],v[b+y],v[c+y])))
      if(x1>x2||y1>y2)continue
      const dx1=v[b+x]-v[a+x],dx2=v[c+x]-v[a+x],dy1=v[b+y]-v[a+y],dy2=v[c+y]-v[a+y]
      const det=dx1*dy2-dy1*dx2
      const lit=Math.max(0,(A*sun.x+B*sun.y+C*sun.z)/norm)
      const sky=.5+.5*B/norm
      const chalk=kind==='snow'?.83:kind==='leaf'?.107:kind==='bark'?.135:.169
      // Estimate settled snow on the same upward surfaces as the live material.
      const snow=Math.max(0,Math.min(1,(B/norm-.565)*3.45))*Math.max(0,Math.min(1,((ay+by+cy)/3-13)*.051))
      const albedo=chalk+(kind==='rock'||kind==='terrain'?snow*(.816-chalk):0)
      for(let j=y1;j<=y2;j++)for(let k=x1;k<=x2;k++){
        const u=((k-v[a+x])*dy2-(j-v[a+y])*dx2)/det
        const w=((j-v[a+y])*dx1-(k-v[a+x])*dy1)/det
        if(u<0||w<0||u+w>1)continue
        const h=Math.round(v[a+z]+u*(v[b+z]-v[a+z])+w*(v[c+z]-v[a+z]))
        if(h<0||h>=size[z])continue
        const off=4*(k*stride[x]+j*stride[y]+h*stride[z])
        cells[off]=Math.max(cells[off],255*cover)
        cells[off+1]=Math.max(cells[off+1],255*cover*lit*albedo)
        cells[off+2]=Math.max(cells[off+2],255*cover*albedo)
        cells[off+3]=Math.max(cells[off+3],255*cover*albedo*sky)
      }
    }
  }
  for(const obj of scene.children){
    if(obj.isInstancedMesh)for(let i=0;i<obj.count;i++){
      obj.getMatrixAt(i,m)
      render(obj.geometry,m.premultiply(obj.matrix),obj.userData.surface)
    }
    else render(obj.geometry,obj.matrix,'terrain')
  }
  return new Uint8Array(cells.buffer)
}


// Integrate the visible sky and one diffuse reflection at the centre
// of each probe. Each mip represents a successively wider cone footprint.
// The temporary 3-D field goes away after this single full-screen pass.
const gather=`
  uniform highp sampler3D field;
  uniform highp sampler2DShadow shelfDepth;
  uniform mat4 shelfProjection;
  uniform vec3 volumeBase,volumeSpan,lateSun;
  const float voxel=1./6.;
  vec2 bounce(vec3 hit,vec4 rho,float size){
    vec3 uv=(shelfProjection*vec4(hit+lateSun*(.122+size*.39),1.)).xyz*.5+.5;
    float sun=texture(shelfDepth,uv);
    float diffuse=.59*rho.a+.41*rho.b;
    return vec2(rho.g*sun,diffuse)/max(rho.r,.001);
  }
  void main(){
    vec2 pix=floor(gl_FragCoord.xy);
    vec2 page=floor(pix/vec2(192.,96.));
    vec2 column=mod(pix,vec2(192.,96.));
    vec3 base=volumeBase+(vec3(column.x,page.x+page.y*8.,column.y)+.5)/3.;
    vec4 transfer=vec4(0.);
    vec2 weight=vec2(0.);
    vec2 phi=vec2(.29304,.95610);
    vec2 valley=normalize(lateSun.xz);
    const int count=44;
    for(int i=0;i<count;i++){
      float h=1.-(float(i)+.5)*2./float(count);
      vec2 v=phi*sqrt(max(0.,1.-h*h));
      vec3 dir=vec3(v.x,h,v.y);
      phi=mat2(-.737368,.67549,-.67549,-.737368)*phi;
      vec2 w=vec2(max(h,0.),max(0.,dot(valley,v))*smoothstep(-.2,.17,h));
      weight+=w;
      float trans=1.,t=.207;
      vec2 secondary=vec2(0.);
      for(int j=0;j<20;j++){
        vec3 q=base+t*dir;
        vec3 uv=(q-volumeBase)/volumeSpan;
        if(any(lessThan(uv,vec3(.0)))||any(greaterThan(uv,vec3(1.))))break;
        // Narrow cones stop tall cliffs bleeding across the visible strip
        // of sky. Cap the footprint where the gorge opens into the valley.
        float r=clamp(.317*t,voxel,1.32);
        vec4 rho=textureLod(field,uv,log2(r*6.));
        float stop=1.-pow(max(0.,1.-rho.r),min(3.69,r*5.865));
        if(stop>.003){
          secondary+=trans*stop*bounce(q,rho,r);
          trans*=1.-stop;
          if(trans<.024)break;
        }
        t+=r*.85;
      }
      transfer.xy+=w*trans;
      transfer.zw+=secondary;
    }
    // Store averages. Surfaces with more than half a sphere of
    // reflected snow retain detail instead of clipping in RGBA8.
    gl_FragColor=vec4(transfer.xy/weight,transfer.zw/float(count));
  }`

export const indirect={
  volumeBase:{value:origin},volumeSpan:{value:span},probeGrid:{value:null},haveProbes:{value:0}
}
export function bakeTransfer(renderer,scene,light){
  if(renderer.getContext().getParameter(renderer.getContext().MAX_3D_TEXTURE_SIZE)<sx)return null
  const raw=voxelize(scene,light.lateSun.value)
  const field=new T.Data3DTexture(raw,sx,sy,sz)
  field.magFilter=T.LinearFilter
  field.minFilter=T.LinearMipmapLinearFilter
  field.generateMipmaps=true
  field.needsUpdate=true
  const out=new T.WebGLRenderTarget(192*8,96*8,{depthBuffer:false})
  const mat=new T.ShaderMaterial({depthTest:false,depthWrite:false,
    uniforms:{...indirect,field:{value:field},lateSun:light.lateSun,
      shelfDepth:light.shelfDepth,shelfProjection:light.shelfProjection},
    vertexShader:'void main(){gl_Position=vec4(position.xy,0.,1.);}',fragmentShader:gather})
  const quad=new T.Mesh(new T.PlaneGeometry(2,2),mat)
  quad.frustumCulled=false
  const before=renderer.getRenderTarget()
  try{
    renderer.setRenderTarget(out)
    renderer.render(quad,new T.OrthographicCamera(-1,1,1,-1,0,1))
    indirect.probeGrid.value=out.texture
    indirect.haveProbes.value=1
    return out
  }finally{
    renderer.setRenderTarget(before)
    mat.dispose()
    quad.geometry.dispose()
    field.dispose()
  }
}
export const indirectGLSL=`
  uniform vec3 volumeBase,volumeSpan;
  uniform sampler2D probeGrid;
  uniform float haveProbes;
  vec4 sliceAt(vec2 q,float j){
    vec2 page=vec2(mod(j,8.),floor(j*.125));
    return texture2D(probeGrid,(q+page)*.125);
  }
  vec4 transferField(vec3 p,vec3 n){
    vec4 outside=vec4(1.,1.,.116,.24);
    if(haveProbes<.5)return outside;
    // Offset by half a lattice diagonal to keep a surface inside its
    // visible hemisphere. Interpolate between neighbouring Y slices.
    vec3 uv=(p+.311*n-volumeBase)/volumeSpan;
    vec3 edge=min(uv,1.-uv)*volumeSpan;
    float fade=smoothstep(.48,3.36,min(edge.x,min(edge.y,edge.z)));
    if(fade<=.001)return outside;
    float height=uv.y*64.-.5;
    float j=floor(height);
    vec4 v=mix(sliceAt(uv.xz,j),sliceAt(uv.xz,j+1.),fract(height));
    v.zw*=vec2(3.45,1.524);
    return mix(outside,v,fade);
  }
`


// S01–07 · The last oats, looking east from the yarrow towards the two
// pines. Metres in the meadow's x,z frame. No new colliders or waypoints.
import * as T from '../lib/three.module.min.js'
import {rng,smooth} from './land.js'
import {V,rgb} from './shapes.js'
import {values,worldLight,plantLight,sun} from './materials.js'
import {filterPlants} from './visibility.js'

// Body, lip, depth of the second colour. Blue is a deliberate storybook
// accent. Lime and green flames keep the whites legible in the shade.
export const palette={
  scarlet:[0xe51323,0xff6338,.08], garnet:[0x990d30,0xe62436,.14],
  sunrise:[0xf12910,0xffce38,.27], orange:[0xff5511,0xffab24,.13],
  apricot:[0xff7754,0xffd485,.23], gold:[0xffac05,0xffe222,.15],
  lemon:[0xffdc2c,0xfff79a,.13], ivory:[0xfff4d8,0xfffffc,.18],
  green:[0x8fbb3e,0xfff6cb,.52], white:[0xfffaff,0xfffff4,.07],
  blush:[0xff9ea5,0xffead9,.25], rose:[0xee3069,0xffcebe,.24],
  raspberry:[0xd90454,0xff6f89,.12], wine:[0xa10a51,0xfff4d6,.16],
  lilac:[0xb47fe6,0xffccee,.18], violet:[0x67219d,0xc668db,.14],
  blue:[0x3748c8,0x919aff,.22], plum:[0x3c1638,0x831443,.14]
}
const tau=Math.PI*2
// Centre, two radii, rotation, target count, colour family (first most
// frequent). Break up both the leading edges and the gaps in the swath.
const drifts=[
  [25.93,-1.66,.87,.53,-.36,21,'scarlet sunrise garnet'],
  [26.67,-2.43,.78,.42,-.31,14,'orange gold apricot'],
  [26.81,-.88,.85,.57,.88,22,'blush rose ivory'],
  [27.46,-.14,.83,.61,.41,23,'raspberry scarlet wine'],
  [27.16,.91,.68,.51,-.91,18,'violet lilac blue'],
  [26.43,1.72,.59,.86,.56,19,'lemon gold white'],
  [26.81,2.84,.73,.36,.32,10,'scarlet raspberry garnet'],
  [27.92,-2.25,.66,.58,.33,19,'white green lilac'],
  [28.73,-1.66,1.12,.53,.96,26,'violet blue plum'],
  [29.43,-.38,1.24,.65,.41,33,'gold lemon orange'],
  [28.29,.78,.75,.52,.74,19,'apricot sunrise orange'],
  [28.96,1.69,.67,1.06,-.25,30,'white green blush'],
  [29.95,2.84,1.14,.53,.24,27,'rose raspberry scarlet'],
  [30.61,1.21,.78,.57,.77,17,'lilac plum wine'],
  [30.87,-1.75,1.01,.62,-.15,26,'scarlet orange garnet'],
  [32.32,-1.91,1.01,.51,-.56,18,'apricot blush ivory'],
  [32.11,-.39,.76,.97,-.22,22,'rose raspberry wine'],
  [32.34,1.61,1.23,.63,-.71,30,'blue lilac violet'],
  [33.61,.58,1.07,.55,.63,20,'lemon gold orange'],
  [32.31,3.16,.75,.46,.43,12,'sunrise gold scarlet'],
  [34.98,-.89,.73,.51,.63,10,'ivory white green'],
  [35.06,2.13,1.39,.47,1.08,17,'scarlet rose orange'],
  [24.91,-1.52,.36,.61,.9,9,'apricot sunrise lemon'],
  [25.16,-.61,.51,.39,.42,8,'white rose blush'],
  [25.68,.67,.57,.62,-.32,13,'garnet raspberry violet'],
  [26.02,2.64,.67,.42,.58,8,'lilac blue plum'],
  [27.57,3.29,.48,.67,.79,7,'lemon ivory gold']
]

export function plantTulips(land){
  const plants=[]
  for(const [x,z,rx,rz,angle,count,colours] of drifts){
    // Independent seeds leave all the meadow's existing randomness intact.
    const rand=rng(Math.round(133437*x+347*z)),family=colours.split(' ')
    const c=Math.cos(angle),s=Math.sin(angle)
    for(let n=0,k=0;n<count&&k<count*12;k++){
      const a=tau*rand(),d=Math.sqrt(rand())*(.87+.37*rand()+.31*rand()**9)
      const u=Math.cos(a)*d*rx,v=Math.sin(a)*d*rz
      const px=x+c*u-s*v,pz=z+s*u+c*v
      if(px<24.54||pz< -3||pz>4.08||Math.hypot(px-land.ring[0],pz-land.ring[1])<1.94)continue
      const gap=.145+rand()*.052
      if(plants.some(p=>(p.x-px)**2+(p.z-pz)**2<gap*gap))continue
      const colour=family[Math.floor(3*rand()**2.12)]
      const open=.04+.96*rand()**.88
      const height=.379+.201*rand()+.047*(1-d)+.042*open+.046*Math.sin(2*px+pz)+.029*Math.sin(.8*px-2*pz)
      const size=.755+.298*rand()+.21*open
      plants.push({x:px,y:land.ground(px,pz)-.018,z:pz,height,colour,open,size,
        angle:rand()*tau,lean:(rand()-.5)*.411,tint:.81+.32*rand()})
      n++
    }
  }
  return plants
}

// Bake the soft shadow of the neighbouring plants into three samples
// per stem. At this sun angle the leaves can shade the next few stems
// while their tips stay in direct light. No additional shadow pass.
function neighbours(p,plants){
  const height=[.17,.36,p.height+.054],open=[1,1,1]
  for(const q of plants){
    const x=q.x-p.x,z=q.z-p.z
    const toSun=x*sun.x+z*sun.z
    if(toSun<=0||toSun>4)continue
    const across=Math.abs(x*sun.z-z*sun.x)
    if(across>.24)continue
    const rise=toSun*sun.y/(1-sun.y*sun.y)+p.y-q.y
    for(let i=0;i<3;i++){
      const y=height[i]+rise
      const leaf=(1-smooth(.02,.235,across))*(1-smooth(.21,.47,y))
      const bloom=(1-smooth(.018,.109,across))*(1-smooth(.028,.097,Math.abs(q.height+.046-y)))
      open[i]*=1-.48*leaf-.5*bloom
    }
  }
  return open.map(k=>.19+.81*k)
}

// Two growth shapes share a topology. Every specimen gets its own
// opening, twist and lean. Both levels keep all six separate petals.
export function tulipGeometry(lite){
  const rest=[],full=[],details=[],index=[]
  // Profile indices in 'detail.z' identify stem, leaf, outer petal,
  // inner petal, pollen and pistil. The last component is the joint
  // on the stem so a leaf never detaches and the whole cup tilts as one.
  function vertex(p,u,t,part,joint,q=p){
    rest.push(...p.toArray());full.push(...q.toArray())
    details.push(u,t,part,joint)
  }
  function strip(rows,cols,closed,build){
    const start=rest.length/3
    for(let i=0;i<rows;i++)for(let j=0;j<cols;j++){
      build(i,j)
      if(!i||!closed&&j===cols-1)continue
      const a=start+(i-1)*cols+j,b=j+1===cols?a-j:a+1
      index.push(a,a+cols,b,b,a+cols,b+cols)
    }
  }
  function tube(profile,sides,part,angle=0){
    strip(profile.length,sides,true,(i,j)=>{
      const [y,offset,r]=profile[i],a=tau*j/sides
      const p=V(offset*Math.cos(angle)+r*Math.cos(a),y,offset*Math.sin(angle)+r*Math.sin(a))
      vertex(p,j/sides,i/(profile.length-1),part,part===0?y*2:1)
    })
  }
  tube([[0,0,.0063],[.125,0,.0058],[.25,0,.005],[.375,0,.0043],[.502,0,.004]],lite?4:6,0)

  // Folded lance leaves clasp alternate sides of the stem. The outer
  // leaves spread and roll over while the last one stays more upright.
  const leafRows=lite?4:7,leafCols=lite?2:4
  for(let i=0;i<3;i++){
    const joint=[.045,.25,.50][i],reach=[.205,.168,.105][i]
    strip(leafRows+1,leafCols+1,false,(row,col)=>{
      const t=row/leafRows,u=1-2*col/leafCols
      const a=2.77*i+.31+t*(i===1?-.32:.29)
      const w=(.034-.004*i)*Math.sin(.157+2.979*t)**.82
      const fold=.63*u*u+.8*u*t*(i===1?1:-1)
      const r=reach*(.16*t+.84*t*t)-w*fold*(1-t*.71)
      const y=joint*.5+(.31-i*.043)*Math.sin(t*(2.06-i*.36))+w*fold*t
      const p=V(Math.cos(a)*r-Math.sin(a)*w*u,y,Math.sin(a)*r+Math.cos(a)*w*u)
      vertex(p,u,t,1,joint)
    })
  }

  // A narrow heel swells into a rounded bowl, then curls back at the
  // lip. Each inside petal overlaps two outer petals at their seams.
  const rows=lite?[0,.16,.53,.85,1]:[0,.082,.24,.5,.75,.91,1]
  const cols=lite?[-1,-.44,.44,1]:[-1,-.83,-.48,0,.48,.83,1]
  for(let j=0;j<6;j++){
    const inner=j%2,phi=tau*j/6,skew=.043*Math.cos(13*j+1)
    strip(rows.length,cols.length,false,(row,col)=>{
      const v=rows[row],u=cols[col],edge=u*u
      // Clip the sides along the same profile as the centre line. Shortening
      // only the vertical coordinate would fold the rim back on itself.
      const lobes=.017*Math.cos(6.9*u+.9*j)+.018*Math.sin(j+1.68)
      const t=v+v*v*(lobes-.19*edge*edge-.08*edge+.04*u*Math.cos(j))
      const a=phi+u*(.585+.18*Math.sin(t*3.24)+.08*(1-t))+skew*t+.034*u*t
      function point(open){
        const spread=(inner?.024:.036)*open
        const bowl=(1-(1-t)**6)*(.042-.006*inner)
        const flute=.0035*edge+.0014*Math.sin(u*5+j)*t
        const curl=t**2.3*(spread-.026+.005*inner)+.006*t**10
        const r=.0026+bowl+curl-t*flute
        const h=.099+.003*inner+skew*.07-.018*open
        const y=.5+t*h
        return V(r*Math.cos(a),y,r*Math.sin(a))
      }
      vertex(point(0),u,v,2+inner,1,point(1))
    })
  }
  function finish(){
    const geo=new T.InstancedBufferGeometry()
    geo.setIndex(index)
    geo.setAttribute('detail',new T.Float32BufferAttribute(details,4))
    geo.setAttribute('position',new T.Float32BufferAttribute(full,3))
    geo.computeVertexNormals()
    geo.setAttribute('openNormal',geo.getAttribute('normal'))
    geo.deleteAttribute('normal')
    geo.setAttribute('opened',geo.getAttribute('position'))
    geo.setAttribute('position',new T.Float32BufferAttribute(rest,3))
    geo.computeVertexNormals()
    rest.length=full.length=details.length=index.length=0
    return geo
  }
  const plant=finish()
  // One central style and six upright stamens, visible through the cup.
  tube([[.499,0,.006],[.519,0,.005],[.54,0,.0026],[.546,0,.006],[.549,0,.0005]],lite?4:6,5)
  for(let j=0;j<6;j++){
    const h=.539+.004*Math.sin(4*j)
    tube([[.502,.004,.0014],[h-.017,.011,.001],[h-.014,.012,.0032],
      [h-.004,.014,.0027],[h,.014,.0003]],3,4,j*tau/6+.38)
  }
  return {plant,centre:finish()}
}

// Reuse the meadow's sun projection, sky, grass bounce and spring field.
// Orient the cup along the tangent at the end of the bent stem.
const vertexShader=plantLight+`
  attribute vec4 profile;
  attribute vec3 opened,openNormal;
  attribute vec4 detail,root,growth,pigment,lip;
  uniform sampler2D spring;
  centroid varying vec3 wp,n,light;
  flat varying vec3 body;
  flat varying vec4 rim;
  centroid varying vec4 surface;
  vec3 tilt(vec3 v,vec3 up){
    float k=dot(v.xz,up.xz);
    v.xz+=up.xz*(v.y-k/(1.+up.y));
    v.y=v.y*up.y-k;
    return v;
  }
  void main(){
    vec3 base=root.xyz;
    float d=distance(base.xz,cameraPosition.xz);
    if(d>=lip.w){gl_Position=vec4(3.,3.,3.,1.);return;}
    float fade=1.-smoothstep(lip.w-(detail.z>3.5?1.85:7.),lip.w,d);
    vec2 axis=growth.xy;
    mat2 rot=mat2(axis,vec2(-axis.y,axis.x));
    vec2 uvSpring=(base.xz+vec2(7.,15.))/vec2(34.,24.);
    vec2 touch=texture2D(spring,uvSpring).rg-128./255.;
    vec3 air=meadowAir(base.xz);
    float gust=air.z;
    vec2 bend=axis*growth.z+.376*air.xy+.48*touch;
    float t=detail.w;
    float h=t*root.w;
    vec3 up=normalize(vec3(2.*t*bend.x,1.,2.*t*bend.y));
    vec3 pivot=base+vec3(t*bend.x,1.-.66*dot(bend,bend)*t*t,t*bend.y)*h;
    float opening=growth.w;
    vec3 p=mix(position,opened,opening);
    vec3 nor=mix(normal,openNormal,opening);
    if(detail.z==1.){
      float tip=detail.y*detail.y;
      float twist=tip*(.51*axis.x+.26*gust+.16*windFlow.z*sin(windTravel.z*2.+base.x+detail.w*7.));
      mat2 turn=mat2(cos(twist),sin(twist),-sin(twist),cos(twist));
      p.xz=turn*p.xz*(.95+growth.z*.79);
      nor.xz=turn*nor.xz;
      p.y+=tip*(.046*axis.y+.018*gust);
    }
    p.xz=rot*p.xz; nor.xz=rot*nor.xz;
    p.y-=.5*t;
    float head=step(1.5,detail.z);
    p*=mix(clamp(root.w*2.,.86,1.21),pigment.w,head);
    p.xz*=fade;
    p.y*=mix(1.,fade,head);
    wp=pivot+tilt(p,up);
    n=tilt(nor,up);
    light=stalkLight(wp,grove(wp))*localShade(wp);
    float y=wp.y-base.y;
    float beam=mix(profile.y,profile.z,smoothstep(.17,.36,y));
    light.x*=mix(beam,profile.w,smoothstep(.36,max(.41,root.w+.073),y));
    surface=detail;
    surface.w=.5+axis.y*.5;
    body=pigment.rgb;
    rim=vec4(lip.rgb,profile.x);
    gl_Position=projectionMatrix*viewMatrix*vec4(wp,1.);
  }`

const fragmentShader=worldLight+`
  centroid varying vec3 wp,n,light;
  flat varying vec3 body;
  flat varying vec4 rim;
  centroid varying vec4 surface;
  void main(){
    // A very thin edge can cover an MSAA sample outside the pixel centre.
    // Sample within the triangle and bound the rib and tip profiles.
    float u=clamp(surface.x,-1.,1.),t=clamp(surface.y,0.,1.),kind=surface.z,seed=surface.w;
    float side=abs(u);
    vec3 normal=normalize(n)*(gl_FrontFacing?1.:-1.);
    vec3 view=normalize(cameraPosition-wp);
    float nl=dot(normal,keyDir);
    float nv=abs(dot(normal,view));
    float shine=pow(max(dot(normal,normalize(keyDir+view)),0.),28.);
    float rimLight=pow(1.-clamp(nv,0.,1.),3.);
    float sky=.67+.33*normal.y;
    float pixel=fwidth(u);
    float fine=1.-smoothstep(.016,.125,pixel);
    float close=1.-smoothstep(.004,.032,pixel);
    // Fine colour variation stays attached to the growing surface.
    float fibre=u+.034*sin(u*6.3+t*2.4+seed*17.);
    float vein=sin(fibre*43.+seed*8.)+.56*sin(95.*fibre+t)+.3*sin(164.*u+t*3.);
    vec2 speck=floor(vec2(u*204.,t*218.));
    float grain=fract(52.982*fract(dot(speck,vec2(.06711,.005837))))-.5;
    vec3 colour;
    float ao,scatter,sheen;
    if(kind>1.5&&kind<3.5){
      // Silk-like veins run from the dark heel to the irregular margin.
      // Thin tips pass the sun. The overlapping layers absorb it below.
      float inner=step(2.5,kind);
      float edge=pow(side,5.);
      float blaze=sin(fibre*10.+seed*19.+t*1.24)*(.29+.16*vein*fine);
      float band=t+.126*edge+.016*vein*fine+rim.a*blaze;
      float margin=smoothstep(.968-rim.a,1.013,band);
      colour=mix(body,rim.rgb,margin);
      colour*=.86+.098*t+.078*cos(5.8*u)+.09*seed+.035*vein*fine+.082*grain*close;
      colour+=vec3(.18,.139,.104)*smoothstep(.953,.998,t)*(.4+fine*.6);
      if(gl_FrontFacing){
        // A blush of green where the petal joins the stem.
        colour=mix(vec3(.36,.386,.061),colour,smoothstep(.0,.122,t));
      }else{
        // The dark star and its thin band of pollen are inside the cup.
        float heel=.12+.079*(1.-side)+.014*sin(12.*u);
        colour=mix(vec3(.91,.49,.06),colour,smoothstep(heel-.031,heel+.056,t));
        colour=mix(vec3(.073,.019,.027),colour,smoothstep(heel-.082,heel-.034,t));
      }
      float overlap=smoothstep(.47,.97,side)*(1.-t*t);
      ao=(.38+.67*smoothstep(.04,.92,t))*(1.-.36*overlap)*(1.-.25*inner);
      if(!gl_FrontFacing)ao*=.55+.51*t;
      scatter=(.22+.79*t)*(1.-.48*overlap);
      sheen=.29+.36*t;
    }else if(kind<1.5){
      float blade=step(.5,kind);
      float edge=pow(side,11.)*blade;
      float rib=exp(-side*37.)*blade*fine;
      vec3 wax=mix(vec3(.032,.104,.05),vec3(.119,.233,.059),seed*.74+.22*t);
      colour=mix(vec3(.152,.236,.039),wax,blade);
      colour*=.827+.26*t+.18*u*blade+.22*rib+.049*vein*fine+.108*grain*close;
      colour+=edge*vec3(.094,.122,.024)*t;
      ao=.17+.78*smoothstep(.04,.9,t);
      scatter=.21+.41*t;
      sheen=.26;
    }else{
      colour=kind<4.5?mix(vec3(.93,.58,.092),vec3(.157,.041,.014),step(.41,t)):
        mix(vec3(.51,.611,.092),vec3(1.,.89,.4),t*t);
      ao=.48+.34*t;
      scatter=.18;sheen=.1;
    }
    vec3 sun=vec3(1.69,1.115,.606)*light.r*sunset;
    vec3 ambient=vec3(.406,.478,.631)*sky*light.g;
    ambient+=vec3(.236,.24,.106)*light.b*(.62-.38*normal.y)*sunset;
    ambient*=mix(vec3(1.),vec3(.13,.18,.32),dusk);
    float thin=max(0.,-nl)*scatter*(.72+.45*max(dot(-view,keyDir),0.));
    vec3 lit=colour*(ambient+sun*(.15+.85*max(0.,nl)+thin))*ao;
    lit+=sheen*ao*(sun*(shine*.32+.064*rimLight)+rimLight*.131*ambient);
    gl_FragColor=vec4(mist(max(lit,vec3(0.)),wp),1.);
  }`

export function tulips(field,land,lite,spring,grass){
  const {plant,centre}=tulipGeometry(lite),list=[]
  const plants=plantTulips(land),rand=rng(76281)
  for(const p of plants){
    const [body,lip,trim]=palette[p.colour]
    const reach=(lite?21:24)-rand()*3.5
    if(land.trimCover?.(p.x,p.z,1)<.88)continue
    list.push(p.x,p.y,p.z,p.height,Math.cos(p.angle),Math.sin(p.angle),p.lean,p.open,
      ...rgb(body).multiplyScalar(p.tint).toArray(),p.size,...rgb(lip).toArray(),reach,trim,...neighbours(p,plants))
  }
  // Small rooted fans fill between the bulbs beyond the end of the oat
  // field. Reuse the existing grass batches and their distance blending.
  for(let i=0;i<plants.length*(lite?3:5);i++){
    const bulb=plants[i%plants.length],a=rand()*tau,d=rand()*.56
    const x=bulb.x+d*Math.sin(a),z=bulb.z+d*Math.cos(a)
    grass.add(x,land.ground(x,z)-.022,z,.087+rand()*.099,.28+rand()*.084,rand()*tau,rand(),rand()*.79)
  }
  // The last few metres under the tall grass have only bare earth.
  // Feather the short turf back under the taller stems at that seam.
  for(let i=0;i<(lite?620:1200);i++){
    const x=22+rand()*4.72,z=-2.47+rand()*6.37
    if(Math.hypot(.98*(x-25),.77*(z-.56))>2.28+rand()*.68)continue
    grass.add(x,land.ground(x,z)-.022,z,.116+rand()*.137,.321+rand()*.09,rand()*tau,rand(),rand()*.88)
  }

  // Keep the tiny centre parts in a separate batch. They retract into
  // the heel after a few metres. The six-petal cup never switches mesh.
  const material=new T.ShaderMaterial({
    side:T.DoubleSide,uniforms:{...values,spring:{value:spring.map}},vertexShader,fragmentShader
  })
  const stride=20
  for(const geometry of [plant,centre]){
    const roots=new Float32Array(list)
    if(geometry===centre){
      for(let i=0;i<roots.length;i+=stride)roots[i+15]=(lite?4.24:5.28)-.63*roots[i+7]
    }
    const buffer=new T.InstancedInterleavedBuffer(roots,stride)
    for(const [name,offset] of [['root',0],['growth',4],['pigment',8],['lip',12],['profile',16]]){
      geometry.setAttribute(name,new T.InterleavedBufferAttribute(buffer,4,offset))
    }
    geometry.instanceCount=buffer.count
    const mesh=new T.Mesh(geometry,material)
    mesh.name=geometry===centre?'Tulip centres':'Meadow tulips'
    mesh.frustumCulled=false
    field.add(mesh)
    filterPlants(field,mesh,buffer,1.36,(a,i)=>a[i+15],(a,i)=>a[i+3]+.25)
  }
}

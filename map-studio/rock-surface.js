// One material in world metres for vertical terrain, hand-placed faces
// and fragments. Colour is sRGB, slope RG and cavity B are linear data.
export async function graniteMaps(texture,lite){
  const id=lite?'fault-lite':'fault'
  const [outcrop,outcropN]=await Promise.all([texture(id),texture(id+'-n')])
  return {outcrop:{value:outcrop},outcropN:{value:outcropN}}
}
export const graniteGLSL=`
  uniform sampler2D outcrop,outcropN;
  struct Granite {
    vec3 pigment;
    vec3 slope;
    float cavity;
  };
  float island(vec3 p){
    // Low frequency warping of the joint sets. These offsets depend on
    // the stone's position in the map and remain fixed in a moving view.
    return sin(dot(p,vec3(1.851,1.637,-.833))+.23*sin(p.y*6.))*.38
      +cos(dot(p,vec3(-.68,1.819,2.41)))*.26
      +sin(dot(p,vec3(.481,-1.272,.91)))*.36;
  }
  void fault(vec3 p,vec3 n,vec3 strike,float warp,float deposit,float abrasion,inout Granite stone){
    // A few discontinuous, widely spaced seams. The lip normal rolls
    // toward the cleft on each side. Grain and rust collect in its lee.
    float bed=dot(strike,p)+warp;
    float row=floor(bed+.5);
    float phase=fract(sin(row*19.7+strike.y)*2151.2);
    float cut=bed-row+.47*(phase-.5)+abrasion*.079+.026*sin(13.*warp+8.69*deposit)+.011*cos(57.*deposit+phase);
    float width=abs(cut);
    float aa=min(.025,.409*fwidth(bed));
    float chipped=smoothstep(-.19,.54,deposit+.24*phase);
    float line=(1.-smoothstep(.0005,.005+aa,width))*chipped;
    float shoulder=(1.-smoothstep(.008,.043+aa,width))*chipped;
    float oxide=(1.-smoothstep(.02,.163,width))*chipped;
    vec3 tangent=strike-dot(strike,n)*n;
    stone.slope-=tangent*sign(cut)*(.249*shoulder+.087*oxide);
    stone.cavity*=1.-.45*line-.067*shoulder;
    stone.pigment*=mix(vec3(1.),vec3(1.16,.917,.787),oxide);
    stone.pigment*=1.-.643*line-.136*shoulder;
  }
  Granite readGranite(vec3 p,vec3 n){
    vec3 w=pow(abs(n),vec3(6.));
    w/=max(.001,dot(w,vec3(1.)));
    float faceField=island(p*.545),soft=island(p*1.037);
    vec3 f=p*.29+vec3(.047*sin(p.z+p.x*1.287),.047*sin(1.33*p.x+p.z),.052*cos(1.43*p.y+p.z));
    f+=vec3(.017,.094,.052)*faceField;
    f.y+=p.z*.062-p.x*.022;
    vec2 a=vec2(-f.z,f.y),b=vec2(-f.x,f.z),c=vec2(f.x,f.y);
    vec3 pigment=texture2D(outcrop,a).rgb*w.x+texture2D(outcrop,b).rgb*w.y+texture2D(outcrop,c).rgb*w.z;
    vec3 nx=texture2D(outcropN,a).rgb,ny=texture2D(outcropN,b).rgb,nz=texture2D(outcropN,c).rgb;
    vec3 bump=vec3(0.,nx.g-.5,.5-nx.r)*w.x+vec3(.5-ny.r,0.,ny.g-.5)*w.y+vec3(nz.r-.5,nz.g-.5,0.)*w.z;
    // Tighter crystals break up recurrences of the broad, weathered
    // granite. Preserve the shape of the larger faces at a distance.
    vec3 h=p*.841+vec3(.065,-.092,.043)*soft;
    h.y+=p.x*.157-p.z*.093;
    vec2 u=vec2(-h.z,h.y),v=vec2(-h.x,h.z),r=vec2(h.x,h.y);
    vec3 micro=texture2D(outcrop,u).rgb*w.x+texture2D(outcrop,v).rgb*w.y+texture2D(outcrop,r).rgb*w.z;
    vec2 ax=texture2D(outcropN,u).rg-.5,ay=texture2D(outcropN,v).rg-.5,az=texture2D(outcropN,r).rg-.5;
    vec3 relief=vec3(0.,ax.y,-ax.x)*w.x+vec3(-ay.x,0.,ay.y)*w.y+vec3(az,0.)*w.z;
    float chips=smoothstep(-.831,.759,.641*faceField+.397*soft);
    float fraction=.135+.266*chips;
    vec3 salts=mix(pigment,micro,fraction)*(.882+.429*chips);
    vec3 fine=relief*(.277+.186*chips)+bump*(.862-.211*chips);
    Granite g=Granite(salts,fine-n*dot(n,fine),dot(w,vec3(nx.b,ny.b,nz.b)));
    // Irregular bright quartz crystals in thin bands and oxide patches.
    // Pigment, micro relief and derivative filtering keep flecks fixed to
    // the stone, with no screen-space noise or sparkling on distant cliffs.
    float vein=abs(sin(dot(p,vec3(1.87,-3.116,.673))+1.89*soft+.63*faceField));
    float veinMask=1.-smoothstep(.035,.069+.57*fwidth(vein),vein+.24*(pigment.b-.156));
    float quartz=smoothstep(.191,.399,micro.b*.723+.41*pigment.r+.231*g.cavity-.169);
    float scatter=smoothstep(.524,.826,faceField+.632*soft+micro.r*.55);
    g.pigment*=.933+.418*pow(quartz,2.);
    g.pigment+=vec3(.262,.259,.256)*(.74*quartz+.265)*veinMask*(.185+.815*scatter);
    g.pigment*=mix(vec3(1.),vec3(1.236,.886,.704),scatter*smoothstep(.197,.341,micro.r+.24*salts.g));
    float oxide=micro.r-.153;
    fault(p,n,vec3(-.112,.721,.28),.133*faceField+.031*soft,soft,oxide,g);
    fault(p,n,vec3(.47,-.091,.54),.112*soft+.017*faceField,-faceField-.037,oxide,g);
    return g;
  }
  vec3 minerals(Granite g,float salts,float moss){
    float oxide=smoothstep(.035,.27,g.pigment.r-g.pigment.b);
    vec3 chalk=g.pigment*vec3(1.084,1.034,1.094)*(.737+1.54*salts)*(.39+.61*g.cavity);
    chalk=mix(chalk,chalk*vec3(1.367,.879,.602),oxide*.81);
    return mix(chalk,vec3(.097,.141,.066)*(.43+2.15*g.pigment.g),moss);
  }
`

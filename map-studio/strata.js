// Granite clusters for the four editable footprints. Each profile has
// an independent split, generally following the dip of the parent wall.
import {StoneCut} from './stone-cut.js'
import {rng} from '../src/land.js'
export function cliffGeometry(type,{r:R,h:H,seed},lite){
  if(type==='joint')return splitWall(seed,lite)
  if(type==='talus')return talus(seed,lite)
  const s=new StoneCut(seed,lite),r=rng(seed+181)
  const pennant=type==='needle',shelf=type==='shelf'
  const tilt=(pennant?.052:.18)*(r()<.5?1:-1),phase=r()*6.28
  function bed(x,y,z,w,h,d,yaw,roll,light,detail=1){
    s.block(x,y,z,w,h,d,{yaw,tilt:roll,tint:light,step:Math.max(.45,1.084*R/3.3)*detail,
      rubble:.096*Math.min(1,w),shear:(r()-.5)*.28,dip:(r()-.5)*.155,bevel:.19,taper:.09})
  }
  // Root one deep mass under the foot. Keep vertical breaks out of the
  // skyline by capping it with oblique, differently sized slabs.
  bed(0,H*.18,0,R*.8,H*.42+R*1.23,R*.765,phase,tilt*.28,.79,1.52)
  bed(.104*R,.713*H,-.082*R,R*(pennant?.43:.66),H*.36,R*.564,phase+.27,-tilt,.96,1.19)
  const sides=6
  for(let i=0;i<sides;i++){
    const a=i/sides*6.283+phase
    const height=H*(.35+r()*.37+(i%3?.095:0))
    const k=R*(.46+.11*r()),u=Math.cos(a),v=Math.sin(a)
    const w=R*(.24+.13*r()),d=R*(.31+.14*r())
    bed(u*k,.44*height,v*k,w,.58*height+.44,d,a,tilt*.43+.073,
      .648+.32*r(),1.14)
    if(i%2===0||shelf)bed(u*k*.95,height*.944,v*k*.95,w*1.07,.23*height,d*.952,
      a+.081,-tilt-.16,.81+.31*r(),1.11)
    const k2=R*(.79+r()*.042)
    bed(u*k2,.106*height-.684,v*k2,w*.78,height*.26+1.143,d*.84,
      a+.46,-.22,.8+.22*r(),1.02)
    const rise=r()*.6
    bed(u*k2,Math.max(.28,height*rise),v*k2,w*.48,.38+r()*.37,d*.7,
      a+.15,.42*tilt-.17,.8+.26*r(),.813)
  }
  // Downhill faces need a foot under the drift. Keep the upper split,
  // then flare the lowest plates into buried talus.
  const g=s.geometry(),p=g.attributes.position
  for(let i=0;i<p.count;i++){
    const y=p.getY(i)
    if(y<.73)p.setY(i,y-Math.min(1,(.73-y)/1.45)*.36*R)
  }
  g.computeVertexNormals()
  return g
}

// Broken shoulder resting on the bedrock at the base of a winter bank.
// The uphill side buries into the slope. A few bright chips interrupt
// the larger cool facets. +Z is the exposed downhill side.
function talus(seed,lite){
  const s=new StoneCut(seed,lite)
  const plane=(line,z,reach,tint,roll,dip,rubble=.034)=>
    s.profile(line,z,reach,{tint,shear:roll,dip,step:.239,taper:.123,
      bevel:.166,shift:.174,top:-.162,rubble})
  plane([[-1.57,-.947],[1.71,-.938],[1.61,.712],[.73,1.631],[.212,2.07],[-.29,1.949],
    [-1.42,1.062]],-.371,.619,.764,-.013,-.304)
  plane([[-1.683,-.731],[-.713,-.514],[.633,1.438],[.218,1.613],[-1.042,.947],[-1.478,.277]],
    .117,.389,1.09,-.093,-.279)
  plane([[-1.12,-.473],[-.531,-.289],[.104,.328],[.497,.985],[.618,1.274],[-.238,.954]],
    .365,.286,.981,-.179,-.328,.023)
  plane([[-.174,-.631],[.652,-.403],[1.537,1.132],[1.191,1.301],[.858,1.433],[.121,.327]],
    .146,.438,.817,.174,-.184)
  plane([[.462,-.598],[1.801,-.736],[1.675,.46],[1.516,.874],[1.087,.682]],
    .226,.371,.985,-.078,-.153,.026)
  for(let i=0;i<4;i++)s.block(-1.48+i*.777,.111+.193*s.r(),.589,.386,.27,.319,
    {step:.24,tilt:.265+.427*s.r(),dip:-.396,yaw:s.r()-.5,tint:.66+s.r()*.42,rubble:.017})
  return s.geometry()
}

// One long, diagonal joint on the outside of the bend, open at its foot
// and intersected by shorter, sub-parallel faults above. Local +Z faces
// down the slope. All strata continue into the soil.
function splitWall(seed,lite){
  const s=new StoneCut(seed,lite)
  function plate(xy,z,depth,tint,shear,dip,rubble=.047,bevel=.108){
    s.profile(xy,z,depth,{tint,shear,dip,rubble,bevel,
      step:depth>.8?.409:.254,taper:.083,top:-.084})
  }
  plate([[-4.42,-2.47],[4.49,-2.46],[4.08,2.24],[2.16,4.94],[-1.06,6.01],
    [-3.12,5.19],[-4.28,2.7]],-.873,1.04,.486,.023,-.086)
  plate([[-4.174,-1.98],[-2.667,-1.914],[-1.276,2.423],[-1.12,4.932],
    [-2.63,5.467],[-4.471,3.891]],.141,.679,.861,.11,-.188)
  plate([[-3.31,-1.872],[-1.764,-.236],[-.37,1.48],[.593,3.276],[.498,5.416],
    [-1.675,6.042],[-1.911,3.344]],.409,.641,1.041,-.022,-.211)
  plate([[-2.079,-.71],[-1.553,-.541],[.205,1.639],[1.059,2.987],
    [-.436,2.198],[-1.314,1.324]],.843,.341,.955,-.114,-.091,.031)
  plate([[-1.982,-1.62],[2.319,-2.041],[4.107,.717],[2.79,3.93],
    [1.839,4.121],[.591,2.286]],.267,.661,.836,.137,-.136)
  plate([[-1.487,-.566],[.644,-1.058],[2.08,1.455],[1.681,3.058],
    [.846,2.443],[.214,1.705],[-.176,1.096]],.752,.463,1.013,-.093,-.117,.033)
  plate([[.474,-.931],[1.968,-.879],[3.539,1.186],[2.762,3.346],
    [1.921,2.651],[1.828,1.739]],.566,.783,.791,.112,-.249,.037)
  plate([[-1.332,1.559],[.23,2.264],[1.217,2.997],[2.37,4.538],[1.11,5.784],
    [-.386,5.543],[-.964,3.191]],.633,.678,1.177,-.081,-.159,.038)
  plate([[-.533,2.618],[.748,2.958],[2.033,4.122],[2.332,4.942],[1.123,5.41],
    [.37,4.846]],1.013,.469,.871,-.035,-.167,.029,.097)
  plate([[2.59,-1.711],[4.14,-1.094],[4.205,3.125],[3.52,4.17],
    [2.308,3.186],[2.61,.988]],.021,.711,1.045,-.131,-.234)
  for(let j=0;j<6;j++){
    const u=j/6
    s.block(-2.706+u*3.1,u*2.818-.287,.882-u*.214,.54,.212,.476,
      {tilt:.869,yaw:-.04,step:.19,rubble:.028,tint:.66+.329*s.r()})
  }
  return s.geometry()
}

// The tipped headwall is a real cantilever. The local origin is its foot,
// +X is uphill into the bank, +Z looks back down the walk. The underside
// climbs away from the path and stays open all the way through.
import {StoneCut} from './stone-cut.js'
import {rng,smooth} from '../src/land.js'
export function shelfGeometry(lite){
  const stone=new StoneCut(141,lite)
  const strata=(p,z,d,tone,tilt,lean,o={})=>stone.profile(p,z,d,{
    tint:tone,dip:tilt,shear:lean,step:.252,bevel:.098,taper:.086,
    rubble:.047,shift:.43,top:-.11,...o})
  // Joint set 1. Three heavy beds tilted toward the path. Shape the
  // contact from the uphill side too, so the foot is part of the cliff
  // when walking back. The broad lowest face takes blue bounce from snow.
  strata([[-5.61,3.11],[-4.49,2.83],[-3.86,2.69],[-2.879,2.37],[-2.26,1.36],
    [-1.64,.366],[-1.08,-1.7],[.68,-1.57],[1.55,3.07],[.46,5.68],
    [-2.85,5.12],[-5.22,3.99]],-1.27,2.13,.94,-.065,.051,
    {rubble:.033,step:.191,bevel:.059,taper:.095,shift:.092,top:-.09})
  strata([[-5.72,3.045],[-4.77,2.863],[-4.13,2.696],[-3.89,2.72],[-2.93,2.415],
    [-2.21,1.558],[-1.48,.357],[-1.08,-.391],[-.443,1.797],[-1.21,3.726],
    [-3.85,4.255],[-5.39,3.78]],.835,.622,.937,.184,-.062,
    {rubble:.027,step:.15,bevel:.073,taper:.056,shift:.054,top:-.015})
  strata([[-4.99,3.744],[-3.44,3.41],[-2.08,2.966],[-1.19,2.13],[-.54,.988],
    [1.66,5.83],[.735,8.68],[-2.22,7.05],[-3.98,5.079]],-.28,2.106,1.114,-.023,-.086)
  // Cleaved end under the nose. Plate after plate retreats into the
  // cleft. Wide easy planes, sharp breaks and shorter secondary facets.
  strata([[-5.78,3.095],[-5.432,2.947],[-5.061,3.154],[-4.869,3.066],[-4.06,3.39],
    [-4.027,4.099],[-4.77,4.184],[-5.318,3.913]],
    1.285,.483,1.21,.086,-.178,{step:.098,bevel:.093,shift:.083,rubble:.017,top:-.062})
  strata([[-5.339,3.057],[-5.212,2.925],[-4.735,3.16],[-3.596,3.38],
    [-2.763,4.416],[-3.02,4.93],[-4.056,4.626],[-4.775,4.118],[-5.23,3.714]],
    1.591,.586,1.17,.221,-.083,{step:.118,bevel:.084,shift:.043,rubble:.022})
  strata([[-4.864,2.802],[-4.486,2.928],[-3.725,3.269],[-3.148,3.405],[-2.845,3.305],
    [-1.552,4.416],[-1.91,5.433],[-2.888,4.95],[-3.686,4.177],[-4.75,3.379]],
    1.762,.632,1.116,.236,-.118,{step:.129,bevel:.071,taper:.073,shift:.188,rubble:.018})
  strata([[-4.995,3.692],[-4.598,3.884],[-3.994,3.946],[-3.244,4.313],
    [-2.47,4.921],[-1.323,5.194],[-1.939,6.665],[-3.997,5.206],[-4.872,4.311]],
    2.05,.445,1.083,.309,-.048,{step:.156,bevel:.064,shift:.09,rubble:.025})
  strata([[-4.483,2.954],[-3.547,2.707],[-2.813,2.488],[-2.235,1.99],
    [-1.678,2.454],[-.114,5.429],[-1.56,5.463],[-2.641,4.022],[-3.067,3.578]],
    1.59,.538,.877,.268,.064,{step:.112,bevel:.09,taper:.062,rubble:.019})
  strata([[-3.844,2.767],[-2.655,2.387],[-1.085,.746],[-.698,1.84],
    [-.358,3.756],[-.778,4.258],[-1.853,2.717],[-2.832,3.182]],
    1.546,.433,.769,.106,.184,{step:.125,bevel:.068,rubble:.022})
  strata([[-2.386,2.427],[-1.134,1.445],[-.346,3.881],[-.61,4.611],
    [-1.142,4.013],[-1.459,3.476],[-1.78,3.121]],
    1.974,.38,.967,.336,.02,{step:.123,bevel:.069,rubble:.023})
  // Root and buried fault. Keep the dark recess recessed, preserving
  // the larger opening and the secondary crack running up the right wall.
  strata([[-1.476,-1.91],[3.764,-2.1],[5.12,8.999],[.992,7.96],[-.26,4.87],[-.739,1.208]],
    -.658,2.493,.341,-.087,-.128,{step:.321,rubble:.063})
  strata([[-2.62,1.982],[-1.706,.241],[-1.38,-1.386],[-.18,-1.686],[-.07,2.196],
    [-1.194,2.278],[-1.723,2.657]],.904,.633,.603,-.161,.046,
    {rubble:.035,step:.124,bevel:.139,shift:.279,top:-.062})
  strata([[-2.19,-.839],[1.166,-.926],[.191,2.61],[-.842,1.595],[-1.716,.352]],
    -2.89,1.845,.786,.177,-.104,{step:.18})
  // Break the western edge into short bevels facing the sunset. Their
  // different strikes leave narrow shadow cuts between sunlit faces.
  strata([[-5.604,3.057],[-5.413,2.934],[-5.231,2.922],[-5.083,3.049],[-4.694,3.36],
    [-4.798,4.228],[-5.098,4.062],[-5.456,3.74]],
    1.775,.691,1.164,-.138,.953,{step:.091,bevel:.117,shift:.199,rubble:.021})
  strata([[-5.232,3.079],[-4.932,2.967],[-4.752,3.042],[-4.452,2.967],[-3.561,4.491],
    [-4.613,4.228],[-5.014,3.699]],
    2.414,.702,1.104,-.324,1.31,{step:.107,bevel:.111,shift:.053,rubble:.024})
  strata([[-4.894,3.109],[-4.536,2.932],[-4.322,3.237],[-3.82,3.362],
    [-3.13,4.437],[-3.751,4.712],[-4.382,4.199],[-4.701,3.681]],
    2.42,.852,1.322,.169,.756,{step:.133,bevel:.115,rubble:.021})
  strata([[-4.358,2.611],[-3.88,2.971],[-3.732,2.954],[-3.11,3.089],
    [-2.37,3.346],[-1.795,4.223],[-1.215,5.223],[-3.227,4.921],[-4.262,3.62]],
    2.293,1.022,.999,.186,.204,{step:.13,bevel:.082,rubble:.016})
  strata([[-4.473,2.697],[-4.206,2.577],[-3.901,2.72],[-3.483,2.873],
    [-3.12,3.222],[-4.002,3.249],[-4.334,3.083]],
    2.567,.756,1.085,.159,.472,{step:.089,bevel:.138,rubble:.013,shift:.047})
  strata([[-4.213,2.737],[-3.277,3.146],[-2.61,3.339],[-2.081,3.263],
    [-1.369,4.299],[-1.098,4.992],[-2.487,4.056],[-3.194,3.897],[-3.711,3.522]],
    3.25,.311,1.047,.126,.019,{step:.135,bevel:.092,rubble:.018})
  strata([[-4.243,3.497],[-3.748,3.662],[-3.479,3.683],[-2.718,3.948],
    [-1.625,4.454],[-1.104,5.781],[-2.89,5.292],[-4.014,4.162]],
    3.421,.189,1.226,.192,.122,{step:.126,bevel:.078,rubble:.014})
  // The fault loses thin splinters at the lower right and opens up as
  // it steepens. This leaves a thin, irregular seam in the crown.
  strata([[-3.771,2.671],[-2.465,2.086],[-1.604,1.238],[-.653,3.344],
    [-1.47,3.634],[-2.731,3.137]],
    1.599,.757,.956,.048,-.364,{step:.141,bevel:.088,rubble:.026})
  strata([[-3.05,2.481],[-2.27,2.166],[-1.871,1.894],[-1.417,2.25],
    [-1.576,3.328],[-2.161,3.31],[-2.602,3.098]],
    2.299,.431,.938,.166,-.388,{step:.101,bevel:.075,rubble:.019})
  // Deeper setback seen below the western lip from the downhill bend.
  // Its upper edge is lodged in the bearing bed, with a sloping foot
  // beside the tread. A separate split is visible on the uphill side.
  strata([[-5.415,2.965],[-4.129,2.551],[-3.593,2.315],[-2.824,2.282],[-2.157,1.312],
    [-1.273,-.354],[.115,.329],[-.452,2.562],[-3.128,3.372],[-4.994,3.426]],
    -1.547,1.737,.822,-.116,-.064,{step:.162,bevel:.079,shift:-.019,rubble:.019,top:-.021})
  strata([[-3.056,2.322],[-2.667,2.132],[-1.837,.494],[-1.047,-.624],
    [-.654,.112],[-1.142,1.821],[-2.218,2.539],[-2.946,2.743]],
    1.197,.461,.917,.129,.049,{step:.12,bevel:.087,shift:.081,rubble:.021})
  // Joint set 2. Steep exposed side plates step up from under snow.
  strata([[-1.558,-1.19],[2.749,-1.889],[4.884,7.185],[2.184,7.721],
    [.883,4.023],[.401,2.916],[-.728,.819]],3.426,1.296,.989,.039,.129,{step:.244})
  strata([[-1.652,-.813],[.397,-1.895],[2.283,3.369],[1.164,4.411],
    [.498,3.111],[-.654,1.269],[-1.271,.509]],
    3.763,.719,1.132,.342,.191,{step:.166,bevel:.112,rubble:.032})
  strata([[-1.825,-.464],[.172,-.696],[1.577,2.679],[.727,2.622],[-.154,1.622],[-1.249,.693]],
    4.741,.997,1.111,.167,-.086,{step:.16,bevel:.098,rubble:.029})
  strata([[-1.469,-.059],[-.351,.573],[.783,1.967],[.586,2.232],[-.514,1.253]],
    5.57,.632,.828,.041,-.135,{step:.116,bevel:.134,rubble:.024})
  strata([[-1.741,-1.09],[.21,-.94],[1.23,2.933],[.133,2.456],
    [-.537,1.86],[-.871,.911],[-1.384,.323]],6.55,1.51,.939,.062,.03,
    {step:.156,bevel:.131,shift:.219})
  const r=rng(7395)
  for(let i=0;i<22;i++){
    const z=2.8+r()*5.77,size=.135+.418*r()
    stone.block(-1.13+.49*r(),.36+.31*r(),z,size*.631,size*.985,size*.948,{
      tilt:-.662+.252*r(),yaw:.262*r(),step:.132,tint:.56+.58*r(),rubble:.025})
  }
  strata([[-1.75,-.354],[.39,-.676],[1.335,3.834],[.141,3.564],
    [-.762,1.664],[-1.41,.642]],3.714,.87,1.061,.322,.177,
    {step:.174,taper:.08,rubble:.029,bevel:.108})
  strata([[-1.326,.288],[-.536,1.062],[.243,2.636],[.115,2.927],
    [-.521,2.097],[-1.013,1.11]],4.422,.29,.846,.139,.19,
    {step:.116,taper:.141,rubble:.022})
  // The path bends right after the lip. Follow that turn with the
  // support, avoiding a second wall across the uphill side of the path.
  const geometry=stone.geometry(),p=geometry.attributes.position
  for(let i=0;i<p.count;i++){
    const z=p.getZ(i)
    const x=p.getX(i),y=p.getY(i)
    // Erosion exposes the seams in each bearing plate at different
    // heights. Use one continuous field so their shared edges stay closed.
    const wear=smooth(.7,2.64,y)*smooth(-.36,1.45,z)
    const seam=x*3.23-y*4.473+z*2.66
    const notch=.031*Math.sin(seam+.49*Math.sin(8.47*x))+.027*Math.cos(y*7.73+z*1.62)
    const chips=.014*Math.sin(39.7*x+8.43*z-18.97*y)
    p.setY(i,y+.129*smooth(-2.27,-2.92,x)*smooth(3.36,2.27,y)+wear*(notch+chips))
    p.setZ(i,z+wear*(.053*Math.sin(y*7.03+z*3.7-x*1.27)+.74*chips))
    p.setX(i,x+Math.max(0,.87-z)*(.581+.546*smooth(-.24,-3.4,z))+wear*(.63*notch+1.3*chips))
  }
  geometry.computeVertexNormals()
  return geometry
}

// Glacial erratics and chips. Sizes correspond to small fractions of a
// metre. Sink the buried half below the surface on a sloped snow bank.
export function trailStone(type,lite){
  const stone=new StoneCut({rim:169,flake:271,scree:31,shale:13071}[type],lite)
  const primary=type==='rim'
  if(type==='shale'){
    stone.profile([[-.543,-.43],[.259,-.69],[.608,-.08],[.343,.644],[.293,.663],
      [-.399,.149],[-.572,-.12]],.031,.354,{step:.098,rubble:.024,bevel:.128,
        taper:.095,shear:.176,dip:-.374,top:.138})
    stone.profile([[-.4,-.247],[.067,-.541],[.56,.13],[.278,.569],[-.318,.163]],
      .186,.324,{step:.128,rubble:.018,bevel:.176,taper:.11,dip:-.402,top:.029,tint:.793})
    stone.block(.433,.025,-.055,.181,.461,.339,
      {step:.186,rubble:.027,tint:.74,tilt:.108,dip:-.33})
  }else if(type==='scree'){
    for(let i=0;i<(lite?4:8);i++){
      const r=stone.r,w=.021+.074*r(),a=6.28*r(),d=.29*r()
      stone.block(Math.cos(a)*d,.002,Math.sin(a)*d,w,w*(.39+.51*r()),w*(.6+.67*r()),
        {yaw:r()*3,tilt:r()*.71,step:.135,rubble:w*.118,tint:.72+r()*.34})
    }
  }else{
    stone.block(0,-.084,0,primary?.441:.38,primary?.436:.353,primary?.651:.463,
      {tilt:primary?-.16:.54,step:.093,rubble:.016,bevel:.221,dip:.117,taper:.123})
    stone.block(.236,-.068,.138,.181,.243,.248,
      {yaw:.49,tilt:.43,step:.108,rubble:.013,tint:.77})
  }
  return stone.geometry()
}

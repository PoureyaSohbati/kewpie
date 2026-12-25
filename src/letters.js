// Plain single-stroke lettering sampled into small points of light.
// Local units are one cap height, with a gentle descender for the y.
const shape={
  W:[1.04,[[.014,1,.256,.006,.52,.818,.784,.006,1.026,1]]],
  e:[.584,[[.024,.341,.566,.341,.555,.446,.515,.538,.435,.615,.343,.648,.242,.645,.145,.604,
    .073,.532,.031,.438,.016,.329,.032,.211,.084,.113,.168,.041,.273,.008,.388,.016,.479,.052,.547,.112]]],
  I:[.54,[[.04,1,.5,1],[.27,1,.27,0],[.04,0,.5,0]]],
  R:[.72,[[.035,0,.035,1,.398,1,.501,.989,.58,.955,.641,.9,.673,.842,.685,.751,.668,.658,.632,.595,.567,.54,.492,.512,.405,.506,.035,.506],
    [.382,.506,.716,0]]],
  U:[.76,[[.025,1,.025,.336,.042,.222,.089,.128,.174,.057,.269,.018,.38,.008,.49,.018,.586,.057,.67,.128,.718,.222,.735,.336,.735,1]]],
  F:[.61,[[.034,0,.034,1,.604,1],[.034,.534,.496,.534]]],
  Y:[.76,[[.012,1,.38,.47,.748,1],[.38,.47,.38,0]]],
  ':':[.19,[[.096,.629,.096,.598,.096,.568],[.096,.07,.096,.034,.096,.009]]],
  '!':[.167,[[.082,1,.082,.28],[.082,.07,.082,.034,.082,.009]]],
  r:[.41,[[.018,0,.018,.64],[.018,.373,.107,.54,.174,.615,.262,.651,.36,.65,.41,.636]]],
  u:[.53,[[.015,.64,.015,.24,.029,.14,.08,.057,.164,.014,.263,.009,.351,.039,.437,.115,.504,.246],[.506,.64,.506,.01]]],
  f:[.45,[[.117,0,.117,.79,.135,.891,.174,.954,.248,.995,.33,1.005,.421,.984],[.004,.639,.394,.639]]],
  y:[.584,[[.006,.64,.292,-.004],[.57,.64,.237,-.157,.168,-.257,.089,-.291,.023,-.282]]],
  o:[.618,[Array.from({length:41},(_,j)=>[.308+.295*Math.cos(Math.PI*j/20),.327+.321*Math.sin(Math.PI*j/20)]).flat()]]
}
export function strokeWord(text){
  let x=0
  const points=[]
  for(const c of text){
    const [width,lines]=shape[c]
    for(const path of lines){
      let remaining=0
      for(let j=2;j<path.length;j+=2){
        const a=path[j-2],b=path[j-1],dx=path[j]-a,dy=path[j+1]-b
        const length=Math.hypot(dx,dy)
        while(remaining<length){
          points.push([x+a+dx*remaining/length,b+dy*remaining/length])
          remaining+=.0305
        }
        remaining-=length
      }
      points.push([x+path.at(-2),path.at(-1)])
    }
    x+=width+(c==='f'?.049:.136)
  }
  return {width:x-(text.endsWith('f')?.049:.136),points}
}
export function lettering(message,narrow){
  const words=message.map(strokeWord)
  const rows=narrow?[[0,1],[2]]:[[0,1,2]]
  const points=[]
  let max=0
  for(const [row,list] of rows.entries()){
    const span=list.reduce((w,id)=>w+words[id].width,0)+(list.length-1)*.485
    max=Math.max(max,span)
    let x=-span/2
    const y=narrow?(row===0?.255:-1.12):-.398
    for(const id of list){
      const w=words[id]
      for(const [u,v] of w.points)points.push([x+u,y+v,id])
      x+=w.width+.485
    }
  }
  return {points,width:max}
}

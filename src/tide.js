// S12 · The same phase and curve drive water, footprints and surf sound.
// Coordinates match the tide study. The open Pacific is along -Z.
export function waveFront(x,t){
  return -.91+1.92*Math.cos(t)+.19*Math.sin(x*.893+t*.22)
    +.083*Math.cos(x*2.41-t*.38)+.063*Math.sin(4.13*x+t*.75)
}
export function tide(g){
  const phase=g.tidePhase=g.shore.age*.898-1.34
  g.waveFront??=x=>waveFront(x,g.tidePhase)
  g.wash=Math.max(0,1-Math.abs(g.waveFront(g.pos[0])-g.pos[1])/3)
}
export const tideShader=`
  float front(float x,float t){
    return -.91+1.92*cos(t)+.19*sin(x*.893+t*.22)
      +.083*cos(x*2.41-t*.38)+.063*sin(4.13*x+t*.75);
  }
`

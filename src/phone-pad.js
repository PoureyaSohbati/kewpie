// A phone paired with the hub (its Controller button) plays the walk too. The hub passes on two sticks and the
// buttons held, and lets go of everything itself when the phone goes quiet. A finger on a stick here wins.
export function phonePad({move,look,keys,blocked,resume,use,release,trick}){
  let was={},running=false
  function run(on){
    if(running===on)return
    running=on
    if(on)keys.add('ShiftLeft');else keys.delete('ShiftLeft')
  }
  return pad=>{
    const on=pad.op==='input',b=on?pad.buttons:{},before=was,pressed=name=>!!b[name]&&!before[name]
    was={use:!!b.use,move:!!b.move}
    // Letting go always counts, also behind a question or a pause.
    if(before.use&&!b.use)release()
    if(!on||blocked()){
      move.drive(0,0);look.drive(0,0);run(false)
      if(pressed('use'))resume()
      return
    }
    move.drive(...pad.left);look.drive(...pad.right)
    run(!!b.run)
    if(pressed('use'))use()
    if(pressed('move'))trick()
  }
}

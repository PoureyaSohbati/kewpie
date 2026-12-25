// S13 · Only the display name belongs on the card. No identifier, account
// lookup, URL, recording, storage or share message is needed for a greeting.
export function recipientName(value){
  if(typeof value!=='string')return ''
  const name=value.slice(0,256).normalize('NFC')
    .replace(/[\u0000-\u001f\u007f-\u009f\u200b\u2028-\u202e\u2066-\u2069\ufeff]/gu,' ')
    .replace(/\s+/gu,' ').trim()
  if(!name)return ''
  if(typeof Intl.Segmenter!=='function')return Array.from(name).slice(0,48).join('').trim()
  const parts=new Intl.Segmenter(undefined,{granularity:'grapheme'}).segment(name)
  return Array.from(parts,v=>v.segment).slice(0,48).join('').trim()
}

export function dedication(config,name){
  const recipient=recipientName(name)||config.defaultRecipient
  const lines=config.giftNote.map(line=>line.replace('{name}',()=>recipient))
  return {recipient,lines,text:lines.join(' ')}
}

// Split a long greeting on a word boundary where possible, otherwise
// between graphemes. The remaining message keeps a constant reading size.
export function addressRows(line,measure,width){
  if(measure(line)<=width)return [line]
  const chars=typeof Intl.Segmenter==='function'
    ?Array.from(new Intl.Segmenter(undefined,{granularity:'grapheme'}).segment(line),v=>v.segment)
    :Array.from(line)
  let split=1,score=Infinity
  for(let i=1;i<chars.length;i++){
    const a=chars.slice(0,i).join('').trimEnd(),b=chars.slice(i).join('').trimStart()
    const aWidth=measure(a),bWidth=measure(b)
    if(!a||!b)continue
    const gap=chars[i]===' '||chars[i-1]===' '?0:width*.33
    const cost=Math.abs(aWidth-bWidth)+gap
    if(cost<score){score=cost;split=i}
  }
  return [chars.slice(0,split).join('').trimEnd(),chars.slice(split).join('').trimStart()]
}

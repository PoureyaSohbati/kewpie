import {visibleItems,MAX_ITEMS,checkPaths} from './map.js'
import {catalogue} from './scene.js'
export const BUDGET=6200
export const cost=(a,scale=1)=>a.costAt?a.costAt(scale):a.cost||1
export function weight(doc,library){
  return visibleItems(doc).reduce((n,o)=>n+cost(library.get(o.asset),o.scale),0)
}
export function checkLimit(doc,library){
  if(doc.items.length>MAX_ITEMS||weight(doc,library)>BUDGET)
    throw Error('This scene is full. Reduce the brush size or hide a layer.')
  checkPaths(doc.paths)
  if(doc.pins.length>100||doc.views.length>40||doc.layers.length>32)throw Error('Remove a pin, view or layer to make room.')
  if(doc.imports.length>32||doc.imports.reduce((n,m)=>n+m.data.length,0)>=34*1024*1024)throw Error('This map can hold 25 MB of custom models.')
}
export async function loadLibrary(T,Loader,host,doc){
  if(doc.imports.length)throw Error('Only bundled models can be used in this walk.')
  const lib=catalogue(host.assets)
  checkLimit(doc,lib)
  return lib
}

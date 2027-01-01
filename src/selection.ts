import type { TowerKind } from './model'

type PadRect = Pick<DOMRectReadOnly,'x'|'y'|'width'|'height'>
type Selection = {pad:number, kind:TowerKind|null}

// Mobile pads keep their full touch diameter, even where two circles overlap.
// Use distance to the centres there instead of whichever button was drawn last.
export function nearestPad(x:number,y:number,pads:Iterable<PadRect>) {
  let nearest=-1,best=Infinity,i=0
  for(const r of pads){
    const distance=Math.hypot(x-r.x-r.width/2,y-r.y-r.height/2)
    if(distance<=r.width/2 && distance<best){best=distance;nearest=i}
    i++
  }
  return nearest
}

export function trackSelection(app:HTMLElement, current:()=>Selection, preview:(pick:Selection)=>void) {
  let drag:{id:number,x:number,y:number,from:Selection,kind:TowerKind|null,moved:boolean}|undefined
  let pressed:HTMLButtonElement|null=null
  const at=(ev:MouseEvent)=>nearestPad(ev.clientX,ev.clientY,
    Array.from(app.querySelectorAll('.pad'),el=>el.getBoundingClientRect()))

  function cancel(){
    pressed=null
    if(drag?.moved)preview(drag.from)
    drag=undefined
  }
  app.addEventListener('pointerdown',ev=>{
    cancel()
    if(!ev.isPrimary||ev.button!==0)return
    pressed=(ev.target as Element).closest<HTMLButtonElement>('.battle button')
    if(!pressed||!pressed.matches('.pad,[data-do^="tower:"]:not(.unavailable)'))return
    const from=current()
    const kind=pressed.matches('.pad')?from.kind:pressed.dataset.do!.split(':')[1] as TowerKind
    drag={id:ev.pointerId,x:ev.clientX,y:ev.clientY,from,kind,moved:false}
    pressed.setPointerCapture(ev.pointerId)
  })
  function move(ev:PointerEvent){
    if(!drag||ev.pointerId!==drag.id)return
    if(!drag.moved&&Math.hypot(ev.clientX-drag.x,ev.clientY-drag.y)<8)return
    drag.moved=true
    pressed=null
    const pad=at(ev)
    preview(pad<0?drag.from:{pad,kind:drag.kind})
  }
  app.addEventListener('pointermove',move)
  app.addEventListener('pointerup',ev=>{
    if(pressed?.closest('#command')){
      const r=pressed.getBoundingClientRect()
      if(ev.clientX<r.left||ev.clientX>r.right||ev.clientY<r.top||ev.clientY>r.bottom)pressed=null
    }
    if(drag?.id!==ev.pointerId)return
    move(ev)
    drag=undefined
  })
  app.addEventListener('pointercancel',cancel)

  // A synthesized click after a slide, rotation or command replacement must
  // never spend embers. Keyboard and assistive clicks have no pointer press.
  function action(ev:MouseEvent,button:HTMLButtonElement){
    const id=button.dataset.do!
    if(!ev.detail||!button.matches('.pad,.deck button'))return id
    if(pressed!==button)return
    if(button.matches('.pad')){
      const pad=at(ev)
      if(pad>=0)return 'pad:'+pad
    }
    return id
  }
  return {cancel,action}
}

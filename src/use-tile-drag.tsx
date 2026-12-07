import { useEffect, useRef, useState, type MouseEvent, type PointerEvent } from 'react';
import { createPortal } from 'react-dom';
import type { LetterTile } from '../shared/match';
import { rackInsertionTarget } from './rack-order';

// Native drag handles mouse input; pointer capture provides immediate touch/pen
// dragging without requiring a long press or scrolling the board sideways.
export function useTileDrag(disabled:boolean,onPlace:(row:number,col:number,id:string)=>void,onReturn:(id:string,beforeId?:string|null)=>void) {
  const session=useRef<{pointerId:number;x:number;y:number;tile:LetterTile;moved:boolean}|null>(null);
  const suppressClick=useRef(false);
  const [ghost,setGhost]=useState<{tile:LetterTile;x:number;y:number}|null>(null);
  useEffect(()=>{if(disabled){session.current=null;setGhost(null);}},[disabled]);
  function finish(event:PointerEvent<HTMLButtonElement>,cancelled=false){
    const drag=session.current;if(!drag||drag.pointerId!==event.pointerId)return;
    session.current=null;setGhost(null);
    if(!drag.moved)return;
    suppressClick.current=true;event.preventDefault();
    if(cancelled||disabled)return;
    const target=document.elementFromPoint(event.clientX,event.clientY);
    const cell=target?.closest<HTMLElement>('[data-board-row][data-board-col]');
    if(cell)onPlace(Number(cell.dataset.boardRow),Number(cell.dataset.boardCol),drag.tile.id);
    else if(target?.closest('[data-letter-rack]'))onReturn(drag.tile.id,rackInsertionTarget(target,event.clientX));
  }
  function handlers(tile:LetterTile,enabled=true){return {
    onPointerDown:(event:PointerEvent<HTMLButtonElement>)=>{
      suppressClick.current=false;
      if(disabled||!enabled||event.pointerType==='mouse'||!event.isPrimary||event.button!==0)return;
      session.current={pointerId:event.pointerId,x:event.clientX,y:event.clientY,tile,moved:false};
      event.currentTarget.setPointerCapture(event.pointerId);
    },
    onPointerMove:(event:PointerEvent<HTMLButtonElement>)=>{
      const drag=session.current;if(!drag||drag.pointerId!==event.pointerId)return;
      if(Math.hypot(event.clientX-drag.x,event.clientY-drag.y)>6)drag.moved=true;
      if(drag.moved){event.preventDefault();setGhost({tile:drag.tile,x:event.clientX,y:event.clientY});}
    },
    onPointerUp:(event:PointerEvent<HTMLButtonElement>)=>finish(event),
    onPointerCancel:(event:PointerEvent<HTMLButtonElement>)=>finish(event,true),
    onLostPointerCapture:()=>{session.current=null;setGhost(null);},
    onClickCapture:(event:MouseEvent<HTMLButtonElement>)=>{if(suppressClick.current){suppressClick.current=false;event.preventDefault();event.stopPropagation();}},
  };}
  const overlay=ghost?createPortal(<span aria-hidden="true" className="pointer-events-none fixed z-[1000] grid size-10 place-items-center rounded-md border border-[#d6bf7c] bg-linear-to-br from-[#fffce7] to-[#fff0bd] text-2xl font-black text-[#124b20] shadow-xl" style={{left:ghost.x-20,top:ghost.y-48}}>{ghost.tile.letter==='?'?'':ghost.tile.letter}<small className="absolute right-1 bottom-1 text-[9px]">{ghost.tile.value}</small></span>,document.body):null;
  return {handlers,overlay};
}

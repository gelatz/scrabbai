import { useEffect, useState, type DragEvent } from 'react';
import { squareBonus, type BoardTile, type LetterTile, type Placement } from '../../shared/match';
import { useTileDrag } from '../use-tile-drag';
import type { PlayerColor } from '../../shared/player-colors';

export const premiumColors = { TW:'bg-[#f5abc4] dark:bg-[#79344e]', DW:'bg-[#fae2b9] dark:bg-[#725329]', TL:'bg-[#acdcf4] dark:bg-[#254e68]', DL:'bg-[#baf0d0] dark:bg-[#27553f]', '':'bg-[#e6f0d3] dark:bg-[#253b2c]' };
export function TileFace({tile,small=false,invalid=false,valid=false,color}:{tile:Pick<LetterTile,'letter'|'value'>;small?:boolean;invalid?:boolean;valid?:boolean;color?:PlayerColor}) {
  return <span data-player-color={color} style={color&&!invalid&&!valid?{borderColor:color,borderWidth:3,boxShadow:`0 0 3px ${color}80, inset 0 1px 1px #ffffff70`}:undefined}
    className={`relative grid h-full w-full place-items-center rounded-[3px] border ${invalid?'border-[#d52d38] ring-2 ring-[#d52d38]':valid?'border-[#279138] ring-2 ring-[#279138]':'border-[#d6bf7c]'} bg-linear-to-br from-[#fffce7] to-[#fff0bd] text-[#124b20] font-black shadow-[inset_0_1px_1px_#ffffff70,0_2px_1px_#00000030] ${small?'text-[clamp(9px,3.8cqw,21px)]':'text-xl sm:text-2xl'}`}>
    <span className={small?'-translate-y-px':'-translate-y-0.5'}>{tile.letter==='?'?'':tile.letter}</span>
    <small className={`absolute right-[7%] bottom-[6%] leading-none font-black ${small?'text-[clamp(4px,1.25cqw,7px)]':'text-[7px] sm:text-[9px]'}`}>{tile.value}</small>
  </span>;
}
function PlacedTile({tile,animate,invalid,valid,color}:{tile:LetterTile;animate:boolean;invalid:boolean;valid:boolean;color?:PlayerColor}) {
  const [landing,setLanding]=useState(animate);
  useEffect(()=>{
    if(!animate)return;
    const timer=setTimeout(()=>setLanding(false),720);
    return()=>clearTimeout(timer);
  },[animate]);
  return <span className={`relative block h-full w-full ${landing?'z-10':''}`}>
    {landing&&<span aria-hidden="true" className="pointer-events-none absolute inset-0 motion-reduce:hidden">
      <span className="absolute bottom-0 left-0 size-3 animate-tile-smoke-left rounded-full bg-[#d2d8c8]/80 blur-[2px]"/>
      <span className="absolute right-0 bottom-0 size-3 animate-tile-smoke-right rounded-full bg-[#d2d8c8]/80 blur-[2px]"/>
      <span className="absolute right-1 bottom-1 size-2 animate-tile-smoke-right rounded-full bg-[#e8e5d9] blur-[1px]"/>
    </span>}
    <span className={`relative block h-full w-full ${landing?'animate-tile-drop':''}`}><TileFace tile={tile} small invalid={invalid} valid={valid} color={color}/></span>
  </span>;
}
export default function MatchBoard({board,placements,rack,canPlace,invalidTileIds,validTileIds,playerColors,playerNames,onPlace,onRecall}:{board:(BoardTile|null)[];placements:Placement[];rack:LetterTile[];canPlace:boolean;invalidTileIds:string[];validTileIds:string[];playerColors:Record<string,PlayerColor>;playerNames:Record<string,string>;onPlace:(row:number,col:number,tileId?:string)=>void;onRecall:(tileId:string,beforeId?:string|null)=>void}) {
  const [focus,setFocus]=useState({row:7,col:7});
  const drag=useTileDrag(!canPlace,onPlace,onRecall);
  const [initialTileIds]=useState(()=>new Set(board.flatMap(tile=>tile?[tile.id]:[])));
  const staged=new Map(placements.map(item=>[item.row*15+item.col,item]));
  function drop(event:DragEvent,row:number,col:number) {event.preventDefault();const id=event.dataTransfer.getData('text/scrabbai-tile');if(id)onPlace(row,col,id);}
  return <div className="@container w-full min-w-0 overflow-x-clip pb-1"><div role="grid" aria-label="15 by 15 word-game board" className="mx-auto grid w-full min-w-0 max-w-[500px] grid-cols-[14px_repeat(15,minmax(0,1fr))] gap-0 sm:grid-cols-[24px_repeat(15,minmax(0,1fr))]">
    <span aria-hidden="true" />{Array.from({length:15},(_,col)=><span key={`column-${col}`} aria-hidden="true" className="pb-0.5 text-center text-[clamp(7px,2.4cqw,12px)] leading-tight font-semibold text-[#4a5d63] dark:text-[#a9c1aa] sm:pb-1">{String.fromCharCode(65+col)}</span>)}
    {Array.from({length:15},(_,row)=><div role="row" key={row} className="contents"><span role="rowheader" className="grid place-items-center pr-0.5 text-[clamp(7px,2.4cqw,12px)] leading-none font-semibold text-[#4a5d63] dark:text-[#a9c1aa] sm:pr-1">{row+1}</span>{Array.from({length:15},(_,col)=>{
      const index=row*15+col;const pending=staged.get(index);const original=pending?rack.find(tile=>tile.id===pending.tileId):null;
      const isPending=Boolean(pending&&original);const invalid=isPending&&invalidTileIds.includes(pending!.tileId);
      const valid=isPending&&!invalid&&validTileIds.includes(pending!.tileId);
      const owner=!isPending&&board[index]?playerNames[board[index]!.uid]||'Player':null;
      const color=!isPending&&board[index]?playerColors[board[index]!.uid]:undefined;
      const tile=pending&&original?{...original,letter:original.letter==='?'?pending.letter||'?':original.letter}:board[index];const bonus=squareBonus(row,col);
      return <button type="button" role="gridcell" id={`square-${row}-${col}`} key={col} tabIndex={focus.row===row&&focus.col===col?0:-1}
        data-board-row={row} data-board-col={col} draggable={canPlace&&isPending}
        {...(isPending&&tile?drag.handlers(tile):{})}
        onDragStart={event=>{if(!canPlace||!pending){event.preventDefault();return;}event.dataTransfer.effectAllowed='move';event.dataTransfer.setData('text/scrabbai-tile',pending.tileId);}}
        aria-invalid={invalid||undefined}
        title={owner?`Played by ${owner}`:undefined}
        aria-label={`Row ${row+1}, column ${String.fromCharCode(65+col)}: ${tile?`${tile.letter}, ${tile.value} points${pending?', your pending tile':owner?`, played by ${owner}`:''}`:bonus?`${bonus}, empty`:'empty'}`}
        onFocus={()=>setFocus({row,col})} onKeyDown={event=>{const offsets:Record<string,[number,number]>={ArrowUp:[-1,0],ArrowDown:[1,0],ArrowLeft:[0,-1],ArrowRight:[0,1]};const delta=offsets[event.key];if(delta){event.preventDefault();document.getElementById(`square-${Math.max(0,Math.min(14,row+delta[0]))}-${Math.max(0,Math.min(14,col+delta[1]))}`)?.focus();}}}
        onDragOver={event=>{if(canPlace&&!tile)event.preventDefault();}} onDrop={event=>drop(event,row,col)} onClick={()=>pending?onRecall(pending.tileId):!tile&&onPlace(row,col)}
        className={`relative aspect-square min-w-0 border-r border-b border-[#a8bd8d] dark:border-[#4c674e] p-[.5px] text-[clamp(5px,1.8cqw,10px)] leading-none font-black text-[#183e30] dark:text-[#f3f1d8] outline-none first:border-l sm:p-px ${premiumColors[bonus]} ${col===0?'border-l':''} ${row===0?'border-t':''} ${isPending?`z-1 ring-2 ring-inset ${canPlace?'touch-none cursor-grab active:cursor-grabbing':''} ${invalid?'ring-[#d52d38]':valid?'ring-[#279138]':'ring-[#c5993e]'}`:''} focus-visible:z-2 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-green-900 ${canPlace&&!tile?'hover:brightness-95':''}`}>
        {tile?<PlacedTile key={`${tile.id}:${isPending?'pending':'committed'}`} tile={tile} animate={!initialTileIds.has(tile.id)} invalid={invalid} valid={valid} color={color}/>:row===7&&col===7?'★':bonus}
      </button>;
    })}</div>)}
  </div>{drag.overlay}</div>;
}

import { useEffect, useLayoutEffect, useRef } from 'react';
import type { LetterTile } from '../../shared/match';
import { TileFace } from './MatchBoard';
import { useTileDrag } from '../use-tile-drag';
import { rackInsertionTarget } from '../rack-order';

export default function LetterRack({ tiles, selected, disabled, onSelect, onPlace, onReturn, className = '' }: {
  tiles: LetterTile[];
  selected: string | null;
  disabled: boolean;
  onSelect: (id: string | null) => void;
  onPlace: (row:number,col:number,id:string) => void;
  onReturn: (id:string,beforeId?:string|null) => void;
  className?: string;
}) {
  const elements = useRef(new Map<string, HTMLSpanElement>());
  const previous = useRef<{ order: string[]; positions: Map<string, { x: number; y: number }> } | null>(null);
  const animations = useRef<Animation[]>([]);
  const drag=useTileDrag(disabled,onPlace,onReturn);

  // Measure the slots, then animate each tile from its previous slot in an arc.
  // Keeping the same tile IDs makes server-driven shuffle responses animate too.
  useLayoutEffect(() => {
    const order = tiles.map(tile => tile.id);
    const positions = new Map(order.flatMap(id => {
      const element = elements.current.get(id);
      return element ? [[id, { x: element.offsetLeft, y: element.offsetTop }] as const] : [];
    }));
    const before = previous.current;
    const reordered = before && before.order.length === order.length
      && order.every(id => before.positions.has(id))
      && order.some((id, index) => id !== before.order[index]);

    if (reordered) {
      animations.current.forEach(animation => animation.cancel());
      animations.current = [];
      if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        order.forEach((id, index) => {
          const element = elements.current.get(id);
          const from = before.positions.get(id);
          const to = positions.get(id);
          if (!element || !from || !to) return;
          const x = from.x - to.x;
          const y = from.y - to.y;
          const tilt = x > 0 ? -10 : 10;
          animations.current.push(element.animate([
            { transform: `translate(${x}px, ${y}px) rotate(0deg)` },
            { transform: `translate(${x * .5}px, ${y * .5 - 30}px) rotate(${tilt}deg) scale(1.08)`, offset: .48 },
            { transform: 'translate(0, 0) rotate(0deg) scale(1)' },
          ], { duration: 560, delay: index * 18, easing: 'cubic-bezier(.22,.7,.3,1)', fill: 'both' }));
        });
      }
    }
    previous.current = { order, positions };
  });

  useEffect(() => {
    const preference = window.matchMedia('(prefers-reduced-motion: reduce)');
    const cancel = () => animations.current.forEach(animation => animation.cancel());
    preference.addEventListener('change', cancel);
    return () => { preference.removeEventListener('change', cancel); cancel(); };
  }, []);

  return <div data-letter-rack="" onDragOver={event=>{if(!disabled&&event.dataTransfer.types.includes('text/scrabbai-tile')){event.preventDefault();event.dataTransfer.dropEffect='move';}}} onDrop={event=>{event.preventDefault();const id=event.dataTransfer.getData('text/scrabbai-tile');if(!disabled&&id&&event.target instanceof Element)onReturn(id,rackInsertionTarget(event.target,event.clientX));}} className={`relative flex min-h-8 min-w-0 flex-nowrap gap-[3px] sm:min-h-9 ${className}`} aria-label="Your letter rack; drag tiles to rearrange them or drop pending tiles here to return them">
    {tiles.map((tile,index) => <span key={tile.id} data-rack-tile={tile.id} ref={element => { if (element) elements.current.set(tile.id, element); else elements.current.delete(tile.id); }} className="relative inline-flex size-8 shrink-0 sm:size-[34px]">
      <button type="button" draggable={!disabled}
        {...drag.handlers(tile)}
        onDragStart={event => { event.dataTransfer.effectAllowed='move'; event.dataTransfer.setData('text/scrabbai-tile', tile.id); onSelect(tile.id); }}
        disabled={disabled} aria-label={`${tile.letter === '?' ? 'Blank' : tile.letter}, ${tile.value} points`}
        aria-keyshortcuts="Alt+ArrowLeft Alt+ArrowRight" title="Drag to rearrange, or use Alt + Left / Right"
        onKeyDown={event=>{if(disabled||!event.altKey||!['ArrowLeft','ArrowRight'].includes(event.key))return;event.preventDefault();if(event.key==='ArrowLeft'&&index>0)onReturn(tile.id,tiles[index-1].id);if(event.key==='ArrowRight'&&index<tiles.length-1)onReturn(tile.id,tiles[index+2]?.id??null);}}
        aria-pressed={selected === tile.id} onClick={() => onSelect(selected === tile.id ? null : tile.id)}
        className={`size-8 touch-none cursor-grab rounded-[4px] outline-offset-3 transition active:cursor-grabbing sm:size-[34px] ${selected === tile.id ? '-translate-y-1 ring-2 ring-[#378c31]' : ''} disabled:cursor-default`}>
        <TileFace tile={tile}/>
      </button>
    </span>)}
    {!tiles.length&&<span aria-hidden="true" className="flex min-h-8 items-center rounded border border-dashed border-green-800/40 px-3 text-[10px] text-green-800 dark:border-green-200/40 dark:text-green-200">Drop tiles here</span>}
    {drag.overlay}
  </div>;
}

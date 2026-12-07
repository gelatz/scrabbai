import type { LetterTile } from '../shared/match';

/** Keep a personal order through syncs and recalls, retaining newly drawn tiles. */
export function orderedRack(tiles:LetterTile[],preferred:string[]):LetterTile[] {
  const remaining=new Map(tiles.map(tile=>[tile.id,tile]));
  const result:LetterTile[]=[];
  for(const id of preferred){const tile=remaining.get(id);if(tile){result.push(tile);remaining.delete(id);}}
  return [...result,...remaining.values()];
}

/** Insert the dragged tile before a rack tile; null means the end of the rack. */
export function moveRackTile(order:string[],tileId:string,beforeId:string|null):string[] {
  if(!order.includes(tileId)||beforeId===tileId||(beforeId!==null&&!order.includes(beforeId)))return order;
  const next=order.filter(id=>id!==tileId);
  next.splice(beforeId===null?next.length:next.indexOf(beforeId),0,tileId);
  return next;
}

export function rackInsertionTarget(target:Element,clientX:number):string|null {
  const rack=target.closest('[data-letter-rack]');
  const slots=rack?.querySelectorAll<HTMLElement>('[data-rack-tile]')??[];
  // Measuring every slot also handles a drop in the small gaps between tiles.
  for(const slot of slots){const bounds=slot.getBoundingClientRect();if(clientX<bounds.left+bounds.width/2)return slot.dataset.rackTile??null;}
  return null;
}

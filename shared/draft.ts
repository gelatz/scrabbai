import type { BoardTile, LetterTile, Placement } from './match.js';

/** Private drafts keep their positions until a real move occupies a square. */
export function reconcileDraft(placements:Placement[],board:(BoardTile|null)[],rack:LetterTile[]):Placement[] {
  const owned=new Set(rack.map(tile=>tile.id));
  const remaining=placements.filter(tile=>owned.has(tile.tileId)&&!board[tile.row*15+tile.col]);
  return remaining.length===placements.length?placements:remaining;
}

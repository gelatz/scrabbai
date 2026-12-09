import type { PlayerColor } from './player-colors.js';
export interface LetterTile { id: string; letter: string; value: number; }
export interface BoardTile extends LetterTile { blank: boolean; uid: number; }
export interface Placement { tileId: string; row: number; col: number; letter?: string; }
export interface MovePreview { version: number; valid: boolean; invalidWords: string[]; message: string; }
export interface PlayedWord { word: string; definition: string; points: number; }
export interface MatchMove { id: string; uid: number; name: string; kind: 'play' | 'pass' | 'timeout' | 'start' | 'leave'; points: number; words: PlayedWord[]; at: string; }
export interface StoredMatch {
  version: number; phase: 'waiting' | 'playing' | 'finished'; board: (BoardTile | null)[];
  bag: LetterTile[]; racks: Record<string, LetterTile[]>; scores: Record<string, number>; names: Record<string, string>;
  order: number[]; currentUid: number | null; turnStartedAt: string | null; consecutivePasses: number;
  moves: MatchMove[]; processed: string[]; winners: number[];
  colors: Record<string,PlayerColor>; participants: number[]; rematchCode?: string;
}
export interface MatchView {
  version: number; phase: StoredMatch['phase']; board: StoredMatch['board']; rack: LetterTile[];
  bagRemaining: number; scores: Record<string, number>; order: number[]; currentUid: number | null;
  turnStartedAt: string | null; moves: MatchMove[]; winners: number[]; serverNow: string;
  colors: Record<string,PlayerColor>; names: Record<string,string>; participants: number[]; rematchCode?: string;
}
export type Bonus = 'TW' | 'DW' | 'TL' | 'DL' | '';
const positions: Record<Exclude<Bonus, ''>, [number, number][]> = {
  TW: [[0,0],[0,7],[0,14],[7,0],[7,14],[14,0],[14,7],[14,14]],
  DW: [[1,1],[1,13],[2,2],[2,12],[3,3],[3,11],[4,4],[4,10],[7,7],[10,4],[10,10],[11,3],[11,11],[12,2],[12,12],[13,1],[13,13]],
  TL: [[1,5],[1,9],[5,1],[5,5],[5,9],[5,13],[9,1],[9,5],[9,9],[9,13],[13,5],[13,9]],
  DL: [[0,3],[0,11],[2,6],[2,8],[3,0],[3,7],[3,14],[6,2],[6,6],[6,8],[6,12],[7,3],[7,11],[8,2],[8,6],[8,8],[8,12],[11,0],[11,7],[11,14],[12,6],[12,8],[14,3],[14,11]],
};
export function squareBonus(row: number, col: number): Bonus {
  for (const [bonus, cells] of Object.entries(positions)) if (cells.some(([r,c]) => r === row && c === col)) return bonus as Bonus;
  return '';
}
export interface MovePlan { board: (BoardTile | null)[]; usedIds: string[]; words: { word: string; points: number }[]; score: number; }
export function analyzeMove(board: (BoardTile | null)[], rack: LetterTile[], placements: Placement[], uid: number, language: string): MovePlan {
  if (!Array.isArray(placements) || !placements.length || placements.length > 7) throw new Error('Place between one and seven of your tiles.');
  const next = board.map(tile => tile ? { ...tile } : null); const used = new Set<string>(); const added = new Set<number>();
  for (const placement of placements) {
    if (!placement || !Number.isInteger(placement.row) || !Number.isInteger(placement.col) || placement.row < 0 || placement.row > 14 || placement.col < 0 || placement.col > 14) throw new Error('Place tiles inside the board.');
    const tile = rack.find(tile => tile.id === placement.tileId); const index = placement.row * 15 + placement.col;
    if (!tile || used.has(tile.id)) throw new Error('Use each tile from your own rack only once.');
    if (next[index]) throw new Error('That square already has a tile.');
    const blank = tile.letter === '?';
    const letter = blank ? String(placement.letter ?? '').normalize('NFC').toUpperCase() : tile.letter;
    if (blank && !(language === 'Filipino' ? /^[A-ZÑ]$/ : /^[A-Z]$/).test(letter)) throw new Error('Choose a letter for your blank tile.');
    next[index] = { ...tile, letter, blank, uid }; used.add(tile.id); added.add(index);
  }
  const rows = new Set(placements.map(tile => tile.row)); const cols = new Set(placements.map(tile => tile.col));
  if (rows.size !== 1 && cols.size !== 1) throw new Error('Place tiles in a single row or column.');
  const horizontal = rows.size === 1;
  const ordered = placements.map(tile => horizontal ? tile.col : tile.row).sort((a,b) => a-b);
  for (let n = ordered[0]; n <= ordered[ordered.length-1]; n++) {
    const index = horizontal ? placements[0].row * 15 + n : n * 15 + placements[0].col;
    if (!next[index]) throw new Error('Fill every gap between the tiles you place.');
  }
  const firstMove = !board.some(Boolean);
  if (firstMove && !added.has(7*15+7)) throw new Error('The first word must cover the center square.');
  if (!firstMove && !placements.some(({row,col}) => [[row-1,col],[row+1,col],[row,col-1],[row,col+1]].some(([r,c]) => r>=0 && r<15 && c>=0 && c<15 && board[r*15+c]))) throw new Error('Connect your word to a tile already on the board.');
  const words = new Map<string, { word: string; points: number }>();
  for (const placement of placements) for (const [dr,dc] of [[0,1],[1,0]]) {
    let r=placement.row; let c=placement.col;
    while (r-dr>=0 && c-dc>=0 && next[(r-dr)*15+c-dc]) { r-=dr; c-=dc; }
    const start = r*15+c; let text=''; let sum=0; let multiplier=1; let length=0;
    while (r<15 && c<15 && next[r*15+c]) {
      const index = r*15+c; const tile = next[index]!; const bonus = added.has(index) ? squareBonus(r,c) : '';
      text += tile.letter; length++; sum += tile.value * (bonus === 'DL' ? 2 : bonus === 'TL' ? 3 : 1);
      if (bonus === 'DW') multiplier *= 2; if (bonus === 'TW') multiplier *= 3;
      r+=dr; c+=dc;
    }
    if (length>1 || (firstMove && placements.length===1)) words.set(`${start}:${dr}:${dc}`, {word:text,points:sum*multiplier});
  }
  // A one-letter opening has the same cell on both axes.
  const formed = firstMove && placements.length===1 ? [...words.values()].slice(0,1) : [...words.values()];
  if (!formed.length) throw new Error('Place a connected word.');
  return { board: next, usedIds: [...used], words: formed, score: formed.reduce((sum,word) => sum+word.points,0) + (used.size===7 ? 50 : 0) };
}

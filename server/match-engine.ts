import { randomInt, randomUUID } from 'node:crypto';
import { summarizeDefinition } from '../shared/definitions.js';
import { playerColors,normalizePlayerColor } from '../shared/player-colors.js';
import type { LetterTile, MatchView, StoredMatch, MatchMove, PlayedWord, MovePlan } from '../shared/match.js';

const distribution: [string,number,number][] = [['A',9,1],['B',2,3],['C',2,3],['D',4,2],['E',12,1],['F',2,4],['G',3,2],['H',2,4],['I',9,1],['J',1,8],['K',1,5],['L',4,1],['M',2,3],['N',6,1],['O',8,1],['P',2,3],['Q',1,10],['R',6,1],['S',4,1],['T',6,1],['U',4,1],['V',2,4],['W',2,4],['X',1,8],['Y',2,4],['Z',1,10],['?',2,0]];
export function shuffle<T>(values: T[]): T[] {
  const result = [...values]; for (let i=result.length-1;i>0;i--) { const j=randomInt(i+1); [result[i],result[j]]=[result[j],result[i]]; } return result;
}
export function makeMatch(language: string): StoredMatch {
  const bag = distribution.flatMap(([letter,count,value]) => Array.from({length:count}, () => ({id:randomUUID(),letter,value})));
  if (language==='Filipino') { for (const letter of ['Q','X']) bag.splice(bag.findIndex(tile=>tile.letter===letter),1); bag.push(...Array.from({length:2},()=>({id:randomUUID(),letter:'Ñ',value:8}))); }
  return { version:1,phase:'waiting',board:Array(225).fill(null),bag:shuffle(bag),racks:{},scores:{},names:{},colors:{},participants:[],order:[],currentUid:null,turnStartedAt:null,consecutivePasses:0,moves:[],processed:[],winners:[] };
}
export function recordMove(state: StoredMatch, uid: number, kind: MatchMove['kind'], now: number, points=0, words: PlayedWord[]=[]) {
  state.moves.unshift({id:randomUUID(),uid,name:state.names[uid] || 'Player',kind,points,words,at:new Date(now).toISOString()}); state.moves=state.moves.slice(0,12);
}
export function refill(state: StoredMatch, uid: number) { while (state.racks[uid].length<7 && state.bag.length) state.racks[uid].push(state.bag.pop()!); }
export function reconcilePlayers(state: StoredMatch, players: {uid:number;name:string}[], now: number) {
  const active = new Set(players.map(player=>player.uid)); const previous = [...state.order];
  for (const player of players) {
    state.names[player.uid]=player.name;
    if (state.phase==='waiting' && !state.racks[player.uid]) { state.racks[player.uid]=[]; state.scores[player.uid]=0; state.order.push(player.uid); refill(state,player.uid); state.version++; }
  }
  for (const uid of previous.filter(uid=>!active.has(uid))) {
    if(state.phase==='waiting'&&state.colors)delete state.colors[uid];
    state.bag.push(...(state.racks[uid]??[])); delete state.racks[uid]; state.bag=shuffle(state.bag);
    const index=state.order.indexOf(uid); state.order=state.order.filter(id=>id!==uid);
    if (state.phase==='playing') {
      recordMove(state,uid,'leave',now);
      if (state.currentUid===uid) { state.currentUid=state.order[index%state.order.length]??null; state.turnStartedAt=new Date(now).toISOString(); }
      if (state.order.length<2) { state.phase='finished'; state.winners=[...state.order]; state.currentUid=null; }
    }
    state.version++;
  }
  // Upgrade existing room JSON lazily. Colors are shared server state, never
  // chosen independently by browsers, and departed players keep tile ownership.
  state.colors??={};
  const upgradedColors=new Set<string>();
  for(const [uid,previous] of Object.entries(state.colors)){
    const color=normalizePlayerColor(previous);
    if(!color||upgradedColors.has(color)){delete state.colors[uid];state.version++;continue;}
    upgradedColors.add(color);
    if(color!==previous){state.colors[uid]=color;state.version++;}
  }
  state.participants??=state.phase==='waiting'?[]:[...new Set([...state.order,...state.board.flatMap(tile=>tile?[tile.uid]:[]),...state.moves.map(move=>move.uid)])];
  const assigned=new Set(Object.values(state.colors));
  for(const uid of new Set([...state.participants,...state.order,...state.board.flatMap(tile=>tile?[tile.uid]:[])])){
    if(state.colors[uid])continue;
    const available=playerColors.filter(color=>!assigned.has(color));
    if(!available.length)throw new Error('No player color is available for this room.');
    const color=available[randomInt(available.length)];state.colors[uid]=color;assigned.add(color);state.version++;
  }
}
function finish(state: StoredMatch, emptyRackUid?: number) {
  let remaining=0;
  for (const uid of state.order) { const penalty=(state.racks[uid]??[]).reduce((sum,tile)=>sum+tile.value,0); state.scores[uid]-=penalty; if(uid!==emptyRackUid)remaining+=penalty; }
  if (emptyRackUid!==undefined) state.scores[emptyRackUid]+=remaining;
  const high=Math.max(...state.order.map(uid=>state.scores[uid])); state.winners=state.order.filter(uid=>state.scores[uid]===high);
  state.phase='finished'; state.currentUid=null; state.turnStartedAt=null;
}
function advance(state: StoredMatch, now: number) {
  const index=state.order.indexOf(state.currentUid!); state.currentUid=state.order[(index+1)%state.order.length]; state.turnStartedAt=new Date(now).toISOString(); state.version++;
}
export function passTurn(state: StoredMatch, now: number, timeout=false) {
  recordMove(state,state.currentUid!,timeout?'timeout':'pass',now); state.consecutivePasses++;
  if (state.consecutivePasses>=state.order.length*2) { finish(state); state.version++; } else advance(state,now);
}
export function syncClock(state: StoredMatch, seconds: number, now: number) {
  if (!seconds) return;
  while (state.phase==='playing' && state.turnStartedAt && Date.parse(state.turnStartedAt)+seconds*1000<=now) passTurn(state,Date.parse(state.turnStartedAt)+seconds*1000,true);
}
export function startMatch(state: StoredMatch, hostUid: number, now: number, drawFirst:(count:number)=>number=count=>randomInt(count)) {
  if (state.phase!=='waiting' || state.order.length<2) throw new Error('At least two players must join before the host starts the match.');
  // Rotate the seating order once; every later turn keeps the same round robin.
  if(state.order.length>=3){const first=drawFirst(state.order.length);if(!Number.isInteger(first)||first<0||first>=state.order.length)throw new Error('Could not draw the first player.');state.order=[...state.order.slice(first),...state.order.slice(0,first)];}
  state.participants=[...state.order];
  state.phase='playing'; state.currentUid=state.order[0]; state.turnStartedAt=new Date(now).toISOString(); state.version++; recordMove(state,hostUid,'start',now);
}
export function commitPlay(state: StoredMatch, uid: number, plan: MovePlan, words: PlayedWord[], now: number) {
  state.board=plan.board; state.racks[uid]=state.racks[uid].filter(tile=>!plan.usedIds.includes(tile.id)); state.scores[uid]+=plan.score;
  refill(state,uid); state.consecutivePasses=0; recordMove(state,uid,'play',now,plan.score,words);
  if (!state.bag.length && !state.racks[uid].length) { finish(state,uid); state.version++; } else advance(state,now);
}
export function publicMatch(state: StoredMatch, uid: number, now: number): MatchView {
  const moves = state.moves.map(move => ({ ...move, words: move.words.map(word => ({ ...word, definition: summarizeDefinition(word.definition) })) }));
  return {version:state.version,phase:state.phase,board:state.board,rack:state.racks[uid]??[],bagRemaining:state.bag.length,scores:state.scores,order:state.order,currentUid:state.currentUid,turnStartedAt:state.turnStartedAt,moves,winners:state.winners,colors:state.colors,names:state.names,participants:state.participants,...(state.rematchCode?{rematchCode:state.rematchCode}:{}),serverNow:new Date(now).toISOString()};
}

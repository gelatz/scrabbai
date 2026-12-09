import type { MatchView } from './match.js';
import type { PlayerColor } from './player-colors.js';

export interface FinalStanding {uid:number;name:string;score:number;winner:boolean;color?:PlayerColor;rank:number;left:boolean;}
export function finalStandings(match:MatchView):FinalStanding[] {
  const uids=[...new Set(match.participants.length?match.participants:match.order)];
  const rows=uids.map(uid=>({uid,name:match.names[uid]||'Player',score:match.scores[uid]??0,winner:match.winners.includes(uid),color:match.colors[uid],rank:0,left:!match.order.includes(uid)}))
    .sort((a,b)=>Number(b.winner)-Number(a.winner)||b.score-a.score||a.uid-b.uid);
  rows.forEach((row,index)=>{const before=rows[index-1];row.rank=before&&before.winner===row.winner&&before.score===row.score?before.rank:index+1;});
  return rows;
}

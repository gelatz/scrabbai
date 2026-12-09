import { useEffect,useId,useRef } from 'react';
import { Crown,LoaderCircle,RotateCcw,Trophy,X } from 'lucide-react';
import type { FinalStanding } from '../../shared/results';
import { playerColorInk } from '../../shared/player-colors';

export default function MatchResultsDialog({standings,uid,busy,error,onPlayAgain,onHome,onViewBoard}:{standings:FinalStanding[];uid:number;busy:boolean;error:string;onPlayAgain:()=>void;onHome:()=>void;onViewBoard:()=>void}) {
  const dialog=useRef<HTMLDialogElement>(null);const titleId=useId();
  const winners=standings.filter(player=>player.winner);const won=winners.some(player=>player.uid===uid);
  const title=won?winners.length>1?'You tied for first!':'You won!':'Match finished';
  useEffect(()=>{const element=dialog.current;element?.showModal();return()=>element?.close();},[]);
  return <dialog ref={dialog} aria-labelledby={titleId} onCancel={event=>{event.preventDefault();if(!busy)onViewBoard();}}
    onClick={event=>{if(event.target!==event.currentTarget||busy)return;const box=event.currentTarget.getBoundingClientRect();if(event.clientX<box.left||event.clientX>box.right||event.clientY<box.top||event.clientY>box.bottom)onViewBoard();}}
    className="fixed inset-0 m-auto max-h-[calc(100svh-24px)] w-[min(470px,calc(100%_-_24px))] overflow-y-auto rounded-3xl border border-[#49a95f] bg-[radial-gradient(ellipse_at_50%_5%,#164825,#092719_85%)] px-5 pt-5 pb-5 text-[#fff8d8] shadow-[0_24px_100px_#00000080] backdrop:bg-[#00110cc9] backdrop:backdrop-blur-[3px] sm:px-8 sm:pt-7 sm:pb-6">
    <button type="button" disabled={busy} onClick={onViewBoard} aria-label="Close final scores and view the board" className="absolute top-3 right-3 grid size-9 place-items-center rounded-full text-[#e3efd9] hover:bg-white/10 disabled:opacity-40"><X size={20}/></button>
    <div className="relative mx-auto grid w-48 place-items-center" aria-hidden="true">
      <span className="absolute top-10 left-1 h-1.5 w-3 -rotate-35 rounded bg-yellow-400"/><span className="absolute top-5 right-3 h-1.5 w-3 rotate-35 rounded bg-green-400"/>
      <span className="absolute top-6 left-6 h-1.5 w-3 rotate-30 rounded bg-green-500"/><span className="absolute top-11 right-0 h-1.5 w-3 rotate-35 rounded bg-yellow-400"/>
      <Trophy className="size-16 fill-[#edb526] text-[#ffd95a] drop-shadow-lg sm:size-20" strokeWidth={1.5}/>
    </div>
    <h2 id={titleId} className="mt-2 text-center text-3xl leading-tight font-black tracking-tight sm:text-[40px]">{title}</h2>
    <p className="mt-1 text-center text-sm text-[#d5e9cc] sm:text-base">{won?'Match finished':winners.length?`${winners.map(player=>player.name.split(' ')[0]).join(' & ')} ${winners.length>1?'tied for first':'won this match'}.`:'Thanks for playing!'}</p>
    <h3 className="mt-5 mb-2 text-sm font-black sm:mt-6 sm:text-base">Final scores</h3>
    <ol className="space-y-1.5" aria-label="Final rankings">
      {standings.map(player=><li key={player.uid} className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-extrabold sm:gap-3 sm:text-sm ${player.winner?'border-[#f1e8b7] bg-linear-to-br from-[#fffce3] to-[#e9ebbc] text-[#123d22]':'border-white/10 bg-white/[.025] text-[#f8f4d8]'}`}>
        <span className="w-3 text-center tabular-nums">{player.rank}</span>
        <span style={player.color?{backgroundColor:player.color,color:playerColorInk(player.color)}:undefined} className="grid size-7 shrink-0 place-items-center rounded-full bg-green-700 text-base font-black text-white sm:size-8">{player.name.charAt(0).toUpperCase()}</span>
        <span className="min-w-0 flex-1 truncate" title={player.name}>{player.uid===uid?'You':player.name.split(' ')[0]}{player.left&&<small className="ml-1 font-semibold opacity-65">(left)</small>}</span>
        {player.winner&&<span className="inline-flex items-center gap-1 rounded-full border border-green-900/25 px-1.5 py-0.5 text-[9px] sm:text-[10px]"><Crown size={12} className="fill-amber-300 text-amber-600"/>Winner</span>}
        <span className="shrink-0 tabular-nums">{player.score} pts</span>
      </li>)}
    </ol>
    {error&&<p role="alert" className="mt-3 rounded-lg border border-red-300/40 bg-red-950/50 p-2 text-xs text-red-100">{error}</p>}
    <div className="mt-6 grid grid-cols-2 gap-2 sm:mt-7 sm:gap-4">
      <button type="button" disabled={busy} onClick={onPlayAgain} className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-lg border border-green-500 bg-linear-to-b from-[#14972b] to-[#08731f] px-2 text-xs font-black text-[#fffce3] shadow-sm hover:brightness-110 disabled:opacity-50 sm:text-sm">{busy?<LoaderCircle size={16} className="animate-spin"/>:<RotateCcw size={16}/>}Play again</button>
      <button type="button" disabled={busy} onClick={onHome} className="min-h-11 rounded-lg border border-[#7fba8c] px-2 text-xs font-black hover:bg-white/10 disabled:opacity-50 sm:text-sm">Back to home</button>
    </div>
    <button type="button" disabled={busy} onClick={onViewBoard} className="mx-auto mt-3 block min-h-8 text-xs font-bold text-[#d1e6c5] underline underline-offset-3 hover:text-white disabled:opacity-50">View final board</button>
  </dialog>;
}

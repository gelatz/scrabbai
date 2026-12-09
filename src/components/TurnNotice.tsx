import { CircleCheck, PencilLine, UsersRound } from 'lucide-react';
import type { MatchView } from '../../shared/match';

export default function TurnNotice({phase,ownTurn,playerName,onResults}:{phase:MatchView['phase'];ownTurn:boolean;playerName:string;onResults?:()=>void}) {
  const active=phase==='playing';
  return <section role="status" aria-live="polite" aria-atomic="true" aria-label="Your tile area turn indicator"
    className={`my-2 flex items-center gap-2.5 rounded-xl border px-3 py-2.5 shadow-[0_4px_14px_#12381e18] sm:my-3 sm:gap-3 sm:px-4 sm:py-3 ${ownTurn?'border-green-600 bg-green-50 ring-2 ring-green-600/20 dark:border-green-400 dark:bg-[#24492c] dark:ring-green-400/25':'border-[#d5c8ae] bg-[#fff8e8] dark:border-[#52654b] dark:bg-[#263325]'}`}>
    <span aria-hidden="true" className={`grid size-8 shrink-0 place-items-center rounded-full sm:size-10 ${ownTurn?'bg-green-700 text-white dark:bg-green-500 dark:text-green-950':'bg-[#ece9cc] text-[#526436] dark:bg-[#3b4a31] dark:text-[#d9e8b8]'}`}>{ownTurn?<CircleCheck className="size-5 sm:size-6"/>:active?<PencilLine className="size-4 sm:size-5"/>:<UsersRound className="size-4 sm:size-5"/>}</span>
    <div className="min-w-0">
      <h2 className="text-xs font-black break-words text-green-950 dark:text-green-100 sm:text-base">{ownTurn?'Your turn — play your word!':active?`${playerName}'s turn — draft mode`:phase==='waiting'?'Waiting for the match to start':'Match finished'}</h2>
      <p className="mt-0.5 text-[9px] leading-snug text-[#53634c] dark:text-[#c3d3bc] sm:text-xs">{ownTurn?'Arrange your tiles and select Play word.':active?'Plan ahead. Your draft is private; submit it on your turn.':phase==='waiting'?'Your turn will be announced here.':'Review your final scores or play again.'}</p>
    </div>
    {ownTurn&&<span aria-hidden="true" className="ml-auto size-2 shrink-0 animate-pulse rounded-full bg-green-600 motion-reduce:animate-none dark:bg-green-300"/>}
    {phase==='finished'&&onResults&&<button type="button" onClick={onResults} className="ml-auto min-h-8 shrink-0 rounded-lg border border-green-700 px-2 text-[10px] font-black text-green-900 hover:bg-green-100 dark:border-green-300 dark:text-green-100 dark:hover:bg-white/10 sm:px-3 sm:text-xs">Final scores</button>}
  </section>;
}

import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Check, CircleStop, Clock3, Copy, LoaderCircle, LockKeyhole, LogOut, MessageCircle, Settings2, Shuffle, UsersRound, Volume2, VolumeX } from 'lucide-react';
import type { AuthUser } from '../../shared/auth';
import type { GameLobby } from '../../shared/games';
import { analyzeMove, type MatchMove, type Placement } from '../../shared/match';
import { useAuth } from '../auth';
import { GameApiError, gameRequest } from '../games-api';
import Logo from '../components/Logo';
import Modal from '../components/Modal';
import MatchBoard, { premiumColors } from '../components/MatchBoard';
import LetterRack from '../components/LetterRack';
import WordMeaningPopup from '../components/WordMeaningPopup';
import GameChat from '../components/GameChat';
import ThemeToggle from '../components/ThemeToggle';
import { useMovePreview } from '../use-move-preview';
import { useTurnAlert } from '../use-turn-alert';
import { moveRackTile, orderedRack } from '../rack-order';
import { reconcileDraft } from '../../shared/draft';
import TurnNotice from '../components/TurnNotice';
import PassTurnButton from '../components/PassTurnButton';
import MatchResultsDialog from '../components/MatchResultsDialog';
import { finalStandings } from '../../shared/results';
import { playerColorInk } from '../../shared/player-colors';

export default function GameLobbyPage({user}:{user:AuthUser}) {
  const {code=''}=useParams();const navigate=useNavigate();const {setUser}=useAuth();
  const [lobby,setLobby]=useState<GameLobby|null>(null);const [error,setError]=useState('');const [unavailable,setUnavailable]=useState(false);
  const [busy,setBusy]=useState('');const [copied,setCopied]=useState(false);const [confirmClose,setConfirmClose]=useState(false);
  const [showDetails,setShowDetails]=useState(false);const [showChat,setShowChat]=useState(false);
  const [dialog,setDialog]=useState<'help'|'account'|null>(null);const [placements,setPlacements]=useState<Placement[]>([]);const [selected,setSelected]=useState<string|null>(null);
  const [invalidTileIds,setInvalidTileIds]=useState<string[]>([]);
  const [rackOrder,setRackOrder]=useState<string[]>([]);
  const [resultsDismissed,setResultsDismissed]=useState(false);const [rematchError,setRematchError]=useState('');
  const [blank,setBlank]=useState<{tileId:string;row:number;col:number}|null>(null);
  const [wordPopup,setWordPopup]=useState<{move:MatchMove;automatic:boolean}|null>(null);
  const dismissWordPopup=useCallback(()=>setWordPopup(null),[]);
  const [clock,setClock]=useState(Date.now());const seenWord=useRef('');const acceptedVersion=useRef(-1);const offset=useRef(0);
  const match=lobby?.match;const ownTurn=match?.phase==='playing'&&match.currentUid===user.uid;const host=lobby?.hostUid===user.uid;
  const canDraft=match?.phase==='playing'&&!busy;
  const personalRack=orderedRack(match?.rack??[],rackOrder);
  const ownColor=match?.colors[user.uid];
  useEffect(()=>setRackOrder([]),[code]);
  const accept=useCallback((next:GameLobby)=>{if(next.match&&next.match.version<acceptedVersion.current)return;acceptedVersion.current=next.match?.version??-1;if(next.match)offset.current=Date.parse(next.match.serverNow)-Date.now();setLobby(next);},[]);
  const {preview,checking,failed}=useMovePreview(code,match?.version,placements,Boolean(canDraft),accept);
  const alerts=useTurnAlert(ownTurn?`${code}:${match?.turnStartedAt}`:null);
  const outlinedTileIds=preview?.invalidWords.length?placements.map(tile=>tile.tileId):invalidTileIds;
  useEffect(()=>{
    let active=true;let timer:ReturnType<typeof setTimeout>;const controller=new AbortController();acceptedVersion.current=-1;seenWord.current='';setLobby(null);setError('');setUnavailable(false);setWordPopup(null);setShowDetails(false);setShowChat(false);
    async function refresh(){let stop=false;try{const response=await gameRequest<{lobby:GameLobby}>(`/${encodeURIComponent(code)}/sync`,'POST',{},controller.signal);if(active){accept(response.lobby);setError(previous=>previous.startsWith('Connection interrupted')?'':previous);}}catch(cause){if(!active)return;if(cause instanceof GameApiError&&cause.status===401){setUser(null);navigate('/login',{replace:true});stop=true;}else if(cause instanceof GameApiError&&cause.status===404){navigate('/play',{replace:true});stop=true;}else if(cause instanceof GameApiError&&cause.status===403){setLobby(null);setUnavailable(true);setError(cause.message);stop=true;}else setError('Connection interrupted. Reconnecting to your match…');}finally{if(active&&!stop)timer=setTimeout(refresh,2000);}}
    void refresh();return()=>{active=false;controller.abort();clearTimeout(timer);};
  },[code,navigate,setUser,accept]);
  useEffect(()=>{const timer=setInterval(()=>setClock(Date.now()),500);return()=>clearInterval(timer);},[]);
  useEffect(()=>{setPlacements([]);setSelected(null);setBlank(null);},[code]);
  useEffect(()=>{
    if(!match)return;
    setPlacements(previous=>match.phase==='playing'?reconcileDraft(previous,match.board,match.rack):previous.length?[]:previous);
    setSelected(previous=>match.rack.some(tile=>tile.id===previous)?previous:null);
    setBlank(previous=>previous&&match.phase==='playing'&&!match.board[previous.row*15+previous.col]&&match.rack.some(tile=>tile.id===previous.tileId)?previous:null);
  },[match?.board,match?.rack,match?.phase]);
  useEffect(()=>{setInvalidTileIds([]);},[placements]);
  useEffect(()=>{const played=match?.moves.find(move=>move.kind==='play');if(played&&played.id!==seenWord.current){seenWord.current=played.id;if(Date.parse(match!.serverNow)-Date.parse(played.at)<60000)setWordPopup({move:played,automatic:true});}},[match?.moves]);
  useEffect(()=>{setResultsDismissed(false);setRematchError('');},[code]);
  useEffect(()=>{if(match?.phase==='finished'){setWordPopup(null);setDialog(null);setBlank(null);setConfirmClose(false);}},[match?.phase]);
  async function playAgain(){
    if(busy)return;setBusy('rematch');setRematchError('');
    try{const response=await gameRequest<{lobby:GameLobby}>(`/${code}/rematch`,'POST',{});navigate(`/play/lobby/${response.lobby.code}`);}
    catch(cause){setRematchError(cause instanceof Error?cause.message:'Could not open a rematch. Please try again.');}
    finally{setBusy('');}
  }
  async function action(kind:string) {
    if(!match||busy)return;setBusy(kind);setError('');
    try{const response=await gameRequest<{lobby:GameLobby}>(`/${code}/actions`,'POST',{kind,version:match.version,requestId:crypto.randomUUID(),...(kind==='play'?{placements}:{})});accept(response.lobby);if(kind==='shuffle')setRackOrder([]);if(['play','pass','start'].includes(kind)){setPlacements([]);setSelected(null);}}
    catch(cause){if(cause instanceof GameApiError&&cause.status===404){navigate('/play',{replace:true});return;}if(cause instanceof GameApiError&&cause.lobby)accept(cause.lobby);if(kind==='play'&&cause instanceof GameApiError&&cause.status===400)setInvalidTileIds(placements.map(tile=>tile.tileId));setError(cause instanceof Error?cause.message:'Your action could not be completed.');}
    finally{setBusy('');}
  }
  function place(row:number,col:number,tileId=selected??undefined) {
    if(!canDraft||!tileId||!match)return;const tile=match.rack.find(tile=>tile.id===tileId);
    if(!tile||row<0||row>14||col<0||col>14||placements.some(item=>item.tileId!==tileId&&item.row===row&&item.col===col)||match.board[row*15+col])return;
    const existing=placements.find(item=>item.tileId===tileId);
    if(existing?.row===row&&existing.col===col)return;
    if(tile.letter==='?'&&!existing?.letter){setBlank({tileId,row,col});return;}
    setPlacements(previous=>[...previous.filter(item=>item.tileId!==tileId),{tileId,row,col,...(existing?.letter?{letter:existing.letter}:{})}]);setSelected(null);setError('');
  }
  function returnTile(tileId:string,beforeId?:string|null){
    if(busy||!match||match.phase==='finished'||!match.rack.some(tile=>tile.id===tileId))return;
    const pending=placements.some(tile=>tile.tileId===tileId);if(pending&&!canDraft)return;
    if(beforeId!==undefined)setRackOrder(previous=>moveRackTile(orderedRack(match.rack,previous).map(tile=>tile.id),tileId,beforeId));
    if(pending)setPlacements(previous=>previous.filter(tile=>tile.tileId!==tileId));
    setSelected(null);setError('');
  }
  async function copy(){try{await navigator.clipboard.writeText(code);setCopied(true);}catch{setError('Select and copy the game code to share it.');}}
  async function leave(){if(busy)return;setBusy('leave');try{await gameRequest(`/${code}/leave`,'POST',{});navigate('/play',{replace:true});}catch(cause){if(cause instanceof GameApiError&&cause.status===404)navigate('/play',{replace:true});else setError('Could not leave the game. Please try again.');}finally{setBusy('');setConfirmClose(false);}}
  async function endGame(){
    if(busy)return;setBusy('end');setError('');
    try{await gameRequest(`/${code}/end`,'POST',{});navigate('/play',{replace:true});}
    catch(cause){if(cause instanceof GameApiError&&cause.status===404)navigate('/play',{replace:true});else setError('Could not end the game. Please try again.');}
    finally{setBusy('');setConfirmClose(false);}
  }
  let moveScore=0;let moveHint=ownTurn?'Place tiles in a single row or column.':'Place a private draft while you wait.';
  if(match&&placements.length){try{moveScore=analyzeMove(match.board,match.rack,placements,user.uid,lobby!.settings.language).score;moveHint=preview?.message??(failed?'Dictionary check unavailable. Play word will retry.':checking?'Checking dictionary...':'Ready to check against the dictionary.');}catch(cause){moveHint=(cause as Error).message;}}
  const currentPlayer=lobby?.players.find(player=>player.uid===match?.currentUid);
  const remaining=match?.turnStartedAt&&lobby?.settings.timer?Math.max(0,Math.ceil((Date.parse(match.turnStartedAt)+lobby.settings.timer*1000-clock-offset.current)/1000)):null;
  const urgent=match?.phase==='playing'&&remaining!==null&&remaining<=10;
  const time=remaining===null?'No timer':`${String(Math.floor(remaining/60)).padStart(2,'0')}:${String(remaining%60).padStart(2,'0')}`;
  const nextUid=match?.currentUid&&match.order.length?match.order[(match.order.indexOf(match.currentUid)+1)%match.order.length]:null;
  const turnLabel=match?.phase==='waiting'?'Waiting for players':match?.phase==='finished'?'Match finished':ownTurn?'Your turn':`${currentPlayer?.name.split(' ')[0]||'Player'}'s turn`;
  const winnerLabel=match?.winners.includes(user.uid)?match.winners.length>1?'You tied for first!':'You won!':`Winner${(match?.winners.length??0)>1?'s':''}: ${match?.winners.map(uid=>lobby?.players.find(player=>player.uid===uid)?.name||'Player').join(', ')}`;
  const timerWarning=urgent?'animate-timer-warning text-[#ff8585] motion-reduce:animate-none motion-reduce:text-[#ff8585]':'';
  return <div className="min-h-svh bg-[radial-gradient(ellipse_at_50%_35%,#fffdf9,#fbf6ed)] dark:bg-[radial-gradient(ellipse_at_50%_35%,#192b20,#0d1711)]">
    <header className="flex min-h-12 items-center justify-between gap-2 border-b border-[#e7ded2] dark:border-[#3b5143] bg-[#fffaf3]/90 dark:bg-[#17251d] px-3 py-1 sm:min-h-14 sm:gap-4 sm:px-11 sm:py-1.5">
      <div className="flex min-w-0 items-center gap-7">
        <Link to="/play" aria-label="Scrabbai home"><span className="sm:hidden"><Logo compact small/></span><span className="hidden sm:inline-flex"><Logo compact/></span></Link>
        <Link to="/play" className="hidden rounded-lg bg-linear-to-b from-[#268b24] to-[#0b681c] px-4 py-1 text-base font-extrabold text-white sm:inline">Play</Link>
        <button type="button" onClick={()=>setDialog('help')} className="hidden text-sm font-extrabold text-[#48604e] dark:text-[#bce9bb] md:inline">How to play</button>
      </div>
      <div className="flex shrink-0 items-center gap-1.5 sm:gap-5">
        <ThemeToggle/>
        <button type="button" aria-label={alerts.enabled?'Mute turn sound and vibration':'Enable turn sound and vibration'} aria-pressed={alerts.enabled} title={alerts.enabled?'Turn alerts on':'Turn alerts muted'} onClick={alerts.toggle} className="grid size-7 place-items-center text-[#56686a] dark:text-[#aab8aa] sm:size-8">{alerts.enabled?<Volume2 className="size-4 sm:size-[19px]"/>:<VolumeX className="size-4 sm:size-[19px]"/>}</button>
        <button type="button" aria-label="Game settings and help" onClick={()=>setDialog('help')} className="grid size-8 place-items-center text-[#56686a] dark:text-[#aab8aa]"><Settings2 className="size-[18px] sm:size-[23px]"/></button>
        <span className="hidden h-7 w-px bg-stone-300 sm:inline"/>
        <button type="button" aria-label="Your account" onClick={()=>setDialog('account')} className="flex items-center gap-3 text-sm font-extrabold text-[#455b4b] dark:text-[#bce9bb]"><span style={ownColor?{backgroundColor:ownColor,color:playerColorInk(ownColor)}:undefined} className="grid size-7 place-items-center rounded-full bg-[#298b20] text-base text-white sm:size-9 sm:text-xl">{(user.firstName||user.username).charAt(0).toUpperCase()}</span><span className="hidden sm:inline">You</span></button>
      </div>
    </header>
    <main className="mx-auto max-w-[1040px] px-2 pt-3 pb-5 sm:px-6 sm:pt-5 sm:pb-10">
      <div className="mb-3 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 sm:mb-5 sm:gap-3">
        <div className="min-w-0"><h1 className="truncate text-lg leading-tight font-black tracking-tight text-[#125d2b] dark:text-[#bce9bb] sm:text-[30px]">Friendly match</h1><p className="mt-0.5 text-[9px] leading-snug font-semibold text-[#526a77] dark:text-[#aab8aa] sm:mt-1 sm:text-base">{lobby?`${lobby.settings.language} · ${lobby.settings.players} players · ${lobby.settings.timer?`${lobby.settings.timer<60?`${lobby.settings.timer} sec`:`${lobby.settings.timer/60} min`} / turn`:'No timer'}`:'Opening your lobby…'}</p></div>
        <div className="flex items-center gap-1.5 sm:gap-3">
          <output aria-label="Game code" className="rounded-md border border-[#b8cea2] dark:border-[#3b5143] bg-[#eff6e5] dark:bg-[#233b29] px-1.5 py-1.5 font-mono text-[10px] font-bold tracking-[.15em] text-green-900 dark:text-green-200 select-all sm:rounded-lg sm:px-3 sm:py-2 sm:text-base sm:tracking-[.22em]">{code}</output>
          <button type="button" aria-label={copied?'Code copied':'Copy game code'} onClick={copy} className="grid size-7 place-items-center text-green-800 dark:text-green-200 sm:size-8">{copied?<Check className="size-3.5 sm:size-5"/>:<Copy className="size-3.5 sm:size-[19px]"/>}</button>
          {lobby&&<button type="button" disabled={Boolean(busy)} onClick={()=>setConfirmClose(true)} className="inline-flex min-h-7 items-center gap-1 rounded-md border border-[#cc9c8b] dark:border-[#3b5143] bg-[#fff9f1] dark:bg-[#38251f] px-1.5 text-[9px] font-extrabold text-[#a33e2d] dark:text-red-300 hover:bg-red-50 hover:dark:bg-red-950/50 disabled:opacity-40 sm:min-h-9 sm:gap-1.5 sm:rounded-lg sm:px-3 sm:text-sm"><CircleStop className="size-3 sm:size-[17px]"/>End game</button>}
        </div>
      </div>
      {error&&<p role="alert" className="mb-3 rounded-lg border border-[#e4c7a3] dark:border-[#3b5143] bg-[#fff7e9] dark:bg-[#342c1d] px-3 py-2 text-xs text-[#805525] dark:text-red-300 sm:mb-4 sm:px-4 sm:py-3 sm:text-sm">{error}</p>}
      {unavailable?<Link to="/play" className="inline-flex rounded-lg bg-green-800 px-5 py-3 font-extrabold text-white">Back to game setup</Link>:!lobby||!match?<div className="grid min-h-60 place-items-center text-green-800 dark:text-green-200"><span role="status" className="inline-flex items-center gap-2 text-sm"><LoaderCircle className="animate-spin"/>Opening the game board…</span></div>:<>
        <section aria-label="Current turn" className="mb-2 flex min-w-0 items-center justify-between gap-3 rounded-xl bg-[#08632a] px-3 py-2 text-[#fffee9] lg:hidden">
          <div className="min-w-0"><h2 className="truncate text-xs font-black">{turnLabel}</h2><p className="mt-0.5 text-[10px] break-words">{match.phase==='finished'?winnerLabel:`${lobby.players.length}/${lobby.settings.players} players · ${match.bagRemaining} tiles left`}</p></div>
          {match.phase==='playing'?<div className="flex shrink-0 flex-col items-end gap-1.5"><div className={`flex items-center gap-1.5 ${timerWarning}`}><Clock3 size={18}/><span role="timer" aria-label="Time remaining this turn" className="text-xl leading-none font-black tabular-nums">{time}</span></div><PassTurnButton disabled={!ownTurn||Boolean(busy)} onPass={()=>action('pass')} className="inline-flex min-h-6 min-w-16"/></div>:match.phase==='waiting'&&host?<button type="button" disabled={lobby.players.length<2||Boolean(busy)} onClick={()=>action('start')} className="min-h-8 shrink-0 rounded-md bg-[#fff7d9] dark:bg-[#233b29] px-3 text-[11px] font-black text-[#155c26] dark:text-[#bce9bb] disabled:opacity-50">{busy==='start'?'Starting…':'Start match'}</button>:null}
        </section>
        <div className="grid min-w-0 items-start gap-2.5 sm:gap-5 lg:grid-cols-[1.53fr_1fr]">
          <div className="min-w-0">
            <section aria-label="Game board and your tiles" className="min-w-0 rounded-xl border border-[#ddc9b0] dark:border-[#3b5143] bg-white/50 dark:bg-[#17251d] px-2 pt-2 pb-2.5 shadow-[0_2px_4px_#77532d10] sm:rounded-[17px] sm:px-5 sm:pt-3 sm:pb-4">
              <MatchBoard board={match.board} placements={placements} rack={match.rack} canPlace={Boolean(canDraft)} invalidTileIds={outlinedTileIds} validTileIds={preview?.valid?placements.map(tile=>tile.tileId):[]} playerColors={match.colors} playerNames={match.names} onPlace={place} onRecall={returnTile}/>
              <div className="my-2 flex flex-wrap justify-center gap-x-2 gap-y-1 text-[8px] font-semibold text-[#49616b] dark:text-[#e0e9df] sm:mt-3 sm:mb-4 sm:gap-x-5 sm:gap-y-2 sm:text-[11px]">
                {[['TW','Triple word','3× word'],['DW','Double word','2× word'],['TL','Triple letter','3× letter'],['DL','Double letter','2× letter']].map(([bonus,label,short])=><span key={bonus} title={label} className="flex items-center gap-1 sm:gap-1.5"><span className={`rounded px-1 py-0.5 text-[7px] font-black text-[#173c35] dark:text-[#bce9bb] sm:px-1.5 sm:text-[10px] ${premiumColors[bonus as keyof typeof premiumColors]}`}>{bonus}</span><span className="sm:hidden">{short}</span><span className="hidden sm:inline">{label}</span></span>)}
              </div>
              <TurnNotice phase={match.phase} ownTurn={ownTurn} playerName={currentPlayer?.name.split(' ')[0]||'Player'} onResults={()=>setResultsDismissed(false)}/>
              <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-2 gap-y-1.5 border-t border-[#e3d9c8] dark:border-[#3b5143] py-2 sm:flex sm:flex-wrap sm:justify-between sm:gap-3 sm:py-3">
                <h2 className="text-[11px] font-black text-[#105727] dark:text-[#bce9bb] sm:text-sm">Your tiles{ownColor&&<span role="img" aria-label={`Your played tile color: ${ownColor}`} title="Your played tile color" style={{backgroundColor:ownColor}} className="ml-1.5 inline-block size-2.5 rounded-full border border-black/20 align-middle"/>}<span className="ml-1.5 text-[8px] font-semibold text-[#607986] dark:text-[#aab8aa] sm:text-[10px]">Drag to arrange</span></h2>
                <LetterRack className="col-span-2 row-start-2 justify-center sm:justify-start" tiles={personalRack.filter(tile=>!placements.some(placement=>placement.tileId===tile.id))} selected={selected} disabled={Boolean(busy)||match.phase==='finished'} onSelect={id=>{if(canDraft)setSelected(id);}} onPlace={place} onReturn={returnTile}/>
                <div className="col-start-2 row-start-1 flex gap-1.5 sm:gap-2">
                  <button type="button" disabled={Boolean(busy)||placements.length>0||match.phase==='finished'} onClick={()=>action('shuffle')} className="inline-flex min-h-7 items-center gap-1 rounded-md border border-[#b8c6c7] dark:border-[#3b5143] bg-white/80 dark:bg-[#17251d] px-2 text-[10px] font-extrabold text-[#354a51] dark:text-[#e0e9df] hover:bg-green-50 hover:dark:bg-[#233b29] disabled:opacity-40 sm:min-h-8 sm:gap-1.5 sm:px-2.5 sm:text-sm"><Shuffle className="size-3 sm:size-3.5"/>Shuffle</button>
                </div>
              </div>
              <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 border-t border-[#e3d9c8] dark:border-[#3b5143] pt-2 sm:flex sm:flex-wrap sm:justify-between sm:gap-3 sm:pt-3">
                <div className="min-w-0 sm:max-w-[265px]"><p className="text-[10px] font-black text-[#11552a] dark:text-[#bce9bb] sm:text-sm">{ownTurn?'Move':'Draft'} score: {moveScore} pts</p><p role="status" aria-live="polite" className={`mt-0.5 text-[9px] leading-tight sm:text-xs ${preview?.invalidWords.length?'text-red-700 dark:text-red-300':preview?.valid?'text-green-700 dark:text-green-300':'text-[#607986] dark:text-[#aab8aa]'}`}>{match.phase==='playing'?moveHint:match.phase==='waiting'?'Waiting for the host to start.':'The match has finished.'}</p></div>
                <div className="flex gap-1 sm:flex-wrap sm:gap-2">
                  {placements.length>0&&<button type="button" disabled={Boolean(busy)} onClick={()=>{setPlacements([]);setSelected(null);setError('');}} className="min-h-8 rounded-md border border-stone-300 dark:border-[#3b5143] px-2 text-[10px] font-bold text-stone-600 dark:text-stone-400 sm:py-2 sm:text-sm">Recall</button>}
                  <button type="button" disabled={!ownTurn||Boolean(busy)||!placements.length} onClick={()=>action('play')} className="inline-flex min-h-8 items-center gap-1 rounded-md bg-[#197130] px-3 text-[10px] font-extrabold text-white disabled:bg-[#a5c4a2] disabled:dark:bg-[#34523b] sm:min-h-9 sm:gap-2 sm:px-5 sm:text-sm">{busy==='play'&&<LoaderCircle size={12} className="animate-spin"/>}Play word</button>
                </div>
              </div>
            </section>
            <div className="mt-2 flex gap-2 lg:hidden">
              <button type="button" aria-expanded={showDetails} aria-controls="match-details" onClick={()=>setShowDetails(value=>!value)} className={`flex min-h-8 flex-1 items-center justify-center gap-1.5 rounded-lg border px-2 text-[11px] font-extrabold ${showDetails?'border-green-700 dark:border-green-500 bg-green-100 dark:bg-[#233b29] text-green-900 dark:text-green-200':'border-[#d6cbb9] dark:border-[#3b5143] bg-white/60 dark:bg-[#17251d] text-[#46604a] dark:text-[#bce9bb]'}`}><UsersRound size={14}/>{showDetails?'Hide players & moves':'Players & moves'}</button>
              {match.phase==='playing'&&lobby.chat&&<button type="button" aria-expanded={showChat} aria-controls="match-chat" onClick={()=>setShowChat(value=>!value)} className={`flex min-h-8 flex-1 items-center justify-center gap-1.5 rounded-lg border px-2 text-[11px] font-extrabold ${showChat?'border-green-700 dark:border-green-500 bg-green-100 dark:bg-[#233b29] text-green-900 dark:text-green-200':'border-[#d6cbb9] dark:border-[#3b5143] bg-white/60 dark:bg-[#17251d] text-[#46604a] dark:text-[#bce9bb]'}`}><MessageCircle size={14}/>{showChat?'Hide chat':'Game chat'}<span className="rounded-full bg-green-100 dark:bg-[#233b29] px-1.5 text-[9px] text-green-900 dark:text-green-200">{lobby.chat.messages.length}</span></button>}
            </div>
          </div>
          <aside className="min-w-0 space-y-3 sm:space-y-4">
            <section id="match-details" aria-label="Match status" className={`${showDetails?'block':'hidden'} rounded-xl border border-[#0b7430] bg-[radial-gradient(ellipse_at_60%_25%,#13773855,transparent),linear-gradient(125deg,#0a692b,#005426)] px-4 pt-3 pb-4 text-[#fffee9] shadow-sm sm:rounded-[17px] sm:px-6 sm:pb-6 lg:block`}>
              <div className="flex items-center justify-between gap-3"><h2 title={turnLabel} className="min-w-0 flex-1 truncate text-lg font-black sm:text-2xl">{turnLabel}</h2>{match.phase==='playing'&&<PassTurnButton disabled={!ownTurn||Boolean(busy)} onPass={()=>action('pass')} className="hidden min-h-8 min-w-20 lg:inline-flex"/>}</div>
              <div className={`mt-2 flex items-center gap-3 sm:gap-4 ${timerWarning}`}><Clock3 className="size-6 sm:size-[33px]" strokeWidth={1.7}/><div><p role="timer" aria-label={urgent?'Turn timer: ten seconds or less remaining':'Turn timer'} className="text-2xl leading-tight font-black tabular-nums sm:text-3xl">{match.phase==='playing'?time:match.phase==='waiting'?`${lobby.players.length} / ${lobby.settings.players}`:'Game over'}</p><p className="text-[10px] font-bold sm:text-xs">{match.phase==='playing'?'Time remaining this turn':match.phase==='waiting'?'Players in the lobby':'Thanks for playing!'}</p></div></div>
              {match.phase==='waiting'&&<div className="mt-3 sm:mt-4">{host?<><button type="button" disabled={lobby.players.length<2||Boolean(busy)} onClick={()=>action('start')} className="min-h-9 w-full rounded-lg bg-[#fff7d9] dark:bg-[#233b29] px-4 text-sm font-black text-[#155c26] dark:text-[#bce9bb] disabled:opacity-50 sm:min-h-10 sm:text-base">{busy==='start'?'Starting…':'Start match'}</button><p className="mt-2 text-[11px] sm:text-xs">Start with at least two players. Wait for your friends before starting; joining closes once play begins.</p></>:<p className="rounded-lg bg-white/10 dark:bg-[#17251d] p-3 text-xs font-semibold sm:text-sm">Waiting for the host to start. Share the code to invite your friends.</p>}</div>}
              {match.phase==='finished'&&<p className="mt-3 rounded-lg bg-[#fff7d9] dark:bg-[#233b29] p-3 text-sm font-black text-green-900 dark:text-green-200">{winnerLabel}</p>}
              <h3 className="mt-4 mb-2 text-sm font-black sm:mt-5 sm:text-base">Players</h3>
              <ol className="space-y-0.5">{lobby.players.map(player=><li key={player.uid} className={`flex items-center gap-2 border-b border-[#75a783] dark:border-[#3b5143] px-2 py-1.5 text-xs font-bold sm:gap-3 sm:text-sm ${match.currentUid===player.uid?'rounded-lg border-0 bg-[#fff7d9] dark:bg-[#233b29] text-[#145428] dark:text-[#bce9bb]':''}`}>
                <span style={match.colors[player.uid]?{backgroundColor:match.colors[player.uid],color:playerColorInk(match.colors[player.uid])}:undefined} className="grid size-6 shrink-0 place-items-center rounded-full bg-green-700 text-sm font-extrabold text-white sm:size-7 sm:text-lg">{player.name.charAt(0).toUpperCase()}</span>
                <span className="min-w-0 flex-1 truncate" title={player.name}>{player.uid===user.uid?'You':player.name.split(' ')[0]}</span><span className="whitespace-nowrap font-black">{match.scores[player.uid]??0} pts</span>
                {match.currentUid===player.uid?<span className="rounded-lg bg-[#d6eab3] dark:bg-[#233b29] px-2 py-1 text-[10px] font-black">{ownTurn?'Your turn':'Playing'}</span>:nextUid===player.uid&&match.phase==='playing'?<span className="rounded-lg bg-white/25 dark:bg-[#17251d] px-2 py-1 text-[10px] font-black">Up next</span>:null}
              </li>)}</ol>
              <div className="mt-4 flex items-center gap-3 border-y border-[#c6dac6] dark:border-[#3b5143] py-3 sm:mt-5 sm:gap-5 sm:py-4"><LockKeyhole className="size-6 sm:size-8" strokeWidth={1.6}/><div><p className="text-base font-black sm:text-xl">{match.bagRemaining} tiles left</p><p className="text-xs sm:text-sm">In the bag</p></div></div>
              <h3 className="mt-3 text-sm font-black sm:text-base">Recent moves</h3>
              <ul className="mt-1 space-y-0.5">{match.moves.slice(0,4).map(move=><li key={move.id} className="flex items-start justify-between gap-3 border-b border-[#75a783] dark:border-[#3b5143] py-1.5 text-xs font-semibold sm:text-sm"><span className="min-w-0 break-words">{move.uid===user.uid?'You':move.name.split(' ')[0]} {move.kind==='play'?<>played <button type="button" onClick={()=>setWordPopup({move,automatic:false})} className="font-black underline decoration-white/40 underline-offset-2">{move.words.map(word=>word.word).join(', ')}</button></>:move.kind==='pass'?'passed':move.kind==='timeout'?'ran out of time':move.kind==='start'?'started the match':'left the match'}</span>{move.kind==='play'&&<span className="shrink-0">+{move.points} pts</span>}</li>)}</ul>
              {!match.moves.length&&<p className="mt-2 text-xs text-[#d4e6ce] sm:text-sm">Your first word starts here.</p>}
            </section>
            {match.phase==='playing'&&lobby.chat&&<div id="match-chat" className={showChat?'block':'hidden lg:block'}><GameChat key={code} code={code} uid={user.uid} snapshot={lobby.chat} expanded={showChat}/></div>}
            <section className="hidden rounded-[17px] border border-[#ddc9b0] dark:border-[#3b5143] bg-white/45 dark:bg-[#17251d] p-5 shadow-sm lg:block"><h2 className="text-lg font-black text-[#15592a] dark:text-[#bce9bb]">Scoring guide</h2><p className="mt-1 text-sm leading-relaxed text-[#607986] dark:text-[#aab8aa]">Small tile numbers show letter points.<br/>DL / TL multiply letters. DW / TW multiply words.<br/>Use all seven tiles for a 50-point bonus.</p></section>
          </aside>
        </div>
        <span role="status" className="sr-only">{urgent?'Ten seconds or less remain in this turn.':''}</span>
      </>}
    </main>
    {match?.phase==='finished'&&!resultsDismissed&&<MatchResultsDialog standings={finalStandings(match)} uid={user.uid} busy={Boolean(busy)} error={rematchError} onPlayAgain={playAgain} onHome={()=>navigate('/play')} onViewBoard={()=>setResultsDismissed(true)}/>}
    {wordPopup&&<WordMeaningPopup key={wordPopup.move.id} move={wordPopup.move} automatic={wordPopup.automatic} onClose={dismissWordPopup}/>}
    {blank&&<Modal title="Choose your blank tile’s letter" onClose={()=>setBlank(null)}><div className="grid grid-cols-7 gap-2">{[...'ABCDEFGHIJKLMNOPQRSTUVWXYZ',...(lobby?.settings.language==='Filipino'?['Ñ']:[])].map(letter=><button type="button" key={letter} onClick={()=>{setPlacements(previous=>[...previous,{...blank,letter}]);setBlank(null);setSelected(null);}} className="grid size-9 place-items-center rounded border border-[#d6bf7c] dark:border-[#3b5143] bg-[#fff4ca] dark:bg-[#49212c] text-lg font-black text-forest">{letter}</button>)}</div><p className="mt-4 text-sm">Blank tiles are worth zero points.</p></Modal>}
    {dialog&&<Modal title={dialog==='account'?'Your account':'How to play'} onClose={()=>setDialog(null)}>{dialog==='account'?<><p className="font-bold text-forest">{user.firstName} {user.lastName}</p><p className="text-sm">@{user.username}</p><button type="button" onClick={()=>{setDialog(null);host?setConfirmClose(true):leave();}} className="mt-5 inline-flex items-center gap-2 rounded-lg border border-stone-300 dark:border-[#3b5143] px-4 py-2 font-bold"><LogOut size={18}/>{host?'End game':'Leave game'}</button></>:<div className="space-y-3 text-sm"><p>Select a rack tile, then an empty square, or drag it onto the board. Before playing, drag any pending tile to another empty square or back to your rack. You can also tap a pending tile to return it.</p><p>The first word covers the center. Later words connect to existing tiles in one row or column. Every formed word must be active in the {lobby?.settings.language||'selected'} dictionary. Red outlines appear automatically when a formed word is missing from that dictionary.</p><p>A chime and vibration announce your turn where supported. Interact with the page to enable audio. Use the speaker button to mute or enable alerts.</p><p>Shuffle randomizes your rack. Pass advances the turn. Two consecutive passes per player end the match.</p><p>DL / TL multiply letters. DW / TW multiply words. Using all seven tiles adds 50 points.</p></div>}</Modal>}
    {confirmClose&&<Modal title="End this game for everyone?" onClose={()=>{if(!busy)setConfirmClose(false);}}><p>All players will return to the game setup page. This room will close and the current match cannot continue.</p><div className="mt-6 flex gap-3"><button type="button" disabled={Boolean(busy)} onClick={()=>setConfirmClose(false)} className="min-h-11 flex-1 rounded-lg border border-stone-300 dark:border-[#3b5143] font-bold">Keep playing</button><button type="button" disabled={Boolean(busy)} onClick={endGame} className="min-h-11 flex-1 rounded-lg bg-[#a33e2d] font-extrabold text-white">{busy==='end'?'Ending...':'End game'}</button></div></Modal>}
  </div>;
}

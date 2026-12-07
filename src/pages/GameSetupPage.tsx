import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Check, ChevronDown, Clock3, Copy, Globe2, Hash, LoaderCircle, LockKeyhole, LogOut, Settings2, UsersRound } from 'lucide-react';
import type { AuthUser } from '../../shared/auth';
import { isAdminRole } from '../../shared/admin';
import { authRequest, useAuth } from '../auth';
import Logo from '../components/Logo';
import ThemeToggle from '../components/ThemeToggle';
import GameBoard from '../components/GameBoard';
import Modal from '../components/Modal';
import { primaryButton } from '../ui';
import { gameRequest } from '../games-api';
import type { GameLobby, GameSettings } from '../../shared/games';

const defaultSettings: GameSettings = { language: 'English', players: 4, timer: 60, privateGame: true };
const timerOptions = [{ value: 30, label: '30 sec' }, { value: 60, label: '1 min' }, { value: 120, label: '2 min' }, { value: 0, label: 'No timer' }];
function loadSettings(uid: number): GameSettings {
  try {
    const saved = JSON.parse(localStorage.getItem(`scrabbai.game-settings.v1.${uid}`) || 'null') as GameSettings | null;
    if (saved && [2, 3, 4].includes(saved.players) && [0, 30, 60, 120].includes(saved.timer) && typeof saved.privateGame === 'boolean') return { ...saved, language: saved.language === 'Filipino' ? 'Filipino' : 'English' };
  } catch { /* Device storage is optional. */ }
  return defaultSettings;
}

function Choices({ name, value, options, onChange }: { name: string; value: number; options: { value: number; label: string }[]; onChange: (value: number) => void }) {
  return <fieldset className="flex flex-wrap gap-1.5"><legend className="sr-only">{name}</legend>{options.map(option => <label key={option.value} className="relative cursor-pointer">
    <input type="radio" className="peer sr-only" name={name} value={option.value} checked={value === option.value} onChange={() => onChange(option.value)} />
    <span className="inline-flex min-h-9 items-center justify-center gap-1 rounded-lg border border-[#b4b9b8] dark:border-[#3b5143] bg-linear-to-b from-white/80 dark:from-[#233b29] to-stone-100/40 dark:to-[#192b20] px-3 text-sm font-bold text-[#171c18] dark:text-[#bce9bb] transition peer-checked:border-[#377e27] peer-checked:from-[#f3fbdf] peer-checked:dark:from-[#233b29] peer-checked:to-[#e7f3d1] peer-checked:dark:to-[#192b20] peer-checked:text-[#0d481b] peer-checked:dark:text-[#bce9bb] peer-focus-visible:outline-3 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-green-700 hover:border-green-700 hover:dark:border-green-500">{option.label}{value === option.value && <Check size={15} strokeWidth={2.6} aria-hidden="true" />}</span>
  </label>)}</fieldset>;
}

export default function GameSetupPage({ user }: { user: AuthUser }) {
  const { setUser } = useAuth();
  const navigate = useNavigate();
  const [settings, setSettings] = useState(() => loadSettings(user.uid));
  const [dialog, setDialog] = useState<'account' | 'settings' | 'help' | null>(null);
  const [loggingOut, setLoggingOut] = useState(false);
  const [error, setError] = useState('');
  const [code, setCode] = useState(''); const [preparing, setPreparing] = useState(true); const [codeError, setCodeError] = useState('');
  const [copied, setCopied] = useState(false); const [creating, setCreating] = useState(false); const [gameError, setGameError] = useState('');
  const [joinCode, setJoinCode] = useState(''); const [joining, setJoining] = useState(false); const [joinError, setJoinError] = useState('');
  const prepare = useCallback(async (signal?: AbortSignal) => {
    setPreparing(true); setCodeError('');
    try { const result = await gameRequest<{ code: string }>('/prepare', 'POST', {}, signal); if (!signal?.aborted) { setCode(result.code); setCopied(false); } }
    catch (cause) { if (!signal?.aborted) setCodeError(cause instanceof Error ? cause.message : 'Could not generate a game code.'); }
    finally { if (!signal?.aborted) setPreparing(false); }
  }, []);
  useEffect(() => { const controller = new AbortController(); void prepare(controller.signal); return () => controller.abort(); }, [prepare]);
  async function copyCode() {
    try { await navigator.clipboard.writeText(code); setCopied(true); }
    catch { setCodeError('Select the code and copy it to share.'); }
  }
  async function createGame() {
    if (!code || creating) return; setCreating(true); setGameError('');
    try { const response = await gameRequest<{ lobby: GameLobby }>('', 'POST', { code, settings }); navigate(`/play/lobby/${response.lobby.code}`); }
    catch (cause) { setGameError(cause instanceof Error ? cause.message : 'The game could not be created.'); }
    finally { setCreating(false); }
  }
  async function joinGame(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (joining) return; setJoining(true); setJoinError('');
    try { const response = await gameRequest<{ lobby: GameLobby }>('/join', 'POST', { code: joinCode }); navigate(`/play/lobby/${response.lobby.code}`); }
    catch (cause) { setJoinError(cause instanceof Error ? cause.message : 'The game could not be joined.'); }
    finally { setJoining(false); }
  }
  const initial = (user.firstName || user.username).charAt(0).toUpperCase();
  useEffect(() => {
    try { localStorage.setItem(`scrabbai.game-settings.v1.${user.uid}`, JSON.stringify(settings)); } catch { /* Optional preferences. */ }
  }, [settings, user.uid]);
  async function logout() {
    setLoggingOut(true); setError('');
    try { await authRequest('logout'); setUser(null); navigate('/login', { replace: true }); }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'Please try logging out again.'); }
    finally { setLoggingOut(false); }
  }
  return <div className="min-h-svh bg-[radial-gradient(ellipse_at_50%_35%,#fffdf9,#fbf6ed)] dark:bg-[radial-gradient(ellipse_at_50%_35%,#192b20,#0d1711)]">
    <header className="flex min-h-14 items-center justify-between gap-2 border-b border-[#e7ded2] dark:border-[#3b5143] bg-[#fffaf3]/90 dark:bg-[#17251d] px-3 py-2 shadow-[0_2px_5px_#533b1d08] sm:min-h-[72px] sm:gap-3 sm:px-10 sm:py-3 lg:px-12">
      <div className="flex items-center gap-5 sm:gap-10 lg:gap-12">
        <Link to="/play" aria-label="Scrabbai home"><span className="sm:hidden"><Logo compact small/></span><span className="hidden sm:inline-flex"><Logo compact/></span></Link>
        <nav aria-label="Main navigation" className="hidden items-center gap-3 sm:flex sm:gap-7">
          <Link to="/play" aria-current="page" className="rounded-lg border border-[#347f28] bg-linear-to-b from-[#228a21] to-[#086013] px-4 py-1 text-base font-extrabold text-[#fffdec] shadow-sm">Play</Link>
          <button type="button" onClick={() => setDialog('help')} className="hidden text-base font-extrabold text-[#405c4a] dark:text-[#bce9bb] hover:text-green-800 hover:dark:text-green-200 md:block">How to play</button>
        </nav>
      </div>
      <div className="flex items-center gap-2 sm:gap-3 lg:gap-6">
        <ThemeToggle/>
        <button type="button" aria-label="Settings" onClick={() => setDialog('settings')} className="grid size-9 place-items-center rounded-lg text-[#455451] dark:text-[#bce9bb] hover:bg-green-900/5 hover:dark:bg-white/10"><Settings2 size={27} strokeWidth={1.7} /></button>
        <span className="hidden h-9 w-px bg-[#cfcac1] dark:bg-[#17251d] sm:block" aria-hidden="true" />
        <button type="button" aria-label={`Account: ${user.firstName || user.username}`} onClick={() => setDialog('account')} className="flex items-center gap-3 rounded-lg text-base font-extrabold text-[#455451] dark:text-[#bce9bb]">
          <span className="grid size-9 place-items-center rounded-full bg-linear-to-br from-[#3b9c2c] to-[#0b6918] text-2xl font-bold text-[#fffdec] shadow-[inset_1px_1px_3px_#ffffff30]">{initial}</span><span className="hidden sm:inline">You</span>
        </button>
      </div>
    </header>
    <main className="mx-auto max-w-[1100px] px-5 pt-10 pb-16 sm:px-6 lg:pt-[76px]">
      <div className="mb-8 flex flex-col justify-between gap-5 sm:flex-row sm:items-center">
        <div><h1 className="text-[30px] leading-tight font-black tracking-[-.6px] text-[#105c27] dark:text-[#bce9bb] sm:text-[34px]">Set up your game</h1><p className="mt-0.5 text-lg font-semibold text-[#4b575c] dark:text-[#e0e9df]">Choose your settings, then invite your friends.</p></div>
        <ol aria-label="Game creation progress" className="flex items-center gap-2.5 text-sm font-extrabold">
          <li aria-current="step" className="flex items-center gap-3 rounded-full border border-[#6eaf52] dark:border-[#3b5143] bg-linear-to-b from-[#fbffe9] dark:from-[#233b29] to-[#e9f5d2] dark:to-[#192b20] px-3 py-1 text-[#12451d] dark:text-[#bce9bb]"><span className="grid size-6 place-items-center rounded-full bg-[#227a1e] text-white">1</span>Game setup</li>
          <li className="h-px w-8 bg-[#8f9a94]" aria-hidden="true" />
          <li className="flex items-center gap-3 rounded-full border border-[#c2c6c2] dark:border-[#3b5143] px-3 py-1 text-[#646a6b] dark:text-[#aab8aa]"><span className="grid size-6 place-items-center rounded-full bg-[#a1a5a2] text-white">2</span>Lobby</li>
        </ol>
      </div>
      <div className="grid items-stretch gap-5 lg:grid-cols-[1.78fr_1fr]">
        <section aria-label="Game settings" className="rounded-[18px] border border-[#d7c5b0] dark:border-[#3b5143] bg-white/55 dark:bg-[#17251d] px-5 py-3 shadow-[0_3px_6px_#85623d10] sm:px-8">
          <div className="grid min-h-[103px] grid-cols-[36px_1fr] items-center gap-x-5 gap-y-3 border-b border-[#dcd8d1] dark:border-[#3b5143] py-5 sm:grid-cols-[38px_1fr_auto]">
            <Globe2 size={31} strokeWidth={1.6} aria-hidden="true" className="self-start text-[#185f24] dark:text-[#bce9bb] sm:self-center" />
            <div><label className="text-lg font-black text-[#10551e] dark:text-[#bce9bb]" htmlFor="language">Game language</label><p className="text-sm font-semibold text-[#505b61] dark:text-[#e0e9df]">Sets the dictionary and letter tiles.</p></div>
            <div className="col-start-2 sm:col-start-auto"><div className="relative"><Globe2 size={22} className="pointer-events-none absolute top-2 left-3 text-[#505b61] dark:text-[#e0e9df]" aria-hidden="true" /><select id="language" value={settings.language} onChange={event => setSettings(previous => ({ ...previous, language: event.target.value as GameSettings['language'] }))} className="h-9 w-full appearance-none rounded-lg border border-[#b4b9b8] dark:border-[#3b5143] bg-white/30 dark:bg-[#17251d] pr-9 pl-12 text-base font-extrabold text-[#171c18] dark:text-[#bce9bb] sm:w-[240px]"><option>English</option><option>Filipino</option></select><ChevronDown size={18} className="pointer-events-none absolute top-2.5 right-3 text-[#505b61] dark:text-[#e0e9df]" /></div><p className="mt-1 text-center text-sm font-semibold text-[#505b61] dark:text-[#e0e9df]">Uses the {settings.language} dictionary</p></div>
          </div>
          <div className="grid min-h-[91px] grid-cols-[36px_1fr] items-center gap-x-5 gap-y-3 border-b border-[#dcd8d1] dark:border-[#3b5143] py-5 sm:grid-cols-[38px_1fr_auto]">
            <UsersRound size={31} strokeWidth={1.6} aria-hidden="true" className="text-[#185f24] dark:text-[#bce9bb]" />
            <div><h2 className="text-lg font-black text-[#10551e] dark:text-[#bce9bb]">Number of players</h2><p className="text-sm font-semibold text-[#505b61] dark:text-[#e0e9df]">Play with 2–4 people.</p></div>
            <div className="col-start-2 sm:col-start-auto"><Choices name="Number of players" value={settings.players} options={[2, 3, 4].map(value => ({ value, label: `${value} players` }))} onChange={players => setSettings(previous => ({ ...previous, players }))} /></div>
          </div>
          <div className="grid min-h-[91px] grid-cols-[36px_1fr] items-center gap-x-5 gap-y-3 border-b border-[#dcd8d1] dark:border-[#3b5143] py-5 sm:grid-cols-[38px_1fr_auto]">
            <Clock3 size={31} strokeWidth={1.6} aria-hidden="true" className="text-[#185f24] dark:text-[#bce9bb]" />
            <div><h2 className="text-lg font-black text-[#10551e] dark:text-[#bce9bb]">Turn timer</h2><p className="text-sm font-semibold text-[#505b61] dark:text-[#e0e9df]">Time allowed for each turn.</p></div>
            <div className="col-start-2 sm:col-start-auto"><Choices name="Turn timer" value={settings.timer} options={timerOptions} onChange={timer => setSettings(previous => ({ ...previous, timer }))} /></div>
          </div>
          <div className="grid min-h-[85px] grid-cols-[36px_1fr_auto] items-center gap-5 py-5 sm:grid-cols-[38px_1fr_auto]">
            <LockKeyhole size={31} strokeWidth={1.6} aria-hidden="true" className="text-[#185f24] dark:text-[#bce9bb]" />
            <div><h2 id="privacy-label" className="text-lg font-black text-[#10551e] dark:text-[#bce9bb]">Private game</h2><p id="privacy-help" className="text-sm font-semibold text-[#505b61] dark:text-[#e0e9df]">Share your game code with friends to join.</p></div>
            <button type="button" role="switch" aria-checked={settings.privateGame} aria-labelledby="privacy-label" aria-describedby="privacy-help" onClick={() => setSettings(previous => ({ ...previous, privateGame: !previous.privateGame }))} className={`relative h-7 w-[52px] shrink-0 rounded-full border transition ${settings.privateGame ? 'border-[#1b8a15] bg-[#23971b]' : 'border-stone-400 dark:border-[#3b5143] bg-stone-400'}`}><span className={`absolute top-[2px] size-[22px] rounded-full bg-[#fffef8] dark:bg-[#17251d] shadow-sm transition-transform ${settings.privateGame ? 'translate-x-[24px]' : 'translate-x-[2px]'} left-0`} /></button>
          </div>
          {settings.privateGame && <div className="grid min-h-[95px] grid-cols-[36px_1fr] items-center gap-x-5 gap-y-3 border-t border-[#dcd8d1] dark:border-[#3b5143] py-5 sm:grid-cols-[38px_1fr_auto]">
            <Hash size={29} strokeWidth={1.7} className="text-[#185f24] dark:text-[#bce9bb]" aria-hidden="true" />
            <div><h2 className="text-lg font-black text-[#10551e] dark:text-[#bce9bb]">Game code</h2><p className="text-sm font-semibold text-[#505b61] dark:text-[#e0e9df]">Create the game, then share this code.</p></div>
            <div className="col-start-2 sm:col-start-auto"><div className="flex items-center gap-2"><output aria-label="Your game code" aria-live="polite" className="rounded-lg border border-[#a6bd94] dark:border-[#3b5143] bg-[#f2f8e7] dark:bg-[#233b29] px-3 py-2 font-mono text-xl font-bold tracking-[.2em] text-[#13551e] dark:text-[#bce9bb] select-all">{preparing ? '······' : code || '------'}</output><button type="button" aria-label={copied ? 'Code copied' : 'Copy game code'} disabled={!code || preparing} onClick={copyCode} className="grid size-9 place-items-center rounded-lg text-green-800 dark:text-green-200 hover:bg-green-100 hover:dark:bg-[#233b29] disabled:opacity-40">{copied ? <Check size={20} /> : <Copy size={19} />}</button></div>{codeError && <p role="alert" className="mt-2 max-w-60 text-sm text-red-700 dark:text-red-300">{codeError}</p>}</div>
          </div>}
        </section>
        <aside aria-labelledby="summary-title" className="rounded-[17px] border border-[#127036] bg-[radial-gradient(ellipse_at_60%_25%,#136c2a66,transparent),linear-gradient(125deg,#0d682e,#005325)] px-7 pt-3 pb-6 text-[#fffbe8] shadow-[0_3px_5px_#70522e18]">
          <h2 id="summary-title" className="text-2xl font-black">Your game</h2>
          <div className="mt-3 mb-4 flex w-full min-w-0 items-center justify-center"><GameBoard mini /></div>
          <dl className="text-sm font-bold" aria-live="polite" aria-atomic="true">
            {[['Language', settings.language], ['Players', `${settings.players} players`], ['Timer', settings.timer === 0 ? 'No timer' : `${settings.timer < 60 ? `${settings.timer} sec` : `${settings.timer / 60} min`} / turn`], ['Access', settings.privateGame ? 'Private' : 'Public']].map(([label, value]) => <div key={label} className="flex items-center justify-between gap-4 border-b border-[#c9d9bc80] dark:border-[#3b5143] py-1 last:border-0"><dt className="font-semibold">{label}</dt><dd className="text-right font-extrabold">{value}</dd></div>)}
          </dl>
          <button type="button" onClick={createGame} disabled={!code || preparing || creating} className="mt-6 flex min-h-10 w-full items-center justify-center gap-2 rounded-lg border border-[#fff9da] dark:border-[#3b5143] bg-linear-to-br from-[#fff9e6] dark:from-[#233b29] to-[#f9edcc] dark:to-[#192b20] px-4 py-1.5 text-lg font-black text-[#104b1e] dark:text-[#bce9bb] shadow-sm hover:from-white hover:dark:from-[#233b29] hover:to-[#fff4cf] hover:dark:to-[#192b20] disabled:opacity-60">{creating && <LoaderCircle size={19} className="animate-spin" />}{creating ? 'Creating…' : 'Create game'}</button>
          {(gameError || (!settings.privateGame && codeError)) && <p role="alert" className="mt-3 text-sm text-[#fff1d9]">{gameError || codeError}</p>}
          {(gameError || codeError) && <button type="button" disabled={preparing || creating} onClick={() => prepare()} className="mt-2 text-sm font-bold underline underline-offset-3">Refresh game code</button>}
          <p className="mt-2 text-center text-sm font-semibold">Invite friends in the lobby.</p>
        </aside>
      </div>
      <section aria-labelledby="join-game-title" className="mt-6 rounded-2xl border border-[#d7c5b0] dark:border-[#3b5143] bg-white/55 dark:bg-[#17251d] p-6 shadow-sm"><div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center"><div><h2 id="join-game-title" className="text-xl font-black text-[#10551e] dark:text-[#bce9bb]">Have a game code?</h2><p className="mt-1 text-sm font-semibold text-[#505b61] dark:text-[#e0e9df]">Join a friend’s game. Up to four players, including the host.</p></div><form onSubmit={joinGame} className="flex flex-wrap gap-3"><label htmlFor="join-code" className="sr-only">Six-character game code</label><input id="join-code" value={joinCode} onChange={event => { setJoinCode(event.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0,6)); setJoinError(''); }} placeholder="ABC123" autoComplete="off" autoCapitalize="characters" spellCheck={false} minLength={6} maxLength={6} pattern="[A-Za-z0-9]{6}" required className="h-11 w-40 rounded-lg border border-[#a7b5a4] dark:border-[#3b5143] bg-white/60 dark:bg-[#17251d] px-4 font-mono text-lg font-bold tracking-[.15em] text-forest uppercase outline-none focus:ring-2 focus:ring-green-700/20" /><button type="submit" disabled={joining || joinCode.length !== 6} className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-[#176a2a] px-5 font-extrabold text-[#fffbea] hover:bg-green-900 disabled:opacity-50">{joining && <LoaderCircle size={18} className="animate-spin" />}{joining ? 'Joining…' : 'Join game'}</button></form></div>{joinError && <p role="alert" className="mt-3 text-sm text-red-700 dark:text-red-300">{joinError}</p>}</section>
    </main>
    {dialog && <Modal title={dialog === 'account' ? 'Your account' : dialog === 'settings' ? 'Your preferences' : 'A little friendly wordplay.'} onClose={() => { setDialog(null); setError(''); }}>
      {dialog === 'account' ? <><p className="font-bold text-forest">{[user.firstName, user.middleName, user.lastName].filter(Boolean).join(' ') || user.username}</p><p className="mt-1">@{user.username} · {user.role}</p>{isAdminRole(user.role) && <Link to="/admin/users" className="mt-5 block rounded-lg border border-green-700 dark:border-green-500 px-4 py-2 text-center font-extrabold text-green-800 dark:text-green-200 hover:bg-green-50 hover:dark:bg-[#233b29]">Open admin panel</Link>}{error && <p role="alert" className="mt-4 text-red-700 dark:text-red-300">{error}</p>}<button type="button" onClick={logout} disabled={loggingOut} className={`${primaryButton} mt-6 text-lg`}><LogOut size={19} />{loggingOut ? 'Logging out…' : 'Log out'}</button></> : dialog === 'settings' ? <><p>Your game preferences are saved on this device. You can change them on the setup screen.</p><button type="button" onClick={() => { setSettings(defaultSettings); setDialog(null); }} className={`${primaryButton} mt-6 text-lg`}>Reset game preferences</button></> : <><p>Choose English or Filipino, 2 to 4 players, and a turn timer. Create your game, then share its six-character code.</p><p className="mt-3">Friends can enter the code under Have a game code? to join your lobby. Once at least two players have joined, the host can click Start match. Wait for your friends before starting.</p><button type="button" onClick={() => setDialog(null)} className={primaryButton + ' mt-6 text-lg'}>Set up game</button></>}
    </Modal>}
  </div>;
}

import { useEffect, useLayoutEffect, useRef, useState, type FormEvent } from 'react';
import { ArrowDown, LoaderCircle, MessageCircle, Send } from 'lucide-react';
import type { GameChatSnapshot } from '../../shared/chat';
import { gameRequest } from '../games-api';

export default function GameChat({ code, uid, snapshot, expanded = true }: { code: string; uid: number; snapshot: GameChatSnapshot; expanded?: boolean }) {
  const [chat, setChat] = useState(snapshot);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [newMessages, setNewMessages] = useState(false);
  const log = useRef<HTMLDivElement>(null);
  const pinned = useRef(true);
  const attempt = useRef<{ text: string; requestId: string } | null>(null);
  const sendController = useRef<AbortController | null>(null);
  const latestMessageId = chat.messages.at(-1)?.id;

  function accept(next: GameChatSnapshot) {
    setChat(current => current.id === next.id && current.revision > next.revision ? current : next);
  }
  useEffect(() => { accept(snapshot); }, [snapshot]);
  useEffect(() => () => sendController.current?.abort(), []);
  useLayoutEffect(() => {
    if (!log.current) return;
    if (pinned.current) log.current.scrollTop = log.current.scrollHeight;
    else setNewMessages(true);
  }, [latestMessageId, chat.id, expanded]);

  async function send(event: FormEvent) {
    event.preventDefault();
    const text = draft.trim();
    if (!text || sending) return;
    const controller = new AbortController();
    sendController.current = controller;
    if (attempt.current?.text !== text) attempt.current = { text, requestId: crypto.randomUUID() };
    setSending(true); setError('');
    try {
      const response = await gameRequest<{chat:GameChatSnapshot}>(`/${code}/chat`, 'POST', attempt.current, controller.signal);
      pinned.current = true; setNewMessages(false); accept(response.chat); setDraft(''); attempt.current = null;
    } catch (cause) {
      if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : 'Your message could not be sent. Try again.');
    } finally {
      if (!controller.signal.aborted) setSending(false);
    }
  }

  return <section aria-label="In-game chat" className="rounded-xl border border-[#ddc9b0] dark:border-[#3b5143] bg-white/65 dark:bg-[#17251d] p-3 shadow-sm sm:rounded-[17px] sm:p-4">
    <div className="mb-2 flex items-center justify-between gap-2 sm:mb-3">
      <h2 className="flex items-center gap-2 text-sm font-black text-[#15592a] dark:text-[#bce9bb] sm:text-lg"><MessageCircle size={18}/>Game chat</h2>
      <span className="flex items-center gap-1.5 rounded-full bg-[#e8f4db] dark:bg-[#233b29] px-2.5 py-1 text-[10px] font-extrabold text-[#34672b] dark:text-[#bce9bb]"><span className="size-1.5 rounded-full bg-green-600"/>Players only</span>
    </div>
    <div className="relative">
      <div ref={log} role="log" aria-label="Game messages" aria-live="polite" aria-relevant="additions text"
        onScroll={() => { const element = log.current; if (!element) return; pinned.current = element.scrollHeight - element.scrollTop - element.clientHeight < 40; if (pinned.current) setNewMessages(false); }}
        className="h-40 space-y-2 overflow-y-auto overscroll-contain rounded-xl border border-[#e9e0d2] dark:border-[#3b5143] bg-[#fffaf2]/80 dark:bg-[#17251d] p-2 sm:h-52 sm:space-y-3 sm:p-3">
        {!chat.messages.length && <div className="grid h-full place-content-center text-center text-sm text-[#74826e] dark:text-[#aab8aa]"><MessageCircle className="mx-auto mb-2 text-[#a6b59c] dark:text-[#aab8aa]" size={28}/><p className="font-bold">Say hello to your friends.</p><p className="mt-1 text-xs">Messages stay in this match.</p></div>}
        {chat.messages.map(message => <div key={message.id} className={`flex flex-col ${message.uid === uid ? 'items-end' : 'items-start'}`}>
          <p className="mb-1 flex items-center gap-2 text-[10px] text-[#77806c] dark:text-[#aab8aa]"><span className="font-extrabold text-[#4b6a40] dark:text-[#bce9bb]">{message.uid === uid ? 'You' : message.name}</span><time dateTime={message.sentAt}>{new Date(message.sentAt).toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'})}</time></p>
          <p className={`max-w-[95%] rounded-xl px-2.5 py-1.5 text-xs leading-relaxed break-words whitespace-pre-wrap sm:px-3 sm:py-2 sm:text-sm ${message.uid === uid ? 'rounded-tr-sm bg-[#176a30] text-white' : 'rounded-tl-sm border border-[#e1e6d8] dark:border-[#3b5143] bg-[#eff4e8] dark:bg-[#233b29] text-[#385230] dark:text-[#bce9bb]'}`}>{message.text}</p>
        </div>)}
      </div>
      {newMessages && <button type="button" onClick={() => { pinned.current = true; setNewMessages(false); if (log.current) log.current.scrollTop = log.current.scrollHeight; }} className="absolute bottom-2 left-1/2 flex -translate-x-1/2 items-center gap-1 rounded-full bg-green-800 px-3 py-1 text-xs font-bold whitespace-nowrap text-white shadow">New messages<ArrowDown size={13}/></button>}
    </div>
    <form onSubmit={send} className="mt-3">
      <div className="flex items-end gap-2">
        <label htmlFor="game-chat-message" className="sr-only">Message your game</label>
        <textarea id="game-chat-message" value={draft} disabled={sending} maxLength={500} rows={2} placeholder="Message your game…"
          onChange={event => { setDraft(event.target.value); setError(''); }}
          onKeyDown={event => { if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) { event.preventDefault(); event.currentTarget.form?.requestSubmit(); } }}
          className="min-w-0 flex-1 resize-none rounded-lg border border-[#c8cfc0] dark:border-[#3b5143] bg-white/90 dark:bg-[#17251d] px-3 py-2 text-base text-[#304b34] dark:text-[#bce9bb] placeholder:text-[#8a9382] placeholder:dark:text-[#aab8aa] disabled:opacity-60 sm:text-sm"/>
        <button type="submit" disabled={sending || !draft.trim()} aria-label={sending ? 'Sending message' : 'Send message'} className="grid size-10 shrink-0 place-items-center rounded-lg bg-[#197133] text-white hover:bg-green-800 disabled:opacity-40">{sending ? <LoaderCircle size={18} className="animate-spin"/> : <Send size={18}/>}</button>
      </div>
      <div className="mt-1 flex justify-between gap-2 text-[10px] text-[#7b8572] dark:text-[#aab8aa]"><span>Enter to send · Shift + Enter for a new line</span><span>{draft.length}/500</span></div>
      {error && <p role="alert" className="mt-2 text-xs font-semibold text-[#a33e2d] dark:text-red-300">{error}</p>}
    </form>
  </section>;
}

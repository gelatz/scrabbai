import { useEffect, useRef, type ReactNode } from 'react';
import { X } from 'lucide-react';

export default function Modal({ title, children, onClose, wide = false }: { title: string; children: ReactNode; onClose: () => void; wide?: boolean }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => { const element = dialog.current; element?.showModal(); return () => element?.close(); }, []);
  return <dialog ref={dialog} aria-labelledby="modal-title" onCancel={event => { event.preventDefault(); onClose(); }}
    onClick={event => { if (event.target === event.currentTarget) onClose(); }}
    className={`fixed inset-0 m-auto max-h-[calc(100svh-40px)] ${wide ? 'w-[min(760px,calc(100%_-_36px))]' : 'w-[min(460px,calc(100%_-_36px))]'} overflow-y-auto rounded-3xl border border-stone-200 dark:border-[#3b5143] bg-cream p-6 text-[#073d1c] dark:text-[#bce9bb] shadow-2xl backdrop:bg-[#002d22a6] backdrop:backdrop-blur-sm sm:p-8`}>
    <button type="button" aria-label="Close dialog" onClick={onClose} className="absolute top-3 right-3 grid size-9 place-items-center rounded-full text-stone-500 dark:text-stone-400 hover:bg-green-900/5 hover:dark:bg-white/10"><X size={22} /></button>
    <h2 id="modal-title" className="pr-3 text-2xl leading-tight font-black">{title}</h2>
    <div className="mt-4 text-base leading-relaxed text-[#555f55] dark:text-[#e0e9df]">{children}</div>
  </dialog>;
}

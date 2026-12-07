import { useEffect, useState } from 'react';
import { BookOpen, ChevronLeft, ChevronRight, X } from 'lucide-react';
import type { MatchMove } from '../../shared/match';

export default function WordMeaningPopup({ move, automatic, onClose }: {
  move: MatchMove;
  automatic: boolean;
  onClose: () => void;
}) {
  const [index, setIndex] = useState(0);
  const words = [...move.words].sort((a, b) => b.word.length - a.word.length);
  const word = words[index];

  useEffect(() => {
    if (!automatic) return;
    const timer = setTimeout(onClose, 12000);
    return () => clearTimeout(timer);
  }, [move.id, automatic, index, onClose]);

  if (!word) return null;
  return (
    <aside aria-label="Word meaning" className="fixed top-16 right-2 z-40 w-[calc(100%_-_1rem)] max-w-xs animate-word-popup rounded-xl border border-[#b6ce9e] bg-[#fffdf3] p-3 shadow-[0_12px_40px_#123d2526] sm:top-20 sm:right-6 sm:w-[calc(100%_-_2rem)] sm:max-w-sm sm:rounded-2xl sm:p-5">
      <button type="button" aria-label="Dismiss word meaning" onClick={onClose} className="absolute top-3 right-3 rounded-full p-1.5 text-[#497142] hover:bg-green-100"><X size={18}/></button>
      <p className="mb-2 flex items-center gap-2 pr-7 text-xs font-extrabold text-[#55704d]"><BookOpen size={17}/>{move.name.split(' ')[0]} played · +{move.points} pts</p>
      <div role="status" aria-live="polite" aria-atomic="true">
        <h2 className="break-words text-lg leading-tight font-black text-[#155d25] sm:text-2xl">{word.word}</h2>
        <p className="mt-1.5 text-xs leading-relaxed break-words text-[#486042] sm:mt-2 sm:text-sm">{word.definition}</p>
      </div>
      {words.length > 1 && <div className="mt-3 flex items-center justify-between border-t border-[#e1e9d6] pt-3 text-xs font-bold text-[#55704d]">
        <span>Word {index + 1} of {words.length}</span>
        <div className="flex gap-2">
          <button type="button" aria-label="Previous word meaning" disabled={index === 0} onClick={() => setIndex(index - 1)} className="rounded-md border border-[#c6d5ba] p-1 disabled:opacity-30"><ChevronLeft size={17}/></button>
          <button type="button" aria-label="Next word meaning" disabled={index === words.length - 1} onClick={() => setIndex(index + 1)} className="rounded-md border border-[#c6d5ba] p-1 disabled:opacity-30"><ChevronRight size={17}/></button>
        </div>
      </div>}
    </aside>
  );
}

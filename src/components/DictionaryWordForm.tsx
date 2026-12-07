import { useState, type FormEvent } from 'react';
import { ChevronDown, LoaderCircle, Plus } from 'lucide-react';
import { dictionaryLanguages, maxDefinitionLength, type WordInput } from '../../shared/dictionary';
import { inputClass, primaryButton } from '../ui';

export default function DictionaryWordForm({ initial, onSave, onCancel }: { initial?: WordInput; onSave: (word: WordInput) => Promise<void>; onCancel?: () => void }) {
  const [busy, setBusy] = useState(false); const [error, setError] = useState('');
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (busy) return;
    const formElement = event.currentTarget; const data = new FormData(formElement);
    const values: WordInput = { word: String(data.get('word') ?? ''), language: data.get('language') as WordInput['language'], status: data.get('status') as WordInput['status'], definition: String(data.get('definition') ?? '') };
    setBusy(true); setError('');
    try { await onSave(values); if (!initial) formElement.reset(); }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'The word could not be saved.'); }
    finally { setBusy(false); }
  }
  const field = `${inputClass} mt-1 h-[42px] rounded-lg text-base font-semibold`;
  return <form onSubmit={submit} className="mt-5 space-y-4">
    <label className="block text-lg font-extrabold text-[#10551e] dark:text-[#bce9bb]">Word<input name="word" defaultValue={initial?.word ?? ''} className={field} placeholder="Enter a word" required maxLength={64} autoComplete="off" spellCheck={false} /></label>
    <div><label className="block text-lg font-extrabold text-[#10551e] dark:text-[#bce9bb]">Language<span className="relative block"><select name="language" defaultValue={initial?.language ?? 'English'} className={`${field} appearance-none pr-10`}>{dictionaryLanguages.map(language => <option key={language}>{language}</option>)}</select><ChevronDown size={19} className="pointer-events-none absolute top-4 right-3 text-[#485560] dark:text-[#e0e9df]" /></span></label><p className="mt-1 text-sm text-[#657078] dark:text-[#aab8aa]">Choose which dictionary to add it to.</p></div>
    <label className="block text-lg font-extrabold text-[#10551e] dark:text-[#bce9bb]">Status<span className="relative block"><select name="status" defaultValue={initial?.status ?? 'active'} className={`${field} appearance-none pr-10`}><option value="active">Active</option><option value="inactive">Inactive</option></select><ChevronDown size={19} className="pointer-events-none absolute top-4 right-3 text-[#485560] dark:text-[#e0e9df]" /></span></label>
    <label className="block text-lg font-extrabold text-[#10551e] dark:text-[#bce9bb]">Definition <span className="font-semibold text-[#37494d] dark:text-[#e0e9df]">(optional)</span><textarea name="definition" defaultValue={initial?.definition ?? ''} className={`${field} h-25 resize-y py-2`} placeholder="Add a meaning" maxLength={maxDefinitionLength} rows={4} /></label>
    {error && <p role="alert" className="rounded-lg border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/50 p-3 text-sm text-red-800 dark:text-red-300">{error}</p>}
    <div className="flex gap-3 pt-3">{onCancel && <button type="button" onClick={onCancel} disabled={busy} className="rounded-lg border border-stone-300 dark:border-[#3b5143] px-4 font-bold hover:bg-stone-100 hover:dark:bg-white/5">Cancel</button>}<button type="submit" disabled={busy} className={`${primaryButton} min-h-12 rounded-lg text-lg`}>{busy ? <LoaderCircle size={21} className="animate-spin" /> : !initial ? <Plus size={23} /> : null}{busy ? 'Saving…' : initial ? 'Save changes' : 'Add word'}</button></div>
    <p className="text-sm text-[#657078] dark:text-[#aab8aa]">Words must be unique within each language.</p>
  </form>;
}

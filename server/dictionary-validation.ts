import type { WordInput } from '../shared/dictionary.js';
import { maxDefinitionLength } from '../shared/dictionary.js';

export class DictionaryError extends Error {
  constructor(public status: number, message: string) { super(message); }
}
export function normalizeWord(value: string): string { return value.trim().normalize('NFC').toUpperCase().normalize('NFC'); }
export function validateWord(input: unknown): WordInput {
  if (!input || typeof input !== 'object') throw new DictionaryError(400, 'Enter a word, language, and status.');
  const values = input as Record<string, unknown>;
  if (typeof values.word !== 'string') throw new DictionaryError(400, 'Word must be text.');
  const word = normalizeWord(values.word);
  if (!/^\p{L}{1,32}$/u.test(word)) throw new DictionaryError(400, 'Word must contain 1–32 letters, without spaces, numbers, or punctuation.');
  if (values.language !== 'English' && values.language !== 'Filipino') throw new DictionaryError(400, 'Language must be English or Filipino.');
  if (values.status !== 'active' && values.status !== 'inactive') throw new DictionaryError(400, 'Status must be Active or Inactive.');
  if (values.definition !== undefined && (typeof values.definition !== 'string' || values.definition.length > maxDefinitionLength)) throw new DictionaryError(400, `Definition must be text of at most ${maxDefinitionLength.toLocaleString('en-US')} characters.`);
  return { word, language: values.language, status: values.status, definition: typeof values.definition === 'string' ? values.definition.trim() : '' };
}

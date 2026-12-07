export const dictionaryLanguages = ['English', 'Filipino'] as const;
export const maxDefinitionLength = 20000;
export type DictionaryLanguage = typeof dictionaryLanguages[number];
export type WordStatus = 'active' | 'inactive';
export interface WordInput { word: string; language: DictionaryLanguage; status: WordStatus; definition: string; }
export interface DictionaryWord extends WordInput { id: number; letters: number; }
export interface DictionaryResponse { words: DictionaryWord[]; totalWords: number; filteredWords: number; page: number; pageSize: number; }
export interface ImportIssue { row: number; message: string; word?: string; }
export interface ImportPreview {
  hash: string; filename: string; totalRows: number; uniqueRows: number; duplicateRows: number;
  existingRows: number; newRows: number; errorCount: number; errors: ImportIssue[]; sample: WordInput[];
}
export interface ImportResult { message: string; imported: number; skipped: number; }

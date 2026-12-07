import * as XLSX from 'xlsx';
import yauzl from 'yauzl';
import { createHash } from 'node:crypto';
import { DictionaryError, validateWord } from './dictionary-validation.js';
import type { WordInput, ImportIssue, DictionaryLanguage, WordStatus } from '../shared/dictionary.js';

export const maxImportBytes = 4 * 1024 * 1024;
const maxRows = 5000;
interface WorkbookLimits { maxBytes?: number; maxRows?: number; maxExpandedBytes?: number; maxErrors?: number; }

// Inspect and stream the ZIP before workbook parsing, bounding actual expanded data as well as metadata.
async function checkWorkbookArchive(buffer: Buffer, maxExpandedBytes = 24 * 1024 * 1024): Promise<void> {
  await new Promise<void>((resolve, reject) => {
    yauzl.fromBuffer(buffer, { lazyEntries: true, validateEntrySizes: true }, (error, zip) => {
      if (error || !zip) { reject(new DictionaryError(400, 'This file is not a readable .xlsx workbook.')); return; }
      let bytes = 0; let count = 0; let finished = false;
      const fail = () => { if (!finished) { finished = true; zip.close(); reject(new DictionaryError(400, `The workbook is invalid or expands beyond the ${Math.round(maxExpandedBytes / 1024 / 1024)} MB import limit.`)); } };
      zip.on('error', fail);
      zip.on('end', () => { if (!finished) { finished = true; resolve(); } });
      zip.on('entry', entry => {
        if (++count > 256 || entry.uncompressedSize > maxExpandedBytes) { fail(); return; }
        if (entry.fileName.endsWith('/')) { zip.readEntry(); return; }
        zip.openReadStream(entry, (streamError, stream) => {
          if (streamError || !stream) { fail(); return; }
          stream.on('error', fail);
          stream.on('data', (chunk: Buffer) => { bytes += chunk.length; if (bytes > maxExpandedBytes) { stream.destroy(); fail(); } });
          stream.on('end', () => { if (!finished) zip.readEntry(); });
        });
      });
      zip.readEntry();
    });
  });
}
function cellText(cell?: XLSX.CellObject): string {
  if (!cell) return '';
  if (cell.f || cell.l) throw new DictionaryError(400, 'Use plain text cells; formulas, numbers, dates, and links are not accepted.');
  if (cell.v === null || cell.v === undefined) return '';
  if (typeof cell.v === 'string') return cell.v.trim();
  throw new DictionaryError(400, 'Use plain text cells; formulas, numbers, dates, and links are not accepted.');
}
export function workbookHash(buffer: Buffer, language: DictionaryLanguage, status: WordStatus): string {
  return createHash('sha256').update(buffer).update(`\0${language}\0${status}`).digest('hex');
}
export async function readDictionaryWorkbook(buffer: Buffer, language: DictionaryLanguage, status: WordStatus, limits: WorkbookLimits = {}) {
  const byteLimit = limits.maxBytes ?? maxImportBytes;
  const rowLimit = limits.maxRows ?? maxRows;
  if (buffer.length > byteLimit) throw new DictionaryError(400, `Choose an .xlsx file of at most ${Math.round(byteLimit / 1024 / 1024)} MB.`);
  await checkWorkbookArchive(buffer, limits.maxExpandedBytes);
  let workbook: XLSX.WorkBook;
  try { workbook = XLSX.read(buffer, { type: 'buffer', sheets: 0, cellFormula: true, cellHTML: false, cellText: false, bookVBA: false }); }
  catch { throw new DictionaryError(400, 'This workbook could not be read. Save it as an .xlsx file and try again.'); }
  const sheet = workbook.Sheets[workbook.SheetNames[0]];
  if (!sheet) throw new DictionaryError(400, 'The workbook has no worksheet to import.');
  const rowNumbers = new Set<number>();
  for (const address of Object.keys(sheet).filter(address => /^[A-Z]+[1-9]\d*$/.test(address))) {
    const position = XLSX.utils.decode_cell(address);
    if (position.c >= 32) throw new DictionaryError(400, 'Use the first worksheet with at most 32 columns.');
    rowNumbers.add(position.r);
  }
  if (rowNumbers.size > rowLimit + 1) throw new DictionaryError(413, `A workbook may contain at most ${rowLimit.toLocaleString('en-US')} data rows.`);
  const headers = new Map<string, number>();
  for (let column = 0; column < 32; column++) {
    const name = cellText(sheet[XLSX.utils.encode_cell({ r: 0, c: column })]).toLowerCase().replace(/[\s_]/g, '');
    if (!['word', 'language', 'status', 'definition'].includes(name)) continue;
    if (headers.has(name)) throw new DictionaryError(400, `The ${name} column is repeated.`);
    headers.set(name, column);
  }
  if (!headers.has('word')) throw new DictionaryError(400, 'The first row must include a Word column. Language, Status, and Definition are optional.');
  const rows: WordInput[] = []; const errors: ImportIssue[] = []; const seen = new Set<string>();
  let totalRows = 0; let duplicateRows = 0; let errorCount = 0;
  for (const rowIndex of [...rowNumbers].sort((a, b) => a - b)) {
    if (rowIndex === 0) continue;
    const rowNumber = rowIndex + 1;
    const read = (name: string) => headers.has(name) ? cellText(sheet[XLSX.utils.encode_cell({ r: rowIndex, c: headers.get(name)! })]) : '';
    try {
      const values = { word: read('word'), language: read('language'), status: read('status'), definition: read('definition') };
      if (!Object.values(values).some(Boolean)) continue;
      totalRows++;
      if (totalRows > rowLimit) throw new DictionaryError(413, `A workbook may contain at most ${rowLimit.toLocaleString('en-US')} non-empty data rows.`);
      const normalizedLanguage = values.language.toLowerCase();
      const input = validateWord({ ...values,
        language: !values.language ? language : ['english', 'en'].includes(normalizedLanguage) ? 'English' : ['filipino', 'tagalog', 'fil', 'tl'].includes(normalizedLanguage) ? 'Filipino' : values.language,
        status: values.status ? values.status.toLowerCase() : status,
      });
      const key = `${input.language}:${input.word}`;
      if (seen.has(key)) { duplicateRows++; continue; }
      seen.add(key); rows.push(input);
    } catch (error) {
      if (error instanceof DictionaryError && error.status === 413) throw error;
      // A non-text cell can fail before totalRows increments.
      if (!(error instanceof DictionaryError) || error.message.startsWith('Use plain text')) totalRows++;
      if (totalRows > rowLimit) throw new DictionaryError(413, `A workbook may contain at most ${rowLimit.toLocaleString('en-US')} non-empty data rows.`);
      const raw = sheet[XLSX.utils.encode_cell({ r: rowIndex, c: headers.get('word')! })]?.v;
      errorCount++; if (errors.length < (limits.maxErrors ?? 50)) errors.push({ row: rowNumber, word: typeof raw === 'string' ? raw.slice(0,200) : undefined, message: error instanceof DictionaryError ? error.message : 'This row could not be read.' });
    }
  }
  if (!totalRows) throw new DictionaryError(400, 'The first worksheet has no dictionary words to import.');
  return { rows, errors, errorCount, totalRows, duplicateRows };
}

export async function makeDictionaryTemplate(): Promise<Buffer> {
  const workbook = XLSX.utils.book_new();
  workbook.Props = { Author: 'Scrabbai', Title: 'Dictionary import template' };
  const sheet = XLSX.utils.aoa_to_sheet([['Word', 'Language', 'Status', 'Definition'], ['APPLE', 'English', 'Active', 'A fruit.'], ['BAHAY', 'Filipino', 'Active', 'A house or home.']]);
  sheet['!cols'] = [{ wch: 24 }, { wch: 18 }, { wch: 15 }, { wch: 62 }];
  sheet['!autofilter'] = { ref: 'A1:D3' };
  XLSX.utils.book_append_sheet(workbook, sheet, 'Dictionary');
  const instructions = XLSX.utils.aoa_to_sheet([['Scrabbai dictionary import'], ['Replace the sample rows on the Dictionary worksheet with your words.'], ['Keep Word, Language, Status, and Definition in the first row. Only Word is required.'], ['Language: English or Filipino. Status: Active or Inactive. Missing values use the import dialog defaults.'], ['Use plain text, not formulas. Words contain 1–32 letters; definitions are optional (maximum 20,000 characters).'], ['Only the first worksheet is imported. Maximum 5,000 data rows and 4 MB per file.'], ['Existing words and repeated rows within the same language are skipped; existing definitions and statuses are not overwritten.'], ['Preview must have no invalid rows before importing.']]);
  instructions['!cols'] = [{ wch: 110 }];
  XLSX.utils.book_append_sheet(workbook, instructions, 'Instructions');
  return XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx', compression: true }) as Buffer;
}

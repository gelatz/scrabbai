import { Router } from 'express';
import multer from 'multer';
import { rateLimit } from 'express-rate-limit';
import type { PoolClient } from 'pg';
import { getDatabasePool } from './db.js';
import { requireSameOrigin } from './auth.js';
import { isAdminRole } from '../shared/admin.js';
import type { AuthUser } from '../shared/auth.js';
import type { DictionaryWord, WordInput } from '../shared/dictionary.js';
import { DictionaryError, normalizeWord, validateWord } from './dictionary-validation.js';
import { readDictionaryWorkbook, makeDictionaryTemplate, maxImportBytes, workbookHash } from './dictionary-excel.js';

const selectedColumns = 'id,word,language,status,definition,char_length(word)::int AS letters';
export async function authorizedWrite<T>(actor: AuthUser, write: (client: PoolClient) => Promise<T>): Promise<T> {
  const client = await getDatabasePool().connect();
  try {
    await client.query('BEGIN');
    await client.query("SELECT pg_advisory_xact_lock(hashtext('scrabbai-dictionary'))");
    const current = await client.query<{ roles: string }>(`SELECT roles FROM public.userinfo WHERE "UID"=$1 AND status='active' AND deleted_at IS NULL FOR SHARE`, [actor.uid]);
    if (!current.rows[0] || !isAdminRole(current.rows[0].roles)) throw new DictionaryError(403, 'Administrator access is required.');
    const result = await write(client); await client.query('COMMIT'); return result;
  } catch (error) { await client.query('ROLLBACK'); throw error; }
  finally { client.release(); }
}
async function audit(client: PoolClient, actor: AuthUser, action: string, wordId: number | null, details: unknown) {
  await client.query('INSERT INTO public.scrabbai_dictionary_audit(actor_uid,action,word_id,details) VALUES($1,$2,$3,$4)', [actor.uid, action, wordId, JSON.stringify(details)]);
}
// Reuse this when multiplayer validates moves: inactive and deleted entries never qualify.
export async function isPlayableWord(word: string, language: string): Promise<boolean> {
  const result = await getDatabasePool().query('SELECT 1 FROM public.dictionary_words WHERE word=$1 AND language=$2 AND status=$3 AND deleted_at IS NULL', [normalizeWord(word), language, 'active']);
  return Boolean(result.rowCount);
}

export function createDictionaryRouter() {
  const router = Router();
  const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: maxImportBytes, files: 1, fields: 3, parts: 4, fieldSize: 256 },
    fileFilter: (_req, file, callback) => { if (!file.originalname.toLowerCase().endsWith('.xlsx')) callback(new DictionaryError(400, 'Choose an Excel .xlsx file. Save older .xls files as .xlsx first.')); else callback(null, true); } });
  const importLimit = rateLimit({ windowMs: 15 * 60 * 1000, limit: 30, standardHeaders: 'draft-8', legacyHeaders: false,
    message: { message: 'Too many workbook requests. Please try again in 15 minutes.' } });

  router.get('/words', async (req, res) => {
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
    const language = req.query.language ?? 'all'; const status = req.query.status ?? 'all';
    if (search.length > 100 || !['all', 'English', 'Filipino'].includes(String(language)) || !['all', 'active', 'inactive'].includes(String(status))) throw new DictionaryError(400, 'Choose valid dictionary filters.');
    const requestedPage = typeof req.query.page === 'string' && /^\d+$/.test(req.query.page) ? Number(req.query.page) : 1;
    const parameters: string[] = []; const conditions = ['deleted_at IS NULL'];
    if (search) { parameters.push(`%${search.normalize('NFC').replace(/[\\%_]/g, '\\$&')}%`); conditions.push(`word ILIKE $${parameters.length}`); }
    if (language !== 'all') { parameters.push(String(language)); conditions.push(`language=$${parameters.length}`); }
    if (status !== 'all') { parameters.push(String(status)); conditions.push(`status=$${parameters.length}`); }
    const where = conditions.join(' AND ');
    const client = await getDatabasePool().connect();
    try {
      await client.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
      const total = await client.query<{ count: number }>('SELECT count(*)::int AS count FROM public.dictionary_words WHERE deleted_at IS NULL');
      const filtered = await client.query<{ count: number }>(`SELECT count(*)::int AS count FROM public.dictionary_words WHERE ${where}`, parameters);
      const count = filtered.rows[0].count;
      const page = Math.min(Math.max(1, Number.isSafeInteger(requestedPage) ? requestedPage : 1), Math.max(1, Math.ceil(count / 8)));
      const rows = await client.query<DictionaryWord>(`SELECT ${selectedColumns} FROM public.dictionary_words WHERE ${where} ORDER BY word COLLATE "C", language, id LIMIT $${parameters.length + 1} OFFSET $${parameters.length + 2}`, [...parameters, 8, (page - 1) * 8]);
      await client.query('COMMIT');
      res.json({ words: rows.rows, totalWords: total.rows[0].count, filteredWords: count, page, pageSize: 8 });
    } catch (error) { await client.query('ROLLBACK'); throw error; }
    finally { client.release(); }
  });

  router.post('/words', requireSameOrigin, async (req, res) => {
    const input = validateWord(req.body); const actor = res.locals.adminUser as AuthUser;
    const word = await authorizedWrite(actor, async client => {
      const row = await client.query<DictionaryWord>(`INSERT INTO public.dictionary_words(word,language,status,definition,created_by) VALUES($1,$2,$3,$4,$5) RETURNING ${selectedColumns}`, [input.word, input.language, input.status, input.definition, actor.uid]);
      await audit(client, actor, 'add_word', row.rows[0].id, { word: input.word, language: input.language }); return row.rows[0];
    });
    res.status(201).json({ message: `${word.word} was added to ${word.language}.`, word });
  });
  router.all('/words/:id', (req, res, next) => {
    if (!['PATCH', 'DELETE'].includes(req.method)) { res.status(405).json({ message: 'Method not allowed.' }); return; } next();
  }, requireSameOrigin, async (req, res) => {
    const id = Number(req.params.id); if (!Number.isSafeInteger(id) || id < 1) throw new DictionaryError(400, 'Choose a valid word.');
    const deleting = req.method === 'DELETE'; const input = deleting ? null : validateWord(req.body); const actor = res.locals.adminUser as AuthUser;
    const result = await authorizedWrite(actor, async client => {
      const old = await client.query<DictionaryWord>(`SELECT ${selectedColumns} FROM public.dictionary_words WHERE id=$1 AND deleted_at IS NULL FOR UPDATE`, [id]);
      if (!old.rows[0]) throw new DictionaryError(404, 'This word is no longer available.');
      let word: DictionaryWord | undefined;
      if (input) {
        const updated = await client.query<DictionaryWord>(`UPDATE public.dictionary_words SET word=$1,language=$2,status=$3,definition=$4,updated_at=now() WHERE id=$5 RETURNING ${selectedColumns}`, [input.word, input.language, input.status, input.definition, id]); word = updated.rows[0];
      } else await client.query('UPDATE public.dictionary_words SET deleted_at=now(),updated_at=now() WHERE id=$1', [id]);
      await audit(client, actor, deleting ? 'delete_word' : 'edit_word', id, { word: old.rows[0].word, language: old.rows[0].language });
      return word;
    });
    res.json({ message: deleting ? 'The word was deleted.' : 'Word updated.', word: result });
  });
  router.get('/template', async (_req, res) => {
    res.type('application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.attachment('Scrabbai-Dictionary-Template.xlsx'); res.send(await makeDictionaryTemplate());
  });

  router.post(['/import/preview', '/import/confirm'], requireSameOrigin, importLimit, upload.single('file'), async (req, res) => {
    if (!req.file) throw new DictionaryError(400, 'Choose an .xlsx file to import.');
    const language = req.body.language ?? 'English'; const status = req.body.status ?? 'active';
    if (!['English', 'Filipino'].includes(language) || !['active', 'inactive'].includes(status)) throw new DictionaryError(400, 'Choose valid default language and status values.');
    const hash = workbookHash(req.file.buffer, language, status);
    const confirming = req.path.endsWith('/confirm');
    if (confirming && req.body.hash !== hash) throw new DictionaryError(409, 'The file or defaults changed. Preview this workbook again before importing.');
    const parsed = await readDictionaryWorkbook(req.file.buffer, language, status);
    if (!confirming) {
      const existing = parsed.rows.length ? await getDatabasePool().query<{ word: string; language: string }>(
        `SELECT d.word,d.language FROM public.dictionary_words d JOIN jsonb_to_recordset($1::jsonb) AS x(word text,language text) ON x.word=d.word AND x.language=d.language WHERE d.deleted_at IS NULL`, [JSON.stringify(parsed.rows.map(({ word, language }) => ({ word, language })))]) : { rows: [] };
      const known = new Set(existing.rows.map(row => `${row.language}:${row.word}`));
      const newWords = parsed.rows.filter(row => !known.has(`${row.language}:${row.word}`));
      res.json({ hash, filename: req.file.originalname.slice(0, 200), totalRows: parsed.totalRows, uniqueRows: parsed.rows.length,
        duplicateRows: parsed.duplicateRows, existingRows: existing.rows.length, newRows: newWords.length,
        errors: parsed.errors, errorCount: parsed.errorCount, sample: newWords.slice(0, 8) }); return;
    }
    if (parsed.errorCount) { res.status(422).json({ message: 'Fix the invalid rows and preview the workbook again. No words were imported.', errors: parsed.errors, errorCount: parsed.errorCount }); return; }
    const actor = res.locals.adminUser as AuthUser;
    const filename = req.file.originalname.slice(0, 200);
    const imported = await authorizedWrite(actor, async client => {
      let added = 0;
      for (let offset = 0; offset < parsed.rows.length; offset += 500) {
        const rows = await client.query(`INSERT INTO public.dictionary_words(word,language,status,definition,created_by)
          SELECT x.word,x.language,x.status,x.definition,$2 FROM jsonb_to_recordset($1::jsonb) AS x(word text,language text,status text,definition text)
          ON CONFLICT(word,language) WHERE deleted_at IS NULL DO NOTHING RETURNING id`, [JSON.stringify(parsed.rows.slice(offset, offset + 500)), actor.uid]);
        added += rows.rowCount ?? 0;
      }
      await audit(client, actor, 'import_words', null, { filename, imported: added, skipped: parsed.totalRows - added }); return added;
    });
    const skipped = parsed.totalRows - imported;
    res.json({ message: `Imported ${imported.toLocaleString()} ${imported === 1 ? 'word' : 'words'}. ${skipped.toLocaleString()} duplicate ${skipped === 1 ? 'row was' : 'rows were'} skipped.`, imported, skipped });
  });
  router.use(((error: unknown, _req, res, next) => {
    if (error instanceof DictionaryError) { res.status(error.status).json({ message: error.message }); return; }
    if (error instanceof multer.MulterError) { res.status(400).json({ message: error.code === 'LIMIT_FILE_SIZE' ? 'Choose an .xlsx file of at most 4 MB.' : 'Upload one workbook with valid import options.' }); return; }
    if ((error as { code?: string })?.code === '23505') { res.status(409).json({ message: 'This word already exists in that language.' }); return; }
    next(error);
  }) as import('express').ErrorRequestHandler);
  return router;
}

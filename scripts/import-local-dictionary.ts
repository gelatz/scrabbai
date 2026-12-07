import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { appRoot } from '../server/env.js';
import { getDatabasePool, closeDatabasePool } from '../server/db.js';
import { readDictionaryWorkbook } from '../server/dictionary-excel.js';
import { authorizedWrite } from '../server/dictionary.js';
import { isAdminRole } from '../shared/admin.js';
import type { AuthUser } from '../shared/auth.js';
import type { DictionaryLanguage } from '../shared/dictionary.js';

const args = process.argv.slice(2);
const source = args[0];
const applying = args.includes('--apply');
const skipInvalid = args.includes('--skip-invalid');
const actorIndex = args.indexOf('--actor');
const username = actorIndex >= 0 ? args[actorIndex + 1] : '';
const languageIndex = args.indexOf('--language');
const requestedLanguage = languageIndex >= 0 ? args[languageIndex + 1]?.toLowerCase() : 'english';
if (!['english', 'filipino', 'tagalog'].includes(requestedLanguage ?? '')) throw new Error('Choose --language English or Filipino (Tagalog).');
const language: DictionaryLanguage = requestedLanguage === 'english' ? 'English' : 'Filipino';
if (!source || !source.toLowerCase().endsWith('.xlsx')) throw new Error('Usage: npm run dictionary:import-local -- public/file.xlsx [--language English|Filipino] [--apply --skip-invalid --actor username]');
const file = path.resolve(appRoot, source);
const relative = path.relative(appRoot, file);
if (relative.startsWith('..') || path.isAbsolute(relative)) throw new Error('Choose a workbook inside the Scrabbai project.');
const bytes = readFileSync(file);
const hash = createHash('sha256').update(bytes).digest('hex');
const parsed = await readDictionaryWorkbook(bytes, language, 'active', {
  maxBytes: 32 * 1024 * 1024, maxRows: 250000, maxExpandedBytes: 128 * 1024 * 1024, maxErrors: 250000,
});
if (parsed.rows.some(row => row.language !== language)) throw new Error(`This ${language} import contains another language. Check the workbook before importing.`);
const reportDirectory = path.join(appRoot, 'outputs', 'dictionary-imports');
mkdirSync(reportDirectory, { recursive: true });
const reportPath = path.join(reportDirectory, `${path.basename(file, '.xlsx')}-${hash.slice(0, 12)}-report.json`);
const report = {
  source: relative, sha256: hash, language, generatedAt: new Date().toISOString(), mode: applying ? 'pending' : 'dry-run',
  branch: process.env.NEON_BRANCH ?? null, branchId: process.env.NEON_BRANCH_ID ?? null, actorUid: null as number | null,
  totalRows: parsed.totalRows, validUniqueWords: parsed.rows.length, repeatedRows: parsed.duplicateRows,
  rejectedRows: parsed.errorCount, imported: 0, existingWords: 0, verifiedWords: 0, languageTotal: 0,
  rejected: parsed.errors,
};
const saveReport = () => writeFileSync(reportPath, `${JSON.stringify(report, null, 2)}\n`);
console.log(`Validated ${parsed.totalRows.toLocaleString()} rows: ${parsed.rows.length.toLocaleString()} unique ${language} words; ${parsed.errorCount.toLocaleString()} rejected rows; ${parsed.duplicateRows.toLocaleString()} repeats.`);
try {
  if (applying) {
    if (!username) throw new Error('Choose an existing administrator with --actor.');
    if (parsed.errorCount && !skipInvalid) throw new Error('Review the rejection report, then explicitly use --skip-invalid to import only valid rows.');
    const found = await getDatabasePool().query<{ UID: number; roles: string }>(`SELECT "UID",roles FROM public.userinfo WHERE lower(username)=lower($1) AND status='active' AND deleted_at IS NULL`, [username]);
    if (!found.rows[0] || !isAdminRole(found.rows[0].roles)) throw new Error('An active administrator account is required.');
    const actor: AuthUser = { uid: found.rows[0].UID, role: found.rows[0].roles, username, firstName: '', middleName: '', lastName: '' };
    report.actorUid = actor.uid;
    const result = await authorizedWrite(actor, async client => {
      await client.query('CREATE TEMP TABLE scrabbai_import_expected (word text,language text,status text,definition text,PRIMARY KEY(word,language)) ON COMMIT DROP');
      for (let offset = 0; offset < parsed.rows.length; offset += 1000) {
        await client.query('INSERT INTO scrabbai_import_expected SELECT word,language,status,definition FROM jsonb_to_recordset($1::jsonb) AS x(word text,language text,status text,definition text)', [JSON.stringify(parsed.rows.slice(offset, offset + 1000))]);
        if ((offset + 1000) % 10000 === 0) console.log(`Prepared ${Math.min(offset + 1000, parsed.rows.length).toLocaleString()} words…`);
      }
      const existing = await client.query<{ count: number }>('SELECT count(*)::int AS count FROM scrabbai_import_expected e JOIN public.dictionary_words d USING(word,language) WHERE d.deleted_at IS NULL');
      const insertQuery = {
        text: `WITH inserted AS (
          INSERT INTO public.dictionary_words(word,language,status,definition,created_by)
          SELECT word,language,status,definition,$1 FROM scrabbai_import_expected ORDER BY word,language
          ON CONFLICT(word,language) WHERE deleted_at IS NULL DO NOTHING RETURNING word,language,status,definition
        ) SELECT count(*)::int AS count,
          count(*) FILTER(WHERE i.definition IS DISTINCT FROM e.definition OR i.status IS DISTINCT FROM e.status)::int AS mismatches
          FROM inserted i JOIN scrabbai_import_expected e USING(word,language)`, values: [actor.uid], query_timeout: 120000,
      };
      const inserted = await client.query<{ count: number; mismatches: number }>(insertQuery);
      const verified = await client.query<{ count: number }>('SELECT count(*)::int AS count FROM scrabbai_import_expected e JOIN public.dictionary_words d USING(word,language) WHERE d.deleted_at IS NULL');
      if (verified.rows[0].count !== parsed.rows.length || inserted.rows[0].count + existing.rows[0].count !== parsed.rows.length || inserted.rows[0].mismatches) throw new Error('Import verification failed; all database changes will be rolled back.');
      const totals = await client.query<{ count: number }>('SELECT count(*)::int AS count FROM public.dictionary_words WHERE language=$1 AND deleted_at IS NULL', [language]);
      const counts = { imported: inserted.rows[0].count, existingWords: existing.rows[0].count, verifiedWords: verified.rows[0].count, languageTotal: totals.rows[0].count };
      await client.query('INSERT INTO public.scrabbai_dictionary_audit(actor_uid,action,details) VALUES($1,$2,$3)', [actor.uid, 'import_local_workbook', JSON.stringify({ source: relative, sha256: hash, language, totalRows: parsed.totalRows, rejectedRows: parsed.errorCount, duplicateRows: parsed.duplicateRows, ...counts })]);
      return counts;
    });
    Object.assign(report, result, { mode: 'applied' });
    console.log(`Committed and verified: ${result.imported.toLocaleString()} imported, ${result.existingWords.toLocaleString()} already present. ${language} total: ${result.languageTotal.toLocaleString()}.`);
  }
  saveReport();
  console.log(`Report: ${path.relative(appRoot, reportPath)}`);
} catch (error) {
  report.mode = 'failed'; saveReport();
  console.error(error instanceof Error && !('severity' in error) ? error.message : 'The database import failed and was rolled back. No credentials have been logged.');
  process.exitCode = 1;
} finally { await closeDatabasePool(); }

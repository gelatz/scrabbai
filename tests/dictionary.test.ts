import assert from 'node:assert/strict';
import { test } from 'node:test';
import { randomBytes, randomUUID } from 'node:crypto';
import bcrypt from 'bcryptjs';
import * as XLSX from 'xlsx';
import { createApp } from '../server/app.js';
import { getDatabasePool, closeDatabasePool } from '../server/db.js';
import { isPlayableWord } from '../server/dictionary.js';
import { readDictionaryWorkbook, maxImportBytes } from '../server/dictionary-excel.js';

function workbook(rows: unknown[][]): Buffer {
  const book = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet(rows), 'Dictionary');
  return XLSX.write(book, { type: 'buffer', bookType: 'xlsx', compression: true }) as Buffer;
}
test('Dictionary CRUD and Excel import validate, preview, deduplicate, and commit atomically', async () => {
  assert.equal(process.env.NEON_BRANCH, 'scrabbai-auth-verification', 'Dictionary tests must use the isolated verification branch.');
  const { app, close } = await createApp(true); const server = app.listen(0, '127.0.0.1');
  await new Promise<void>(resolve => server.once('listening', resolve));
  const address = server.address(); assert(address && typeof address !== 'string');
  const base = `http://127.0.0.1:${address.port}`; const pool = getDatabasePool(); const ids: number[] = [];
  const name = `dict_${randomUUID().replaceAll('-', '').slice(0, 12)}`; const password = `Test-${randomUUID()}`; const hash = await bcrypt.hash(password, 12);
  const suffix = [...randomBytes(8)].map(byte => String.fromCharCode(65 + byte % 26)).join('');
  const alpha = `ALPHA${suffix}`; const beta = `BETA${suffix}`; const gamma = `GAMMA${suffix}`;
  const request = (path: string, cookie = '', method = 'GET', body?: unknown, headers: Record<string, string> = {}) => fetch(base + path, {
    method, redirect: 'manual', headers: { 'Content-Type': 'application/json', 'X-Scrabbai-Request': '1', Cookie: cookie, ...headers }, body: body ? JSON.stringify(body) : undefined,
  });
  const excel = (route: string, bytes: Buffer, cookie: string, confirmationHash?: string, filename = 'words.xlsx', extra: Record<string, string> = {}) => {
    const form = new FormData(); form.append('file', new Blob([new Uint8Array(bytes)], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), filename);
    form.append('language', 'English'); form.append('status', 'active'); if (confirmationHash) form.append('hash', confirmationHash);
    return fetch(`${base}/api/admin/dictionary/import/${route}`, { method: 'POST', headers: { 'X-Scrabbai-Request': '1', Cookie: cookie, ...extra }, body: form });
  };
  try {
    for (const role of ['admin', 'player']) {
      const row = await pool.query<{ UID: number }>('INSERT INTO public.userinfo(first_name,last_name,username,password,roles) VALUES($1,$2,$3,$4,$5) RETURNING "UID"', ['Dictionary', 'Fixture', `${name}_${role}`, hash, role]); ids.push(row.rows[0].UID);
    }
    const login = async (role: string) => {
      const response = await request('/api/auth/login', '', 'POST', { username: `${name}_${role}`, password, rememberMe: false });
      assert.equal(response.status, 200); return response.headers.getSetCookie()[0].split(';')[0];
    };
    const admin = await login('admin'); const player = await login('player');
    const route = '/api/admin/dictionary';
    assert.equal((await request(`${route}/words`)).status, 401);
    assert.equal((await request(`${route}/words`, player)).status, 403);
    assert.equal((await request('/admin/dictionary', player)).headers.get('location'), '/play');
    assert.equal((await request('/admin/dictionary', admin)).status, 200);
    const input = { word: ` ${alpha.toLowerCase()} `, language: 'English', status: 'active', definition: 'Original meaning. '.repeat(250) };
    const added = await request(`${route}/words`, admin, 'POST', input); assert.equal(added.status, 201); const first = (await added.json()).word; assert.equal(first.word, alpha); assert.equal(first.letters, alpha.length);
    assert.equal((await request(`${route}/words`, admin, 'POST', input)).status, 409);
    assert.equal((await request(`${route}/words`, player, 'POST', { ...input, word: beta })).status, 403);
    assert.equal((await request(`${route}/words`, admin, 'POST', { ...input, word: beta }, { Origin: 'https://foreign.example' })).status, 403);
    assert.equal((await request(`${route}/words`, admin, 'POST', { ...input, word: 'BAD WORD' })).status, 400);
    assert.equal((await request(`${route}/words`, admin, 'POST', { ...input, word: beta, definition: 'X'.repeat(20001) })).status, 400);
    const template = await request(`${route}/template`, admin); assert.equal(template.status, 200); assert.match(template.headers.get('content-disposition') || '', /\.xlsx/);
    const templateParsed = await readDictionaryWorkbook(Buffer.from(await template.arrayBuffer()), 'English', 'active'); assert.equal(templateParsed.rows.length, 2); assert.equal(templateParsed.errorCount, 0);
    const bytes = workbook([['Word', 'Language', 'Status', 'Definition'], [alpha, 'English', 'Active', 'Do not replace'], [beta.toLowerCase(), 'English', 'Active', 'Imported'], [beta, 'English', 'Active', 'Repeated'], [beta, 'Filipino', 'Active', 'Another language'], [gamma, 'English', 'Inactive', 'Not playable']]);
    assert.equal((await excel('preview', bytes, player)).status, 403);
    assert.equal((await excel('preview', bytes, admin, undefined, 'words.xls')).status, 400);
    assert.equal((await excel('preview', Buffer.from('not an Excel file'), admin)).status, 400);
    assert.equal((await excel('preview', bytes, admin, undefined, 'words.xlsx', { Origin: 'https://foreign.example' })).status, 403);
    const previewResponse = await excel('preview', bytes, admin); assert.equal(previewResponse.status, 200); const preview = await previewResponse.json();
    assert.equal(preview.totalRows, 5); assert.equal(preview.duplicateRows, 1); assert.equal(preview.existingRows, 1); assert.equal(preview.newRows, 3); assert.equal(preview.errorCount, 0);
    assert.equal((await pool.query('SELECT 1 FROM public.dictionary_words WHERE word=$1 AND deleted_at IS NULL', [gamma])).rowCount, 0, 'Preview must not insert words.');
    // Another action adds a previewed word before confirmation; the import must recheck duplicates.
    assert.equal((await request(`${route}/words`, admin, 'POST', { ...input, word: beta, definition: 'Keep this existing meaning' })).status, 201);
    assert.equal((await excel('confirm', bytes, admin, '0'.repeat(64))).status, 409);
    const imported = await excel('confirm', bytes, admin, preview.hash); assert.equal(imported.status, 200); const result = await imported.json(); assert.equal(result.imported, 2); assert.equal(result.skipped, 3);
    const again = await (await excel('confirm', bytes, admin, preview.hash)).json(); assert.equal(again.imported, 0); assert.equal(again.skipped, 5);
    const kept = await pool.query('SELECT definition FROM public.dictionary_words WHERE word=$1 AND language=$2 AND deleted_at IS NULL', [alpha, 'English']); assert.equal(kept.rows[0].definition, input.definition.trim());
    assert(await isPlayableWord(beta.toLowerCase(), 'English')); assert(await isPlayableWord(beta, 'Filipino')); assert.equal(await isPlayableWord(gamma, 'English'), false);
    const bad = workbook([['Word'], [`DELTA${suffix}`], ['NOT A WORD']]);
    const badPreview = await (await excel('preview', bad, admin)).json(); assert.equal(badPreview.errorCount, 1); assert.equal(badPreview.errors[0].row, 3);
    assert.equal((await excel('confirm', bad, admin, badPreview.hash)).status, 422);
    assert.equal((await pool.query('SELECT 1 FROM public.dictionary_words WHERE word=$1', [`DELTA${suffix}`])).rowCount, 0, 'Invalid rows must block the whole import.');
    const formulaBook = XLSX.utils.book_new(); const formulaSheet = XLSX.utils.aoa_to_sheet([['Word'], ['APPLE']]); formulaSheet.A2 = { t: 's', f: 'UPPER("apple")', v: 'APPLE' }; XLSX.utils.book_append_sheet(formulaBook, formulaSheet, 'Words');
    const formula = await readDictionaryWorkbook(XLSX.write(formulaBook, { type: 'buffer', bookType: 'xlsx' }) as Buffer, 'English', 'active'); assert.equal(formula.errorCount, 1);
    const defaults = await readDictionaryWorkbook(workbook([['Word'], ['nin\u0303o']]), 'Filipino', 'inactive'); assert.equal(defaults.rows[0].word, 'NIÑO'); assert.equal(defaults.rows[0].language, 'Filipino'); assert.equal(defaults.rows[0].status, 'inactive');
    await assert.rejects(() => readDictionaryWorkbook(workbook([['NotWord'], ['APPLE']]), 'English', 'active'));
    await assert.rejects(() => readDictionaryWorkbook(workbook([['Word', 'WORD'], ['APPLE', 'APPLE']]), 'English', 'active'));
    await assert.rejects(() => readDictionaryWorkbook(Buffer.alloc(maxImportBytes + 1), 'English', 'active'));
    await assert.rejects(() => readDictionaryWorkbook(workbook([['Word'], ...Array.from({ length: 5001 }, () => ['APPLE'])]), 'English', 'active'));
    for (const prefix of ['ECHO', 'FOXTROT', 'GOLF', 'HOTEL', 'INDIA', 'JULIET']) assert.equal((await request(`${route}/words`, admin, 'POST', { ...input, word: prefix + suffix })).status, 201);
    const listed = await (await request(`${route}/words?search=${suffix}`, admin)).json(); assert.equal(listed.filteredWords, 10); assert.equal(listed.words.length, 8);
    assert.deepEqual(listed.words.map((row: { word: string }) => row.word), listed.words.map((row: { word: string }) => row.word).sort());
    const last = await (await request(`${route}/words?search=${suffix}&page=999`, admin)).json(); assert.equal(last.page, 2); assert.equal(last.words.length, 2);
    const inactive = await (await request(`${route}/words?search=${suffix}&status=inactive`, admin)).json(); assert.equal(inactive.filteredWords, 1); const gammaId = inactive.words[0].id;
    const filipino = await (await request(`${route}/words?search=${suffix}&language=Filipino`, admin)).json(); assert.equal(filipino.filteredWords, 1);
    assert.equal((await request(`${route}/words?language=invalid`, admin)).status, 400);
    assert.equal((await request(`${route}/words/${gammaId}`, admin, 'PATCH', { ...input, word: gamma, definition: 'Now active' })).status, 200);
    assert(await isPlayableWord(gamma, 'English'));
    assert.equal((await request(`${route}/words/${gammaId}`, admin, 'PATCH', input)).status, 409);
    assert.equal((await request(`${route}/words/${gammaId}`, admin, 'DELETE')).status, 200); assert.equal(await isPlayableWord(gamma, 'English'), false);
    assert.equal((await request(`${route}/words/${gammaId}`, admin, 'DELETE')).status, 404);
    const audit = await pool.query("SELECT 1 FROM public.scrabbai_dictionary_audit WHERE actor_uid=$1 AND action='import_words'", [ids[0]]); assert.equal(audit.rowCount, 2);
  } finally {
    if (ids.length) {
      await pool.query('DELETE FROM public.scrabbai_dictionary_audit WHERE actor_uid=ANY($1::integer[])', [ids]);
      await pool.query('DELETE FROM public.dictionary_words WHERE created_by=ANY($1::integer[])', [ids]);
      await pool.query("DELETE FROM public.scrabbai_sessions WHERE (sess->>'userUid')::integer=ANY($1::integer[])", [ids]);
      await pool.query('DELETE FROM public.userinfo WHERE "UID"=ANY($1::integer[])', [ids]);
    }
    await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
    await close(); await closeDatabasePool();
  }
});

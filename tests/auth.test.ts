import assert from 'node:assert/strict';
import { test } from 'node:test';
import { randomUUID } from 'node:crypto';
import bcrypt from 'bcryptjs';
import { createApp } from '../server/app.js';
import { getDatabasePool, closeDatabasePool } from '../server/db.js';

test('Neon authentication: accounts, sessions, protection, CSRF, expiry, and throttling', async () => {
  assert.equal(process.env.NEON_BRANCH, 'scrabbai-auth-verification', 'Run only against the isolated verification branch using SCRABBAI_ENV_FILE.');
  const { app, close } = await createApp(true);
  const server = app.listen(0, '127.0.0.1');
  await new Promise<void>(resolve => server.once('listening', resolve));
  const address = server.address();
  assert(address && typeof address !== 'string');
  const base = `http://127.0.0.1:${address.port}`;
  const username = `test_${randomUUID().replaceAll('-', '').slice(0, 20)}`;
  const password = `Test-${randomUUID()}`;
  const cookie = (response: Response) => response.headers.getSetCookie()[0]?.split(';')[0] || '';
  const post = (route: string, data: unknown, extra: Record<string, string> = {}) => fetch(`${base}/api/auth/${route}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Scrabbai-Request': '1', ...extra }, body: JSON.stringify(data),
  });
  let uid: number | undefined;
  try {
    assert.equal((await fetch(`${base}/api/auth/me`)).status, 401);
    const protectedPage = await fetch(`${base}/play`, { redirect: 'manual' });
    assert.equal(protectedPage.status, 302); assert.equal(protectedPage.headers.get('location'), '/login');
    assert.equal((await fetch(`${base}/api/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' })).status, 403);
    assert.equal((await post('login', {}, { Origin: 'https://foreign.example' })).status, 403);
    assert.equal((await post('login', { username: [], password, rememberMe: false })).status, 400);
    assert.equal((await post('register', { firstName: 'Test', lastName: 'Player', username, password: 'short' })).status, 400);
    const registration = await post('register', { firstName: 'Test', middleName: '', lastName: 'Player', username, password, roles: 'admin' });
    assert.equal(registration.status, 201);
    const registered = await registration.json(); uid = registered.user.uid;
    assert.equal(registered.user.role, 'player'); assert(!('password' in registered.user));
    const firstCookie = cookie(registration); assert(firstCookie);
    assert.match(registration.headers.getSetCookie()[0], /HttpOnly/);
    assert.match(registration.headers.getSetCookie()[0], /SameSite=Lax/);
    assert.doesNotMatch(registration.headers.getSetCookie()[0], /Expires=/);
    const stored = await getDatabasePool().query('SELECT password FROM public.userinfo WHERE "UID"=$1', [uid]);
    assert.notEqual(stored.rows[0].password, password); assert(await bcrypt.compare(password, stored.rows[0].password));
    const duplicate = await post('register', { firstName: 'Test', lastName: 'Player', username: username.toUpperCase(), password });
    assert.equal(duplicate.status, 409);
    const wrong = await post('login', { username, password: 'incorrect-password', rememberMe: false });
    const unknown = await post('login', { username: "' OR 1=1 --", password, rememberMe: false });
    assert.equal(wrong.status, 401); assert.equal(unknown.status, 401);
    assert.equal((await wrong.json()).message, (await unknown.json()).message);
    const login = await post('login', { username: username.toUpperCase(), password, rememberMe: true }, { Cookie: firstCookie });
    assert.equal(login.status, 200);
    const rememberedCookie = cookie(login); assert(rememberedCookie); assert.notEqual(rememberedCookie, firstCookie);
    assert.match(login.headers.getSetCookie()[0], /Expires=/);
    assert.equal((await fetch(`${base}/api/auth/me`, { headers: { Cookie: firstCookie } })).status, 401);
    const me = await fetch(`${base}/api/auth/me`, { headers: { Cookie: rememberedCookie } });
    assert.equal(me.status, 200); assert.equal((await me.json()).user.username, username);
    assert.equal(me.headers.get('cache-control'), 'no-store');
    assert.equal((await fetch(`${base}/play`, { headers: { Cookie: rememberedCookie } })).status, 200);
    assert.equal((await post('logout', {}, { Cookie: rememberedCookie })).status, 200);
    assert.equal((await fetch(`${base}/api/auth/me`, { headers: { Cookie: rememberedCookie } })).status, 401);
    const expiring = await post('login', { username, password, rememberMe: false });
    assert.equal(expiring.status, 200);
    await getDatabasePool().query("UPDATE public.scrabbai_sessions SET expire=now()-interval '1 minute' WHERE sess->>'userUid'=$1", [String(uid)]);
    assert.equal((await fetch(`${base}/api/auth/me`, { headers: { Cookie: cookie(expiring) } })).status, 401);
    let limited = false;
    for (let attempt = 0; attempt < 16; attempt++) {
      const result = await post('login', { username, password: 'wrong', rememberMe: false });
      if (result.status === 429) { limited = true; assert(result.headers.get('retry-after')); break; }
    }
    assert(limited, 'Repeated login attempts must be throttled.');
  } finally {
    if (uid) {
      await getDatabasePool().query("DELETE FROM public.scrabbai_sessions WHERE sess->>'userUid'=$1", [String(uid)]);
      await getDatabasePool().query('DELETE FROM public.userinfo WHERE "UID"=$1 AND username=$2', [uid, username]);
    }
    await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
    await close(); await closeDatabasePool();
  }
});

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { randomUUID } from 'node:crypto';
import bcrypt from 'bcryptjs';
import { createApp } from '../server/app.js';
import { getDatabasePool, closeDatabasePool } from '../server/db.js';

test('Admin users: role guards, filters, pagination, editing, suspension, deletion, and audit', async () => {
  assert.equal(process.env.NEON_BRANCH, 'scrabbai-auth-verification', 'Admin tests must use the isolated verification database.');
  const { app, close } = await createApp(true);
  const server = app.listen(0, '127.0.0.1');
  await new Promise<void>(resolve => server.once('listening', resolve));
  const address = server.address(); assert(address && typeof address !== 'string');
  const base = `http://127.0.0.1:${address.port}`;
  const pool = getDatabasePool();
  const prefix = `adm_${randomUUID().replaceAll('-', '').slice(0, 12)}`;
  const password = `Test-${randomUUID()}`;
  const hash = await bcrypt.hash(password, 12);
  const ids: number[] = [];
  const request = (route: string, cookie = '', method = 'GET', body?: unknown, extra: Record<string, string> = {}) => fetch(`${base}${route}`, {
    method, redirect: 'manual', headers: { 'Content-Type': 'application/json', 'X-Scrabbai-Request': '1', Cookie: cookie, ...extra }, body: body ? JSON.stringify(body) : undefined,
  });
  async function login(index: number) {
    const response = await request('/api/auth/login', '', 'POST', { username: `${prefix}_${index}`, password, rememberMe: false });
    assert.equal(response.status, 200); return response.headers.getSetCookie()[0].split(';')[0];
  }
  try {
    for (let index = 0; index < 12; index++) {
      const row = await pool.query<{ UID: number }>('INSERT INTO public.userinfo(first_name,last_name,username,password,roles,status) VALUES($1,$2,$3,$4,$5,$6) RETURNING "UID"', [`Fixture${index}`, 'AdminTest', `${prefix}_${index}`, hash, index < 2 ? 'admin' : 'player', index === 11 ? 'suspended' : 'active']);
      ids.push(row.rows[0].UID);
    }
    assert.equal((await request('/api/admin/users')).status, 401);
    const anonymous = await request('/admin/users'); assert.equal(anonymous.status, 302); assert.equal(anonymous.headers.get('location'), '/login');
    const playerCookie = await login(2);
    assert.equal((await request('/api/admin/users', playerCookie)).status, 403);
    const playerPage = await request('/admin/users', playerCookie); assert.equal(playerPage.status, 302); assert.equal(playerPage.headers.get('location'), '/play');
    const adminCookie = await login(0);
    assert.equal((await request('/admin/users', adminCookie)).status, 200);
    const firstResponse = await request(`/api/admin/users?search=${prefix}`, adminCookie);
    assert.equal(firstResponse.status, 200); assert.equal(firstResponse.headers.get('cache-control'), 'no-store');
    const first = await firstResponse.json(); assert.equal(first.users.length, 8); assert.equal(first.filteredUsers, 12); assert.equal(first.page, 1);
    assert(first.users.every((user: Record<string, unknown>) => !('password' in user)));
    const second = await (await request(`/api/admin/users?search=${prefix}&page=2`, adminCookie)).json(); assert.equal(second.users.length, 4);
    assert(!first.users.some((a: { uid: number }) => second.users.some((b: { uid: number }) => a.uid === b.uid)));
    const bounded = await (await request(`/api/admin/users?search=${prefix}&page=999`, adminCookie)).json(); assert.equal(bounded.page, 2);
    const filtered = await (await request(`/api/admin/users?search=${prefix}&role=admin&status=active`, adminCookie)).json(); assert.equal(filtered.filteredUsers, 2);
    assert.equal((await request('/api/admin/users?role=invalid', adminCookie)).status, 400);
    const literal = await (await request(`/api/admin/users?search=${encodeURIComponent("' OR 1=1 --")}`, adminCookie)).json(); assert.equal(literal.filteredUsers, 0);
    const values = { firstName: 'Changed', middleName: '', lastName: 'Player', username: `${prefix}_2`, role: 'player', status: 'suspended' };
    assert.equal((await request(`/api/admin/users/${ids[2]}`, playerCookie, 'PATCH', values)).status, 403);
    assert.equal((await request(`/api/admin/users/${ids[2]}`, adminCookie, 'PATCH', values, { Origin: 'https://foreign.example' })).status, 403);
    const suspended = await request(`/api/admin/users/${ids[2]}`, adminCookie, 'PATCH', values); assert.equal(suspended.status, 200);
    assert.equal((await suspended.json()).user.status, 'suspended');
    assert.equal((await request('/api/auth/me', playerCookie)).status, 401);
    assert.equal((await request('/api/auth/login', '', 'POST', { username: `${prefix}_2`, password, rememberMe: false })).status, 401);
    const active = await request(`/api/admin/users/${ids[2]}`, adminCookie, 'PATCH', { ...values, status: 'active' }); assert.equal(active.status, 200);
    const refreshedPlayer = await login(2);
    const self = { ...values, username: `${prefix}_0`, role: 'player', status: 'active' };
    assert.equal((await request(`/api/admin/users/${ids[0]}`, adminCookie, 'PATCH', self)).status, 409);
    assert.equal((await request(`/api/admin/users/${ids[0]}`, adminCookie, 'DELETE')).status, 409);
    assert.equal((await request(`/api/admin/users/${ids[3]}`, adminCookie, 'PATCH', { ...values, username: `${prefix}_0`, status: 'active' })).status, 409);
    assert.equal((await request(`/api/admin/users/${ids[2]}`, adminCookie, 'DELETE')).status, 200);
    assert.equal((await request('/api/auth/me', refreshedPlayer)).status, 401);
    assert.equal((await request('/api/auth/login', '', 'POST', { username: `${prefix}_2`, password, rememberMe: false })).status, 401);
    const retained = await pool.query('SELECT deleted_at FROM public.userinfo WHERE "UID"=$1', [ids[2]]); assert(retained.rows[0].deleted_at);
    const after = await (await request(`/api/admin/users?search=${prefix}`, adminCookie)).json(); assert.equal(after.filteredUsers, 11);
    const audit = await pool.query('SELECT action FROM public.scrabbai_admin_audit WHERE actor_uid=$1 AND target_uid=$2', [ids[0], ids[2]]); assert.equal(audit.rowCount, 3);
    // Privilege is rechecked on the server, even with a previously valid administrator cookie.
    const secondAdminCookie = await login(1);
    const demoted = await request(`/api/admin/users/${ids[1]}`, adminCookie, 'PATCH', { ...values, username: `${prefix}_1`, status: 'active' }); assert.equal(demoted.status, 200);
    assert.equal((await request('/api/admin/users', secondAdminCookie)).status, 401);
  } finally {
    if (ids.length) {
      await pool.query("DELETE FROM public.scrabbai_sessions WHERE (sess->>'userUid')::integer=ANY($1::integer[])", [ids]);
      await pool.query('DELETE FROM public.scrabbai_admin_audit WHERE actor_uid=ANY($1::integer[]) OR target_uid=ANY($1::integer[])', [ids]);
      await pool.query('DELETE FROM public.userinfo WHERE "UID"=ANY($1::integer[])', [ids]);
    }
    await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
    await close(); await closeDatabasePool();
  }
});

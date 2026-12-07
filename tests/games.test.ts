import assert from 'node:assert/strict';
import { test } from 'node:test';
import { randomUUID } from 'node:crypto';
import bcrypt from 'bcryptjs';
import { createApp } from '../server/app.js';
import { getDatabasePool, closeDatabasePool } from '../server/db.js';

test('Game codes, Filipino settings, four-player capacity, concurrent joins, membership, and expiry', async () => {
  assert.equal(process.env.NEON_BRANCH, 'scrabbai-auth-verification', 'Games tests must use the isolated verification branch.');
  const { app, close } = await createApp(true); const server = app.listen(0, '127.0.0.1');
  await new Promise<void>(resolve => server.once('listening', resolve));
  const address = server.address(); assert(address && typeof address !== 'string');
  const base = `http://127.0.0.1:${address.port}`; const pool = getDatabasePool(); const ids: number[] = []; const cookies: string[] = [];
  const prefix = `game_${randomUUID().replaceAll('-', '').slice(0,12)}`; const password = `Test-${randomUUID()}`; const hash = await bcrypt.hash(password,12);
  const request = (route: string, who = -1, method = 'GET', body?: unknown, extra: Record<string,string> = {}) => fetch(base + route, {
    method, headers: { 'Content-Type': 'application/json', 'X-Scrabbai-Request': '1', Cookie: cookies[who] ?? '', ...extra }, body: body ? JSON.stringify(body) : undefined,
  });
  try {
    for (let index=0;index<6;index++) {
      const created = await pool.query<{ UID: number }>('INSERT INTO public.userinfo(first_name,last_name,username,password,roles) VALUES($1,$2,$3,$4,$5) RETURNING "UID"', [`Player${index}`,'GameFixture',`${prefix}_${index}`,hash,'player']); ids.push(created.rows[0].UID);
      const login = await request('/api/auth/login',-1,'POST',{ username:`${prefix}_${index}`,password,rememberMe:false }); assert.equal(login.status,200); cookies.push(login.headers.getSetCookie()[0].split(';')[0]);
    }
    assert.equal((await request('/api/games/prepare',-1,'POST',{})).status,401);
    assert.equal((await request('/api/games/prepare',0,'POST',{}, {Origin:'https://foreign.example'})).status,403);
    const drafts = await Promise.all([request('/api/games/prepare',0,'POST',{}),request('/api/games/prepare',0,'POST',{})]);
    const first = await drafts[0].json(); const second = await drafts[1].json(); assert.equal(first.code,second.code);
    assert.match(first.code,/^[A-Z0-9]{6}$/); assert.match(first.code,/[A-Z]/); assert.match(first.code,/[0-9]/);
    const code = first.code;
    const ownDraft = await (await request('/api/games/prepare',1,'POST',{})).json(); assert.notEqual(ownDraft.code,code);
    assert.equal((await request('/api/games/join',1,'POST',{code})).status,409);
    const settings = {language:'Filipino',players:4,timer:30,privateGame:true};
    assert.equal((await request('/api/games',0,'POST',{code,settings:{...settings,players:5}})).status,400);
    assert.equal((await request('/api/games',0,'POST',{code,settings:{...settings,language:'Unknown'}})).status,400);
    assert.equal((await request('/api/games',1,'POST',{code,settings})).status,403);
    const created = await request('/api/games',0,'POST',{code,settings}); assert.equal(created.status,200); const opened = (await created.json()).lobby;
    assert.equal(opened.settings.language,'Filipino'); assert.equal(opened.players.length,1); assert.equal(opened.players[0].uid,ids[0]); assert.equal(opened.hostUid,ids[0]);
    const repeated = await (await request('/api/games',0,'POST',{code,settings})).json(); assert.equal(repeated.lobby.code,code); assert.equal(repeated.lobby.players.length,1);
    assert.equal((await request(`/api/games/${code}`,1)).status,403);
    const attempts = await Promise.all([1,2,3,4,5].map(index=>request('/api/games/join',index,'POST',{code:` ${code.toLowerCase()} `})));
    const joined = attempts.map((response,index)=>({status:response.status,index:index+1}));
    const success = joined.filter(result=>result.status===200); const full = joined.filter(result=>result.status===409);
    assert.equal(success.length,3); assert.equal(full.length,2);
    const current = await (await request(`/api/games/${code}`,0)).json(); assert.equal(current.lobby.players.length,4);
    assert.equal(new Set(current.lobby.players.map((player:{uid:number})=>player.uid)).size,4);
    const again = await (await request('/api/games/join',success[0].index,'POST',{code})).json(); assert.equal(again.lobby.players.length,4);
    assert.equal((await request(`/api/games/${code}/leave`,success[0].index,'POST',{})).status,200);
    assert.equal((await request(`/api/games/${code}`,success[0].index)).status,403);
    assert.equal((await request('/api/games/join',full[0].index,'POST',{code})).status,200);
    assert.equal((await request('/api/games/join',success[0].index,'POST',{code})).status,409);
    assert.equal((await request(`/api/games/${code}/leave`,0,'POST',{})).status,200);
    assert.equal((await request(`/api/games/${code}`,success[1].index)).status,404);
    assert.equal((await request('/api/games/join',1,'POST',{code})).status,404);
    const newDraft = await (await request('/api/games/prepare',0,'POST',{})).json(); assert.notEqual(newDraft.code,code);
    const two = await request('/api/games',0,'POST',{code:newDraft.code,settings:{language:'English',players:2,timer:0,privateGame:false}}); assert.equal(two.status,200);
    assert.equal((await request('/api/games/join',1,'POST',{code:newDraft.code})).status,200);
    assert.equal((await request('/api/games/join',2,'POST',{code:newDraft.code})).status,409);
    await pool.query("UPDATE public.game_rooms SET expires_at=now()-interval '1 second' WHERE code=$1",[newDraft.code]);
    assert.equal((await request(`/api/games/${newDraft.code}`,0)).status,404);
    await pool.query("UPDATE public.game_rooms SET expires_at=now()-interval '1 second' WHERE code=$1",[ownDraft.code]);
    const refreshedDraft = await (await request('/api/games/prepare',1,'POST',{})).json(); assert.notEqual(refreshedDraft.code,ownDraft.code);
    assert.equal((await request('/api/games/join',1,'POST',{code:'bad'})).status,400);
  } finally {
    if(ids.length) {
      await pool.query('DELETE FROM public.game_room_members WHERE room_id IN (SELECT id FROM public.game_rooms WHERE host_uid=ANY($1::integer[])) OR user_uid=ANY($1::integer[])',[ids]);
      await pool.query('DELETE FROM public.game_rooms WHERE host_uid=ANY($1::integer[])',[ids]);
      await pool.query("DELETE FROM public.scrabbai_sessions WHERE (sess->>'userUid')::integer=ANY($1::integer[])",[ids]);
      await pool.query('DELETE FROM public.userinfo WHERE "UID"=ANY($1::integer[])',[ids]);
    }
    await new Promise<void>((resolve,reject)=>server.close(error=>error?reject(error):resolve())); await close(); await closeDatabasePool();
  }
});

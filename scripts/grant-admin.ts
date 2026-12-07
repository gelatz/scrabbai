import { getDatabasePool, closeDatabasePool } from '../server/db.js';

const username = process.argv[2];
if (!username || !/^[A-Za-z0-9_]{3,32}$/.test(username)) {
  console.error('Usage: npm run admin:grant -- <username>'); process.exitCode = 1;
} else {
  const client = await getDatabasePool().connect();
  try {
    await client.query('BEGIN');
    await client.query("SELECT pg_advisory_xact_lock(hashtext('scrabbai-admin-users'))");
    const found = await client.query<{ UID: number; roles: string }>(`SELECT "UID",roles FROM public.userinfo WHERE lower(username)=lower($1) AND status='active' AND deleted_at IS NULL FOR UPDATE`, [username]);
    if (!found.rows[0]) throw new Error('No active account matches that username.');
    const uid = found.rows[0].UID;
    await client.query('UPDATE public.userinfo SET roles=$1 WHERE "UID"=$2', ['admin', uid]);
    await client.query("DELETE FROM public.scrabbai_sessions WHERE sess->>'userUid'=$1", [String(uid)]);
    await client.query("INSERT INTO public.scrabbai_admin_audit(actor_uid,target_uid,action,changed_fields) VALUES ($1,$1,'grant_admin_via_cli','[\"role\"]'::jsonb)", [uid]);
    await client.query('COMMIT');
    console.log(`Administrator access granted to user ID ${uid}. Log in again to continue.`);
  } catch {
    await client.query('ROLLBACK');
    console.error('Administrator access was not changed. Check the username and database setup.'); process.exitCode = 1;
  } finally { client.release(); }
}
await closeDatabasePool();

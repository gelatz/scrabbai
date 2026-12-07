import { Router } from 'express';
import { getDatabasePool } from './db.js';
import { findSessionUser, requireSameOrigin } from './auth.js';
import { isAdminRole, type AdminUser, type EditUserRequest } from '../shared/admin.js';
import type { AuthUser } from '../shared/auth.js';
import { createDictionaryRouter } from './dictionary.js';

interface UserRow {
  UID: number; first_name: string | null; middle_name: string | null; last_name: string | null;
  username: string; roles: string | null; status: 'active' | 'suspended'; registered_at: Date | null;
}
const columns = '"UID", first_name, middle_name, last_name, username, roles, status, registered_at';
function serialize(row: UserRow): AdminUser {
  return { uid: row.UID, firstName: row.first_name ?? '', middleName: row.middle_name ?? '', lastName: row.last_name ?? '',
    username: row.username, role: isAdminRole(row.roles ?? '') ? 'admin' : 'player', status: row.status,
    registeredAt: row.registered_at?.toISOString() ?? null };
}
function validEdit(value: unknown): value is EditUserRequest {
  if (!value || typeof value !== 'object') return false;
  const input = value as EditUserRequest;
  return [input.firstName, input.lastName].every(name => typeof name === 'string' && name.trim().length > 0 && name.length <= 80)
    && typeof input.middleName === 'string' && input.middleName.length <= 80
    && typeof input.username === 'string' && /^[A-Za-z0-9_]{3,32}$/.test(input.username)
    && ['admin', 'player'].includes(input.role) && ['active', 'suspended'].includes(input.status);
}
class AdminError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

export function createAdminRouter() {
  const router = Router();
  router.use(async (req, res, next) => {
    const user = await findSessionUser(req);
    if (!user) { res.status(401).json({ message: 'Please log in to continue.' }); return; }
    if (!isAdminRole(user.role)) { res.status(403).json({ message: 'Administrator access is required.' }); return; }
    res.locals.adminUser = user; next();
  });

  router.use('/dictionary', createDictionaryRouter());
  router.get('/users', async (req, res) => {
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
    const role = req.query.role ?? 'all';
    const status = req.query.status ?? 'all';
    if (search.length > 100 || !['all', 'admin', 'player'].includes(String(role)) || !['all', 'active', 'suspended'].includes(String(status))) {
      res.status(400).json({ message: 'Choose a valid search and filters.' }); return;
    }
    const requestedPage = typeof req.query.page === 'string' && /^\d+$/.test(req.query.page) ? Number(req.query.page) : 1;
    const pageSize = 8;
    const parameters: string[] = [];
    const conditions = ['deleted_at IS NULL'];
    if (search) {
      parameters.push(`%${search.replace(/[\\%_]/g, '\\$&')}%`);
      conditions.push(`(concat_ws(' ', first_name, middle_name, last_name) ILIKE $${parameters.length} OR username ILIKE $${parameters.length})`);
    }
    if (role !== 'all') {
      parameters.push(String(role));
      conditions.push(`(CASE WHEN lower(trim(coalesce(roles,''))) IN ('admin','administrator') THEN 'admin' ELSE 'player' END)=$${parameters.length}`);
    }
    if (status !== 'all') { parameters.push(String(status)); conditions.push(`status=$${parameters.length}`); }
    const where = conditions.join(' AND ');
    const client = await getDatabasePool().connect();
    try {
      await client.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
      const totals = await client.query<{ count: number }>('SELECT count(*)::int AS count FROM public.userinfo WHERE deleted_at IS NULL');
      const filtered = await client.query<{ count: number }>(`SELECT count(*)::int AS count FROM public.userinfo WHERE ${where}`, parameters);
      const count = filtered.rows[0].count;
      const page = Math.min(Math.max(1, Number.isSafeInteger(requestedPage) ? requestedPage : 1), Math.max(1, Math.ceil(count / pageSize)));
      const rows = await client.query<UserRow>(`SELECT ${columns} FROM public.userinfo WHERE ${where} ORDER BY "UID" LIMIT $${parameters.length + 1} OFFSET $${parameters.length + 2}`, [...parameters, pageSize, (page - 1) * pageSize]);
      await client.query('COMMIT');
      res.json({ users: rows.rows.map(serialize), totalUsers: totals.rows[0].count, filteredUsers: count, page, pageSize });
    } catch (error) { await client.query('ROLLBACK'); throw error; }
    finally { client.release(); }
  });

  router.all('/users/:id', (req, res, next) => {
    if (!['PATCH', 'DELETE'].includes(req.method)) { res.status(405).json({ message: 'Method not allowed.' }); return; }
    next();
  }, requireSameOrigin, async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isSafeInteger(id) || id < 1) { res.status(400).json({ message: 'Choose a valid user.' }); return; }
    const deleting = req.method === 'DELETE';
    if (!deleting && !validEdit(req.body)) { res.status(400).json({ message: 'Enter valid names, username, role, and status.' }); return; }
    const actor = res.locals.adminUser as AuthUser;
    const client = await getDatabasePool().connect();
    try {
      await client.query('BEGIN');
      // Serialize administrator changes and recheck the actor inside the same transaction.
      await client.query("SELECT pg_advisory_xact_lock(hashtext('scrabbai-admin-users'))");
      const acting = await client.query<UserRow>(`SELECT ${columns} FROM public.userinfo WHERE "UID"=$1 AND deleted_at IS NULL FOR UPDATE`, [actor.uid]);
      if (!acting.rows[0] || !isAdminRole(acting.rows[0].roles ?? '') || acting.rows[0].status !== 'active') throw new AdminError(403, 'Administrator access is required.');
      const found = await client.query<UserRow>(`SELECT ${columns} FROM public.userinfo WHERE "UID"=$1 AND deleted_at IS NULL FOR UPDATE`, [id]);
      const target = found.rows[0];
      if (!target) throw new AdminError(404, 'This account is no longer available.');
      const input = req.body as EditUserRequest;
      const removesAdmin = deleting || input.role !== 'admin' || input.status !== 'active';
      if (id === actor.uid && (deleting || input.role !== 'admin' || input.status !== 'active')) throw new AdminError(409, 'You cannot delete, suspend, or remove administrator access from your own account.');
      if (isAdminRole(target.roles ?? '') && target.status === 'active' && removesAdmin) {
        const remaining = await client.query<{ count: number }>("SELECT count(*)::int AS count FROM public.userinfo WHERE lower(trim(roles)) IN ('admin','administrator') AND status='active' AND deleted_at IS NULL AND \"UID\"<>$1", [id]);
        if (!remaining.rows[0].count) throw new AdminError(409, 'Keep at least one active administrator.');
      }
      let saved: AdminUser | undefined;
      let changedFields: string[];
      if (deleting) {
        await client.query('UPDATE public.userinfo SET deleted_at=now() WHERE "UID"=$1', [id]);
        changedFields = ['deleted_at'];
      } else {
        const updated = await client.query<UserRow>(`UPDATE public.userinfo SET first_name=$1,middle_name=$2,last_name=$3,username=$4,roles=$5,status=$6 WHERE "UID"=$7 RETURNING ${columns}`,
          [input.firstName.trim(), input.middleName.trim() || null, input.lastName.trim(), input.username, input.role, input.status, id]);
        saved = serialize(updated.rows[0]);
        const before = serialize(target);
        changedFields = (Object.keys(input) as (keyof EditUserRequest)[]).filter(key => key in before && before[key] !== saved![key]);
      }
      if (deleting || input.role !== (isAdminRole(target.roles ?? '') ? 'admin' : 'player') || input.status !== target.status) {
        await client.query("DELETE FROM public.scrabbai_sessions WHERE sess->>'userUid'=$1", [String(id)]);
      }
      await client.query('INSERT INTO public.scrabbai_admin_audit (actor_uid,target_uid,action,changed_fields) VALUES ($1,$2,$3,$4)', [actor.uid, id, deleting ? 'delete_user' : 'edit_user', JSON.stringify(changedFields)]);
      await client.query('COMMIT');
      res.json({ message: deleting ? 'The account was deleted.' : 'Changes saved.', user: saved });
    } catch (error) {
      await client.query('ROLLBACK');
      if (error instanceof AdminError) { res.status(error.status).json({ message: error.message }); return; }
      if ((error as { code?: string }).code === '23505') { res.status(409).json({ message: 'That username is already taken.' }); return; }
      throw error;
    } finally { client.release(); }
  });
  return router;
}

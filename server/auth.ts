import { Router, type Request, type RequestHandler } from 'express';
import session from 'express-session';
import connectPgSimple from 'connect-pg-simple';
import bcrypt from 'bcryptjs';
import { randomBytes } from 'node:crypto';
import { rateLimit } from 'express-rate-limit';
import { getDatabasePool } from './db.js';
import type { AuthUser } from '../shared/auth.js';

declare module 'express-session' { interface SessionData { userUid?: number; } }
interface UserRow {
  UID: number; first_name: string | null; middle_name: string | null;
  last_name: string | null; username: string; password: string; roles: string | null; status: string; deleted_at: Date | null;
}
const userColumns = '"UID", first_name, middle_name, last_name, username, password, roles, status, deleted_at';
const dummyHash = await bcrypt.hash(randomBytes(32).toString('hex'), 12);
const cookieName = 'scrabbai.sid';
const secureCookie = process.env.SESSION_COOKIE_SECURE === 'true' || process.env.NODE_ENV === 'production';
function publicUser(row: UserRow): AuthUser {
  return { uid: row.UID, firstName: row.first_name ?? '', middleName: row.middle_name ?? '',
    lastName: row.last_name ?? '', username: row.username, role: row.roles ?? 'player' };
}
export async function findSessionUser(req: Request): Promise<AuthUser | null> {
  if (!req.session.userUid) return null;
  const result = await getDatabasePool().query<UserRow>(`SELECT ${userColumns} FROM public.userinfo WHERE "UID"=$1 AND status='active' AND deleted_at IS NULL`, [req.session.userUid]);
  return result.rows[0] ? publicUser(result.rows[0]) : null;
}
export const requireSameOrigin: RequestHandler = (req, res, next) => {
  const expected = process.env.APP_ORIGIN || `${req.protocol}://${req.get('host')}`;
  if (req.get('X-Scrabbai-Request') !== '1' || (req.get('origin') && req.get('origin') !== expected)
    || req.get('sec-fetch-site') === 'cross-site') {
    res.status(403).json({ code: 'FORBIDDEN', message: 'Refresh this page and try again.' }); return;
  }
  next();
};
export function createAuthentication() {
  const secret = process.env.SESSION_SECRET;
  if (!secret || secret.length < 32) throw new Error('SESSION_SECRET must contain at least 32 characters.');
  const Store = connectPgSimple(session);
  const store = new Store({ pool: getDatabasePool(), tableName: 'scrabbai_sessions', ttl: 8 * 60 * 60,
    createTableIfMissing: false, pruneSessionInterval: 15 * 60,
    errorLog: () => console.error('The session database is temporarily unavailable.') });
  const middleware = session({ name: cookieName, secret, store, resave: false, saveUninitialized: false,
    cookie: { httpOnly: true, sameSite: 'lax', secure: secureCookie, path: '/' } });
  const router = Router();
  // A cross-origin form cannot supply this header; foreign fetches need a rejected CORS preflight.
  const sameOrigin = requireSameOrigin;
  const limiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 15, standardHeaders: 'draft-8', legacyHeaders: false,
    message: { code: 'RATE_LIMITED', message: 'Too many attempts. Please try again in 15 minutes.' } });
  async function signIn(req: Request, user: AuthUser, rememberMe: boolean) {
    await new Promise<void>((resolve, reject) => req.session.regenerate(error => error ? reject(error) : resolve()));
    req.session.userUid = user.uid;
    if (rememberMe) req.session.cookie.maxAge = 30 * 24 * 60 * 60 * 1000;
    await new Promise<void>((resolve, reject) => req.session.save(error => error ? reject(error) : resolve()));
  }
  router.get('/me', async (req, res) => {
    const user = await findSessionUser(req);
    if (!user) { res.status(401).json({ code: 'UNAUTHORIZED', message: 'Please log in to continue.' }); return; }
    res.json({ message: 'Signed in.', user });
  });
  router.post('/login', sameOrigin, limiter, async (req, res) => {
    const { username, password, rememberMe } = req.body ?? {};
    if (typeof username !== 'string' || !username.trim() || username.length > 100
      || typeof password !== 'string' || !password || Buffer.byteLength(password, 'utf8') > 72 || typeof rememberMe !== 'boolean') {
      res.status(400).json({ code: 'INVALID_INPUT', message: 'Enter your username and password.' }); return;
    }
    const result = await getDatabasePool().query<UserRow>(`SELECT ${userColumns} FROM public.userinfo WHERE lower(username)=lower($1) LIMIT 1`, [username.trim()]);
    const row = result.rows[0];
    const supportedHash = row && /^\$2[aby]\$\d{2}\$/.test(row.password ?? '');
    const valid = await bcrypt.compare(password, supportedHash ? row.password.replace(/^\$2y\$/, '$2b$') : dummyHash);
    if (!row || !supportedHash || !valid || row.status !== 'active' || row.deleted_at) {
      res.status(401).json({ code: 'INVALID_CREDENTIALS', message: 'Your username or password is incorrect.' }); return;
    }
    const user = publicUser(row);
    await signIn(req, user, rememberMe);
    res.json({ message: 'Welcome back!', user });
  });
  router.post('/register', sameOrigin, limiter, async (req, res) => {
    const { firstName, middleName = '', lastName, username, password } = req.body ?? {};
    if ([firstName, lastName].some(value => typeof value !== 'string' || !value.trim() || value.length > 80)
      || typeof middleName !== 'string' || middleName.length > 80
      || typeof username !== 'string' || !/^[A-Za-z0-9_]{3,32}$/.test(username)
      || typeof password !== 'string' || password.length < 10 || Buffer.byteLength(password, 'utf8') > 72) {
      res.status(400).json({ code: 'INVALID_INPUT', message: 'Enter your name, a username of 3–32 letters/numbers/underscores, and a password of at least 10 characters (maximum 72 bytes).' }); return;
    }
    const hash = await bcrypt.hash(password, 12);
    try {
      const result = await getDatabasePool().query<UserRow>(
        `INSERT INTO public.userinfo (first_name, middle_name, last_name, username, password, roles) VALUES ($1,$2,$3,$4,$5,'player') RETURNING ${userColumns}`,
        [firstName.trim(), middleName.trim() || null, lastName.trim(), username, hash]);
      const user = publicUser(result.rows[0]);
      await signIn(req, user, false);
      res.status(201).json({ message: 'Your account is ready!', user });
    } catch (error) {
      if ((error as { code?: string }).code === '23505') {
        res.status(409).json({ code: 'USERNAME_TAKEN', message: 'That username is already taken. Try another one.' }); return;
      }
      throw error;
    }
  });
  router.post('/logout', sameOrigin, async (req, res) => {
    await new Promise<void>((resolve, reject) => req.session.destroy(error => error ? reject(error) : resolve()));
    res.clearCookie(cookieName, { httpOnly: true, sameSite: 'lax', secure: secureCookie, path: '/' });
    res.json({ message: 'You have been logged out.' });
  });
  return { middleware, router, close: () => store.close() };
}

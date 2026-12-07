import express, { type ErrorRequestHandler } from 'express';
import path from 'node:path';
import { appRoot } from './env.js';
import { createAuthentication, findSessionUser } from './auth.js';
import { createAdminRouter } from './admin.js';
import { isAdminRole } from '../shared/admin.js';
import { createGamesRouter } from './games.js';

export async function createApp(production: boolean, app = express()) {
  const auth = createAuthentication();
  app.disable('x-powered-by');
  if (process.env.VERCEL === '1' || process.env.TRUST_PROXY === '1') app.set('trust proxy', 1);
  app.use(express.json({ limit: '96kb' }));
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'same-origin'); next();
  });
  app.use('/api', (_req, res, next) => { res.setHeader('Cache-Control', 'no-store'); next(); });
  app.get('/api/health', (_req, res) => res.json({ status: 'ok', authentication: 'configured' }));
  app.use(['/api/auth', '/api/admin', '/api/games', '/play', '/admin'], auth.middleware);
  app.use('/api/auth', auth.router);
  app.use('/api/admin', createAdminRouter());
  app.use('/api/games', createGamesRouter());
  app.use('/admin', async (req, res, next) => {
    res.setHeader('Cache-Control', 'no-store');
    const user = await findSessionUser(req);
    if (!user) { res.redirect('/login'); return; }
    if (!isAdminRole(user.role)) { res.redirect('/play'); return; }
    next();
  });
  app.use('/play', async (req, res, next) => {
    res.setHeader('Cache-Control', 'no-store');
    if (!await findSessionUser(req)) { res.redirect('/login'); return; } next();
  });
  app.use('/api', (_req, res) => res.status(404).json({ message: 'API route not found.' }));
  let closeVite: (() => Promise<void>) | undefined;
  if (production) {
    app.use(express.static(path.join(appRoot, 'dist'), { index: false }));
    app.get('/{*path}', (_req, res) => res.sendFile(path.join(appRoot, 'dist/index.html')));
  } else {
    const { createServer } = await import('vite');
    const vite = await createServer({ root: appRoot, server: { middlewareMode: true }, appType: 'spa' });
    app.use(vite.middlewares); closeVite = () => vite.close();
  }
  const errors: ErrorRequestHandler = (error: { type?: string }, _req, res, _next) => {
    if (error.type === 'entity.parse.failed' || error.type === 'entity.too.large') {
      res.status(400).json({ code: 'INVALID_INPUT', message: 'The request could not be read. Please try again.' }); return;
    }
    console.error('A request could not be completed. No credentials have been logged.');
    res.status(503).json({ code: 'SERVER_ERROR', message: 'We can’t reach your account right now. Please try again shortly.' });
  };
  app.use(errors);
  return { app, close: async () => { auth.close(); await closeVite?.(); } };
}

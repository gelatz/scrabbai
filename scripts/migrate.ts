import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import pg from 'pg';
import { appRoot } from '../server/env.js';

const connection = process.env.DATABASE_URL_UNPOOLED;
if (!connection) throw new Error('DATABASE_URL_UNPOOLED is required for migrations.');
const url = new URL(connection);
url.searchParams.set('sslmode', 'verify-full');
const client = new pg.Client({ connectionString: url.toString(), connectionTimeoutMillis: 10000 });
try {
  await client.connect();
  await client.query('BEGIN');
  await client.query("SELECT pg_advisory_xact_lock(hashtext('scrabbai-migrations'))");
  await client.query('CREATE TABLE IF NOT EXISTS public.scrabbai_migrations (name text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())');
  for (const name of readdirSync(path.join(appRoot, 'migrations')).filter(name => name.endsWith('.sql')).sort()) {
    if ((await client.query('SELECT 1 FROM public.scrabbai_migrations WHERE name=$1', [name])).rowCount) continue;
    await client.query(readFileSync(path.join(appRoot, 'migrations', name), 'utf8'));
    await client.query('INSERT INTO public.scrabbai_migrations (name) VALUES ($1)', [name]);
    console.log(`Applied ${name}`);
  }
  await client.query('COMMIT');
  console.log('Database migrations complete.');
} catch {
  await client.query('ROLLBACK').catch(() => {});
  console.error('Database migration failed and was rolled back. Check the connection and existing schema.');
  process.exitCode = 1;
} finally { await client.end(); }

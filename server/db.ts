import './env.js';
import pg from 'pg';
import { attachDatabasePool } from '@vercel/functions';

let databasePool: pg.Pool | undefined;

export function getDatabasePool(): pg.Pool {
  if (databasePool) return databasePool;
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error('DATABASE_URL is not configured. Pull the Neon environment into .env.local.');
  }

  const connectionUrl = new URL(connectionString);
  connectionUrl.searchParams.set('sslmode', 'verify-full');
  databasePool = new pg.Pool({
    connectionString: connectionUrl.toString(),
    max: 5,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 10_000,
    query_timeout: 10_000,
  });
  databasePool.on('error', () => {
    // Avoid logging driver errors that could include connection details.
    console.error('An idle database connection failed. The pool will replace it when needed.');
  });
  if (process.env.VERCEL === '1') attachDatabasePool(databasePool);
  return databasePool;
}

export async function closeDatabasePool(): Promise<void> {
  const pool = databasePool;
  databasePool = undefined;
  if (pool) await pool.end();
}

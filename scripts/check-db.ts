import { closeDatabasePool, getDatabasePool } from '../server/db.js';

try {
  const result = await getDatabasePool().query<{ connected: number }>('SELECT 1 AS connected');
  if (result.rows[0]?.connected !== 1) throw new Error('Unexpected database response.');
  console.log('Neon connection verified (read-only SELECT 1).');
} catch {
  console.error('Neon connection check failed. Check .env.local, database availability, and network access.');
  process.exitCode = 1;
} finally {
  await closeDatabasePool();
}

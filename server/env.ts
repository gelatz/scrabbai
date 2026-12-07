import { existsSync } from 'node:fs';
import { loadEnvFile } from 'node:process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

// Source runs under tsx; the production server is emitted to dist-server/server/.
export const appRoot = process.env.VERCEL === '1' ? process.cwd() : fileURLToPath(new URL(import.meta.url.endsWith('.ts') ? '../' : '../../', import.meta.url));

// Existing process variables win, followed by local secrets, then shared defaults.
for (const filename of process.env.SCRABBAI_ENV_FILE ? [process.env.SCRABBAI_ENV_FILE] : ['.env.local', '.env']) {
  const filenamePath = path.join(appRoot, filename);
  if (existsSync(filenamePath)) loadEnvFile(filenamePath);
}

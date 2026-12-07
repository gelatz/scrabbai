import { cp, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const destination = path.join(root, 'public', 'assets');
await mkdir(destination, { recursive: true });
await cp(path.join(root, 'dist', 'assets'), destination, { recursive: true });
console.log('Frontend assets prepared for the Vercel CDN.');

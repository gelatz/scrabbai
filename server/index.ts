import { createApp } from './app.js';
import { closeDatabasePool } from './db.js';

const production = process.env.NODE_ENV === 'production' || process.argv[1]?.endsWith('.js');
const { app, close } = await createApp(Boolean(production));
const port = Number(process.env.PORT) || 3000;
const server = app.listen(port, '127.0.0.1', () => console.log(`Scrabbai is ready at http://localhost:${port}`));

async function shutdown() {
  server.close(async () => { await close(); await closeDatabasePool(); process.exit(0); });
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);

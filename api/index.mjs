import { createApp } from '../dist-server/server/app.js';

// Vercel hosts the React build on its CDN and passes API/protected routes here.
const { app } = await createApp(true);
export default app;

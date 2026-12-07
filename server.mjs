import express from 'express';
import { createApp } from './dist-server/server/app.js';

// The build already compiles the TypeScript backend. Vercel owns the listener.
const { app } = await createApp(true, express());
export default app;

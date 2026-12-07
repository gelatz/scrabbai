import express from 'express';
import { createApp } from './server/app.js';

// Vercel owns the listener and can reuse this app for concurrent requests.
const { app } = await createApp(true, express());
export default app;

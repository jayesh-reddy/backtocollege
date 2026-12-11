import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import cors from 'cors';
import { getDbMode, initDb } from './db/index.js';
import { seedIfEmpty } from './db/seed.js';
import { getStorageMode, initStorage } from './storage/index.js';
import memoriesRouter from './routes/memories.js';
import uploadersRouter from './routes/uploaders.js';
import feedbackRouter from './routes/feedback.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 5000);

const app = express();

app.use(
  cors({
    origin: process.env.CLIENT_ORIGIN ? process.env.CLIENT_ORIGIN.split(',') : true,
    credentials: true,
  })
);
app.use(express.json({ limit: '10mb' }));

app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    app: 'Back to COLLEGE',
    dbMode: getDbMode(),
    storageMode: getStorageMode(),
  });
});

app.use('/api/memories', memoriesRouter);
app.use('/api/memories', feedbackRouter);
app.use('/api/uploaders', uploadersRouter);

// Serve built Vite client in production if present
const clientDist = path.resolve(__dirname, '../client/dist');
if (fs.existsSync(clientDist)) {
  app.use(express.static(clientDist));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api')) return next();
    return res.sendFile(path.join(clientDist, 'index.html'));
  });
}

app.use((err, _req, res, _next) => {
  console.error('[API Error]', err);
  res.status(err.status || 500).json({
    error: err.message || 'Internal server error',
  });
});

async function start() {
  await initDb();
  await initStorage();
  await seedIfEmpty();

  app.listen(PORT, () => {
    console.log(`[Server] Back to COLLEGE API running at http://localhost:${PORT}`);
  });
}

start().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});

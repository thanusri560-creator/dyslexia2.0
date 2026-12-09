import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { db } from './src/server/db/database.ts';
import { createExpressApp } from './src/server/app.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = parseInt(process.env.PORT || '3000', 10);
const isProd = process.env.NODE_ENV === 'production';

async function startServer() {
  console.log('[Dyslexia Platform] Initializing SQLite Database and schema...');
  await db.initialize();
  console.log('[Dyslexia Platform] Database initialized successfully.');

  const app = createExpressApp();

  const distPath = path.join(__dirname, 'dist');
  let mountedVite = false;

  if (!isProd) {
    try {
      // Development mode: mount Vite dev middleware
      const { createServer } = await import('vite');
      const vite = await createServer({
        server: {
          middlewareMode: true,
          host: '0.0.0.0',
          port: PORT,
          allowedHosts: true,
          hmr: process.env.DISABLE_HMR !== 'true',
          watch: process.env.DISABLE_HMR === 'true' ? null : {}
        },
        appType: 'spa'
      });

      app.use(vite.middlewares);
      mountedVite = true;
    } catch (viteErr) {
      console.warn('[Dyslexia Platform] Vite middleware unavailable, falling back to static dist:', viteErr);
    }
  }

  if (!mountedVite && fs.existsSync(distPath)) {
    // Production mode: serve built assets from dist
    const express = (await import('express')).default;
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`[Dyslexia Platform] Server running on http://0.0.0.0:${PORT}`);
    console.log(`[Dyslexia Platform] Mode: ${isProd ? 'Production' : 'Development'}`);
  });
}

startServer().catch(err => {
  console.error('[Dyslexia Platform] Fatal server startup error:', err);
  process.exit(1);
});

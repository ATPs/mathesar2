import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { handleExportCsv, handleImportCsv, handleRpcCall } from './server/rpc';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT ?? 3000);
const isProduction = process.env.NODE_ENV === 'production';

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '10mb' }));

  // Mathesar JSON-RPC 2.0 endpoint
  app.post('/api/rpc/v0/', handleRpcCall);
  app.post('/api/rpc/v0', handleRpcCall);

  // CSV Import & Export endpoints
  app.get('/api/export/table/:databaseId/:tableOid', handleExportCsv);
  app.post('/api/import/csv', handleImportCsv);

  // Health check
  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', service: 'mathesar-node' });
  });

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Mathesar server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start Mathesar server:', err);
  process.exit(1);
});

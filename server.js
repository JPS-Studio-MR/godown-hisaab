const http = require('http');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { InventoryStore, AppError } = require('./lib/store');
const {
  FirestoreInventoryStore,
  initFirestoreFromEnv,
} = require('./lib/firestore-store');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
};

function sendJson(res, status, data) {
  const body = JSON.stringify(data);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  res.end(body);
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk;
      if (raw.length > 5 * 1024 * 1024) {
        reject(new AppError('Request body bahut bada hai.', 413));
        req.destroy();
      }
    });
    req.on('end', () => {
      if (!raw.trim()) {
        resolve({});
        return;
      }
      try {
        resolve(JSON.parse(raw));
      } catch {
        reject(new AppError('Invalid JSON body.', 400));
      }
    });
    req.on('error', (err) => reject(err));
  });
}

function getLanIps() {
  const nets = os.networkInterfaces();
  const ips = [];
  for (const name of Object.keys(nets)) {
    for (const net of nets[name] || []) {
      const isV4 = net.family === 'IPv4' || net.family === 4;
      if (isV4 && !net.internal) {
        ips.push(net.address);
      }
    }
  }
  return ips;
}

function createStore(options = {}) {
  if (options.store) {
    return options.store;
  }

  const rawServiceAccount =
    options.firebaseServiceAccount !== undefined
      ? options.firebaseServiceAccount
      : !options.dataFile
      ? process.env.FIREBASE_SERVICE_ACCOUNT
      : '';

  if (rawServiceAccount && String(rawServiceAccount).trim()) {
    const { db, projectId } = initFirestoreFromEnv(rawServiceAccount);
    return new FirestoreInventoryStore(db, { projectId });
  }

  const dataFile =
    options.dataFile || path.join(__dirname, 'data', 'inventory.json');
  return new InventoryStore(dataFile);
}

function createServer(options = {}) {
  const publicDir = options.publicDir || path.join(__dirname, 'public');
  const store = createStore(options);
  const sseClients = new Set();
  let revision = Date.now();

  function broadcastSync(sourceClientId = '') {
    revision = Date.now();
    const payload = `event: sync\ndata: ${JSON.stringify({
      rev: revision,
      sourceClientId,
    })}\n\n`;
    for (const clientRes of sseClients) {
      try {
        clientRes.write(payload);
      } catch {
        sseClients.delete(clientRes);
      }
    }
  }

  const heartbeat = setInterval(() => {
    for (const clientRes of sseClients) {
      try {
        clientRes.write(': ping\n\n');
      } catch {
        sseClients.delete(clientRes);
      }
    }
  }, 25000);
  heartbeat.unref();

  const server = http.createServer(async (req, res) => {
    const reqUrl = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
    const pathname = reqUrl.pathname;
    const method = req.method.toUpperCase();
    const clientId = String(req.headers['x-client-id'] || '');

    try {
      // Real-time Server-Sent Events stream for Android / iOS / PC auto-sync
      if (pathname === '/api/events' && method === 'GET') {
        res.writeHead(200, {
          'Content-Type': 'text/event-stream; charset=utf-8',
          'Cache-Control': 'no-cache, no-transform',
          Connection: 'keep-alive',
        });
        res.write(
          `event: connected\ndata: ${JSON.stringify({ rev: revision })}\n\n`
        );
        sseClients.add(res);
        req.on('close', () => {
          sseClients.delete(res);
        });
        return;
      }

      // API Routes
      if (pathname === '/api/health' && method === 'GET') {
        return sendJson(res, 200, {
          ok: true,
          storage: store.storageType || 'local',
          projectId: store.projectId || null,
          rev: revision,
        });
      }

      if (pathname === '/api/network' && method === 'GET') {
        const addr = server.address();
        const port = (addr && addr.port) || Number(process.env.PORT) || 3456;
        const ips = getLanIps();
        return sendJson(res, 200, {
          port,
          ips,
          urls: ips.map((ip) => `http://${ip}:${port}`),
        });
      }

      if (pathname === '/api/state' && method === 'GET') {
        const state = await store.getState();
        return sendJson(res, 200, { ...state, rev: revision });
      }

      if (pathname === '/api/items' && method === 'POST') {
        const body = await readJsonBody(req);
        const result = await store.addItem(body);
        broadcastSync(clientId);
        return sendJson(res, 201, result);
      }

      const itemMatch = pathname.match(/^\/api\/items\/([^/]+)$/);
      if (itemMatch) {
        const itemId = decodeURIComponent(itemMatch[1]);
        if (method === 'PUT') {
          const body = await readJsonBody(req);
          const item = await store.updateItem(itemId, body);
          broadcastSync(clientId);
          return sendJson(res, 200, { item });
        }
        if (method === 'DELETE') {
          const result = await store.deleteItem(itemId);
          broadcastSync(clientId);
          return sendJson(res, 200, result);
        }
      }

      if (pathname === '/api/transactions' && method === 'POST') {
        const body = await readJsonBody(req);
        const result = await store.recordTransaction(body);
        broadcastSync(clientId);
        return sendJson(res, 201, result);
      }

      const txnMatch = pathname.match(/^\/api\/transactions\/([^/]+)$/);
      if (txnMatch && method === 'DELETE') {
        const txnId = decodeURIComponent(txnMatch[1]);
        const result = await store.deleteTransaction(txnId);
        broadcastSync(clientId);
        return sendJson(res, 200, result);
      }

      if (pathname === '/api/seed' && method === 'POST') {
        const state = await store.seedDemoData();
        broadcastSync(clientId);
        return sendJson(res, 200, state);
      }

      if (pathname === '/api/import' && method === 'POST') {
        const body = await readJsonBody(req);
        const state = await store.importState(body);
        broadcastSync(clientId);
        return sendJson(res, 200, state);
      }

      if (pathname === '/api/reset' && method === 'POST') {
        const state = await store.resetAll();
        broadcastSync(clientId);
        return sendJson(res, 200, state);
      }

      if (pathname.startsWith('/api/')) {
        return sendJson(res, 404, { error: 'API route nahi mila.' });
      }

      // Static File Serving
      let safePath = pathname === '/' ? '/index.html' : pathname;
      safePath = path.normalize(safePath).replace(/^(\.\.[/\\])+/, '');
      let filePath = path.join(publicDir, safePath);

      if (!filePath.startsWith(publicDir)) {
        res.writeHead(403);
        res.end('Forbidden');
        return;
      }

      if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
        filePath = path.join(publicDir, 'index.html');
      }

      const ext = path.extname(filePath).toLowerCase();
      const contentType = MIME_TYPES[ext] || 'application/octet-stream';
      const content = fs.readFileSync(filePath);
      res.writeHead(200, { 'Content-Type': contentType });
      res.end(content);
    } catch (err) {
      if (err instanceof AppError) {
        return sendJson(res, err.status, { error: err.message });
      }
      console.error('Server error:', err);
      return sendJson(res, 500, { error: 'Internal server error.' });
    }
  });

  server.on('close', () => {
    clearInterval(heartbeat);
    for (const clientRes of sseClients) {
      try {
        clientRes.end();
      } catch {}
    }
    sseClients.clear();
  });

  return server;
}

if (require.main === module) {
  const PORT = Number(process.env.PORT) || 3456;
  const server = createServer();
  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Godown Inventory App chal raha hai:`);
    console.log(`  PC / Local : http://localhost:${PORT}`);
    const ips = getLanIps();
    for (const ip of ips) {
      console.log(`  Phone Wi-Fi: http://${ip}:${PORT}`);
    }
    if (process.env.FIREBASE_SERVICE_ACCOUNT) {
      console.log(`Storage: Firebase Firestore (FIREBASE_SERVICE_ACCOUNT active)`);
    } else {
      console.log(`Storage: Local JSON (${path.join(__dirname, 'data', 'inventory.json')})`);
    }
  });
}

module.exports = { createServer, createStore };

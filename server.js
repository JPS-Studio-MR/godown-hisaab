const http = require('http');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { InventoryStore, AppError } = require('./lib/store');
const {
  FirestoreInventoryStore,
  initFirestoreFromEnv,
} = require('./lib/firestore-store');

const SESSION_COOKIE_NAME = 'godown_session';
const SESSION_MAX_AGE_SEC = 30 * 24 * 60 * 60;

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
};

function sendJson(res, status, data, extraHeaders = {}) {
  const body = JSON.stringify(data);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    ...extraHeaders,
  });
  res.end(body);
}

function parseCookies(cookieHeader) {
  const map = {};
  if (!cookieHeader) return map;
  for (const part of String(cookieHeader).split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const k = part.slice(0, idx).trim();
    const v = part.slice(idx + 1).trim();
    if (k) map[k] = decodeURIComponent(v);
  }
  return map;
}

function extractSessionToken(req) {
  const authHeader = String(req.headers.authorization || '');
  if (authHeader.toLowerCase().startsWith('bearer ')) {
    return authHeader.slice(7).trim();
  }
  const cookies = parseCookies(req.headers.cookie);
  return cookies[SESSION_COOKIE_NAME] || '';
}

function buildSessionCookie(req, token, maxAgeSec = SESSION_MAX_AGE_SEC) {
  const isHttps =
    req.headers['x-forwarded-proto'] === 'https' || Boolean(req.socket.encrypted);
  const parts = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'HttpOnly',
    'Path=/',
    'SameSite=Lax',
    `Max-Age=${maxAgeSec}`,
  ];
  if (isHttps) parts.push('Secure');
  return parts.join('; ');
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
  const sseClients = new Set(); // Set<{ res, userId }>
  let revision = Date.now();

  function broadcastSync(userId, sourceClientId = '') {
    revision = Date.now();
    const payload = `event: sync\ndata: ${JSON.stringify({
      rev: revision,
      sourceClientId,
    })}\n\n`;
    for (const client of sseClients) {
      if (client.userId !== userId) continue;
      try {
        client.res.write(payload);
      } catch {
        sseClients.delete(client);
      }
    }
  }

  const heartbeat = setInterval(() => {
    for (const client of sseClients) {
      try {
        client.res.write(': ping\n\n');
      } catch {
        sseClients.delete(client);
      }
    }
  }, 25000);
  heartbeat.unref();

  async function requireAuth(req) {
    const token = extractSessionToken(req);
    const user = await store.getSessionUser(token);
    if (!user) {
      throw new AppError('Pehle login karein (Authentication required).', 401);
    }
    return { user, token };
  }

  const server = http.createServer(async (req, res) => {
    const reqUrl = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
    const pathname = reqUrl.pathname;
    const method = req.method.toUpperCase();
    const clientId = String(req.headers['x-client-id'] || '');

    try {
      // --- Auth Routes ---
      if (pathname === '/api/auth/me' && method === 'GET') {
        const token = extractSessionToken(req);
        const user = await store.getSessionUser(token);
        return sendJson(res, 200, { user });
      }

      if (pathname === '/api/auth/register' && method === 'POST') {
        const body = await readJsonBody(req);
        const { user, token } = await store.registerUser(body);
        return sendJson(
          res,
          201,
          { user, token },
          { 'Set-Cookie': buildSessionCookie(req, token) }
        );
      }

      if (pathname === '/api/auth/login' && method === 'POST') {
        const body = await readJsonBody(req);
        const { user, token } = await store.loginUser(body);
        return sendJson(
          res,
          200,
          { user, token },
          { 'Set-Cookie': buildSessionCookie(req, token) }
        );
      }

      if (pathname === '/api/auth/logout' && method === 'POST') {
        const token = extractSessionToken(req);
        await store.logoutSession(token);
        return sendJson(
          res,
          200,
          { ok: true },
          { 'Set-Cookie': buildSessionCookie(req, '', 0) }
        );
      }

      // --- Public Health / Network Routes ---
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

      // --- Authenticated Real-Time SSE Stream (per-user isolated) ---
      if (pathname === '/api/events' && method === 'GET') {
        const { user } = await requireAuth(req);
        res.writeHead(200, {
          'Content-Type': 'text/event-stream; charset=utf-8',
          'Cache-Control': 'no-cache, no-transform',
          Connection: 'keep-alive',
        });
        res.write(
          `event: connected\ndata: ${JSON.stringify({ rev: revision, userId: user.id })}\n\n`
        );
        const clientEntry = { res, userId: user.id };
        sseClients.add(clientEntry);
        req.on('close', () => {
          sseClients.delete(clientEntry);
        });
        return;
      }

      // --- Authenticated & User-Isolated Inventory Routes ---
      if (pathname === '/api/state' && method === 'GET') {
        const { user } = await requireAuth(req);
        const state = await store.getState(user.id);
        return sendJson(res, 200, { ...state, rev: revision });
      }

      if (pathname === '/api/items' && method === 'POST') {
        const { user } = await requireAuth(req);
        const body = await readJsonBody(req);
        const result = await store.addItem(user.id, body);
        broadcastSync(user.id, clientId);
        return sendJson(res, 201, result);
      }

      const itemMatch = pathname.match(/^\/api\/items\/([^/]+)$/);
      if (itemMatch) {
        const itemId = decodeURIComponent(itemMatch[1]);
        if (method === 'PUT') {
          const { user } = await requireAuth(req);
          const body = await readJsonBody(req);
          const item = await store.updateItem(user.id, itemId, body);
          broadcastSync(user.id, clientId);
          return sendJson(res, 200, { item });
        }
        if (method === 'DELETE') {
          const { user } = await requireAuth(req);
          const result = await store.deleteItem(user.id, itemId);
          broadcastSync(user.id, clientId);
          return sendJson(res, 200, result);
        }
      }

      if (pathname === '/api/transactions' && method === 'POST') {
        const { user } = await requireAuth(req);
        const body = await readJsonBody(req);
        const result = await store.recordTransaction(user.id, body);
        broadcastSync(user.id, clientId);
        return sendJson(res, 201, result);
      }

      const txnMatch = pathname.match(/^\/api\/transactions\/([^/]+)$/);
      if (txnMatch && method === 'DELETE') {
        const { user } = await requireAuth(req);
        const txnId = decodeURIComponent(txnMatch[1]);
        const result = await store.deleteTransaction(user.id, txnId);
        broadcastSync(user.id, clientId);
        return sendJson(res, 200, result);
      }

      if (pathname === '/api/seed' && method === 'POST') {
        const { user } = await requireAuth(req);
        const state = await store.seedDemoData(user.id);
        broadcastSync(user.id, clientId);
        return sendJson(res, 200, state);
      }

      if (pathname === '/api/import' && method === 'POST') {
        const { user } = await requireAuth(req);
        const body = await readJsonBody(req);
        const state = await store.importState(user.id, body);
        broadcastSync(user.id, clientId);
        return sendJson(res, 200, state);
      }

      if (pathname === '/api/reset' && method === 'POST') {
        const { user } = await requireAuth(req);
        const state = await store.resetAll(user.id);
        broadcastSync(user.id, clientId);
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
      const headers = { 'Content-Type': contentType };
      if (safePath === '/sw.js' || safePath === '\\sw.js') {
        headers['Cache-Control'] = 'no-cache';
      }
      res.writeHead(200, headers);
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
    for (const client of sseClients) {
      try {
        client.res.end();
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

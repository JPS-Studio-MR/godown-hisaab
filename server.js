const http = require('http');
const fs = require('fs');
const os = require('os');
const path = require('path');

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

function createServer(options = {}) {
  const publicDir = options.publicDir || path.join(__dirname, 'public');

  const server = http.createServer((req, res) => {
    const reqUrl = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
    const pathname = reqUrl.pathname;
    const method = req.method.toUpperCase();

    const googleClientId =
      options.googleClientId !== undefined
        ? String(options.googleClientId)
        : String(process.env.GOOGLE_CLIENT_ID || '');

    if (pathname === '/api/config' && method === 'GET') {
      return sendJson(res, 200, {
        googleClientId: googleClientId.trim(),
        mode: 'byod-google-drive',
      });
    }

    if (pathname === '/api/health' && method === 'GET') {
      return sendJson(res, 200, {
        ok: true,
        mode: 'byod-google-drive',
        googleConfigured: Boolean(googleClientId.trim()),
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

    if (pathname.startsWith('/api/')) {
      return sendJson(res, 404, { error: 'API route nahi mila.' });
    }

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
  });

  return server;
}

if (require.main === module) {
  const PORT = Number(process.env.PORT) || 3456;
  const server = createServer();
  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Godown Hisaab (BYOD Google Drive) chal raha hai:`);
    console.log(`  PC / Local : http://localhost:${PORT}`);
    const ips = getLanIps();
    for (const ip of ips) {
      console.log(`  Phone Wi-Fi: http://${ip}:${PORT}`);
    }
    console.log(
      `  GOOGLE_CLIENT_ID: ${
        process.env.GOOGLE_CLIENT_ID ? 'Configured' : 'NOT SET (set GOOGLE_CLIENT_ID env var)'
      }`
    );
  });
}

module.exports = { createServer };

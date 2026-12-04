const http = require('http');
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
};

const GOOGLE_SCOPES = [
  'https://www.googleapis.com/auth/drive.appdata',
  'https://www.googleapis.com/auth/userinfo.profile',
  'https://www.googleapis.com/auth/userinfo.email',
].join(' ');

const ADMIN_EMAIL = 'pawansaini0064@gmail.com';
const VALID_UNITS = ['Case', 'Box', 'Bora', 'Bag', 'Pcs', 'Packet', 'Kg', 'Ltr', 'Jar', 'Tin'];
const VALID_CATEGORIES = [
  'Kirana / Grains',
  'Oil & Ghee',
  'Masala & Spices',
  'Cold Drinks & Beverages',
  'Snacks & Biscuits',
  'Personal & Home Care',
  'General',
];

function sendJson(res, status, data, extraHeaders = {}) {
  const body = JSON.stringify(data);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    ...extraHeaders,
  });
  res.end(body);
}

function sendRedirect(res, location, extraHeaders = {}) {
  res.writeHead(302, {
    Location: location,
    'Cache-Control': 'no-store',
    ...extraHeaders,
  });
  res.end();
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

function parseCookies(req) {
  const out = {};
  const raw = req.headers.cookie || '';
  for (const part of raw.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) {
      try {
        out[key] = decodeURIComponent(val);
      } catch {
        out[key] = val;
      }
    }
  }
  return out;
}

function getExternalOrigin(req) {
  const protoHeader = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim();
  const hostHeader = String(req.headers['x-forwarded-host'] || req.headers.host || 'localhost').split(',')[0].trim();
  const proto = protoHeader || (req.socket && req.socket.encrypted ? 'https' : 'http');
  return `${proto}://${hostHeader}`;
}

function collectJsonBody(req, maxBytes = 15 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    let aborted = false;

    req.on('data', (chunk) => {
      if (aborted) return;
      total += chunk.length;
      if (total > maxBytes) {
        aborted = true;
        reject(Object.assign(new Error('Image ya request size bahut bada hai (max 15 MB).'), { statusCode: 413 }));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });

    req.on('end', () => {
      if (aborted) return;
      const raw = Buffer.concat(chunks).toString('utf8');
      if (!raw.trim()) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch {
        reject(Object.assign(new Error('Invalid JSON payload.'), { statusCode: 400 }));
      }
    });

    req.on('error', (err) => {
      if (!aborted) reject(err);
    });
  });
}

function normalizeUnit(raw) {
  const val = String(raw || '').trim().toLowerCase();
  if (!val) return 'Pcs';
  if (val === 'cs' || /\b(case|cases|cs)\b/.test(val)) return 'Case';
  if (val.includes('box') || val.includes('peti') || val.includes('ctn') || val.includes('carton')) return 'Box';
  if (val.includes('bora') || val.includes('sack')) return 'Bora';
  if (val.includes('bag')) return 'Bag';
  if (val.includes('pkt') || val.includes('packet') || val.includes('pack')) return 'Packet';
  if (val.includes('kg') || val.includes('kilo')) return 'Kg';
  if (val === 'l' || /\bltr\b|\blitre\b|\bl\b/.test(val) || val.includes('ltr') || val.includes('lit')) return 'Ltr';
  if (val.includes('jar')) return 'Jar';
  if (val.includes('tin')) return 'Tin';
  if (/\b(pcs|pc|nag|piece|pieces)\b/.test(val)) return 'Pcs';
  const exact = VALID_UNITS.find((u) => u.toLowerCase() === val);
  return exact || 'Pcs';
}

function normalizeCategory(raw) {
  const val = String(raw || '').trim();
  if (!val) return 'General';
  const match = VALID_CATEGORIES.find((c) => c.toLowerCase() === val.toLowerCase());
  return match || val;
}

function parseInvoiceNumber(val) {
  if (typeof val === 'number') {
    return Number.isFinite(val) ? val : 0;
  }
  const cleaned = String(val ?? '')
    .replace(/[₹,%]/g, '')
    .replace(/,/g, '')
    .trim();
  if (!cleaned) return 0;
  const num = Number(cleaned);
  return Number.isFinite(num) ? num : 0;
}

function computeInvoiceNetRates(parsed) {
  const rawItems = Array.isArray(parsed?.items) ? parsed.items : [];
  const preparedRows = rawItems
    .map((row) => {
      const itemName = String(row?.itemName || row?.name || '').trim();
      if (!itemName) return null;

      const qtyNum = parseInvoiceNumber(row?.quantity ?? row?.qty);
      const quantity = qtyNum > 0 ? Math.round(qtyNum * 1000) / 1000 : 1;
      const unit = normalizeUnit(row?.unit);
      const listedRate = Math.max(
        0,
        parseInvoiceNumber(row?.listedRate ?? row?.purchaseRate ?? row?.rate)
      );
      const discountPercent = Math.min(
        100,
        Math.max(0, parseInvoiceNumber(row?.discountPercent ?? row?.discPercent))
      );
      const sgstPercent = Math.max(0, parseInvoiceNumber(row?.sgstPercent));
      const cgstPercent = Math.max(0, parseInvoiceNumber(row?.cgstPercent));
      const igstPercent = Math.max(0, parseInvoiceNumber(row?.igstPercent));
      const cessPercent = Math.max(0, parseInvoiceNumber(row?.cessPercent));
      const rowAmount = Math.max(
        0,
        parseInvoiceNumber(row?.rowAmount ?? row?.amount ?? row?.lineTotal)
      );
      const effectiveRowAmount =
        rowAmount > 0
          ? rowAmount
          : Math.round(quantity * listedRate * (1 - discountPercent / 100) * 100) / 100;

      return {
        itemName,
        quantity,
        unit,
        listedRate: Math.round(listedRate * 100) / 100,
        discountPercent: Math.round(discountPercent * 100) / 100,
        sgstPercent: Math.round(sgstPercent * 100) / 100,
        cgstPercent: Math.round(cgstPercent * 100) / 100,
        igstPercent: Math.round(igstPercent * 100) / 100,
        cessPercent: Math.round(cessPercent * 100) / 100,
        rowAmount: Math.round(rowAmount * 100) / 100,
        effectiveRowAmount,
        category: normalizeCategory(row?.category),
      };
    })
    .filter(Boolean);

  const sumOfRowAmounts =
    Math.round(preparedRows.reduce((sum, r) => sum + r.effectiveRowAmount, 0) * 100) / 100;
  const subTotal = Math.max(0, Math.round(parseInvoiceNumber(parsed?.subTotal) * 100) / 100);
  const printedGrandTotal = Math.max(
    0,
    Math.round(parseInvoiceNumber(parsed?.printedGrandTotal ?? parsed?.grandTotal) * 100) / 100
  );

  const isSummaryMatchesRows =
    printedGrandTotal > 0 && Math.abs(printedGrandTotal - sumOfRowAmounts) <= 5;
  const isTaxAddedInSummary =
    printedGrandTotal > 0 && sumOfRowAmounts > 0 && printedGrandTotal > sumOfRowAmounts + 5;
  const taxMode = isTaxAddedInSummary
    ? 'pre_tax_plus_gst'
    : isSummaryMatchesRows || preparedRows.some((r) => r.rowAmount > 0)
    ? 'final_row_amount'
    : 'net_rate';

  const items = preparedRows.map((r) => {
    const rowTaxTotal = r.sgstPercent + r.cgstPercent + r.igstPercent + r.cessPercent;
    const preTaxRate =
      r.rowAmount > 0
        ? r.rowAmount / r.quantity
        : r.listedRate * (1 - r.discountPercent / 100);

    let netRate;
    let totalTaxPercent = Math.round(rowTaxTotal * 100) / 100;
    let calcMode = 'final_row_amount';

    if (isTaxAddedInSummary) {
      calcMode = 'pre_tax_plus_gst';
      if (rowTaxTotal > 0) {
        netRate = Number((preTaxRate * (1 + rowTaxTotal / 100)).toFixed(2));
      } else {
        const factor = printedGrandTotal / sumOfRowAmounts;
        netRate = Number((preTaxRate * factor).toFixed(2));
        totalTaxPercent = Number(((factor - 1) * 100).toFixed(2));
      }
    } else {
      netRate = Number(preTaxRate.toFixed(2));
      calcMode = r.rowAmount > 0 ? 'final_row_amount' : 'net_rate';
    }

    return {
      itemName: r.itemName,
      quantity: r.quantity,
      unit: r.unit,
      purchaseRate: netRate,
      listedRate: r.listedRate,
      discountPercent: r.discountPercent,
      sgstPercent: r.sgstPercent,
      cgstPercent: r.cgstPercent,
      igstPercent: r.igstPercent,
      cessPercent: r.cessPercent,
      totalTaxPercent,
      preTaxRate: Number(preTaxRate.toFixed(2)),
      rowAmount: r.rowAmount,
      calcMode,
      category: r.category,
    };
  });

  return {
    subTotal,
    printedGrandTotal,
    sumOfRowAmounts,
    taxMode,
    items,
  };
}

function extractJsonFromGeminiText(text) {
  const cleaned = String(text || '')
    .trim()
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  try {
    const parsed = JSON.parse(cleaned);
    return Array.isArray(parsed) ? { items: parsed } : parsed;
  } catch {
    const objStart = cleaned.indexOf('{');
    const objEnd = cleaned.lastIndexOf('}');
    if (objStart !== -1 && objEnd > objStart) {
      return JSON.parse(cleaned.slice(objStart, objEnd + 1));
    }
    const arrStart = cleaned.indexOf('[');
    const arrEnd = cleaned.lastIndexOf(']');
    if (arrStart !== -1 && arrEnd > arrStart) {
      return { items: JSON.parse(cleaned.slice(arrStart, arrEnd + 1)) };
    }
    throw new Error('AI bill se valid JSON read nahi kar paya. Kripya saaf photo try karein.');
  }
}

function createSessionStore(dataDir, secretSeed) {
  const sessionsFile = path.join(dataDir, 'oauth_sessions.json');
  const keyFile = path.join(dataDir, '.session_key');
  let keyBuf = null;

  function ensureDir() {
    fs.mkdirSync(dataDir, { recursive: true });
  }

  function getEncryptionKey() {
    if (keyBuf) return keyBuf;
    if (secretSeed) {
      keyBuf = crypto.createHash('sha256').update(String(secretSeed)).digest();
      return keyBuf;
    }
    ensureDir();
    if (fs.existsSync(keyFile)) {
      keyBuf = Buffer.from(fs.readFileSync(keyFile, 'utf8').trim(), 'hex');
      if (keyBuf.length === 32) return keyBuf;
    }
    keyBuf = crypto.randomBytes(32);
    fs.writeFileSync(keyFile, keyBuf.toString('hex'), 'utf8');
    return keyBuf;
  }

  function encryptSecret(plain) {
    if (!plain) return '';
    const key = getEncryptionKey();
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
    const enc = Buffer.concat([cipher.update(String(plain), 'utf8'), cipher.final()]);
    const tag = cipher.getAuthTag();
    return `${iv.toString('hex')}:${tag.toString('hex')}:${enc.toString('hex')}`;
  }

  function decryptSecret(tokenStr) {
    if (!tokenStr) return '';
    const parts = String(tokenStr).split(':');
    if (parts.length !== 3) return '';
    try {
      const key = getEncryptionKey();
      const iv = Buffer.from(parts[0], 'hex');
      const tag = Buffer.from(parts[1], 'hex');
      const enc = Buffer.from(parts[2], 'hex');
      const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
      decipher.setAuthTag(tag);
      return Buffer.concat([decipher.update(enc), decipher.final()]).toString('utf8');
    } catch {
      return '';
    }
  }

  function readAll() {
    try {
      if (!fs.existsSync(sessionsFile)) return {};
      const parsed = JSON.parse(fs.readFileSync(sessionsFile, 'utf8'));
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch {
      return {};
    }
  }

  function writeAll(map) {
    ensureDir();
    fs.writeFileSync(sessionsFile, JSON.stringify(map, null, 2), 'utf8');
  }

  return {
    get(sid) {
      if (!sid) return null;
      const all = readAll();
      const rec = all[sid];
      if (!rec) return null;
      return {
        ...rec,
        accessToken: decryptSecret(rec.accessTokenEnc),
        refreshToken: decryptSecret(rec.refreshTokenEnc),
      };
    },
    set(sid, session) {
      const all = readAll();
      all[sid] = {
        user: session.user,
        expiresAt: Number(session.expiresAt || 0),
        accessTokenEnc: encryptSecret(session.accessToken),
        refreshTokenEnc: encryptSecret(session.refreshToken),
        updatedAt: new Date().toISOString(),
      };
      writeAll(all);
    },
    delete(sid) {
      if (!sid) return;
      const all = readAll();
      if (all[sid]) {
        delete all[sid];
        writeAll(all);
      }
    },
  };
}

function createServer(options = {}) {
  const publicDir = options.publicDir || path.join(__dirname, 'public');
  const dataDir = options.dataDir || path.join(__dirname, 'data');
  const fetchFn = options.fetchFn || globalThis.fetch;

  const googleClientId = (
    options.googleClientId !== undefined
      ? String(options.googleClientId)
      : String(process.env.GOOGLE_CLIENT_ID || '')
  ).trim();

  const googleClientSecret = (
    options.googleClientSecret !== undefined
      ? String(options.googleClientSecret)
      : String(process.env.GOOGLE_CLIENT_SECRET || '')
  ).trim();

  const geminiApiKey = (
    options.geminiApiKey !== undefined
      ? String(options.geminiApiKey)
      : String(process.env.GEMINI_API_KEY || '')
  ).trim();

  const geminiRetryDelayMs =
    options.geminiRetryDelayMs !== undefined ? Number(options.geminiRetryDelayMs) : 1000;

  const customerSheetWebhook = (
    options.customerSheetWebhook !== undefined
      ? String(options.customerSheetWebhook)
      : String(process.env.CUSTOMER_SHEET_WEBHOOK || '')
  ).trim();

  const sessionStore = createSessionStore(
    dataDir,
    options.sessionSecret || process.env.SESSION_SECRET || googleClientSecret
  );

  const customersFile = path.join(dataDir, 'customers.json');
  const ticketsFile = path.join(dataDir, 'support_tickets.json');
  const verifiedAdminTokens = new Map();

  function readJsonArray(filePath) {
    try {
      if (!fs.existsSync(filePath)) return [];
      const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8'));
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  function writeJsonArray(filePath, list) {
    fs.mkdirSync(dataDir, { recursive: true });
    fs.writeFileSync(filePath, JSON.stringify(list, null, 2), 'utf8');
  }

  function forwardToWebhook(payload) {
    if (!customerSheetWebhook) return;
    fetchFn(customerSheetWebhook, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }).catch(() => {});
  }

  async function verifyAdminRequest(req) {
    const cookies = parseCookies(req);
    const sid = cookies.godown_sid;
    const session = sessionStore.get(sid);
    if (session?.user?.email && session.user.email.toLowerCase() === ADMIN_EMAIL) {
      return { ok: true, email: session.user.email };
    }

    const auth = String(req.headers.authorization || '');
    if (auth.startsWith('Bearer ')) {
      const token = auth.slice(7).trim();
      if (!token) return { ok: false };
      const cached = verifiedAdminTokens.get(token);
      if (cached && Date.now() < cached.expiresAt) {
        return { ok: true, email: cached.email };
      }
      try {
        const userRes = await fetchFn('https://www.googleapis.com/oauth2/v3/userinfo', {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (userRes.ok) {
          const profile = await userRes.json().catch(() => ({}));
          const email = String(profile?.email || '').trim().toLowerCase();
          if (email === ADMIN_EMAIL) {
            verifiedAdminTokens.set(token, { email, expiresAt: Date.now() + 300000 });
            return { ok: true, email };
          }
        }
      } catch {
        return { ok: false };
      }
    }
    return { ok: false };
  }

  async function refreshSessionToken(sid, session, reqOrigin) {
    if (!session || !session.refreshToken || !googleClientId || !googleClientSecret) {
      return { ok: false, revoked: !session?.refreshToken, error: 'Refresh token unavailable' };
    }

    const params = new URLSearchParams({
      client_id: googleClientId,
      client_secret: googleClientSecret,
      refresh_token: session.refreshToken,
      grant_type: 'refresh_token',
    });

    const tokenRes = await fetchFn('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: params.toString(),
    });

    const tokenJson = await tokenRes.json().catch(() => ({}));
    if (!tokenRes.ok || !tokenJson.access_token) {
      const errCode = String(tokenJson.error || '');
      const revoked = errCode === 'invalid_grant';
      if (revoked) {
        sessionStore.delete(sid);
      }
      return {
        ok: false,
        revoked,
        error: tokenJson.error_description || tokenJson.error || `Token refresh failed (${tokenRes.status})`,
      };
    }

    const expiresIn = Number(tokenJson.expires_in || 3500);
    const updated = {
      user: session.user,
      accessToken: tokenJson.access_token,
      refreshToken: tokenJson.refresh_token || session.refreshToken,
      expiresAt: Date.now() + expiresIn * 1000,
    };
    sessionStore.set(sid, updated);
    return { ok: true, session: updated };
  }

  function makeSessionCookie(sid, reqOrigin, clear = false) {
    const isHttps = reqOrigin.startsWith('https://');
    const oneYearMs = 365 * 24 * 60 * 60 * 1000;
    const maxAgeSec = clear ? 0 : 365 * 24 * 60 * 60;
    const expiresUtc = clear
      ? 'Thu, 01 Jan 1970 00:00:00 GMT'
      : new Date(Date.now() + oneYearMs).toUTCString();
    const parts = [
      `godown_sid=${clear ? '' : encodeURIComponent(sid)}`,
      'HttpOnly',
      'Path=/',
      'SameSite=Lax',
      `Max-Age=${maxAgeSec}`,
      `Expires=${expiresUtc}`,
    ];
    if (isHttps) parts.push('Secure');
    return parts.join('; ');
  }

  const server = http.createServer(async (req, res) => {
    try {
      const reqOrigin = getExternalOrigin(req);
      const reqUrl = new URL(req.url, reqOrigin);
      const pathname = reqUrl.pathname;
      const method = req.method.toUpperCase();

      if (pathname === '/api/config' && method === 'GET') {
        return sendJson(res, 200, {
          googleClientId,
          offlineAuthEnabled: Boolean(googleClientId && googleClientSecret),
          aiScanEnabled: Boolean(geminiApiKey),
          mode: 'byod-google-drive',
        });
      }

      if (pathname === '/api/health' && method === 'GET') {
        return sendJson(res, 200, {
          ok: true,
          mode: 'byod-google-drive',
          googleConfigured: Boolean(googleClientId),
          offlineAuthEnabled: Boolean(googleClientId && googleClientSecret),
          aiScanEnabled: Boolean(geminiApiKey),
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

      // --- Offline Google OAuth Endpoints ---

      if (pathname === '/api/auth/google/start' && method === 'GET') {
        if (!googleClientId || !googleClientSecret) {
          return sendRedirect(res, '/?auth_error=' + encodeURIComponent('Server par GOOGLE_CLIENT_SECRET configured nahi hai.'));
        }
        const stateToken = crypto.randomBytes(16).toString('hex');
        const redirectUri = `${reqOrigin}/api/auth/google/callback`;
        const authParams = new URLSearchParams({
          client_id: googleClientId,
          redirect_uri: redirectUri,
          response_type: 'code',
          scope: GOOGLE_SCOPES,
          access_type: 'offline',
          prompt: 'consent',
          include_granted_scopes: 'true',
          state: stateToken,
        });
        const stateCookie = `godown_oauth_state=${stateToken}; HttpOnly; Path=/; SameSite=Lax; Max-Age=600${
          reqOrigin.startsWith('https://') ? '; Secure' : ''
        }`;
        return sendRedirect(res, `https://accounts.google.com/o/oauth2/v2/auth?${authParams.toString()}`, {
          'Set-Cookie': stateCookie,
        });
      }

      if (pathname === '/api/auth/google/callback' && method === 'GET') {
        const oauthErr = reqUrl.searchParams.get('error');
        if (oauthErr) {
          return sendRedirect(res, '/?auth_error=' + encodeURIComponent(`Google login cancel ya fail hua: ${oauthErr}`));
        }
        const code = reqUrl.searchParams.get('code') || '';
        const returnedState = reqUrl.searchParams.get('state') || '';
        const cookies = parseCookies(req);
        if (!code || !returnedState || cookies.godown_oauth_state !== returnedState) {
          return sendRedirect(res, '/?auth_error=' + encodeURIComponent('OAuth state verification fail hui. Dubara try karein.'));
        }

        const redirectUri = `${reqOrigin}/api/auth/google/callback`;
        const tokenParams = new URLSearchParams({
          code,
          client_id: googleClientId,
          client_secret: googleClientSecret,
          redirect_uri: redirectUri,
          grant_type: 'authorization_code',
        });

        const tokenRes = await fetchFn('https://oauth2.googleapis.com/token', {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: tokenParams.toString(),
        });
        const tokenJson = await tokenRes.json().catch(() => ({}));
        if (!tokenRes.ok || !tokenJson.access_token) {
          return sendRedirect(
            res,
            '/?auth_error=' + encodeURIComponent(tokenJson.error_description || 'Google token exchange fail hua.')
          );
        }

        const userRes = await fetchFn('https://www.googleapis.com/oauth2/v3/userinfo', {
          headers: { Authorization: `Bearer ${tokenJson.access_token}` },
        });
        const profile = await userRes.json().catch(() => ({}));
        const user = {
          sub: profile.sub || profile.email || '',
          name: profile.name || profile.email || 'Google User',
          email: profile.email || '',
          picture: profile.picture || '',
        };

        const sid = crypto.randomBytes(24).toString('hex');
        const expiresIn = Number(tokenJson.expires_in || 3500);
        sessionStore.set(sid, {
          user,
          accessToken: tokenJson.access_token,
          refreshToken: tokenJson.refresh_token || '',
          expiresAt: Date.now() + expiresIn * 1000,
        });

        const clearStateCookie = 'godown_oauth_state=; HttpOnly; Path=/; SameSite=Lax; Max-Age=0';
        return sendRedirect(res, '/', {
          'Set-Cookie': [makeSessionCookie(sid, reqOrigin, false), clearStateCookie],
        });
      }

      if (pathname === '/api/auth/session' && method === 'GET') {
        const cookies = parseCookies(req);
        const sid = cookies.godown_sid;
        let session = sessionStore.get(sid);
        if (!session) {
          return sendJson(res, 200, { authenticated: false });
        }

        if (Date.now() > Number(session.expiresAt || 0) - 300000) {
          const refreshed = await refreshSessionToken(sid, session, reqOrigin);
          if (!refreshed.ok) {
            if (refreshed.revoked) {
              return sendJson(
                res,
                200,
                { authenticated: false, revoked: true, error: refreshed.error },
                { 'Set-Cookie': makeSessionCookie('', reqOrigin, true) }
              );
            }
            // Temporary network failure — still return session if token hasn't hard-expired yet
            if (Date.now() > Number(session.expiresAt || 0)) {
              return sendJson(res, 200, {
                authenticated: true,
                user: session.user,
                accessToken: session.accessToken,
                expiresAt: session.expiresAt,
                hasRefreshToken: Boolean(session.refreshToken),
                refreshPending: true,
              });
            }
          } else {
            session = refreshed.session;
          }
        }

        return sendJson(
          res,
          200,
          {
            authenticated: true,
            user: session.user,
            accessToken: session.accessToken,
            expiresAt: session.expiresAt,
            hasRefreshToken: Boolean(session.refreshToken),
          },
          { 'Set-Cookie': makeSessionCookie(sid, reqOrigin, false) }
        );
      }

      if (pathname === '/api/auth/refresh' && method === 'POST') {
        const cookies = parseCookies(req);
        const sid = cookies.godown_sid;
        const session = sessionStore.get(sid);
        if (!session) {
          return sendJson(res, 401, { error: 'Session nahi mila.', revoked: true });
        }
        const refreshed = await refreshSessionToken(sid, session, reqOrigin);
        if (!refreshed.ok) {
          const status = refreshed.revoked ? 401 : 502;
          const headers = refreshed.revoked ? { 'Set-Cookie': makeSessionCookie('', reqOrigin, true) } : {};
          return sendJson(res, status, { error: refreshed.error, revoked: Boolean(refreshed.revoked) }, headers);
        }
        return sendJson(res, 200, {
          accessToken: refreshed.session.accessToken,
          expiresAt: refreshed.session.expiresAt,
          hasRefreshToken: Boolean(refreshed.session.refreshToken),
        });
      }

      if (pathname === '/api/auth/logout' && method === 'POST') {
        const cookies = parseCookies(req);
        const sid = cookies.godown_sid;
        const session = sessionStore.get(sid);
        sessionStore.delete(sid);
        if (session?.refreshToken || session?.accessToken) {
          const revokeTok = session.refreshToken || session.accessToken;
          fetchFn('https://oauth2.googleapis.com/revoke', {
            method: 'POST',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            body: new URLSearchParams({ token: revokeTok }).toString(),
          }).catch(() => {});
        }
        return sendJson(res, 200, { ok: true }, { 'Set-Cookie': makeSessionCookie('', reqOrigin, true) });
      }

      // --- AI Bill Scan (Gemini 2.5 Flash) ---

      if (pathname === '/api/scan-bill' && method === 'POST') {
        if (!geminiApiKey) {
          return sendJson(res, 503, {
            error: 'Server par GEMINI_API_KEY set nahi hai. AI Bill Scan chalane ke liye GEMINI_API_KEY configure karein.',
          });
        }

        const body = await collectJsonBody(req, 15 * 1024 * 1024);
        let rawBase64 = String(body.imageBase64 || '').trim();
        let mimeType = String(body.mimeType || 'image/jpeg').trim();

        const dataUriMatch = /^data:([^;]+);base64,(.+)$/i.exec(rawBase64);
        if (dataUriMatch) {
          mimeType = dataUriMatch[1];
          rawBase64 = dataUriMatch[2];
        }

        if (!rawBase64) {
          return sendJson(res, 400, { error: 'Bill image missing hai.' });
        }

        const prompt = [
          'You are an expert Indian wholesale/retail GST & non-GST supplier invoice OCR extractor.',
          'Carefully read the printed invoice table columns even if the photo is upright (0°), rotated sideways (90° or 270°), or upside-down (180°).',
          'STRICTLY IGNORE any handwritten pen notes, manual calculations, tick marks, or scribbling near the bottom or margins — extract ONLY printed invoice data.',
          'Return ONLY valid JSON in this exact schema:',
          '{',
          '  "supplierName": "string or empty",',
          '  "billNumber": "string or empty",',
          '  "billDate": "YYYY-MM-DD or empty",',
          '  "subTotal": 0,',
          '  "printedGrandTotal": 0,',
          '  "items": [',
          '    {',
          '      "itemName": "Clean printed product name",',
          '      "quantity": 5,',
          '      "unit": "Case | Box | Bora | Bag | Pcs | Packet | Kg | Ltr | Jar | Tin",',
          '      "listedRate": 1980,',
          '      "discountPercent": 0,',
          '      "sgstPercent": 0,',
          '      "cgstPercent": 0,',
          '      "igstPercent": 0,',
          '      "cessPercent": 0,',
          '      "rowAmount": 9900,',
          '      "category": "Kirana / Grains | Oil & Ghee | Masala & Spices | Cold Drinks & Beverages | Snacks & Biscuits | Personal & Home Care | General"',
          '    }',
          '  ]',
          '}',
          'Extraction Rules:',
          '1. Dual Quantity/Unit cell: If quantity shows two units (e.g. "120.00 packet (5.00 box)" or "5 Case / 120 Pcs") while Rate is per Case/Box (e.g. "1,980.00 case"), ALWAYS pick the quantity and unit matching the Rate column (quantity: 5, unit: "Case"). Map CASE/CASES/CS strictly to "Case", BOX to "Box", BORA to "Bora", BAG to "Bag", PKT/PACKET to "Packet", KG to "Kg", LTR/L to "Ltr", JAR to "Jar", TIN to "Tin", PCS/PC/NAG to "Pcs".',
          '2. listedRate: Printed Rate / List Price / Price per Unit matching the chosen unit.',
          '3. discountPercent: Printed Disc % / Scheme % column on the row (default 0).',
          '4. sgstPercent, cgstPercent, igstPercent, cessPercent: Printed tax percentages on the row (default 0 if not printed).',
          '5. rowAmount: Exact rightmost printed Amount / Net Amount column value for that item row.',
          '6. subTotal & printedGrandTotal: Exact printed Sub-Total / Taxable Total and final printed Grand Total / Net Payable at the bottom summary (ignore handwritten totals).',
          '7. All numeric fields must be plain numbers without currency symbols or commas.',
        ].join('\n');

        const GEMINI_SCAN_MODELS = [
          'gemini-3.5-flash-lite',
          'gemini-2.5-flash-lite',
          'gemini-2.5-flash',
        ];

        const callGeminiModel = async (modelName) => {
          const url = `https://generativelanguage.googleapis.com/v1beta/models/${modelName}:generateContent?key=${encodeURIComponent(
            geminiApiKey
          )}`;
          try {
            const gRes = await fetchFn(url, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                contents: [
                  {
                    parts: [
                      { text: prompt },
                      {
                        inline_data: {
                          mime_type: mimeType,
                          data: rawBase64,
                        },
                      },
                    ],
                  },
                ],
                generationConfig: {
                  temperature: 0.1,
                  responseMimeType: 'application/json',
                },
              }),
            });
            const json = await gRes.json().catch(() => ({}));
            return { res: gRes, json };
          } catch (err) {
            return {
              res: { ok: false, status: 503 },
              json: { error: { status: 'UNAVAILABLE', message: err?.message || 'Gemini network error' } },
            };
          }
        };

        let geminiRes = { ok: false, status: 503 };
        let geminiJson = {};
        let usedModel = GEMINI_SCAN_MODELS[0];

        for (let i = 0; i < GEMINI_SCAN_MODELS.length; i += 1) {
          usedModel = GEMINI_SCAN_MODELS[i];
          ({ res: geminiRes, json: geminiJson } = await callGeminiModel(usedModel));
          if (geminiRes.ok) break;

          const errMsg = String(geminiJson?.error?.message || '');
          const errStatus = String(geminiJson?.error?.status || '');
          if (/user location is not supported|location is not supported/i.test(errMsg)) {
            break;
          }

          const isRetryableOrUnsupported =
            geminiRes.status === 503 ||
            geminiRes.status === 429 ||
            geminiRes.status >= 500 ||
            geminiRes.status === 404 ||
            errStatus === 'UNAVAILABLE' ||
            errStatus === 'RESOURCE_EXHAUSTED' ||
            errStatus === 'NOT_FOUND' ||
            /high demand|overloaded|unavailable|quota|rate limit|not found|not supported|deprecated|unknown model/i.test(
              errMsg
            );

          if (isRetryableOrUnsupported && i < GEMINI_SCAN_MODELS.length - 1) {
            if (geminiRetryDelayMs > 0) {
              await new Promise((r) => setTimeout(r, geminiRetryDelayMs));
            }
            continue;
          }
          break;
        }

        if (!geminiRes.ok) {
          const rawMsg = String(geminiJson?.error?.message || `Gemini API error (${geminiRes.status})`);
          if (/user location is not supported|location is not supported/i.test(rawMsg)) {
            return sendJson(res, 502, {
              error: 'Server region unsupported hai — Render service ko US (Oregon/Ohio) region mein deploy karein.',
            });
          }
          if (
            geminiRes.status === 503 ||
            geminiRes.status === 429 ||
            /high demand|overloaded|quota|rate limit/i.test(rawMsg)
          ) {
            return sendJson(res, 503, {
              error: 'AI server par abhi zyada load hai (high demand). 5 second baad dubara scan karein.',
            });
          }
          return sendJson(res, 502, { error: rawMsg });
        }

        const candidateText =
          geminiJson?.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('\n') || '';
        const parsed = extractJsonFromGeminiText(candidateText);
        const computed = computeInvoiceNetRates(parsed);

        return sendJson(res, 200, {
          supplierName: String(parsed?.supplierName || '').trim(),
          billNumber: String(parsed?.billNumber || '').trim(),
          billDate: /^\d{4}-\d{2}-\d{2}$/.test(String(parsed?.billDate || '').trim())
            ? String(parsed.billDate).trim()
            : '',
          subTotal: computed.subTotal,
          printedGrandTotal: computed.printedGrandTotal,
          sumOfRowAmounts: computed.sumOfRowAmounts,
          taxMode: computed.taxMode,
          items: computed.items,
          modelUsed: usedModel,
        });
      }

      // --- Customer Registry, Support Tickets & Owner Admin APIs ---

      if (pathname === '/api/customers/sync' && method === 'POST') {
        const body = await collectJsonBody(req, 256 * 1024);
        const email = String(body.email || '').trim().toLowerCase();
        if (!email) {
          return sendJson(res, 400, { error: 'Customer email zaroori hai.' });
        }

        const list = readJsonArray(customersFile);
        const idx = list.findIndex((c) => String(c.email || '').toLowerCase() === email);
        const existing = idx !== -1 ? list[idx] : {};
        const now = new Date().toISOString();

        const pickStr = (incoming, prev = '') => {
          if (incoming === undefined || incoming === null) return String(prev || '');
          const s = String(incoming).trim();
          return s || String(prev || '');
        };

        const mergedCategories = Array.from(
          new Set(
            [
              ...(Array.isArray(existing.customCategories) ? existing.customCategories : []),
              ...(Array.isArray(body.customCategories) ? body.customCategories : []),
            ]
              .map((c) => String(c || '').trim())
              .filter(Boolean)
          )
        );

        const record = {
          email,
          name: pickStr(body.name, existing.name || 'User').slice(0, 80),
          picture: pickStr(body.picture, existing.picture).slice(0, 500),
          shopName: pickStr(body.shopName, existing.shopName).slice(0, 100),
          phone: pickStr(body.phone, existing.phone).slice(0, 30),
          city: pickStr(body.city, existing.city).slice(0, 80),
          businessType: pickStr(body.businessType, existing.businessType).slice(0, 60),
          customCategories: mergedCategories,
          device: pickStr(body.device, existing.device || 'Web').slice(0, 40),
          joinedAt: existing.joinedAt || now,
          lastActive: now,
        };

        if (idx !== -1) list[idx] = record;
        else list.unshift(record);

        writeJsonArray(customersFile, list);
        forwardToWebhook({ event: 'customer_sync', customer: record });
        return sendJson(res, 200, { ok: true, customer: record });
      }

      if (pathname === '/api/support-ticket' && method === 'POST') {
        const body = await collectJsonBody(req, 128 * 1024);
        const message = String(body.message || '').trim();
        if (!message) {
          return sendJson(res, 400, { error: 'Kripya apna sawal ya message likhein.' });
        }

        const ticket = {
          id: 'tkt_' + crypto.randomBytes(5).toString('hex'),
          name: String(body.name || 'Guest User').trim().slice(0, 80),
          email: String(body.email || '').trim().toLowerCase().slice(0, 120),
          phone: String(body.phone || '').trim().slice(0, 30),
          shopName: String(body.shopName || '').trim().slice(0, 100),
          message: message.slice(0, 2000),
          device: String(body.device || 'Web').trim().slice(0, 40),
          status: 'open',
          createdAt: new Date().toISOString(),
        };

        const tickets = readJsonArray(ticketsFile);
        tickets.unshift(ticket);
        writeJsonArray(ticketsFile, tickets);
        forwardToWebhook({ event: 'support_ticket', ticket });
        return sendJson(res, 201, { ok: true, ticket });
      }

      if (pathname === '/api/admin/customers' && method === 'GET') {
        const auth = await verifyAdminRequest(req);
        if (!auth.ok) {
          return sendJson(res, 403, { error: 'Sirf owner admin ke liye access hai.' });
        }
        const customers = readJsonArray(customersFile).sort(
          (a, b) => new Date(b.lastActive || 0) - new Date(a.lastActive || 0)
        );
        return sendJson(res, 200, { customers });
      }

      if (pathname === '/api/admin/support-tickets' && method === 'GET') {
        const auth = await verifyAdminRequest(req);
        if (!auth.ok) {
          return sendJson(res, 403, { error: 'Sirf owner admin ke liye access hai.' });
        }
        const tickets = readJsonArray(ticketsFile).sort(
          (a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0)
        );
        return sendJson(res, 200, { tickets });
      }

      const tktPatchMatch = /^\/api\/admin\/support-tickets\/([^/]+)$/.exec(pathname);
      if (tktPatchMatch && method === 'PATCH') {
        const auth = await verifyAdminRequest(req);
        if (!auth.ok) {
          return sendJson(res, 403, { error: 'Sirf owner admin ke liye access hai.' });
        }
        const tktId = decodeURIComponent(tktPatchMatch[1]);
        const body = await collectJsonBody(req, 16 * 1024);
        const tickets = readJsonArray(ticketsFile);
        const target = tickets.find((t) => t.id === tktId);
        if (!target) return sendJson(res, 404, { error: 'Ticket nahi mila.' });
        target.status = body.status === 'resolved' ? 'resolved' : 'open';
        writeJsonArray(ticketsFile, tickets);
        return sendJson(res, 200, { ok: true, ticket: target });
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
    } catch (err) {
      const status = err.statusCode || 500;
      if (!res.headersSent) {
        sendJson(res, status, { error: err.message || 'Server error' });
      } else {
        res.end();
      }
    }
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
    console.log(
      `  Offline Refresh Token: ${
        process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET ? 'Enabled' : 'Set GOOGLE_CLIENT_SECRET'
      }`
    );
    console.log(
      `  GEMINI_API_KEY (AI Bill Scan): ${process.env.GEMINI_API_KEY ? 'Configured' : 'NOT SET'}`
    );
  });
}

module.exports = { createServer, computeInvoiceNetRates, normalizeUnit, VALID_UNITS };

const test = require('node:test');
const assert = require('node:assert/strict');
const { createServer, computeInvoiceNetRates, normalizeUnit, VALID_UNITS } = require('../server');
const InventoryCore = require('../public/inventory-core');
const DriveSync = require('../public/drive-sync');

async function startTestServer(options = {}) {
  const server = createServer(options);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;
  return {
    baseUrl,
    async close() {
      await new Promise((resolve) => server.close(resolve));
    },
  };
}

test('server exposes GOOGLE_CLIENT_ID via /api/config and serves PWA assets', async () => {
  const ctx = await startTestServer({ googleClientId: '12345-abc.apps.googleusercontent.com' });
  try {
    const cfgRes = await fetch(`${ctx.baseUrl}/api/config`);
    assert.equal(cfgRes.status, 200);
    const cfg = await cfgRes.json();
    assert.equal(cfg.googleClientId, '12345-abc.apps.googleusercontent.com');
    assert.equal(cfg.mode, 'byod-google-drive');

    const healthRes = await fetch(`${ctx.baseUrl}/api/health`);
    const health = await healthRes.json();
    assert.equal(health.ok, true);
    assert.equal(health.googleConfigured, true);

    const manifestRes = await fetch(`${ctx.baseUrl}/manifest.json`);
    assert.equal(manifestRes.status, 200);
    const manifest = await manifestRes.json();
    assert.ok(manifest.icons.some((i) => i.sizes === '192x192'));
    assert.ok(manifest.icons.some((i) => i.sizes === '512x512'));

    const iconRes = await fetch(`${ctx.baseUrl}/icon-192.png`);
    assert.equal(iconRes.status, 200);
  } finally {
    await ctx.close();
  }
});

test('InventoryCore handles item CRUD, Maal Aaya, Maal Bika, oversell guard, and undo', () => {
  let state = { items: [], transactions: [] };

  const added = InventoryCore.addItemToState(state, {
    name: 'Mustard Oil 15kg Tin',
    unit: 'Tin',
    openingStock: 10,
    buyPrice: 2100,
    sellPrice: 2300,
  });
  state = added.state;
  const itemId = added.item.id;
  assert.equal(added.item.stock, 10);
  assert.equal(state.transactions.length, 1);

  const inRes = InventoryCore.recordTransactionInState(state, {
    itemId,
    type: 'IN',
    qty: 15,
    rate: 2100,
  });
  state = inRes.state;
  assert.equal(inRes.item.stock, 25);

  const outRes = InventoryCore.recordTransactionInState(state, {
    itemId,
    type: 'OUT',
    qty: 8,
    rate: 2300,
  });
  state = outRes.state;
  assert.equal(outRes.item.stock, 17);

  assert.throws(
    () => InventoryCore.recordTransactionInState(state, { itemId, type: 'OUT', qty: 20 }),
    /sirf 17 Tin bacha hai/
  );

  // Undo sale -> 25
  const undoSale = InventoryCore.deleteTransactionFromState(state, outRes.transaction.id);
  state = undoSale.state;
  assert.equal(undoSale.item.stock, 25);

  // Update item propagates name/unit to transactions
  const upd = InventoryCore.updateItemInState(state, itemId, { name: 'Mustard Oil Tin 15L' });
  state = upd.state;
  assert.equal(state.items[0].name, 'Mustard Oil Tin 15L');
  assert.equal(state.transactions[0].itemName, 'Mustard Oil Tin 15L');

  // Cannot undo purchase if stock already sold
  const soldAll = InventoryCore.recordTransactionInState(state, { itemId, type: 'OUT', qty: 20 });
  state = soldAll.state;
  assert.throws(
    () => InventoryCore.deleteTransactionFromState(state, inRes.transaction.id),
    /pehle hi bik chuka hai/
  );
});

test('DriveSync uses drive.appdata scope, creates missing file, loads existing file, and serializes sync queue', async () => {
  assert.equal(
    DriveSync.DRIVE_APPDATA_SCOPE,
    'https://www.googleapis.com/auth/drive.appdata'
  );
  assert.ok(DriveSync.GOOGLE_SCOPES.includes('https://www.googleapis.com/auth/drive.appdata'));

  const driveFiles = new Map();
  let nextFileNum = 1;

  const fakeFetch = async (url, options = {}) => {
    const auth = options.headers?.Authorization || '';
    if (auth !== 'Bearer valid_token') {
      return new Response(JSON.stringify({ error: { message: 'Invalid Credentials' } }), {
        status: 401,
      });
    }

    if (url.startsWith('https://www.googleapis.com/oauth2/v3/userinfo')) {
      return new Response(
        JSON.stringify({
          sub: 'google_123',
          name: 'Ramesh Gupta',
          email: 'ramesh@example.com',
          picture: 'https://example.com/photo.jpg',
        }),
        { status: 200 }
      );
    }

    if (url.startsWith('https://www.googleapis.com/drive/v3/files?spaces=appDataFolder')) {
      const files = [...driveFiles.values()].map(({ id, name, modifiedTime }) => ({
        id,
        name,
        modifiedTime,
      }));
      return new Response(JSON.stringify({ files }), { status: 200 });
    }

    if (url.startsWith('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart')) {
      assert.equal(options.method, 'POST');
      assert.match(options.body, /"parents":\["appDataFolder"\]/);
      assert.match(options.body, /"name":"godown_hisaab_data\.json"/);
      const id = `file_${nextFileNum++}`;
      const record = {
        id,
        name: DriveSync.DATA_FILE_NAME,
        modifiedTime: '2026-12-04T13:00:00Z',
        content: { items: [], transactions: [], updatedAt: '2026-12-04T13:00:00Z' },
      };
      driveFiles.set(id, record);
      return new Response(JSON.stringify({ id, name: record.name, modifiedTime: record.modifiedTime }), {
        status: 200,
      });
    }

    const patchMatch = url.match(
      /^https:\/\/www\.googleapis\.com\/upload\/drive\/v3\/files\/([^?]+)\?uploadType=media/
    );
    if (patchMatch && options.method === 'PATCH') {
      const fileId = decodeURIComponent(patchMatch[1]);
      const rec = driveFiles.get(fileId);
      rec.content = JSON.parse(options.body);
      rec.modifiedTime = '2026-12-04T13:05:00Z';
      return new Response(
        JSON.stringify({ id: fileId, name: rec.name, modifiedTime: rec.modifiedTime }),
        { status: 200 }
      );
    }

    const mediaMatch = url.match(
      /^https:\/\/www\.googleapis\.com\/drive\/v3\/files\/([^?]+)\?alt=media$/
    );
    if (mediaMatch) {
      const fileId = decodeURIComponent(mediaMatch[1]);
      const rec = driveFiles.get(fileId);
      return new Response(JSON.stringify(rec.content), { status: 200 });
    }

    return new Response('{}', { status: 404 });
  };

  // Profile check
  const profile = await DriveSync.fetchGoogleUserProfile('valid_token', fakeFetch);
  assert.equal(profile.name, 'Ramesh Gupta');
  assert.equal(profile.picture, 'https://example.com/photo.jpg');

  // 1st login: file missing -> auto-created in appDataFolder
  const firstLoad = await DriveSync.loadOrCreateAppData('valid_token', fakeFetch);
  assert.equal(firstLoad.created, true);
  assert.deepEqual(firstLoad.data.items, []);

  // Update file via SyncQueue (rapid consecutive enqueues flush latest snapshot)
  const savedSnapshots = [];
  const queue = DriveSync.createSyncQueue(async (snap) => {
    await new Promise((r) => setTimeout(r, 10));
    await DriveSync.updateAppDataFile('valid_token', firstLoad.fileId, snap, fakeFetch);
    savedSnapshots.push(snap.items.length);
  });

  const p1 = queue.enqueue({ items: [{ id: '1', name: 'Atta' }], transactions: [] });
  const p2 = queue.enqueue({
    items: [
      { id: '1', name: 'Atta' },
      { id: '2', name: 'Sugar' },
    ],
    transactions: [],
  });
  await Promise.all([p1, p2]);
  assert.equal(savedSnapshots[savedSnapshots.length - 1], 2);

  // 2nd login: existing file is downloaded with 2 items
  const secondLoad = await DriveSync.loadOrCreateAppData('valid_token', fakeFetch);
  assert.equal(secondLoad.created, false);
  assert.equal(secondLoad.data.items.length, 2);
  assert.equal(secondLoad.data.items[1].name, 'Sugar');

  // Expired token throws DriveAuthError
  await assert.rejects(
    () => DriveSync.loadOrCreateAppData('expired_token', fakeFetch),
    DriveSync.DriveAuthError
  );
});

test('Offline Google OAuth stores encrypted refresh token and silently refreshes expired access tokens', async () => {
  const os = require('node:os');
  const fs = require('node:fs');
  const path = require('node:path');
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'godown-oauth-'));

  let currentToken = 'access_v1';
  let refreshCount = 0;

  const fakeFetch = async (url, options = {}) => {
    if (url === 'https://oauth2.googleapis.com/token') {
      const params = new URLSearchParams(options.body);
      const grant = params.get('grant_type');
      if (grant === 'authorization_code') {
        return new Response(
          JSON.stringify({
            access_token: 'access_v1',
            refresh_token: 'refresh_secret_123',
            expires_in: 1, // expires almost immediately
          }),
          { status: 200 }
        );
      }
      if (grant === 'refresh_token') {
        assert.equal(params.get('refresh_token'), 'refresh_secret_123');
        refreshCount += 1;
        if (refreshCount >= 2) {
          return new Response(JSON.stringify({ error: 'invalid_grant' }), { status: 400 });
        }
        currentToken = 'access_v2';
        return new Response(
          JSON.stringify({ access_token: 'access_v2', expires_in: 3600 }),
          { status: 200 }
        );
      }
    }
    if (url === 'https://www.googleapis.com/oauth2/v3/userinfo') {
      return new Response(
        JSON.stringify({ sub: 'u1', name: 'JPS Trader', email: 'jps@example.com' }),
        { status: 200 }
      );
    }
    return new Response('{}', { status: 404 });
  };

  const ctx = await startTestServer({
    googleClientId: 'cid-123',
    googleClientSecret: 'csec-456',
    dataDir: tmpDir,
    fetchFn: fakeFetch,
  });

  try {
    // 1. /api/auth/google/start includes access_type=offline and prompt=consent
    const startRes = await fetch(`${ctx.baseUrl}/api/auth/google/start`, { redirect: 'manual' });
    assert.equal(startRes.status, 302);
    const loc = startRes.headers.get('location');
    assert.ok(loc.includes('access_type=offline'));
    assert.ok(loc.includes('prompt=consent'));
    const stateCookie = startRes.headers.get('set-cookie').split(';')[0];
    const stateVal = new URL(loc).searchParams.get('state');

    // 2. Callback exchanges code and sets HttpOnly godown_sid cookie
    const cbRes = await fetch(
      `${ctx.baseUrl}/api/auth/google/callback?code=authcode_1&state=${encodeURIComponent(stateVal)}`,
      { redirect: 'manual', headers: { Cookie: stateCookie } }
    );
    assert.equal(cbRes.status, 302);
    const setCookies = cbRes.headers.getSetCookie();
    const fullSidCookie = setCookies.find((c) => c.startsWith('godown_sid='));
    assert.ok(fullSidCookie);
    assert.ok(fullSidCookie.includes('Max-Age=31536000'));
    assert.ok(fullSidCookie.includes('Expires='));
    assert.ok(fullSidCookie.includes('SameSite=Lax'));
    assert.ok(fullSidCookie.includes('HttpOnly'));
    const sidCookie = fullSidCookie.split(';')[0];

    // 3. Refresh token is NOT plaintext on disk
    const storedRaw = fs.readFileSync(path.join(tmpDir, 'oauth_sessions.json'), 'utf8');
    assert.ok(!storedRaw.includes('refresh_secret_123'));

    // 4. Session endpoint silently refreshes expiring token
    const sessRes = await fetch(`${ctx.baseUrl}/api/auth/session`, {
      headers: { Cookie: sidCookie },
    });
    const sess = await sessRes.json();
    assert.equal(sess.authenticated, true);
    assert.equal(sess.accessToken, 'access_v2');
    assert.equal(sess.hasRefreshToken, true);
    assert.equal(refreshCount, 1);

    // 5. Revoked refresh token returns 401 { revoked: true }
    const revRes = await fetch(`${ctx.baseUrl}/api/auth/refresh`, {
      method: 'POST',
      headers: { Cookie: sidCookie },
    });
    assert.equal(revRes.status, 401);
    const revBody = await revRes.json();
    assert.equal(revBody.revoked, true);
  } finally {
    await ctx.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('/api/scan-bill extracts items via Gemini 3.5 Flash-Lite and normalizes units/categories', async () => {
  const fakeFetch = async (url, options = {}) => {
    assert.ok(url.includes('models/gemini-3.5-flash-lite:generateContent'));
    const body = JSON.parse(options.body);
    assert.equal(body.contents[0].parts[1].inline_data.mime_type, 'image/jpeg');
    return new Response(
      JSON.stringify({
        candidates: [
          {
            content: {
              parts: [
                {
                  text: JSON.stringify({
                    supplierName: 'Kisan Wholesale',
                    billNumber: '408',
                    items: [
                      {
                        itemName: 'Basmati Rice 25kg',
                        quantity: 4,
                        unit: 'bag',
                        purchaseRate: 1850,
                        category: 'Kirana / Grains',
                      },
                      {
                        itemName: 'Mustard Oil',
                        quantity: 12,
                        unit: 'ltr',
                        purchaseRate: 145,
                        category: 'Oil & Ghee',
                      },
                    ],
                  }),
                },
              ],
            },
          },
        ],
      }),
      { status: 200 }
    );
  };

  const ctx = await startTestServer({
    geminiApiKey: 'test-gemini-key',
    fetchFn: fakeFetch,
  });

  try {
    const res = await fetch(`${ctx.baseUrl}/api/scan-bill`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        imageBase64: 'data:image/jpeg;base64,ZmFrZWRhdGE=',
        mimeType: 'image/jpeg',
      }),
    });
    assert.equal(res.status, 200);
    const data = await res.json();
    assert.equal(data.supplierName, 'Kisan Wholesale');
    assert.equal(data.billNumber, '408');
    assert.equal(data.items.length, 2);
    assert.equal(data.items[0].unit, 'Bag');
    assert.equal(data.items[1].unit, 'Ltr');
    assert.equal(data.items[1].purchaseRate, 145);
  } finally {
    await ctx.close();
  }
});

test('/api/scan-bill falls back from gemini-3.5-flash-lite to gemini-2.5-flash-lite and gemini-2.5-flash on 404/503/429 and translates location block error', async () => {
  const calledModels = [];
  const fakeFetchFallback = async (url) => {
    if (url.includes('models/gemini-3.5-flash-lite:')) {
      calledModels.push('3.5-lite');
      return new Response(
        JSON.stringify({ error: { status: 'UNAVAILABLE', message: 'This model is currently experiencing high demand.' } }),
        { status: 503 }
      );
    }
    if (url.includes('models/gemini-2.5-flash-lite:')) {
      calledModels.push('2.5-flash-lite');
      return new Response(
        JSON.stringify({ error: { status: 'RESOURCE_EXHAUSTED', message: 'Quota exceeded' } }),
        { status: 429 }
      );
    }
    if (url.includes('models/gemini-2.5-flash:')) {
      calledModels.push('2.5-flash');
      return new Response(
        JSON.stringify({
          candidates: [
            {
              content: {
                parts: [{ text: JSON.stringify({ items: [{ itemName: 'Sugar', quantity: 5, unit: 'Kg', purchaseRate: 44 }] }) }],
              },
            },
          ],
        }),
        { status: 200 }
      );
    }
    return new Response('{}', { status: 404 });
  };

  const ctx1 = await startTestServer({
    geminiApiKey: 'k1',
    geminiRetryDelayMs: 20,
    fetchFn: fakeFetchFallback,
  });
  try {
    const res = await fetch(`${ctx1.baseUrl}/api/scan-bill`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ imageBase64: 'ZmFrZQ==', mimeType: 'image/jpeg' }),
    });
    assert.equal(res.status, 200);
    const data = await res.json();
    assert.deepEqual(calledModels, ['3.5-lite', '2.5-flash-lite', '2.5-flash']);
    assert.equal(data.items[0].itemName, 'Sugar');
    assert.equal(data.modelUsed, 'gemini-2.5-flash');
  } finally {
    await ctx1.close();
  }

  const fakeFetchRegion = async () =>
    new Response(
      JSON.stringify({ error: { message: 'User location is not supported for the API use.' } }),
      { status: 400 }
    );

  const ctx2 = await startTestServer({ geminiApiKey: 'k2', geminiRetryDelayMs: 10, fetchFn: fakeFetchRegion });
  try {
    const res = await fetch(`${ctx2.baseUrl}/api/scan-bill`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ imageBase64: 'ZmFrZQ==', mimeType: 'image/jpeg' }),
    });
    assert.equal(res.status, 502);
    const errBody = await res.json();
    assert.ok(errBody.error.includes('US (Oregon/Ohio)'));
  } finally {
    await ctx2.close();
  }
});

test('DriveSync withAutoRefresh retries once on 401 and createDebouncedSync coalesces rapid edits', async () => {
  let token = 'expired';
  let attempts = 0;
  const result = await DriveSync.withAutoRefresh(
    () => token,
    async () => {
      token = 'fresh_token';
      return token;
    },
    async (tok) => {
      attempts += 1;
      if (tok === 'expired') throw new DriveSync.DriveAuthError('Expired', 401);
      return 'ok:' + tok;
    }
  );
  assert.equal(result, 'ok:fresh_token');
  assert.equal(attempts, 2);

  const synced = [];
  const debouncer = DriveSync.createDebouncedSync((snap) => synced.push(snap), 40);
  debouncer.trigger(1);
  debouncer.trigger(2);
  debouncer.trigger(3);
  await new Promise((r) => setTimeout(r, 80));
  assert.deepEqual(synced, [3]);
});

test('server serves notices.json with notifications & carouselAds and clean header dot/bell UI', async () => {
  const ctx = await startTestServer();
  try {
    const noticesRes = await fetch(`${ctx.baseUrl}/notices.json?t=${Date.now()}`);
    assert.equal(noticesRes.status, 200);
    const notices = await noticesRes.json();
    assert.ok(Array.isArray(notices.notifications) && notices.notifications.length >= 1);
    assert.ok(Array.isArray(notices.carouselAds) && notices.carouselAds.length >= 2);
    assert.ok(notices.supportWhatsapp);
    assert.equal(notices.supportEmail, 'pawansaini0064@gmail.com');

    const htmlRes = await fetch(`${ctx.baseUrl}/`);
    assert.equal(htmlRes.status, 200);
    const html = await htmlRes.text();
    assert.ok(!html.includes('id="headerDriveText"'));
    assert.ok(!html.includes('id="btnHeaderLangToggle"'));
    assert.ok(html.includes('id="headerDriveDot"'));
    assert.ok(html.includes('id="btnAccountProfile"'));
    assert.ok(html.includes('class="sheet-backdrop sheet-left" id="accountSheet"'));
    assert.ok(html.includes('id="btnManualSyncNow"'));
    assert.ok(html.includes('id="langAccordion"'));
    assert.ok(html.includes('data-lang-pick="punjabi"'));
    assert.ok(html.includes('ਪੰਜਾਬੀ'));
    assert.ok(html.includes('id="btnNotificationBell"'));
    assert.ok(html.includes('id="promoCarouselSection"'));
    assert.ok(html.includes('id="noticesModal"'));
    assert.ok(html.includes('id="businessProfileModal"'));
    assert.ok(html.includes('id="supportModal"'));
    assert.ok(html.includes('id="adminModal"'));
    assert.ok(html.includes('href="/privacy.html"'));
    assert.ok(html.includes('href="/about.html"'));
    assert.ok(!html.includes('appDataFolder'));
    assert.ok(!html.includes('godown_hisaab_data.json'));
    assert.ok(!html.includes('Scope:'));

    const privRes = await fetch(`${ctx.baseUrl}/privacy.html`);
    assert.equal(privRes.status, 200);
    const privHtml = await privRes.text();
    assert.ok(privHtml.includes('Privacy Policy — Godown Hisaab'));
    assert.ok(privHtml.includes('pawansaini0064@gmail.com'));
    assert.ok(privHtml.includes('Limited Use'));

    const aboutRes = await fetch(`${ctx.baseUrl}/about.html`);
    assert.equal(aboutRes.status, 200);
    const aboutHtml = await aboutRes.text();
    assert.ok(aboutHtml.includes('Customer Support'));
  } finally {
    await ctx.close();
  }
});

test('Customer sync, support tickets, webhook forwarding, and owner-only Admin APIs work cleanly', async () => {
  const os = require('node:os');
  const fs = require('node:fs');
  const path = require('node:path');
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'godown-crm-'));
  const webhookCalls = [];

  const fakeFetch = async (url, options = {}) => {
    if (url === 'https://hooks.example.com/sheet') {
      webhookCalls.push(JSON.parse(options.body));
      return new Response('ok', { status: 200 });
    }
    if (url === 'https://www.googleapis.com/oauth2/v3/userinfo') {
      const auth = options.headers?.Authorization || '';
      if (auth === 'Bearer owner_token') {
        return new Response(JSON.stringify({ email: 'pawansaini0064@gmail.com' }), { status: 200 });
      }
      return new Response(JSON.stringify({ email: 'random@example.com' }), { status: 200 });
    }
    return new Response('{}', { status: 404 });
  };

  const ctx = await startTestServer({
    dataDir: tmpDir,
    customerSheetWebhook: 'https://hooks.example.com/sheet',
    fetchFn: fakeFetch,
  });

  try {
    // 1. Sync customer twice -> deduplicated by email & preserves joinedAt
    const c1 = await fetch(`${ctx.baseUrl}/api/customers/sync`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Ramesh',
        email: 'Ramesh@Shop.com',
        shopName: 'Ramesh Kirana',
        phone: '9876543210',
        city: 'Jaipur',
        businessType: 'Kirana Store',
        device: 'iOS',
      }),
    });
    assert.equal(c1.status, 200);
    const d1 = await c1.json();
    assert.equal(d1.customer.email, 'ramesh@shop.com');

    const c2 = await fetch(`${ctx.baseUrl}/api/customers/sync`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Ramesh Gupta',
        email: 'ramesh@shop.com',
        device: 'Android',
      }),
    });
    const d2 = await c2.json();
    assert.equal(d2.customer.shopName, 'Ramesh Kirana');
    assert.equal(d2.customer.joinedAt, d1.customer.joinedAt);

    // 2. Submit support ticket
    const tRes = await fetch(`${ctx.baseUrl}/api/support-ticket`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Ramesh',
        phone: '9876543210',
        shopName: 'Ramesh Kirana',
        message: 'Need help with GST bill scan.',
      }),
    });
    assert.equal(tRes.status, 201);
    const tData = await tRes.json();
    assert.equal(tData.ticket.status, 'open');

    // 3. Non-admin gets 403
    const nonAdminRes = await fetch(`${ctx.baseUrl}/api/admin/customers`, {
      headers: { Authorization: 'Bearer other_user_token' },
    });
    assert.equal(nonAdminRes.status, 403);

    // 4. Owner (pawansaini0064@gmail.com) gets customers & support tickets
    const adminCustRes = await fetch(`${ctx.baseUrl}/api/admin/customers`, {
      headers: { Authorization: 'Bearer owner_token' },
    });
    assert.equal(adminCustRes.status, 200);
    const adminCust = await adminCustRes.json();
    assert.equal(adminCust.customers.length, 1);
    assert.equal(adminCust.customers[0].shopName, 'Ramesh Kirana');

    const adminTktRes = await fetch(`${ctx.baseUrl}/api/admin/support-tickets`, {
      headers: { Authorization: 'Bearer owner_token' },
    });
    assert.equal(adminTktRes.status, 200);
    const adminTkt = await adminTktRes.json();
    assert.equal(adminTkt.tickets.length, 1);

    // 5. Mark ticket resolved
    const patchRes = await fetch(`${ctx.baseUrl}/api/admin/support-tickets/${adminTkt.tickets[0].id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer owner_token' },
      body: JSON.stringify({ status: 'resolved' }),
    });
    assert.equal(patchRes.status, 200);
    assert.equal((await patchRes.json()).ticket.status, 'resolved');

    // 6. Webhook received all 3 events
    await new Promise((r) => setTimeout(r, 30));
    assert.equal(webhookCalls.length, 3);
    assert.equal(webhookCalls[2].event, 'support_ticket');
  } finally {
    await ctx.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('DriveSync preserves businessProfile without overwriting saved local fields with empty cloud data', async () => {
  const localBp = {
    ownerName: 'Ramesh Gupta',
    email: 'ramesh@example.com',
    shopName: 'Gupta Kirana & Traders',
    phone: '9876543210',
    city: 'Jaipur',
    businessType: 'Wholesaler',
    updatedAt: '2026-12-05T01:00:00.000Z',
  };

  // Empty remote object must NOT wipe local business profile
  const mergedEmptyRemote = DriveSync.mergeBusinessProfiles(localBp, {
    ownerName: 'Ramesh Gupta',
    email: 'ramesh@example.com',
    shopName: '',
    phone: '',
    city: '',
  });
  assert.equal(mergedEmptyRemote.shopName, 'Gupta Kirana & Traders');
  assert.equal(mergedEmptyRemote.phone, '9876543210');
  assert.equal(mergedEmptyRemote.city, 'Jaipur');

  // Newer remote non-empty profile wins and retains missing fields from local
  const mergedNewerRemote = DriveSync.mergeBusinessProfiles(localBp, {
    shopName: 'Gupta Mega Mart',
    phone: '9998887776',
    updatedAt: '2026-12-05T02:00:00.000Z',
  });
  assert.equal(mergedNewerRemote.shopName, 'Gupta Mega Mart');
  assert.equal(mergedNewerRemote.phone, '9998887776');
  assert.equal(mergedNewerRemote.city, 'Jaipur');

  // Verify Drive upload & download round-trip retains businessProfile
  let storedPayload = null;
  const fakeFetch = async (url, options = {}) => {
    if (url.includes('uploadType=media')) {
      storedPayload = JSON.parse(options.body);
      return new Response(
        JSON.stringify({ id: 'f1', name: DriveSync.DATA_FILE_NAME, modifiedTime: '2026-12-05T02:05:00Z' }),
        { status: 200 }
      );
    }
    if (url.includes('alt=media')) {
      return new Response(JSON.stringify(storedPayload), { status: 200 });
    }
    return new Response('{}', { status: 404 });
  };

  await DriveSync.updateAppDataFile(
    'tok',
    'f1',
    { items: [], transactions: [], businessProfile: mergedNewerRemote },
    fakeFetch
  );
  assert.equal(storedPayload.businessProfile.shopName, 'Gupta Mega Mart');

  const downloaded = await DriveSync.downloadAppDataFile('tok', 'f1', fakeFetch);
  assert.equal(downloaded.businessProfile.shopName, 'Gupta Mega Mart');
  assert.equal(downloaded.businessProfile.phone, '9998887776');
});

test('computeInvoiceNetRates handles net-rate, discount-only, tax-inclusive, and pre-tax GST invoices accurately', async () => {
  // 1. Net-rate bill with round-off <= 5 (S.G. Traders)
  const netBill = computeInvoiceNetRates({
    printedGrandTotal: 2689.0,
    items: [
      {
        itemName: 'Mustard Oil 1L',
        quantity: 54,
        unit: 'Pcs',
        listedRate: 49.8,
        discountPercent: 0,
        sgstPercent: 0,
        cgstPercent: 0,
        rowAmount: 2689.2,
      },
    ],
  });
  assert.equal(netBill.taxMode, 'final_row_amount');
  assert.equal(netBill.items[0].purchaseRate, 49.8);
  assert.equal(netBill.items[0].calcMode, 'final_row_amount');

  // 2. Discount-only bill (V.M. Enterprises) — must not double-deduct discount
  const discBill = computeInvoiceNetRates({
    printedGrandTotal: 900.0,
    items: [
      {
        itemName: 'Biscuit Carton',
        quantity: 10,
        unit: 'Box',
        listedRate: 100,
        discountPercent: 10,
        rowAmount: 900.0,
      },
    ],
  });
  assert.equal(discBill.taxMode, 'final_row_amount');
  assert.equal(discBill.items[0].purchaseRate, 90);

  // 3. Tax-inclusive MRP/list-price bill (Haldiram / UTC) — must not double-add GST
  const inclusiveBill = computeInvoiceNetRates({
    printedGrandTotal: 17100.0,
    items: [
      {
        itemName: 'Haldiram Bhujia Box',
        quantity: 5,
        unit: 'Box',
        listedRate: 3600,
        discountPercent: 5,
        sgstPercent: 2.5,
        cgstPercent: 2.5,
        rowAmount: 17100.0,
      },
    ],
  });
  assert.equal(inclusiveBill.taxMode, 'final_row_amount');
  assert.equal(inclusiveBill.items[0].purchaseRate, 3420);

  // 4. Pre-tax GST bill (Baba Group) — adds row tax onto preTaxRate
  const preTaxBill = computeInvoiceNetRates({
    printedGrandTotal: 1960.25,
    items: [
      {
        itemName: 'Refine Oil',
        quantity: 10,
        unit: 'Pcs',
        listedRate: 186.69,
        discountPercent: 0,
        sgstPercent: 2.5,
        cgstPercent: 2.5,
        rowAmount: 1866.9,
      },
    ],
  });
  assert.equal(preTaxBill.taxMode, 'pre_tax_plus_gst');
  assert.equal(preTaxBill.items[0].preTaxRate, 186.69);
  assert.equal(preTaxBill.items[0].totalTaxPercent, 5);
  assert.equal(preTaxBill.items[0].purchaseRate, 196.02);
  assert.equal(preTaxBill.items[0].calcMode, 'pre_tax_plus_gst');

  // 5. Pre-tax bill with 0% row tax columns -> uses proportional printedGrandTotal / sumOfRowAmounts
  const proportionalBill = computeInvoiceNetRates({
    printedGrandTotal: 1120.0,
    items: [
      {
        itemName: 'Masala Box',
        quantity: 10,
        unit: 'Box',
        listedRate: 100,
        rowAmount: 1000.0,
      },
    ],
  });
  assert.equal(proportionalBill.taxMode, 'pre_tax_plus_gst');
  assert.equal(proportionalBill.items[0].totalTaxPercent, 12);
  assert.equal(proportionalBill.items[0].purchaseRate, 112);

  // Verify Scan UI & Unified Filter Sheet elements exist in served HTML
  const ctx = await startTestServer();
  try {
    const htmlRes = await fetch(`${ctx.baseUrl}/`);
    const html = await htmlRes.text();
    assert.ok(html.includes('id="scanInvoiceMatchCard"'));
    assert.ok(html.includes('id="scanAppCalculatedTotal"'));
    assert.ok(html.includes('id="scanBillGrandTotal"'));
    assert.ok(html.includes('id="scanMatchStatusBadge"'));
    assert.ok(html.includes('id="unifiedFilterSheet"'));
    assert.ok(html.includes('id="btnStockFilterOpen"'));
    assert.ok(html.includes('id="btnLedgerFilterOpen"'));
    assert.ok(html.includes('id="btnReportFilterOpen"'));
    assert.ok(html.includes('id="reportActiveSummaryChip"'));
    assert.ok(html.includes('id="homeQuickSearch"'));
    assert.ok(html.includes('id="txnItemSearch"'));
    assert.ok(html.includes('id="reportSearch"'));
    assert.ok(!html.includes('id="btnHomeSortDir"'));
    assert.ok(!html.includes('id="btnStockSortDir"'));
    assert.ok(!html.includes('id="btnLedgerSortDir"'));
    assert.ok(!html.includes('id="btnReportSortDir"'));
    assert.ok(html.includes('id="lowStockBanner"'));
    assert.ok(html.includes('id="btnShowOnlyLow"'));
    assert.ok(!html.includes('id="lowStockChips"'));

    // Verify pure English I18N block has zero Hinglish words (excluding brand name "Godown Hisaab")
    const appJsRes = await fetch(`${ctx.baseUrl}/app.js`);
    const appJs = await appJsRes.text();
    const enMatch = /english:\s*\{([\s\S]*?)\r?\n\s*\},\r?\n\s*hinglish:/.exec(appJs);
    assert.ok(enMatch);
    const enBlock = enMatch[1].replace(/Godown Hisaab/g, '');
    assert.ok(!/\b(Maal|Aaya|Bika|Hisaab|Kharid|Bikri|Sabhi|khojein|Godown)\b/i.test(enBlock));
  } finally {
    await ctx.close();
  }
});

test('Unit mapping (CASE -> Case), loose Pcs stock tracking, customCategories sync, and smartAlphabetSearch work properly', async () => {
  // 1. Exact unit order and strict mapping
  const expectedOrder = ['Case', 'Box', 'Bora', 'Bag', 'Pcs', 'Packet', 'Kg', 'Ltr', 'Jar', 'Tin'];
  assert.deepEqual(VALID_UNITS, expectedOrder);
  assert.deepEqual(InventoryCore.VALID_UNITS, expectedOrder);

  assert.equal(normalizeUnit('CASE'), 'Case');
  assert.equal(normalizeUnit('cases'), 'Case');
  assert.equal(normalizeUnit('CS'), 'Case');
  assert.equal(normalizeUnit('BOX'), 'Box');
  assert.equal(normalizeUnit('BORA'), 'Bora');
  assert.equal(normalizeUnit('BAG'), 'Bag');
  assert.equal(normalizeUnit('PKT'), 'Packet');
  assert.equal(normalizeUnit('PACKET'), 'Packet');
  assert.equal(normalizeUnit('KG'), 'Kg');
  assert.equal(normalizeUnit('LTR'), 'Ltr');
  assert.equal(normalizeUnit('L'), 'Ltr');
  assert.equal(normalizeUnit('JAR'), 'Jar');
  assert.equal(normalizeUnit('TIN'), 'Tin');
  assert.equal(normalizeUnit('PCS'), 'Pcs');
  assert.equal(normalizeUnit('PC'), 'Pcs');
  assert.equal(normalizeUnit('NAG'), 'Pcs');

  // 2. Bulk unit + packing size (1 Case = 24 Pcs) + loose Pcs transactions & undo
  let s = { items: [], transactions: [], customCategories: ['Tobacco Item'] };
  const addedPacked = InventoryCore.addItemToState(s, {
    name: 'Cold Drink Case',
    unit: 'Case',
    piecesPerUnit: 24,
    openingStock: 2,
    buyPrice: 480,
    sellPrice: 540,
    category: 'Cold Drinks & Beverages',
  });
  s = addedPacked.state;
  assert.equal(InventoryCore.formatStockDisplay(addedPacked.item), '2 Case');

  const addLoose = InventoryCore.recordTransactionInState(s, {
    itemId: addedPacked.item.id,
    type: 'IN',
    qty: 1,
    loosePcs: 10,
    rate: 480,
  });
  s = addLoose.state;
  assert.equal(InventoryCore.formatStockDisplay(addLoose.item), '3 Case, 10 Pcs');

  // Adding 14 more loose Pcs overflows to 4 Case
  const addMoreLoose = InventoryCore.recordTransactionInState(s, {
    itemId: addedPacked.item.id,
    type: 'IN',
    qty: 0,
    loosePcs: 14,
    rate: 480,
  });
  s = addMoreLoose.state;
  assert.equal(InventoryCore.formatStockDisplay(addMoreLoose.item), '4 Case');

  // Undo 14 Pcs -> back to 3 Case, 10 Pcs
  const undone = InventoryCore.deleteTransactionFromState(s, addMoreLoose.transaction.id);
  s = undone.state;
  assert.equal(InventoryCore.formatStockDisplay(undone.item), '3 Case, 10 Pcs');

  // 3. Bulk unit WITHOUT piecesPerUnit tracks looseStock independently
  const addedUnpacked = InventoryCore.addItemToState(s, {
    name: 'Chana Bora',
    unit: 'Bora',
    openingStock: 3,
    openingLoosePcs: 5,
  });
  s = addedUnpacked.state;
  assert.equal(InventoryCore.formatStockDisplay(addedUnpacked.item), '3 Bora, 5 Pcs');

  // 4. Smart Alphabet Search: startsWith A->Z first, then contains A->Z
  const catalog = [
    { name: 'Tata Tea' },
    { name: 'Amul Butter' },
    { name: 'Masala Chai' },
    { name: 'Atta 10kg' },
    { name: 'Butter Bite' },
  ];
  const searchedA = InventoryCore.smartAlphabetSearch(catalog, 'a', (x) => x.name, (x) => x.name, 'asc');
  assert.deepEqual(
    searchedA.map((x) => x.name),
    ['Amul Butter', 'Atta 10kg', 'Masala Chai', 'Tata Tea']
  );

  // 5. DriveSync preserves customCategories array
  let uploaded = null;
  const fakeDriveFetch = async (url, opts = {}) => {
    if (url.includes('uploadType=media')) {
      uploaded = JSON.parse(opts.body);
      return new Response(JSON.stringify({ id: 'f1', modifiedTime: '2026-12-05T03:00:00Z' }), { status: 200 });
    }
    if (url.includes('alt=media')) {
      return new Response(JSON.stringify(uploaded), { status: 200 });
    }
    return new Response('{}', { status: 404 });
  };
  await DriveSync.updateAppDataFile(
    'tok',
    'f1',
    { items: [], transactions: [], customCategories: ['Tobacco Item', 'Dairy'] },
    fakeDriveFetch
  );
  assert.deepEqual(uploaded.customCategories, ['Tobacco Item', 'Dairy']);
  const dl = await DriveSync.downloadAppDataFile('tok', 'f1', fakeDriveFetch);
  assert.deepEqual(dl.customCategories, ['Tobacco Item', 'Dairy']);
});

test('FirestoreCustomersStore, customer address/photo sync, and Admin Active/Disabled status toggle work cleanly', async () => {
  const { FirestoreCustomersStore } = require('../lib/customers-store');
  const os = require('node:os');
  const fs = require('node:fs');
  const path = require('node:path');

  // Fake Firestore collection/doc simulator
  const collections = new Map();
  const fakeDb = {
    collection(name) {
      if (!collections.has(name)) collections.set(name, new Map());
      const store = collections.get(name);
      return {
        doc(id) {
          return {
            async get() {
              const data = store.get(id);
              return { exists: Boolean(data), data: () => data };
            },
            async set(val) {
              store.set(id, { ...val });
            },
          };
        },
        async get() {
          return {
            docs: Array.from(store.values()).map((d) => ({ data: () => ({ ...d }) })),
          };
        },
      };
    },
  };

  const fsStore = new FirestoreCustomersStore(fakeDb, {
    projectId: 'demo-proj',
    adminEmail: 'pawansaini0064@gmail.com',
  });
  await fsStore.upsertCustomer({
    name: 'Suresh',
    email: 'suresh@example.com',
    photo: 'https://img.example.com/s.jpg',
    shopName: 'Suresh Traders',
    address: 'Plot 12, Vishwakarma Industrial Area',
    city: 'Jaipur',
  });
  const disabledRec = await fsStore.setCustomerStatus('suresh@example.com', 'disabled');
  assert.equal(disabledRec.status, 'disabled');
  const resynced = await fsStore.upsertCustomer({
    email: 'suresh@example.com',
    device: 'Android',
  });
  assert.equal(resynced.status, 'disabled');
  assert.equal(resynced.address, 'Plot 12, Vishwakarma Industrial Area');
  assert.equal(resynced.photo, 'https://img.example.com/s.jpg');

  await assert.rejects(
    () => fsStore.setCustomerStatus('pawansaini0064@gmail.com', 'disabled'),
    /Admin khud ka account/
  );

  // HTTP API verification with JsonCustomersStore via startTestServer
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'godown-status-'));
  const fakeFetch = async (url, options = {}) => {
    if (url === 'https://www.googleapis.com/oauth2/v3/userinfo') {
      const auth = options.headers?.Authorization || '';
      if (auth === 'Bearer owner_token') {
        return new Response(JSON.stringify({ email: 'pawansaini0064@gmail.com' }), { status: 200 });
      }
      return new Response(JSON.stringify({ email: 'other@example.com' }), { status: 200 });
    }
    return new Response('{}', { status: 404 });
  };

  const ctx = await startTestServer({ dataDir: tmpDir, fetchFn: fakeFetch });
  try {
    await fetch(`${ctx.baseUrl}/api/customers/sync`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Admin Owner',
        email: 'pawansaini0064@gmail.com',
        shopName: 'Owner HQ',
      }),
    });
    const syncRes = await fetch(`${ctx.baseUrl}/api/customers/sync`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Mahesh',
        email: 'mahesh@kirana.in',
        photo: 'https://img.example.com/m.png',
        shopName: 'Mahesh Store',
        phone: '9988776655',
        address: 'Main Bazaar Road, Near Clock Tower',
        city: 'Sikar',
        businessType: 'Retailer',
      }),
    });
    const syncJson = await syncRes.json();
    assert.equal(syncJson.customer.status, 'active');
    assert.equal(syncJson.customer.address, 'Main Bazaar Road, Near Clock Tower');

    // Non-admin cannot toggle status
    const unauthPatch = await fetch(`${ctx.baseUrl}/api/admin/customers/mahesh@kirana.in/status`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer other_tok' },
      body: JSON.stringify({ status: 'disabled' }),
    });
    assert.equal(unauthPatch.status, 403);

    // Owner cannot disable own admin account
    const selfDisable = await fetch(`${ctx.baseUrl}/api/admin/customers/pawansaini0064@gmail.com/status`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer owner_token' },
      body: JSON.stringify({ status: 'disabled' }),
    });
    assert.equal(selfDisable.status, 400);

    // Owner disables mahesh@kirana.in
    const disableRes = await fetch(`${ctx.baseUrl}/api/admin/customers/mahesh@kirana.in/status`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer owner_token' },
      body: JSON.stringify({ status: 'disabled' }),
    });
    assert.equal(disableRes.status, 200);
    const disableJson = await disableRes.json();
    assert.equal(disableJson.customer.status, 'disabled');

    // Subsequent login sync still reports disabled until re-enabled
    const recheck = await fetch(`${ctx.baseUrl}/api/customers/sync`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'mahesh@kirana.in' }),
    });
    const recheckJson = await recheck.json();
    assert.equal(recheckJson.customer.status, 'disabled');

    // Re-enable works
    const enableRes = await fetch(`${ctx.baseUrl}/api/admin/customers/mahesh@kirana.in/status`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer owner_token' },
      body: JSON.stringify({ status: 'active' }),
    });
    assert.equal(enableRes.status, 200);
    const enableJson = await enableRes.json();
    assert.equal(enableJson.customer.status, 'active');
  } finally {
    await ctx.close();
  }
});

test('Per-Pcs rate calculation, Edit Item direct stock adjustment, and Ledger entry edit recalculate balances accurately', async () => {
  // 1. Per-Pcs rates & Bulk+Loose total
  assert.equal(InventoryCore.computePerPcsRate(196, 16), 12.25);
  assert.equal(InventoryCore.computePerPcsRate(200, 16), 12.5);
  assert.equal(InventoryCore.computeBulkAndLooseTotal(2, 5, 196, 16), 453.25);

  let s = InventoryCore.normalizeState({ items: [], transactions: [] });
  const created = InventoryCore.addItemToState(s, {
    name: 'Soap Carton',
    unit: 'Box',
    piecesPerUnit: 16,
    openingStock: 5,
    buyPrice: 196,
    sellPrice: 200,
  });
  s = created.state;
  const itemId = created.item.id;

  // 2. Stock Out 2 Box + 5 Pcs uses per-pcs selling rate (400 + 62.5 = 462.5)
  const sale = InventoryCore.recordTransactionInState(s, {
    itemId,
    type: 'OUT',
    qty: 2,
    loosePcs: 5,
    rate: 200,
    date: '2026-12-01',
    party: 'Sharma Store',
  });
  s = sale.state;
  assert.equal(sale.transaction.total, 462.5);
  // 5 Box = 80 Pcs; out 37 Pcs => 43 Pcs = 2 Box, 11 Pcs
  assert.equal(InventoryCore.formatStockDisplay(sale.item), '2 Box, 11 Pcs');

  // 3. Edit Ledger Entry: change qty from 2 Box + 5 Pcs to 1 Box + 4 Pcs (20 Pcs) & party name
  const editedTxn = InventoryCore.editTransactionInState(s, sale.transaction.id, {
    qty: 1,
    loosePcs: 4,
    rate: 200,
    party: 'Verma Mart',
  });
  s = editedTxn.state;
  assert.equal(editedTxn.transaction.total, 250);
  assert.equal(editedTxn.transaction.party, 'Verma Mart');
  // 80 Pcs - 20 Pcs = 60 Pcs = 3 Box, 12 Pcs
  assert.equal(InventoryCore.formatStockDisplay(editedTxn.item), '3 Box, 12 Pcs');
  assert.equal(editedTxn.transaction.beforeStock, 5);
  assert.equal(editedTxn.transaction.afterStock, 3.75);

  // Oversell guard on ledger edit
  assert.throws(
    () =>
      InventoryCore.editTransactionInState(s, sale.transaction.id, {
        qty: 10,
        loosePcs: 0,
        rate: 200,
      }),
    /Stock 0 se kam nahi ho sakta/
  );

  // 4. Edit Item direct Current Stock Quantity records "Stock Adjustment (Manual Edit)"
  const adjusted = InventoryCore.updateItemInState(s, itemId, {
    name: 'Soap Carton',
    unit: 'Box',
    piecesPerUnit: 16,
    currentStock: 4,
    currentLoosePcs: 2,
    buyPrice: 196,
    sellPrice: 200,
  });
  s = adjusted.state;
  assert.ok(adjusted.adjustmentTransaction);
  assert.equal(adjusted.adjustmentTransaction.reason, 'ADJUSTMENT');
  assert.match(adjusted.adjustmentTransaction.note, /Stock Adjustment \(Manual Edit\)/);
  assert.equal(InventoryCore.formatStockDisplay(adjusted.item), '4 Box, 2 Pcs');
});

test('UI templates and per-Gmail storage isolation include required fields without default fallback', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const html = fs.readFileSync(path.join(__dirname, '../public/index.html'), 'utf8');
  const css = fs.readFileSync(path.join(__dirname, '../public/styles.css'), 'utf8');
  const appJs = fs.readFileSync(path.join(__dirname, '../public/app.js'), 'utf8');
  const swJs = fs.readFileSync(path.join(__dirname, '../public/sw.js'), 'utf8');

  assert.ok(html.includes('id="bpAddress"'));
  assert.ok(html.includes('class="modal-form-flex"'));
  assert.ok(html.includes('id="accountDisabledGate"'));
  assert.ok(html.includes('id="editTxnModal"'));
  assert.ok(html.includes('id="itemPerPcsRateHint"'));
  assert.ok(html.includes('id="txnPerPcsHint"'));
  assert.ok(html.includes('id="reportQuickDates"'));
  assert.ok(html.includes('data-report-date="all"'));
  assert.ok(css.includes('90dvh'));
  assert.ok(css.includes('.admin-switch'));
  assert.ok(css.includes('#btnLogout'));
  assert.ok(css.includes('touch-action: manipulation'));
  assert.ok(css.includes('.report-date-pill.active'));
  assert.ok(appJs.includes("BIZ_PROFILE_PREFIX = 'godown_profile_'"));
  assert.ok(appJs.includes("STOCK_CACHE_PREFIX = 'godown_stock_'"));
  assert.ok(appJs.includes("LEDGER_CACHE_PREFIX = 'godown_ledger_'"));
  assert.ok(appJs.includes("'gh_active_user'"));
  assert.ok(appJs.includes("'gh_google_token'"));
  assert.ok(appJs.includes('disableAutoSelect'));
  assert.ok(appJs.includes('renderReportQuickDates'));
  assert.ok(swJs.includes("'godown-hisaab-v21'"));
  assert.ok(!appJs.includes("'default'"));
  assert.ok(!appJs.includes('`default`'));

  const mergedProfile = DriveSync.mergeBusinessProfiles(
    { shopName: 'Alpha', address: 'MG Road', updatedAt: '2026-12-05T10:00:00Z' },
    { shopName: 'Old', address: '', updatedAt: '2026-12-04T10:00:00Z' }
  );
  assert.equal(mergedProfile.address, 'MG Road');
});

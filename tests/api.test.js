const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createServer } = require('../server');
const {
  FirestoreInventoryStore,
  parseServiceAccount,
  initFirestoreFromEnv,
} = require('../lib/firestore-store');

async function startTestServer(extraOptions = {}) {
  let tempDir = null;
  let opts = { ...extraOptions };
  if (!opts.store) {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'godown-inv-test-'));
    opts.dataFile = path.join(tempDir, 'inventory.json');
  }

  const server = createServer(opts);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  return {
    baseUrl,
    async close() {
      await new Promise((resolve) => server.close(resolve));
      if (tempDir) {
        fs.rmSync(tempDir, { recursive: true, force: true });
      }
    },
  };
}

async function reqJson(baseUrl, urlPath, options = {}) {
  const res = await fetch(`${baseUrl}${urlPath}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
  });
  const body = await res.json();
  return { status: res.status, body, headers: res.headers };
}

async function registerAndGetAuthHeaders(baseUrl, shopName, phone, password) {
  const res = await reqJson(baseUrl, '/api/auth/register', {
    method: 'POST',
    body: JSON.stringify({ shopName, phone, password }),
  });
  assert.equal(res.status, 201);
  assert.ok(res.body.token);
  assert.equal(res.body.user.shopName, shopName);
  assert.equal(res.body.user.passwordHash, undefined);
  const setCookie = res.headers.get('set-cookie') || '';
  assert.match(setCookie, /godown_session=/);
  return {
    user: res.body.user,
    token: res.body.token,
    cookieHeader: setCookie.split(';')[0],
    headers: { Cookie: setCookie.split(';')[0] },
  };
}

function createFakeFirestore() {
  const collections = new Map();
  const getColMap = (name) => {
    if (!collections.has(name)) collections.set(name, new Map());
    return collections.get(name);
  };

  const makeDocRef = (colName, id) => ({
    colName,
    id,
    async get() {
      const data = getColMap(colName).get(id);
      return {
        exists: data !== undefined,
        data: () => (data ? { ...data } : undefined),
        ref: this,
      };
    },
  });

  const makeCollection = (colName) => ({
    doc(id) {
      return makeDocRef(colName, id);
    },
    async get() {
      const docs = [];
      for (const [id, data] of getColMap(colName).entries()) {
        docs.push({ id, data: () => ({ ...data }), ref: makeDocRef(colName, id) });
      }
      return { docs };
    },
    where(field, op, val) {
      assert.equal(op, '==');
      return {
        async get() {
          const docs = [];
          for (const [id, data] of getColMap(colName).entries()) {
            if (data[field] === val) {
              docs.push({ id, data: () => ({ ...data }), ref: makeDocRef(colName, id) });
            }
          }
          return { docs };
        },
      };
    },
  });

  return {
    collection(name) {
      return makeCollection(name);
    },
    batch() {
      const ops = [];
      return {
        set(ref, data) {
          ops.push(() => getColMap(ref.colName).set(ref.id, { ...data }));
        },
        update(ref, partial) {
          ops.push(() => {
            const cur = getColMap(ref.colName).get(ref.id) || {};
            getColMap(ref.colName).set(ref.id, { ...cur, ...partial });
          });
        },
        delete(ref) {
          ops.push(() => getColMap(ref.colName).delete(ref.id));
        },
        async commit() {
          for (const fn of ops) fn();
        },
      };
    },
    async runTransaction(fn) {
      const pending = [];
      const tx = {
        get: (ref) => ref.get(),
        set: (ref, data) => pending.push(() => getColMap(ref.colName).set(ref.id, { ...data })),
        delete: (ref) => pending.push(() => getColMap(ref.colName).delete(ref.id)),
      };
      const result = await fn(tx);
      for (const apply of pending) apply();
      return result;
    },
  };
}

test('unauthenticated requests are rejected and auth login/register/logout work properly', async () => {
  const ctx = await startTestServer();
  try {
    const unauthState = await reqJson(ctx.baseUrl, '/api/state');
    assert.equal(unauthState.status, 401);

    const meAnon = await reqJson(ctx.baseUrl, '/api/auth/me');
    assert.equal(meAnon.status, 200);
    assert.equal(meAnon.body.user, null);

    // Register Shop A
    const shopA = await registerAndGetAuthHeaders(
      ctx.baseUrl,
      'Sharma Kirana',
      '+91 9876543210',
      'pass1234'
    );
    assert.equal(shopA.user.phone, '9876543210');

    // Duplicate phone fails
    const dup = await reqJson(ctx.baseUrl, '/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        shopName: 'Other Shop',
        phone: '9876543210',
        password: 'abcd',
      }),
    });
    assert.equal(dup.status, 400);

    // Wrong password fails
    const badLogin = await reqJson(ctx.baseUrl, '/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ phone: '9876543210', password: 'wrong' }),
    });
    assert.equal(badLogin.status, 401);

    // Valid login succeeds
    const goodLogin = await reqJson(ctx.baseUrl, '/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ phone: '9876543210', password: 'pass1234' }),
    });
    assert.equal(goodLogin.status, 200);
    assert.equal(goodLogin.body.user.shopName, 'Sharma Kirana');

    // /api/auth/me returns user with cookie
    const meRes = await reqJson(ctx.baseUrl, '/api/auth/me', {
      headers: shopA.headers,
    });
    assert.equal(meRes.status, 200);
    assert.equal(meRes.body.user.id, shopA.user.id);

    // Logout invalidates session
    const logoutRes = await reqJson(ctx.baseUrl, '/api/auth/logout', {
      method: 'POST',
      headers: shopA.headers,
    });
    assert.equal(logoutRes.status, 200);

    const afterLogout = await reqJson(ctx.baseUrl, '/api/state', {
      headers: shopA.headers,
    });
    assert.equal(afterLogout.status, 401);
  } finally {
    await ctx.close();
  }
});

test('full inventory lifecycle + multi-user data isolation (local store)', async () => {
  const ctx = await startTestServer();
  try {
    const shopA = await registerAndGetAuthHeaders(
      ctx.baseUrl,
      'Gupta Traders',
      '9111111111',
      'secretA'
    );
    const shopB = await registerAndGetAuthHeaders(
      ctx.baseUrl,
      'Verma Store',
      '9222222222',
      'secretB'
    );

    // 1. Shop A adds item with opening stock
    const created = await reqJson(ctx.baseUrl, '/api/items', {
      method: 'POST',
      headers: shopA.headers,
      body: JSON.stringify({
        name: 'Mustard Oil 15kg Tin',
        unit: 'Tin',
        openingStock: 10,
        buyPrice: 2100,
        sellPrice: 2300,
      }),
    });
    assert.equal(created.status, 201);
    const itemId = created.body.item.id;

    // Shop B sees empty state and cannot touch Shop A's item
    const stateB = await reqJson(ctx.baseUrl, '/api/state', { headers: shopB.headers });
    assert.equal(stateB.body.items.length, 0);
    const crossUpdate = await reqJson(
      ctx.baseUrl,
      `/api/items/${encodeURIComponent(itemId)}`,
      {
        method: 'PUT',
        headers: shopB.headers,
        body: JSON.stringify({ name: 'Hacked' }),
      }
    );
    assert.equal(crossUpdate.status, 404);

    // Shop B can create an item with the exact same name independently
    const createdB = await reqJson(ctx.baseUrl, '/api/items', {
      method: 'POST',
      headers: shopB.headers,
      body: JSON.stringify({ name: 'Mustard Oil 15kg Tin', unit: 'Tin', openingStock: 3 }),
    });
    assert.equal(createdB.status, 201);

    // 2. Shop A Maal Aaya (+15 Tin)
    const inRes = await reqJson(ctx.baseUrl, '/api/transactions', {
      method: 'POST',
      headers: shopA.headers,
      body: JSON.stringify({ itemId, type: 'IN', qty: 15, rate: 2100 }),
    });
    assert.equal(inRes.status, 201);
    assert.equal(inRes.body.item.stock, 25);

    // 3. Shop A Maal Bika (-8 Tin)
    const outRes = await reqJson(ctx.baseUrl, '/api/transactions', {
      method: 'POST',
      headers: shopA.headers,
      body: JSON.stringify({ itemId, type: 'OUT', qty: 8, rate: 2300 }),
    });
    assert.equal(outRes.status, 201);
    assert.equal(outRes.body.item.stock, 17);

    // 4. Oversell guard
    const oversell = await reqJson(ctx.baseUrl, '/api/transactions', {
      method: 'POST',
      headers: shopA.headers,
      body: JSON.stringify({ itemId, type: 'OUT', qty: 20 }),
    });
    assert.equal(oversell.status, 400);

    // 5. Undo sale -> returns to 25
    const undoSale = await reqJson(
      ctx.baseUrl,
      `/api/transactions/${encodeURIComponent(outRes.body.transaction.id)}`,
      { method: 'DELETE', headers: shopA.headers }
    );
    assert.equal(undoSale.status, 200);
    assert.equal(undoSale.body.item.stock, 25);

    // Shop B still only has its own 3 Tin
    const stateBAfter = await reqJson(ctx.baseUrl, '/api/state', { headers: shopB.headers });
    assert.equal(stateBAfter.body.items.length, 1);
    assert.equal(stateBAfter.body.items[0].stock, 3);
  } finally {
    await ctx.close();
  }
});

test('cannot undo Maal Aaya if its stock has already been sold', async () => {
  const ctx = await startTestServer();
  try {
    const shop = await registerAndGetAuthHeaders(ctx.baseUrl, 'Test Shop', '9333333333', '1234');
    const created = await reqJson(ctx.baseUrl, '/api/items', {
      method: 'POST',
      headers: shop.headers,
      body: JSON.stringify({ name: 'Sugar 50kg', unit: 'Bora', openingStock: 0 }),
    });
    const itemId = created.body.item.id;

    const inRes = await reqJson(ctx.baseUrl, '/api/transactions', {
      method: 'POST',
      headers: shop.headers,
      body: JSON.stringify({ itemId, type: 'IN', qty: 10 }),
    });
    await reqJson(ctx.baseUrl, '/api/transactions', {
      method: 'POST',
      headers: shop.headers,
      body: JSON.stringify({ itemId, type: 'OUT', qty: 6 }),
    });

    const badUndo = await reqJson(
      ctx.baseUrl,
      `/api/transactions/${encodeURIComponent(inRes.body.transaction.id)}`,
      { method: 'DELETE', headers: shop.headers }
    );
    assert.equal(badUndo.status, 400);
  } finally {
    await ctx.close();
  }
});

test('real-time SSE sync broadcasts only to same-user devices', async () => {
  const ctx = await startTestServer();
  try {
    const shopA = await registerAndGetAuthHeaders(ctx.baseUrl, 'Shop A', '9444444444', '1234');
    const shopB = await registerAndGetAuthHeaders(ctx.baseUrl, 'Shop B', '9555555555', '1234');

    const ac = new AbortController();
    const sseRes = await fetch(`${ctx.baseUrl}/api/events`, {
      signal: ac.signal,
      headers: shopA.headers,
    });
    assert.equal(sseRes.status, 200);
    const reader = sseRes.body.getReader();
    const decoder = new TextDecoder();

    const first = await reader.read();
    assert.match(decoder.decode(first.value), /event: connected/);

    // Shop B creates an item -> should NOT emit on Shop A's stream; then Shop A creates an item -> SHOULD emit
    await reqJson(ctx.baseUrl, '/api/items', {
      method: 'POST',
      headers: { ...shopB.headers, 'x-client-id': 'shop_b_phone' },
      body: JSON.stringify({ name: 'Dal', unit: 'Kg', openingStock: 2 }),
    });
    await reqJson(ctx.baseUrl, '/api/items', {
      method: 'POST',
      headers: { ...shopA.headers, 'x-client-id': 'shop_a_phone' },
      body: JSON.stringify({ name: 'Rice 25kg', unit: 'Bag', openingStock: 5 }),
    });

    const second = await reader.read();
    const secondText = decoder.decode(second.value);
    assert.match(secondText, /event: sync/);
    assert.match(secondText, /shop_a_phone/);
    assert.doesNotMatch(secondText, /shop_b_phone/);

    ac.abort();
  } finally {
    await ctx.close();
  }
});

test('parseServiceAccount & initFirestoreFromEnv validate modular firebase-admin credentials', () => {
  assert.throws(() => parseServiceAccount(''), /empty/i);
  assert.throws(() => parseServiceAccount('not-json'), /valid JSON/i);
  assert.throws(() => parseServiceAccount('{}'), /missing required fields/i);

  const raw = JSON.stringify({
    project_id: 'godown-test-proj',
    client_email: 'bot@godown-test-proj.iam.gserviceaccount.com',
    private_key: '-----BEGIN PRIVATE KEY-----\\nABC\\n-----END PRIVATE KEY-----\\n',
  });
  const parsed = parseServiceAccount(raw);
  assert.equal(parsed.project_id, 'godown-test-proj');
  assert.ok(parsed.private_key.includes('\nABC\n'));

  let certArg = null;
  const fakeDb = { mocked: true };
  const apps = [];
  const fakeModularAdmin = {
    getApps: () => apps,
    getApp: () => apps[0],
    cert: (sa) => {
      certArg = sa;
      return { cert: sa };
    },
    initializeApp: (cfg) => {
      const app = { cfg };
      apps.push(app);
      return app;
    },
    getFirestore: (app) => {
      assert.equal(app, apps[0]);
      return fakeDb;
    },
  };

  const init = initFirestoreFromEnv(raw, fakeModularAdmin);
  assert.equal(init.projectId, 'godown-test-proj');
  assert.equal(init.db, fakeDb);
  assert.equal(certArg.client_email, 'bot@godown-test-proj.iam.gserviceaccount.com');

  const realApp = require('firebase-admin/app');
  const realFs = require('firebase-admin/firestore');
  assert.equal(typeof realApp.initializeApp, 'function');
  assert.equal(typeof realApp.cert, 'function');
  assert.equal(typeof realFs.getFirestore, 'function');
});

test('FirestoreInventoryStore supports multi-user auth and strict userId isolation over HTTP', async () => {
  const fakeDb = createFakeFirestore();
  const store = new FirestoreInventoryStore(fakeDb, { projectId: 'godown-test-proj' });
  const ctx = await startTestServer({ store });

  try {
    const health = await reqJson(ctx.baseUrl, '/api/health');
    assert.equal(health.status, 200);
    assert.equal(health.body.storage, 'firestore');

    const shop1 = await registerAndGetAuthHeaders(
      ctx.baseUrl,
      'Alpha Godown',
      '9666666666',
      'alpha123'
    );
    const shop2 = await registerAndGetAuthHeaders(
      ctx.baseUrl,
      'Beta Godown',
      '9777777777',
      'beta123'
    );

    const created = await reqJson(ctx.baseUrl, '/api/items', {
      method: 'POST',
      headers: shop1.headers,
      body: JSON.stringify({ name: 'Basmati Rice', unit: 'Bag', openingStock: 10 }),
    });
    assert.equal(created.status, 201);
    const itemId = created.body.item.id;

    // Shop 2 cannot view or mutate Shop 1 data
    const s2State = await reqJson(ctx.baseUrl, '/api/state', { headers: shop2.headers });
    assert.equal(s2State.body.items.length, 0);
    const s2HackTxn = await reqJson(ctx.baseUrl, '/api/transactions', {
      method: 'POST',
      headers: shop2.headers,
      body: JSON.stringify({ itemId, type: 'OUT', qty: 1 }),
    });
    assert.equal(s2HackTxn.status, 404);

    // Shop 1 records In & Out
    const inRes = await reqJson(ctx.baseUrl, '/api/transactions', {
      method: 'POST',
      headers: shop1.headers,
      body: JSON.stringify({ itemId, type: 'IN', qty: 5 }),
    });
    assert.equal(inRes.body.item.stock, 15);

    const outRes = await reqJson(ctx.baseUrl, '/api/transactions', {
      method: 'POST',
      headers: shop1.headers,
      body: JSON.stringify({ itemId, type: 'OUT', qty: 4 }),
    });
    assert.equal(outRes.body.item.stock, 11);

    const undo = await reqJson(
      ctx.baseUrl,
      `/api/transactions/${encodeURIComponent(outRes.body.transaction.id)}`,
      { method: 'DELETE', headers: shop1.headers }
    );
    assert.equal(undo.status, 200);
    assert.equal(undo.body.item.stock, 15);
  } finally {
    await ctx.close();
  }
});

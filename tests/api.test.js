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

async function startTestServer() {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'godown-inv-test-'));
  const dataFile = path.join(tempDir, 'inventory.json');
  const server = createServer({ dataFile });

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  return {
    baseUrl,
    dataFile,
    async close() {
      await new Promise((resolve) => server.close(resolve));
      fs.rmSync(tempDir, { recursive: true, force: true });
    },
  };
}

async function reqJson(baseUrl, urlPath, options = {}) {
  const res = await fetch(`${baseUrl}${urlPath}`, {
    headers: { 'Content-Type': 'application/json' },
    ...options,
  });
  const body = await res.json();
  return { status: res.status, body };
}

test('full inventory lifecycle: add item, Maal Aaya (IN), Maal Bika (OUT), oversell guard, undo', async () => {
  const ctx = await startTestServer();
  try {
    // 1. Add item with opening stock
    const created = await reqJson(ctx.baseUrl, '/api/items', {
      method: 'POST',
      body: JSON.stringify({
        name: 'Mustard Oil 15kg Tin',
        unit: 'Tin',
        category: 'Oil',
        location: 'Godown 1 - Rack B',
        openingStock: 10,
        minStock: 5,
        buyPrice: 2100,
        sellPrice: 2300,
      }),
    });
    assert.equal(created.status, 201);
    const itemId = created.body.item.id;
    assert.equal(created.body.item.stock, 10);

    // 2. Maal Aaya (+15 Tin)
    const inRes = await reqJson(ctx.baseUrl, '/api/transactions', {
      method: 'POST',
      body: JSON.stringify({
        itemId,
        type: 'IN',
        qty: 15,
        rate: 2100,
        party: 'Adani Agency',
      }),
    });
    assert.equal(inRes.status, 201);
    assert.equal(inRes.body.item.stock, 25);
    assert.equal(inRes.body.transaction.beforeStock, 10);
    assert.equal(inRes.body.transaction.afterStock, 25);

    // 3. Maal Bika (-8 Tin)
    const outRes = await reqJson(ctx.baseUrl, '/api/transactions', {
      method: 'POST',
      body: JSON.stringify({
        itemId,
        type: 'OUT',
        qty: 8,
        rate: 2300,
        party: 'Gupta Kirana',
      }),
    });
    assert.equal(outRes.status, 201);
    assert.equal(outRes.body.item.stock, 17);
    const saleTxnId = outRes.body.transaction.id;

    // 4. Oversell protection: trying to sell 20 when only 17 left
    const oversell = await reqJson(ctx.baseUrl, '/api/transactions', {
      method: 'POST',
      body: JSON.stringify({
        itemId,
        type: 'OUT',
        qty: 20,
      }),
    });
    assert.equal(oversell.status, 400);

    // 5. Undo the sale transaction -> stock returns to 25
    const undoSale = await reqJson(
      ctx.baseUrl,
      `/api/transactions/${encodeURIComponent(saleTxnId)}`,
      { method: 'DELETE' }
    );
    assert.equal(undoSale.status, 200);
    assert.equal(undoSale.body.item.stock, 25);

    // 6. Verify persisted state on disk
    const stateRes = await reqJson(ctx.baseUrl, '/api/state');
    assert.equal(stateRes.status, 200);
    assert.equal(stateRes.body.items.length, 1);
    assert.equal(stateRes.body.items[0].stock, 25);
    assert.equal(stateRes.body.transactions.length, 2); // opening + IN
  } finally {
    await ctx.close();
  }
});

test('cannot undo Maal Aaya if its stock has already been sold', async () => {
  const ctx = await startTestServer();
  try {
    const created = await reqJson(ctx.baseUrl, '/api/items', {
      method: 'POST',
      body: JSON.stringify({ name: 'Sugar 50kg', unit: 'Bora', openingStock: 0 }),
    });
    const itemId = created.body.item.id;

    const inRes = await reqJson(ctx.baseUrl, '/api/transactions', {
      method: 'POST',
      body: JSON.stringify({ itemId, type: 'IN', qty: 10 }),
    });
    const inTxnId = inRes.body.transaction.id;

    await reqJson(ctx.baseUrl, '/api/transactions', {
      method: 'POST',
      body: JSON.stringify({ itemId, type: 'OUT', qty: 6 }),
    });

    const badUndo = await reqJson(
      ctx.baseUrl,
      `/api/transactions/${encodeURIComponent(inTxnId)}`,
      { method: 'DELETE' }
    );
    assert.equal(badUndo.status, 400);
  } finally {
    await ctx.close();
  }
});

test('real-time SSE sync broadcasts updates to connected phones and exposes /api/network', async () => {
  const ctx = await startTestServer();
  try {
    const netRes = await reqJson(ctx.baseUrl, '/api/network');
    assert.equal(netRes.status, 200);
    assert.ok(Array.isArray(netRes.body.urls));

    const ac = new AbortController();
    const sseRes = await fetch(`${ctx.baseUrl}/api/events`, { signal: ac.signal });
    assert.equal(sseRes.status, 200);
    const reader = sseRes.body.getReader();
    const decoder = new TextDecoder();

    // Read initial connected event
    const first = await reader.read();
    const firstText = decoder.decode(first.value);
    assert.match(firstText, /event: connected/);

    // Trigger item creation from another client
    const createRes = await reqJson(ctx.baseUrl, '/api/items', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-client-id': 'android_phone_1' },
      body: JSON.stringify({ name: 'Rice 25kg', unit: 'Bag', openingStock: 5 }),
    });
    assert.equal(createRes.status, 201);

    const second = await reader.read();
    const secondText = decoder.decode(second.value);
    assert.match(secondText, /event: sync/);
    assert.match(secondText, /android_phone_1/);

    ac.abort();
  } finally {
    await ctx.close();
  }
});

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
      return { exists: data !== undefined, data: () => (data ? { ...data } : undefined), ref: this };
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

test('parseServiceAccount & initFirestoreFromEnv validate credentials cleanly', () => {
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

  // Verify second call reuses existing app via getApp()
  const init2 = initFirestoreFromEnv(raw, fakeModularAdmin);
  assert.equal(init2.db, fakeDb);
  assert.equal(apps.length, 1);

  // Verify real installed firebase-admin modular exports exist
  const realApp = require('firebase-admin/app');
  const realFs = require('firebase-admin/firestore');
  assert.equal(typeof realApp.initializeApp, 'function');
  assert.equal(typeof realApp.getApps, 'function');
  assert.equal(typeof realApp.getApp, 'function');
  assert.equal(typeof realApp.cert, 'function');
  assert.equal(typeof realFs.getFirestore, 'function');
});

test('FirestoreInventoryStore works end-to-end over HTTP API', async () => {
  const fakeDb = createFakeFirestore();
  const store = new FirestoreInventoryStore(fakeDb, { projectId: 'godown-test-proj' });
  const server = createServer({ store });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    const health = await reqJson(baseUrl, '/api/health');
    assert.equal(health.status, 200);
    assert.equal(health.body.storage, 'firestore');
    assert.equal(health.body.projectId, 'godown-test-proj');

    const created = await reqJson(baseUrl, '/api/items', {
      method: 'POST',
      body: JSON.stringify({ name: 'Basmati Rice', unit: 'Bag', openingStock: 10 }),
    });
    assert.equal(created.status, 201);
    const itemId = created.body.item.id;

    const inRes = await reqJson(baseUrl, '/api/transactions', {
      method: 'POST',
      body: JSON.stringify({ itemId, type: 'IN', qty: 5 }),
    });
    assert.equal(inRes.status, 201);
    assert.equal(inRes.body.item.stock, 15);

    const outRes = await reqJson(baseUrl, '/api/transactions', {
      method: 'POST',
      body: JSON.stringify({ itemId, type: 'OUT', qty: 4 }),
    });
    assert.equal(outRes.status, 201);
    assert.equal(outRes.body.item.stock, 11);

    const oversell = await reqJson(baseUrl, '/api/transactions', {
      method: 'POST',
      body: JSON.stringify({ itemId, type: 'OUT', qty: 99 }),
    });
    assert.equal(oversell.status, 400);

    const upd = await reqJson(baseUrl, `/api/items/${encodeURIComponent(itemId)}`, {
      method: 'PUT',
      body: JSON.stringify({ name: 'Basmati Rice 25kg' }),
    });
    assert.equal(upd.status, 200);
    assert.equal(upd.body.item.name, 'Basmati Rice 25kg');

    const undo = await reqJson(
      baseUrl,
      `/api/transactions/${encodeURIComponent(outRes.body.transaction.id)}`,
      { method: 'DELETE' }
    );
    assert.equal(undo.status, 200);
    assert.equal(undo.body.item.stock, 15);

    const stateRes = await reqJson(baseUrl, '/api/state');
    assert.equal(stateRes.status, 200);
    assert.equal(stateRes.body.items[0].name, 'Basmati Rice 25kg');
    assert.equal(stateRes.body.transactions[0].itemName, 'Basmati Rice 25kg');
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

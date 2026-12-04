const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createServer } = require('../server');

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

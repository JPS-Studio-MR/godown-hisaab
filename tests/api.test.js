const test = require('node:test');
const assert = require('node:assert/strict');
const { createServer } = require('../server');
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

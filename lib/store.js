const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

function roundQty(value) {
  return Math.round((Number(value) + Number.EPSILON) * 1000) / 1000;
}

function roundMoney(value) {
  return Math.round((Number(value) + Number.EPSILON) * 100) / 100;
}

function todayDateStr() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function createId(prefix) {
  return `${prefix}_${crypto.randomBytes(5).toString('hex')}`;
}

class AppError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.status = status;
  }
}

class InventoryStore {
  constructor(dataFilePath) {
    this.dataFilePath = dataFilePath;
    this.dirPath = path.dirname(dataFilePath);
    this.ensureFile();
  }

  ensureFile() {
    if (!fs.existsSync(this.dirPath)) {
      fs.mkdirSync(this.dirPath, { recursive: true });
    }
    if (!fs.existsSync(this.dataFilePath)) {
      this.writeState({ items: [], transactions: [] });
    }
  }

  readState() {
    this.ensureFile();
    const raw = fs.readFileSync(this.dataFilePath, 'utf8');
    try {
      const parsed = JSON.parse(raw);
      return {
        items: Array.isArray(parsed.items) ? parsed.items : [],
        transactions: Array.isArray(parsed.transactions) ? parsed.transactions : [],
      };
    } catch {
      return { items: [], transactions: [] };
    }
  }

  writeState(state) {
    if (!fs.existsSync(this.dirPath)) {
      fs.mkdirSync(this.dirPath, { recursive: true });
    }
    const tmpPath = `${this.dataFilePath}.${process.pid}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(state, null, 2), 'utf8');
    fs.renameSync(tmpPath, this.dataFilePath);
  }

  getState() {
    return this.readState();
  }

  addItem(payload) {
    const name = String(payload?.name || '').trim();
    if (!name) {
      throw new AppError('Item ka naam dalna zaroori hai (Item name is required).');
    }

    const openingStock = roundQty(payload?.openingStock ?? 0);
    if (!Number.isFinite(openingStock) || openingStock < 0) {
      throw new AppError('Opening stock 0 ya usse zyada hona chahiye.');
    }

    const minStock = roundQty(payload?.minStock ?? 5);
    if (!Number.isFinite(minStock) || minStock < 0) {
      throw new AppError('Min stock alert 0 ya usse zyada hona chahiye.');
    }

    const buyPrice = roundMoney(payload?.buyPrice ?? 0);
    const sellPrice = roundMoney(payload?.sellPrice ?? 0);
    if (!Number.isFinite(buyPrice) || buyPrice < 0 || !Number.isFinite(sellPrice) || sellPrice < 0) {
      throw new AppError('Rate/Price negative nahi ho sakta.');
    }

    const state = this.readState();
    const duplicate = state.items.find(
      (it) => it.name.toLowerCase() === name.toLowerCase()
    );
    if (duplicate) {
      throw new AppError(`"${name}" naam ka item pehle se maujood hai.`);
    }

    const now = new Date().toISOString();
    const item = {
      id: createId('itm'),
      name,
      sku: String(payload?.sku || '').trim(),
      category: String(payload?.category || 'General').trim() || 'General',
      unit: String(payload?.unit || 'Pcs').trim() || 'Pcs',
      location: String(payload?.location || 'Main Godown').trim() || 'Main Godown',
      stock: openingStock,
      minStock,
      buyPrice,
      sellPrice,
      createdAt: now,
      updatedAt: now,
    };

    state.items.push(item);

    let openingTxn = null;
    if (openingStock > 0) {
      openingTxn = {
        id: createId('txn'),
        itemId: item.id,
        itemName: item.name,
        unit: item.unit,
        type: 'IN',
        reason: 'OPENING',
        qty: openingStock,
        rate: buyPrice,
        total: roundMoney(openingStock * buyPrice),
        beforeStock: 0,
        afterStock: openingStock,
        party: 'Opening Balance',
        note: 'Shuruati Godown Stock (Opening Stock)',
        date: todayDateStr(),
        createdAt: now,
      };
      state.transactions.unshift(openingTxn);
    }

    this.writeState(state);
    return { item, transaction: openingTxn };
  }

  updateItem(id, payload) {
    const state = this.readState();
    const idx = state.items.findIndex((it) => it.id === id);
    if (idx === -1) {
      throw new AppError('Item nahi mila.', 404);
    }

    const existing = state.items[idx];
    const name = payload?.name !== undefined ? String(payload.name).trim() : existing.name;
    if (!name) {
      throw new AppError('Item ka naam khali nahi ho sakta.');
    }

    const duplicate = state.items.find(
      (it) => it.id !== id && it.name.toLowerCase() === name.toLowerCase()
    );
    if (duplicate) {
      throw new AppError(`"${name}" naam ka dusra item pehle se hai.`);
    }

    const minStock =
      payload?.minStock !== undefined ? roundQty(payload.minStock) : existing.minStock;
    const buyPrice =
      payload?.buyPrice !== undefined ? roundMoney(payload.buyPrice) : existing.buyPrice;
    const sellPrice =
      payload?.sellPrice !== undefined ? roundMoney(payload.sellPrice) : existing.sellPrice;

    if (!Number.isFinite(minStock) || minStock < 0) {
      throw new AppError('Min stock invalid hai.');
    }
    if (!Number.isFinite(buyPrice) || buyPrice < 0 || !Number.isFinite(sellPrice) || sellPrice < 0) {
      throw new AppError('Rate/Price invalid hai.');
    }

    const updated = {
      ...existing,
      name,
      sku: payload?.sku !== undefined ? String(payload.sku).trim() : existing.sku,
      category:
        payload?.category !== undefined
          ? String(payload.category).trim() || 'General'
          : existing.category,
      unit:
        payload?.unit !== undefined
          ? String(payload.unit).trim() || 'Pcs'
          : existing.unit,
      location:
        payload?.location !== undefined
          ? String(payload.location).trim() || 'Main Godown'
          : existing.location,
      minStock,
      buyPrice,
      sellPrice,
      updatedAt: new Date().toISOString(),
    };

    state.items[idx] = updated;
    // Keep item names/units updated on transactions for display consistency
    state.transactions = state.transactions.map((t) =>
      t.itemId === id ? { ...t, itemName: updated.name, unit: updated.unit } : t
    );

    this.writeState(state);
    return updated;
  }

  deleteItem(id) {
    const state = this.readState();
    const exists = state.items.some((it) => it.id === id);
    if (!exists) {
      throw new AppError('Item nahi mila.', 404);
    }

    state.items = state.items.filter((it) => it.id !== id);
    state.transactions = state.transactions.filter((t) => t.itemId !== id);
    this.writeState(state);
    return { deletedId: id };
  }

  recordTransaction(payload) {
    const itemId = String(payload?.itemId || '').trim();
    const type = String(payload?.type || '').toUpperCase();
    if (type !== 'IN' && type !== 'OUT') {
      throw new AppError('Transaction type "IN" (Maal Aaya) ya "OUT" (Maal Bika) hona chahiye.');
    }

    const qty = roundQty(payload?.qty);
    if (!Number.isFinite(qty) || qty <= 0) {
      throw new AppError('Quantity 0 se zyada honi chahiye.');
    }

    const state = this.readState();
    const idx = state.items.findIndex((it) => it.id === itemId);
    if (idx === -1) {
      throw new AppError('Chuna gaya item nahi mila.', 404);
    }

    const item = state.items[idx];
    const beforeStock = roundQty(item.stock);

    if (type === 'OUT' && qty > beforeStock) {
      throw new AppError(
        `Godown mein "${item.name}" sirf ${beforeStock} ${item.unit} bacha hai — ${qty} ${item.unit} nahi bech sakte!`
      );
    }

    const afterStock =
      type === 'IN' ? roundQty(beforeStock + qty) : roundQty(beforeStock - qty);

    const defaultRate = type === 'IN' ? item.buyPrice : item.sellPrice;
    const rate =
      payload?.rate !== undefined && payload.rate !== ''
        ? roundMoney(payload.rate)
        : roundMoney(defaultRate);

    if (!Number.isFinite(rate) || rate < 0) {
      throw new AppError('Rate negative nahi ho sakta.');
    }

    const dateInput = String(payload?.date || '').trim();
    const date = /^\d{4}-\d{2}-\d{2}$/.test(dateInput) ? dateInput : todayDateStr();
    const now = new Date().toISOString();

    const txn = {
      id: createId('txn'),
      itemId: item.id,
      itemName: item.name,
      unit: item.unit,
      type,
      reason: type === 'IN' ? 'PURCHASE' : 'SALE',
      qty,
      rate,
      total: roundMoney(qty * rate),
      beforeStock,
      afterStock,
      party: String(payload?.party || '').trim(),
      note: String(payload?.note || '').trim(),
      date,
      createdAt: now,
    };

    state.items[idx] = {
      ...item,
      stock: afterStock,
      updatedAt: now,
    };
    state.transactions.unshift(txn);

    this.writeState(state);
    return { transaction: txn, item: state.items[idx] };
  }

  deleteTransaction(txnId) {
    const state = this.readState();
    const txnIdx = state.transactions.findIndex((t) => t.id === txnId);
    if (txnIdx === -1) {
      throw new AppError('Entry nahi mili.', 404);
    }

    const txn = state.transactions[txnIdx];
    const itemIdx = state.items.findIndex((it) => it.id === txn.itemId);
    if (itemIdx !== -1) {
      const item = state.items[itemIdx];
      const reversedStock =
        txn.type === 'IN'
          ? roundQty(item.stock - txn.qty)
          : roundQty(item.stock + txn.qty);

      if (reversedStock < 0) {
        throw new AppError(
          `Is "Maal Aaya" entry ko delete nahi kar sakte kyunki iska maal pehle hi bik chuka hai (current stock: ${item.stock} ${item.unit}).`
        );
      }

      state.items[itemIdx] = {
        ...item,
        stock: reversedStock,
        updatedAt: new Date().toISOString(),
      };
    }

    state.transactions.splice(txnIdx, 1);
    this.writeState(state);
    return {
      deletedId: txnId,
      item: itemIdx !== -1 ? state.items[itemIdx] : null,
    };
  }

  importState(payload) {
    if (!payload || !Array.isArray(payload.items) || !Array.isArray(payload.transactions)) {
      throw new AppError('Backup file format sahi nahi hai (items aur transactions missing).');
    }

    const sanitizedItems = payload.items
      .filter((it) => it && it.id && it.name)
      .map((it) => ({
        id: String(it.id),
        name: String(it.name).trim(),
        sku: String(it.sku || ''),
        category: String(it.category || 'General'),
        unit: String(it.unit || 'Pcs'),
        location: String(it.location || 'Main Godown'),
        stock: Math.max(0, roundQty(it.stock || 0)),
        minStock: Math.max(0, roundQty(it.minStock ?? 5)),
        buyPrice: Math.max(0, roundMoney(it.buyPrice || 0)),
        sellPrice: Math.max(0, roundMoney(it.sellPrice || 0)),
        createdAt: it.createdAt || new Date().toISOString(),
        updatedAt: it.updatedAt || new Date().toISOString(),
      }));

    const sanitizedTxns = payload.transactions
      .filter((t) => t && t.id && t.itemId && (t.type === 'IN' || t.type === 'OUT'))
      .map((t) => ({
        ...t,
        qty: roundQty(t.qty || 0),
        rate: roundMoney(t.rate || 0),
        total: roundMoney(t.total || 0),
      }));

    const nextState = { items: sanitizedItems, transactions: sanitizedTxns };
    this.writeState(nextState);
    return nextState;
  }

  seedDemoData() {
    const today = todayDateStr();
    const yesterdayDate = new Date(Date.now() - 86400000);
    const yesterday = `${yesterdayDate.getFullYear()}-${String(yesterdayDate.getMonth() + 1).padStart(2, '0')}-${String(yesterdayDate.getDate()).padStart(2, '0')}`;
    const now = new Date().toISOString();

    const items = [
      {
        id: 'itm_demo_atta',
        name: 'Aashirvaad Atta 10kg',
        sku: 'GR-101',
        category: 'Ration & Grains',
        unit: 'Bag',
        location: 'Godown 1 - Rack A',
        stock: 42,
        minStock: 15,
        buyPrice: 385,
        sellPrice: 430,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 'itm_demo_oil',
        name: 'Fortune Mustard Oil 1L',
        sku: 'OIL-204',
        category: 'Oil & Ghee',
        unit: 'Box',
        location: 'Godown 1 - Rack B',
        stock: 6,
        minStock: 10,
        buyPrice: 1740,
        sellPrice: 1920,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 'itm_demo_sugar',
        name: 'Desi Cheeni (Sugar) 50kg',
        sku: 'SUG-050',
        category: 'Ration & Grains',
        unit: 'Bora',
        location: 'Godown 2 - Floor',
        stock: 18,
        minStock: 8,
        buyPrice: 1950,
        sellPrice: 2150,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 'itm_demo_tea',
        name: 'Tata Tea Gold 500g',
        sku: 'TEA-500',
        category: 'Beverages',
        unit: 'Pcs',
        location: 'Shop Shelf 3',
        stock: 0,
        minStock: 12,
        buyPrice: 245,
        sellPrice: 280,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 'itm_demo_dal',
        name: 'Toor Dal Premium 30kg',
        sku: 'DAL-030',
        category: 'Pulses',
        unit: 'Bora',
        location: 'Godown 1 - Rack C',
        stock: 25,
        minStock: 10,
        buyPrice: 3600,
        sellPrice: 3950,
        createdAt: now,
        updatedAt: now,
      },
    ];

    const transactions = [
      {
        id: 'txn_demo_6',
        itemId: 'itm_demo_oil',
        itemName: 'Fortune Mustard Oil 1L',
        unit: 'Box',
        type: 'OUT',
        reason: 'SALE',
        qty: 8,
        rate: 1920,
        total: 15360,
        beforeStock: 14,
        afterStock: 6,
        party: 'Gupta Kirana Store',
        note: 'Bill #1042 - Cash',
        date: today,
        createdAt: now,
      },
      {
        id: 'txn_demo_5',
        itemId: 'itm_demo_atta',
        itemName: 'Aashirvaad Atta 10kg',
        unit: 'Bag',
        type: 'OUT',
        reason: 'SALE',
        qty: 18,
        rate: 430,
        total: 7740,
        beforeStock: 60,
        afterStock: 42,
        party: 'Sharma General Store',
        note: 'Auto delivery sent',
        date: today,
        createdAt: now,
      },
      {
        id: 'txn_demo_4',
        itemId: 'itm_demo_dal',
        itemName: 'Toor Dal Premium 30kg',
        unit: 'Bora',
        type: 'IN',
        reason: 'PURCHASE',
        qty: 15,
        rate: 3600,
        total: 54000,
        beforeStock: 10,
        afterStock: 25,
        party: 'Mahalaxmi Dal Mill',
        note: 'Tempo #UP32-4410',
        date: today,
        createdAt: now,
      },
      {
        id: 'txn_demo_3',
        itemId: 'itm_demo_tea',
        itemName: 'Tata Tea Gold 500g',
        unit: 'Pcs',
        type: 'OUT',
        reason: 'SALE',
        qty: 20,
        rate: 280,
        total: 5600,
        beforeStock: 20,
        afterStock: 0,
        party: 'Counter Retail Sale',
        note: 'Poora stock bik gaya',
        date: yesterday,
        createdAt: yesterdayDate.toISOString(),
      },
      {
        id: 'txn_demo_2',
        itemId: 'itm_demo_atta',
        itemName: 'Aashirvaad Atta 10kg',
        unit: 'Bag',
        type: 'IN',
        reason: 'PURCHASE',
        qty: 60,
        rate: 385,
        total: 23100,
        beforeStock: 0,
        afterStock: 60,
        party: 'ITC Distributor',
        note: 'Naya lot godown me utara',
        date: yesterday,
        createdAt: yesterdayDate.toISOString(),
      },
      {
        id: 'txn_demo_1',
        itemId: 'itm_demo_oil',
        itemName: 'Fortune Mustard Oil 1L',
        unit: 'Box',
        type: 'IN',
        reason: 'PURCHASE',
        qty: 14,
        rate: 1740,
        total: 24360,
        beforeStock: 0,
        afterStock: 14,
        party: 'Adani Wilmar Agency',
        note: 'Opening batch',
        date: yesterday,
        createdAt: yesterdayDate.toISOString(),
      },
    ];

    const state = { items, transactions };
    this.writeState(state);
    return state;
  }

  resetAll() {
    const empty = { items: [], transactions: [] };
    this.writeState(empty);
    return empty;
  }
}

module.exports = { InventoryStore, AppError };

const crypto = require('crypto');

class AppError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.status = status;
  }
}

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

// --- Multi-User Auth Helpers ---

function normalizePhone(rawPhone) {
  let digits = String(rawPhone || '').replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) {
    digits = digits.slice(2);
  } else if (digits.length === 11 && digits.startsWith('0')) {
    digits = digits.slice(1);
  }
  if (digits.length < 10 || digits.length > 15) {
    throw new AppError('Sahi 10-digit Phone Number dalein.');
  }
  return digits;
}

function hashPassword(password) {
  const pass = String(password || '');
  if (pass.length < 4) {
    throw new AppError('Password kam se kam 4 akshar ka hona chahiye.');
  }
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(pass, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPassword(password, storedHash) {
  const pass = String(password || '');
  const parts = String(storedHash || '').split(':');
  if (parts.length !== 2) return false;
  const [salt, hexHash] = parts;
  if (!salt || !hexHash) return false;
  const derivedBuf = crypto.scryptSync(pass, salt, 64);
  const storedBuf = Buffer.from(hexHash, 'hex');
  if (derivedBuf.length !== storedBuf.length) return false;
  return crypto.timingSafeEqual(derivedBuf, storedBuf);
}

function validateRegisterPayload(payload) {
  const shopName = String(payload?.shopName || '').trim();
  if (!shopName) {
    throw new AppError('Dukan / Shop ka naam dalna zaroori hai.');
  }
  const phone = normalizePhone(payload?.phone);
  const password = String(payload?.password || '');
  const passwordHash = hashPassword(password);
  return { shopName, phone, passwordHash };
}

function publicUser(user) {
  if (!user) return null;
  return {
    id: user.id,
    shopName: user.shopName,
    phone: user.phone,
    createdAt: user.createdAt,
  };
}

function createSessionRecord(userId, ttlMs = 30 * 24 * 60 * 60 * 1000) {
  const now = Date.now();
  return {
    token: crypto.randomBytes(32).toString('hex'),
    userId,
    createdAt: new Date(now).toISOString(),
    expiresAt: new Date(now + ttlMs).toISOString(),
  };
}

// --- Inventory Helpers (userId scoped) ---

function buildNewItem(payload, existingItems = [], userId = '') {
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

  const duplicate = existingItems.find(
    (it) => it.name.toLowerCase() === name.toLowerCase()
  );
  if (duplicate) {
    throw new AppError(`"${name}" naam ka item pehle se maujood hai.`);
  }

  const now = new Date().toISOString();
  const item = {
    id: createId('itm'),
    userId,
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

  let openingTxn = null;
  if (openingStock > 0) {
    openingTxn = {
      id: createId('txn'),
      userId,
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
  }

  return { item, openingTxn };
}

function applyItemUpdate(existing, payload, allUserItems = []) {
  const name = payload?.name !== undefined ? String(payload.name).trim() : existing.name;
  if (!name) {
    throw new AppError('Item ka naam khali nahi ho sakta.');
  }

  const duplicate = allUserItems.find(
    (it) => it.id !== existing.id && it.name.toLowerCase() === name.toLowerCase()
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

  return {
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
}

function validateTransactionRequest(payload) {
  const itemId = String(payload?.itemId || '').trim();
  const type = String(payload?.type || '').toUpperCase();
  if (type !== 'IN' && type !== 'OUT') {
    throw new AppError('Transaction type "IN" (Maal Aaya) ya "OUT" (Maal Bika) hona chahiye.');
  }

  const qty = roundQty(payload?.qty);
  if (!Number.isFinite(qty) || qty <= 0) {
    throw new AppError('Quantity 0 se zyada honi chahiye.');
  }

  return { itemId, type, qty };
}

function buildTransactionForItem(item, payload) {
  const { type, qty } = validateTransactionRequest(payload);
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
    userId: item.userId || '',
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

  const updatedItem = {
    ...item,
    stock: afterStock,
    updatedAt: now,
  };

  return { txn, updatedItem };
}

function computeReversedStock(item, txn) {
  const reversedStock =
    txn.type === 'IN'
      ? roundQty(item.stock - txn.qty)
      : roundQty(item.stock + txn.qty);

  if (reversedStock < 0) {
    throw new AppError(
      `Is "Maal Aaya" entry ko delete nahi kar sakte kyunki iska maal pehle hi bik chuka hai (current stock: ${item.stock} ${item.unit}).`
    );
  }
  return reversedStock;
}

function sanitizeImportPayload(payload, userId = '') {
  if (!payload || !Array.isArray(payload.items) || !Array.isArray(payload.transactions)) {
    throw new AppError('Backup file format sahi nahi hai (items aur transactions missing).');
  }

  const idMap = new Map();
  const items = payload.items
    .filter((it) => it && it.id && it.name)
    .map((it) => {
      const scopedId = createId('itm');
      idMap.set(String(it.id), scopedId);
      return {
        id: scopedId,
        userId,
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
      };
    });

  const transactions = payload.transactions
    .filter((t) => t && t.id && t.itemId && (t.type === 'IN' || t.type === 'OUT'))
    .map((t) => ({
      ...t,
      id: createId('txn'),
      userId,
      itemId: idMap.get(String(t.itemId)) || String(t.itemId),
      qty: roundQty(t.qty || 0),
      rate: roundMoney(t.rate || 0),
      total: roundMoney(t.total || 0),
    }));

  return { items, transactions };
}

function createDemoData(userId = '') {
  const today = todayDateStr();
  const yesterdayDate = new Date(Date.now() - 86400000);
  const yesterday = `${yesterdayDate.getFullYear()}-${String(
    yesterdayDate.getMonth() + 1
  ).padStart(2, '0')}-${String(yesterdayDate.getDate()).padStart(2, '0')}`;
  const now = new Date().toISOString();

  const prefix = userId ? `${userId}_` : '';
  const idAtta = `${prefix}itm_demo_atta`;
  const idOil = `${prefix}itm_demo_oil`;
  const idSugar = `${prefix}itm_demo_sugar`;
  const idTea = `${prefix}itm_demo_tea`;
  const idDal = `${prefix}itm_demo_dal`;

  const items = [
    {
      id: idAtta,
      userId,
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
      id: idOil,
      userId,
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
      id: idSugar,
      userId,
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
      id: idTea,
      userId,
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
      id: idDal,
      userId,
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
      id: `${prefix}txn_demo_6`,
      userId,
      itemId: idOil,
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
      id: `${prefix}txn_demo_5`,
      userId,
      itemId: idAtta,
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
      id: `${prefix}txn_demo_4`,
      userId,
      itemId: idDal,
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
      id: `${prefix}txn_demo_3`,
      userId,
      itemId: idTea,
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
      id: `${prefix}txn_demo_2`,
      userId,
      itemId: idAtta,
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
      id: `${prefix}txn_demo_1`,
      userId,
      itemId: idOil,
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

  return { items, transactions };
}

module.exports = {
  AppError,
  roundQty,
  roundMoney,
  todayDateStr,
  createId,
  normalizePhone,
  hashPassword,
  verifyPassword,
  validateRegisterPayload,
  publicUser,
  createSessionRecord,
  buildNewItem,
  applyItemUpdate,
  validateTransactionRequest,
  buildTransactionForItem,
  computeReversedStock,
  sanitizeImportPayload,
  createDemoData,
};

const fs = require('fs');
const path = require('path');
const {
  AppError,
  createId,
  normalizePhone,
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
} = require('./helpers');

class InventoryStore {
  constructor(dataFilePath) {
    this.dataFilePath = dataFilePath;
    this.dirPath = path.dirname(dataFilePath);
    this.storageType = 'local';
    this.ensureFile();
  }

  ensureFile() {
    if (!fs.existsSync(this.dirPath)) {
      fs.mkdirSync(this.dirPath, { recursive: true });
    }
    if (!fs.existsSync(this.dataFilePath)) {
      this.writeState({ items: [], transactions: [], users: [], sessions: [] });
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
        users: Array.isArray(parsed.users) ? parsed.users : [],
        sessions: Array.isArray(parsed.sessions) ? parsed.sessions : [],
      };
    } catch {
      return { items: [], transactions: [], users: [], sessions: [] };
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

  // --- Auth & Session ---

  async registerUser(payload) {
    const { shopName, phone, passwordHash } = validateRegisterPayload(payload);
    const state = this.readState();
    const existing = state.users.find((u) => u.phone === phone);
    if (existing) {
      throw new AppError('Is phone number se account pehle se bana hai. Kripya Login karein.');
    }

    const user = {
      id: createId('usr'),
      shopName,
      phone,
      passwordHash,
      createdAt: new Date().toISOString(),
    };
    const session = createSessionRecord(user.id);
    state.users.push(user);
    state.sessions.push(session);
    this.writeState(state);
    return { user: publicUser(user), token: session.token };
  }

  async loginUser(payload) {
    const phone = normalizePhone(payload?.phone);
    const password = String(payload?.password || '');
    if (!password) {
      throw new AppError('Password dalna zaroori hai.');
    }

    const state = this.readState();
    const user = state.users.find((u) => u.phone === phone);
    if (!user || !verifyPassword(password, user.passwordHash)) {
      throw new AppError('Phone number ya Password galat hai.', 401);
    }

    const session = createSessionRecord(user.id);
    state.sessions.push(session);
    this.writeState(state);
    return { user: publicUser(user), token: session.token };
  }

  async getSessionUser(token) {
    if (!token) return null;
    const state = this.readState();
    const session = state.sessions.find((s) => s.token === token);
    if (!session) return null;

    if (Date.parse(session.expiresAt) <= Date.now()) {
      state.sessions = state.sessions.filter((s) => s.token !== token);
      this.writeState(state);
      return null;
    }

    const user = state.users.find((u) => u.id === session.userId);
    return publicUser(user);
  }

  async logoutSession(token) {
    if (!token) return { ok: true };
    const state = this.readState();
    state.sessions = state.sessions.filter((s) => s.token !== token);
    this.writeState(state);
    return { ok: true };
  }

  // --- Inventory (Scoped by userId) ---

  async getState(userId) {
    const state = this.readState();
    return {
      items: state.items.filter((it) => it.userId === userId),
      transactions: state.transactions.filter((t) => t.userId === userId),
    };
  }

  async addItem(userId, payload) {
    const state = this.readState();
    const userItems = state.items.filter((it) => it.userId === userId);
    const { item, openingTxn } = buildNewItem(payload, userItems, userId);

    state.items.push(item);
    if (openingTxn) {
      state.transactions.unshift(openingTxn);
    }

    this.writeState(state);
    return { item, transaction: openingTxn };
  }

  async updateItem(userId, id, payload) {
    const state = this.readState();
    const idx = state.items.findIndex((it) => it.id === id && it.userId === userId);
    if (idx === -1) {
      throw new AppError('Item nahi mila.', 404);
    }

    const userItems = state.items.filter((it) => it.userId === userId);
    const updated = applyItemUpdate(state.items[idx], payload, userItems);
    state.items[idx] = updated;
    state.transactions = state.transactions.map((t) =>
      t.itemId === id && t.userId === userId
        ? { ...t, itemName: updated.name, unit: updated.unit }
        : t
    );

    this.writeState(state);
    return updated;
  }

  async deleteItem(userId, id) {
    const state = this.readState();
    const exists = state.items.some((it) => it.id === id && it.userId === userId);
    if (!exists) {
      throw new AppError('Item nahi mila.', 404);
    }

    state.items = state.items.filter((it) => !(it.id === id && it.userId === userId));
    state.transactions = state.transactions.filter(
      (t) => !(t.itemId === id && t.userId === userId)
    );
    this.writeState(state);
    return { deletedId: id };
  }

  async recordTransaction(userId, payload) {
    const { itemId } = validateTransactionRequest(payload);
    const state = this.readState();
    const idx = state.items.findIndex((it) => it.id === itemId && it.userId === userId);
    if (idx === -1) {
      throw new AppError('Chuna gaya item nahi mila.', 404);
    }

    const { txn, updatedItem } = buildTransactionForItem(state.items[idx], payload);
    state.items[idx] = updatedItem;
    state.transactions.unshift(txn);

    this.writeState(state);
    return { transaction: txn, item: updatedItem };
  }

  async deleteTransaction(userId, txnId) {
    const state = this.readState();
    const txnIdx = state.transactions.findIndex(
      (t) => t.id === txnId && t.userId === userId
    );
    if (txnIdx === -1) {
      throw new AppError('Entry nahi mili.', 404);
    }

    const txn = state.transactions[txnIdx];
    const itemIdx = state.items.findIndex(
      (it) => it.id === txn.itemId && it.userId === userId
    );
    if (itemIdx !== -1) {
      const item = state.items[itemIdx];
      const reversedStock = computeReversedStock(item, txn);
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

  async importState(userId, payload) {
    const nextUserState = sanitizeImportPayload(payload, userId);
    const state = this.readState();
    state.items = state.items
      .filter((it) => it.userId !== userId)
      .concat(nextUserState.items);
    state.transactions = state.transactions
      .filter((t) => t.userId !== userId)
      .concat(nextUserState.transactions);
    this.writeState(state);
    return nextUserState;
  }

  async seedDemoData(userId) {
    const demo = createDemoData(userId);
    const state = this.readState();
    state.items = state.items.filter((it) => it.userId !== userId).concat(demo.items);
    state.transactions = state.transactions
      .filter((t) => t.userId !== userId)
      .concat(demo.transactions);
    this.writeState(state);
    return demo;
  }

  async resetAll(userId) {
    const state = this.readState();
    state.items = state.items.filter((it) => it.userId !== userId);
    state.transactions = state.transactions.filter((t) => t.userId !== userId);
    this.writeState(state);
    return { items: [], transactions: [] };
  }
}

module.exports = { InventoryStore, AppError };

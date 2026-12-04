const fs = require('fs');
const path = require('path');
const {
  AppError,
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

  async getState() {
    return this.readState();
  }

  async addItem(payload) {
    const state = this.readState();
    const { item, openingTxn } = buildNewItem(payload, state.items);

    state.items.push(item);
    if (openingTxn) {
      state.transactions.unshift(openingTxn);
    }

    this.writeState(state);
    return { item, transaction: openingTxn };
  }

  async updateItem(id, payload) {
    const state = this.readState();
    const idx = state.items.findIndex((it) => it.id === id);
    if (idx === -1) {
      throw new AppError('Item nahi mila.', 404);
    }

    const updated = applyItemUpdate(state.items[idx], payload, state.items);
    state.items[idx] = updated;
    state.transactions = state.transactions.map((t) =>
      t.itemId === id ? { ...t, itemName: updated.name, unit: updated.unit } : t
    );

    this.writeState(state);
    return updated;
  }

  async deleteItem(id) {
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

  async recordTransaction(payload) {
    const { itemId } = validateTransactionRequest(payload);
    const state = this.readState();
    const idx = state.items.findIndex((it) => it.id === itemId);
    if (idx === -1) {
      throw new AppError('Chuna gaya item nahi mila.', 404);
    }

    const { txn, updatedItem } = buildTransactionForItem(state.items[idx], payload);
    state.items[idx] = updatedItem;
    state.transactions.unshift(txn);

    this.writeState(state);
    return { transaction: txn, item: updatedItem };
  }

  async deleteTransaction(txnId) {
    const state = this.readState();
    const txnIdx = state.transactions.findIndex((t) => t.id === txnId);
    if (txnIdx === -1) {
      throw new AppError('Entry nahi mili.', 404);
    }

    const txn = state.transactions[txnIdx];
    const itemIdx = state.items.findIndex((it) => it.id === txn.itemId);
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

  async importState(payload) {
    const nextState = sanitizeImportPayload(payload);
    this.writeState(nextState);
    return nextState;
  }

  async seedDemoData() {
    const state = createDemoData();
    this.writeState(state);
    return state;
  }

  async resetAll() {
    const empty = { items: [], transactions: [] };
    this.writeState(empty);
    return empty;
  }
}

module.exports = { InventoryStore, AppError };

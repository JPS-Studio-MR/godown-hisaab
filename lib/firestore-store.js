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

const BATCH_LIMIT = 400;

function parseServiceAccount(rawJson) {
  if (!rawJson || typeof rawJson !== 'string' || !rawJson.trim()) {
    throw new Error('FIREBASE_SERVICE_ACCOUNT environment variable is empty.');
  }

  let parsed;
  try {
    parsed = JSON.parse(rawJson);
  } catch (err) {
    throw new Error(`FIREBASE_SERVICE_ACCOUNT is not valid JSON: ${err.message}`);
  }

  if (!parsed || typeof parsed !== 'object') {
    throw new Error('FIREBASE_SERVICE_ACCOUNT must parse to a JSON object.');
  }

  if (typeof parsed.private_key === 'string') {
    parsed.private_key = parsed.private_key.replace(/\\n/g, '\n');
  }

  if (!parsed.project_id || !parsed.client_email || !parsed.private_key) {
    throw new Error(
      'FIREBASE_SERVICE_ACCOUNT JSON is missing required fields (project_id, client_email, private_key).'
    );
  }

  return parsed;
}

function initFirestoreFromEnv(rawJson, deps) {
  const serviceAccount = parseServiceAccount(rawJson);
  const firebaseApp = deps || require('firebase-admin/app');
  const firebaseFirestore = deps || require('firebase-admin/firestore');

  const app =
    firebaseApp.getApps().length > 0
      ? firebaseApp.getApp()
      : firebaseApp.initializeApp({
          credential: firebaseApp.cert(serviceAccount),
        });

  return {
    db: firebaseFirestore.getFirestore(app),
    projectId: serviceAccount.project_id,
  };
}

class FirestoreInventoryStore {
  constructor(db, options = {}) {
    this.db = db;
    this.projectId = options.projectId || '';
    this.storageType = 'firestore';
    this.usersCol = db.collection(options.usersCollection || 'users');
    this.sessionsCol = db.collection(options.sessionsCollection || 'sessions');
    this.itemsCol = db.collection(options.itemsCollection || 'godown_items');
    this.txnsCol = db.collection(
      options.transactionsCollection || 'godown_transactions'
    );
  }

  async commitOps(ops) {
    for (let i = 0; i < ops.length; i += BATCH_LIMIT) {
      const batch = this.db.batch();
      const slice = ops.slice(i, i + BATCH_LIMIT);
      for (const op of slice) {
        if (op.type === 'set') batch.set(op.ref, op.data);
        else if (op.type === 'update') batch.update(op.ref, op.data);
        else if (op.type === 'delete') batch.delete(op.ref);
      }
      await batch.commit();
    }
  }

  // --- Auth & Session ---

  async registerUser(payload) {
    const { shopName, phone, passwordHash } = validateRegisterPayload(payload);
    const existingSnap = await this.usersCol.where('phone', '==', phone).get();
    if (existingSnap.docs.length > 0) {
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

    await this.commitOps([
      { type: 'set', ref: this.usersCol.doc(user.id), data: user },
      { type: 'set', ref: this.sessionsCol.doc(session.token), data: session },
    ]);

    return { user: publicUser(user), token: session.token };
  }

  async loginUser(payload) {
    const phone = normalizePhone(payload?.phone);
    const password = String(payload?.password || '');
    if (!password) {
      throw new AppError('Password dalna zaroori hai.');
    }

    const snap = await this.usersCol.where('phone', '==', phone).get();
    const userDoc = snap.docs[0];
    const user = userDoc ? userDoc.data() : null;
    if (!user || !verifyPassword(password, user.passwordHash)) {
      throw new AppError('Phone number ya Password galat hai.', 401);
    }

    const session = createSessionRecord(user.id);
    await this.commitOps([
      { type: 'set', ref: this.sessionsCol.doc(session.token), data: session },
    ]);
    return { user: publicUser(user), token: session.token };
  }

  async getSessionUser(token) {
    if (!token) return null;
    const sessionRef = this.sessionsCol.doc(token);
    const sessionDoc = await sessionRef.get();
    if (!sessionDoc.exists) return null;

    const session = sessionDoc.data();
    if (Date.parse(session.expiresAt) <= Date.now()) {
      await this.commitOps([{ type: 'delete', ref: sessionRef }]);
      return null;
    }

    const userDoc = await this.usersCol.doc(session.userId).get();
    if (!userDoc.exists) return null;
    return publicUser(userDoc.data());
  }

  async logoutSession(token) {
    if (!token) return { ok: true };
    await this.commitOps([
      { type: 'delete', ref: this.sessionsCol.doc(token) },
    ]);
    return { ok: true };
  }

  // --- Inventory (Scoped by userId) ---

  async getState(userId) {
    const [itemsSnap, txnsSnap] = await Promise.all([
      this.itemsCol.where('userId', '==', userId).get(),
      this.txnsCol.where('userId', '==', userId).get(),
    ]);

    const items = itemsSnap.docs.map((doc) => doc.data());
    items.sort((a, b) =>
      String(a.createdAt || '').localeCompare(String(b.createdAt || ''))
    );

    const transactions = txnsSnap.docs.map((doc) => doc.data());
    transactions.sort((a, b) =>
      String(b.createdAt || '').localeCompare(String(a.createdAt || ''))
    );

    return { items, transactions };
  }

  async addItem(userId, payload) {
    const itemsSnap = await this.itemsCol.where('userId', '==', userId).get();
    const existingItems = itemsSnap.docs.map((d) => d.data());
    const { item, openingTxn } = buildNewItem(payload, existingItems, userId);

    const ops = [{ type: 'set', ref: this.itemsCol.doc(item.id), data: item }];
    if (openingTxn) {
      ops.push({
        type: 'set',
        ref: this.txnsCol.doc(openingTxn.id),
        data: openingTxn,
      });
    }
    await this.commitOps(ops);
    return { item, transaction: openingTxn };
  }

  async updateItem(userId, id, payload) {
    const itemsSnap = await this.itemsCol.where('userId', '==', userId).get();
    const allUserItems = itemsSnap.docs.map((d) => d.data());
    const existing = allUserItems.find((it) => it.id === id);
    if (!existing) {
      throw new AppError('Item nahi mila.', 404);
    }

    const updated = applyItemUpdate(existing, payload, allUserItems);
    const txnsSnap = await this.txnsCol.where('itemId', '==', id).get();

    const ops = [{ type: 'set', ref: this.itemsCol.doc(id), data: updated }];
    for (const doc of txnsSnap.docs) {
      if (doc.data().userId === userId) {
        ops.push({
          type: 'update',
          ref: doc.ref,
          data: { itemName: updated.name, unit: updated.unit },
        });
      }
    }
    await this.commitOps(ops);
    return updated;
  }

  async deleteItem(userId, id) {
    const itemRef = this.itemsCol.doc(id);
    const itemDoc = await itemRef.get();
    if (!itemDoc.exists || itemDoc.data().userId !== userId) {
      throw new AppError('Item nahi mila.', 404);
    }

    const txnsSnap = await this.txnsCol.where('itemId', '==', id).get();
    const ops = [{ type: 'delete', ref: itemRef }];
    for (const doc of txnsSnap.docs) {
      if (doc.data().userId === userId) {
        ops.push({ type: 'delete', ref: doc.ref });
      }
    }
    await this.commitOps(ops);
    return { deletedId: id };
  }

  async recordTransaction(userId, payload) {
    const { itemId } = validateTransactionRequest(payload);
    const itemRef = this.itemsCol.doc(itemId);

    return this.db.runTransaction(async (tx) => {
      const itemDoc = await tx.get(itemRef);
      if (!itemDoc.exists || itemDoc.data().userId !== userId) {
        throw new AppError('Chuna gaya item nahi mila.', 404);
      }

      const item = itemDoc.data();
      const { txn, updatedItem } = buildTransactionForItem(item, payload);

      tx.set(itemRef, updatedItem);
      tx.set(this.txnsCol.doc(txn.id), txn);

      return { transaction: txn, item: updatedItem };
    });
  }

  async deleteTransaction(userId, txnId) {
    const txnRef = this.txnsCol.doc(txnId);

    return this.db.runTransaction(async (tx) => {
      const txnDoc = await tx.get(txnRef);
      if (!txnDoc.exists || txnDoc.data().userId !== userId) {
        throw new AppError('Entry nahi mili.', 404);
      }

      const txn = txnDoc.data();
      const itemRef = this.itemsCol.doc(txn.itemId);
      const itemDoc = await tx.get(itemRef);

      let updatedItem = null;
      if (itemDoc.exists && itemDoc.data().userId === userId) {
        const item = itemDoc.data();
        const reversedStock = computeReversedStock(item, txn);
        updatedItem = {
          ...item,
          stock: reversedStock,
          updatedAt: new Date().toISOString(),
        };
        tx.set(itemRef, updatedItem);
      }

      tx.delete(txnRef);
      return { deletedId: txnId, item: updatedItem };
    });
  }

  async replaceUserState(userId, nextUserState) {
    const [itemsSnap, txnsSnap] = await Promise.all([
      this.itemsCol.where('userId', '==', userId).get(),
      this.txnsCol.where('userId', '==', userId).get(),
    ]);

    const ops = [];
    for (const doc of itemsSnap.docs) {
      ops.push({ type: 'delete', ref: doc.ref });
    }
    for (const doc of txnsSnap.docs) {
      ops.push({ type: 'delete', ref: doc.ref });
    }
    for (const item of nextUserState.items) {
      ops.push({ type: 'set', ref: this.itemsCol.doc(item.id), data: item });
    }
    for (const txn of nextUserState.transactions) {
      ops.push({ type: 'set', ref: this.txnsCol.doc(txn.id), data: txn });
    }

    await this.commitOps(ops);
    return nextUserState;
  }

  async importState(userId, payload) {
    const nextUserState = sanitizeImportPayload(payload, userId);
    return this.replaceUserState(userId, nextUserState);
  }

  async seedDemoData(userId) {
    const state = createDemoData(userId);
    return this.replaceUserState(userId, state);
  }

  async resetAll(userId) {
    return this.replaceUserState(userId, { items: [], transactions: [] });
  }
}

module.exports = {
  FirestoreInventoryStore,
  parseServiceAccount,
  initFirestoreFromEnv,
};

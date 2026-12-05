const fs = require('fs');
const path = require('path');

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

function makeError(message, statusCode = 400) {
  const err = new Error(message);
  err.statusCode = statusCode;
  return err;
}

function buildCustomerRecord(existing = {}, body = {}) {
  const email = String(body.email || existing.email || '').trim().toLowerCase();
  if (!email) {
    throw makeError('Customer email zaroori hai.', 400);
  }

  const now = new Date().toISOString();
  const pickStr = (incoming, prev = '') => {
    if (incoming === undefined || incoming === null) return String(prev || '');
    const s = String(incoming).trim();
    return s || String(prev || '');
  };

  const mergedCategories = Array.from(
    new Set(
      [
        ...(Array.isArray(existing.customCategories) ? existing.customCategories : []),
        ...(Array.isArray(body.customCategories) ? body.customCategories : []),
      ]
        .map((c) => String(c || '').trim())
        .filter(Boolean)
    )
  );

  const photoUrl = pickStr(body.photo || body.picture, existing.photo || existing.picture).slice(0, 500);
  const currentStatus = existing.status === 'disabled' ? 'disabled' : 'active';

  return {
    email,
    name: pickStr(body.name, existing.name || 'User').slice(0, 80),
    photo: photoUrl,
    picture: photoUrl,
    shopName: pickStr(body.shopName, existing.shopName).slice(0, 100),
    phone: pickStr(body.phone, existing.phone).slice(0, 30),
    address: pickStr(body.address, existing.address).slice(0, 240),
    city: pickStr(body.city, existing.city).slice(0, 80),
    businessType: pickStr(body.businessType, existing.businessType).slice(0, 60),
    customCategories: mergedCategories,
    device: pickStr(body.device, existing.device || 'Web').slice(0, 40),
    status: currentStatus,
    joinedAt: existing.joinedAt || now,
    lastActive: now,
  };
}

class JsonCustomersStore {
  constructor(filePath, options = {}) {
    this.filePath = filePath;
    this.adminEmail = String(options.adminEmail || '').trim().toLowerCase();
    this.storageType = 'local';
  }

  readAll() {
    try {
      if (!fs.existsSync(this.filePath)) return [];
      const parsed = JSON.parse(fs.readFileSync(this.filePath, 'utf8'));
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  writeAll(list) {
    fs.mkdirSync(path.dirname(this.filePath), { recursive: true });
    fs.writeFileSync(this.filePath, JSON.stringify(list, null, 2), 'utf8');
  }

  async upsertCustomer(body) {
    const email = String(body?.email || '').trim().toLowerCase();
    if (!email) throw makeError('Customer email zaroori hai.', 400);

    const list = this.readAll();
    const idx = list.findIndex((c) => String(c.email || '').toLowerCase() === email);
    const existing = idx !== -1 ? list[idx] : {};
    const record = buildCustomerRecord(existing, body);
    if (email === this.adminEmail) {
      record.status = 'active';
    }

    if (idx !== -1) list[idx] = record;
    else list.unshift(record);

    this.writeAll(list);
    return record;
  }

  async listCustomers() {
    return this.readAll().sort(
      (a, b) => new Date(b.lastActive || 0) - new Date(a.lastActive || 0)
    );
  }

  async setCustomerStatus(emailInput, nextStatus) {
    const email = String(emailInput || '').trim().toLowerCase();
    const status = nextStatus === 'disabled' ? 'disabled' : nextStatus === 'active' ? 'active' : '';
    if (!email || !status) {
      throw makeError('Valid email aur status ("active" ya "disabled") zaroori hai.', 400);
    }
    if (email === this.adminEmail && status === 'disabled') {
      throw makeError('Admin khud ka account band nahi kar sakta.', 400);
    }

    const list = this.readAll();
    const idx = list.findIndex((c) => String(c.email || '').toLowerCase() === email);
    if (idx === -1) {
      throw makeError('Customer record nahi mila.', 404);
    }

    list[idx] = {
      ...list[idx],
      status,
      statusUpdatedAt: new Date().toISOString(),
    };
    this.writeAll(list);
    return list[idx];
  }
}

class FirestoreCustomersStore {
  constructor(db, options = {}) {
    this.db = db;
    this.projectId = options.projectId || '';
    this.adminEmail = String(options.adminEmail || '').trim().toLowerCase();
    this.storageType = 'firestore';
    this.col = db.collection(options.collectionName || 'customers');
  }

  async upsertCustomer(body) {
    const email = String(body?.email || '').trim().toLowerCase();
    if (!email) throw makeError('Customer email zaroori hai.', 400);

    const ref = this.col.doc(email);
    const snap = await ref.get();
    const existing = snap.exists ? snap.data() : {};
    const record = buildCustomerRecord(existing, body);
    if (email === this.adminEmail) {
      record.status = 'active';
    }
    await ref.set(record);
    return record;
  }

  async listCustomers() {
    const snap = await this.col.get();
    const list = snap.docs.map((doc) => {
      const d = doc.data() || {};
      return {
        ...d,
        status: d.status === 'disabled' ? 'disabled' : 'active',
      };
    });
    return list.sort((a, b) => new Date(b.lastActive || 0) - new Date(a.lastActive || 0));
  }

  async setCustomerStatus(emailInput, nextStatus) {
    const email = String(emailInput || '').trim().toLowerCase();
    const status = nextStatus === 'disabled' ? 'disabled' : nextStatus === 'active' ? 'active' : '';
    if (!email || !status) {
      throw makeError('Valid email aur status ("active" ya "disabled") zaroori hai.', 400);
    }
    if (email === this.adminEmail && status === 'disabled') {
      throw makeError('Admin khud ka account band nahi kar sakta.', 400);
    }

    const ref = this.col.doc(email);
    const snap = await ref.get();
    if (!snap.exists) {
      throw makeError('Customer record nahi mila.', 404);
    }

    const updated = {
      ...snap.data(),
      status,
      statusUpdatedAt: new Date().toISOString(),
    };
    await ref.set(updated);
    return updated;
  }
}

module.exports = {
  parseServiceAccount,
  initFirestoreFromEnv,
  buildCustomerRecord,
  JsonCustomersStore,
  FirestoreCustomersStore,
};

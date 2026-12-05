(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.InventoryCore = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  class AppError extends Error {
    constructor(message, status = 400) {
      super(message);
      this.status = status;
    }
  }

  const VALID_UNITS = ['Case', 'Box', 'Bora', 'Bag', 'Pcs', 'Packet', 'Kg', 'Ltr', 'Jar', 'Tin'];
  const BULK_PACK_UNITS = ['Case', 'Box', 'Bora', 'Bag'];

  function isBulkUnit(unit) {
    return BULK_PACK_UNITS.includes(String(unit || '').trim());
  }

  function normalizeUnit(raw) {
    const val = String(raw || '').trim().toLowerCase();
    if (!val) return 'Pcs';
    if (val === 'cs' || /\b(case|cases|cs)\b/.test(val)) return 'Case';
    if (val.includes('box') || val.includes('peti') || val.includes('ctn') || val.includes('carton')) return 'Box';
    if (val.includes('bora') || val.includes('sack')) return 'Bora';
    if (val.includes('bag')) return 'Bag';
    if (val.includes('pkt') || val.includes('packet') || val.includes('pack')) return 'Packet';
    if (val.includes('kg') || val.includes('kilo')) return 'Kg';
    if (val === 'l' || /\bltr\b|\blitre\b|\bl\b/.test(val) || val.includes('ltr') || val.includes('lit')) return 'Ltr';
    if (val.includes('jar')) return 'Jar';
    if (val.includes('tin')) return 'Tin';
    if (/\b(pcs|pc|nag|piece|pieces)\b/.test(val)) return 'Pcs';
    const exact = VALID_UNITS.find((u) => u.toLowerCase() === val);
    return exact || 'Pcs';
  }

  function normalizeCategoriesList(list) {
    if (!Array.isArray(list)) return [];
    const seen = new Set();
    const out = [];
    for (const item of list) {
      const clean = String(item || '').trim();
      if (!clean) continue;
      const lower = clean.toLowerCase();
      if (seen.has(lower)) continue;
      seen.add(lower);
      out.push(clean);
    }
    return out;
  }

  function smartAlphabetSearch(list, query, getPrimaryText, getSearchHaystack, sortDir = 'asc') {
    const q = String(query || '').trim().toLowerCase();
    const cmp = (a, b) => {
      const primaryA = String(getPrimaryText(a) || '');
      const primaryB = String(getPrimaryText(b) || '');
      const res = primaryA.localeCompare(primaryB, undefined, { sensitivity: 'base' });
      return sortDir === 'desc' ? -res : res;
    };
    if (!q) {
      return list.slice().sort(cmp);
    }
    const starts = [];
    const contains = [];
    for (const item of list) {
      const primary = String(getPrimaryText(item) || '').toLowerCase();
      const hay = String(getSearchHaystack ? getSearchHaystack(item) : primary).toLowerCase();
      if (primary.startsWith(q)) {
        starts.push(item);
      } else if (hay.includes(q)) {
        contains.push(item);
      }
    }
    starts.sort(cmp);
    contains.sort(cmp);
    return [...starts, ...contains];
  }

  function roundQty(value) {
    return Math.round((Number(value) + Number.EPSILON) * 1000000) / 1000000;
  }

  function roundDisplayQty(value) {
    return Math.round((Number(value || 0) + Number.EPSILON) * 1000) / 1000;
  }

  function formatStockDisplay(itemOrStock, unitArg, piecesPerUnitArg, looseStockArg) {
    const isObj = itemOrStock && typeof itemOrStock === 'object';
    const stock = Number(isObj ? itemOrStock.stock || 0 : itemOrStock || 0);
    const unit = String(isObj ? itemOrStock.unit || 'Pcs' : unitArg || 'Pcs');
    const pack = Number(isObj ? itemOrStock.piecesPerUnit || 0 : piecesPerUnitArg || 0);
    const loose = Number(isObj ? itemOrStock.looseStock || 0 : looseStockArg || 0);

    if (isBulkUnit(unit) && pack >= 1) {
      const totalPcs = Math.max(0, Math.round(stock * pack + loose));
      const wholeBulk = Math.floor(totalPcs / pack);
      const remPcs = totalPcs % pack;
      if (remPcs > 0) {
        return `${wholeBulk.toLocaleString('en-IN')} ${unit}, ${remPcs.toLocaleString('en-IN')} Pcs`;
      }
      return `${wholeBulk.toLocaleString('en-IN')} ${unit}`;
    }

    if (isBulkUnit(unit) && loose > 0) {
      return `${roundDisplayQty(stock).toLocaleString('en-IN')} ${unit}, ${Math.round(loose).toLocaleString('en-IN')} Pcs`;
    }

    return `${roundDisplayQty(stock).toLocaleString('en-IN')} ${unit}`;
  }

  function roundMoney(value) {
    return Math.round((Number(value) + Number.EPSILON) * 100) / 100;
  }

  function computePerPcsRate(unitRate, piecesPerUnit) {
    const rate = Number(unitRate || 0);
    const pack = Number(piecesPerUnit || 0);
    if (!Number.isFinite(rate) || rate <= 0 || !Number.isFinite(pack) || pack < 1) {
      return 0;
    }
    return roundMoney(rate / pack);
  }

  function computeBulkAndLooseTotal(mainQty, loosePcs, unitRate, piecesPerUnit) {
    const main = Math.max(0, Number(mainQty || 0));
    const loose = Math.max(0, Math.round(Number(loosePcs || 0)));
    const rate = Math.max(0, Number(unitRate || 0));
    const pack = Number(piecesPerUnit || 0);
    if (pack >= 1) {
      const perPcs = rate / pack;
      return roundMoney(main * rate + loose * perPcs);
    }
    return roundMoney(main * rate);
  }

  function todayDateStr() {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  function createId(prefix) {
    const rand = Math.random().toString(36).slice(2, 10);
    const ts = Date.now().toString(36);
    return `${prefix}_${ts}_${rand}`;
  }

  function normalizeState(raw) {
    const out = {
      items: Array.isArray(raw?.items) ? raw.items : [],
      transactions: Array.isArray(raw?.transactions) ? raw.transactions : [],
      customCategories: normalizeCategoriesList(raw?.customCategories),
      updatedAt: raw?.updatedAt || new Date().toISOString(),
    };
    if (raw?.businessProfile && typeof raw.businessProfile === 'object') {
      out.businessProfile = raw.businessProfile;
    }
    return out;
  }

  function addItemToState(rawState, payload) {
    const state = normalizeState(rawState);
    const name = String(payload?.name || '').trim();
    if (!name) {
      throw new AppError('Item ka naam dalna zaroori hai (Item name is required).');
    }

    const unit = String(payload?.unit || 'Pcs').trim() || 'Pcs';
    const piecesPerUnit =
      isBulkUnit(unit) && Number(payload?.piecesPerUnit) >= 1
        ? Math.round(Number(payload.piecesPerUnit))
        : 0;
    const openingMain = roundQty(payload?.openingStock ?? 0);
    const openingLoose =
      isBulkUnit(unit) && Number(payload?.openingLoosePcs) > 0
        ? Math.round(Number(payload.openingLoosePcs))
        : 0;

    if (!Number.isFinite(openingMain) || openingMain < 0) {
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

    const duplicate = state.items.find(
      (it) => it.name.toLowerCase() === name.toLowerCase()
    );
    if (duplicate) {
      throw new AppError(`"${name}" naam ka item pehle se maujood hai.`);
    }

    const initialStock =
      piecesPerUnit > 0 && openingLoose > 0
        ? roundQty(openingMain + openingLoose / piecesPerUnit)
        : openingMain;
    const initialLooseStock = piecesPerUnit === 0 ? openingLoose : 0;

    const now = new Date().toISOString();
    const category = String(payload?.category || 'General').trim() || 'General';
    const item = {
      id: createId('itm'),
      name,
      sku: String(payload?.sku || '').trim(),
      category,
      unit,
      piecesPerUnit,
      looseStock: initialLooseStock,
      location: String(payload?.location || 'Main Godown').trim() || 'Main Godown',
      stock: initialStock,
      minStock,
      buyPrice,
      sellPrice,
      createdAt: now,
      updatedAt: now,
    };

    let openingTxn = null;
    const nextTransactions = state.transactions.slice();
    if (initialStock > 0 || initialLooseStock > 0) {
      openingTxn = {
        id: createId('txn'),
        itemId: item.id,
        itemName: item.name,
        unit: item.unit,
        type: 'IN',
        reason: 'OPENING',
        qty: initialStock,
        mainQty: openingMain,
        loosePcs: openingLoose,
        rate: buyPrice,
        total: roundMoney(initialStock * buyPrice),
        beforeStock: 0,
        afterStock: initialStock,
        beforeLooseStock: 0,
        afterLooseStock: initialLooseStock,
        party: 'Opening Balance',
        note: 'Shuruati Godown Stock (Opening Stock)',
        date: todayDateStr(),
        createdAt: now,
      };
      nextTransactions.unshift(openingTxn);
    }

    const nextState = {
      ...state,
      items: [...state.items, item],
      transactions: nextTransactions,
      updatedAt: now,
    };

    return {
      state: nextState,
      item,
      transaction: openingTxn,
    };
  }

  function updateItemInState(rawState, id, payload) {
    const state = normalizeState(rawState);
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

    const nextUnit =
      payload?.unit !== undefined ? String(payload.unit).trim() || 'Pcs' : existing.unit;
    const nextPack =
      payload?.piecesPerUnit !== undefined
        ? isBulkUnit(nextUnit) && Number(payload.piecesPerUnit) >= 1
          ? Math.round(Number(payload.piecesPerUnit))
          : 0
        : isBulkUnit(nextUnit)
        ? Number(existing.piecesPerUnit || 0)
        : 0;

    const oldStock = roundQty(existing.stock || 0);
    const oldLoose = Math.max(0, Math.round(Number(existing.looseStock || 0)));
    const oldPack = isBulkUnit(existing.unit) ? Math.max(0, Number(existing.piecesPerUnit || 0)) : 0;

    let nextStock = oldStock;
    let nextLooseStock = isBulkUnit(nextUnit) ? oldLoose : 0;
    if (nextPack > 0 && nextLooseStock > 0) {
      nextStock = roundQty(nextStock + nextLooseStock / nextPack);
      nextLooseStock = 0;
    }

    const hasStockOverride =
      payload?.currentStock !== undefined || payload?.currentLoosePcs !== undefined;
    let adjustmentTxn = null;
    const now = new Date().toISOString();

    if (hasStockOverride) {
      const reqMain =
        payload.currentStock !== undefined ? roundQty(payload.currentStock) : oldStock;
      const reqLoose =
        isBulkUnit(nextUnit) && payload.currentLoosePcs !== undefined
          ? Math.max(0, Math.round(Number(payload.currentLoosePcs)))
          : nextLooseStock;

      if (!Number.isFinite(reqMain) || reqMain < 0 || !Number.isFinite(reqLoose) || reqLoose < 0) {
        throw new AppError('Current stock 0 ya usse zyada hona chahiye.');
      }

      if (nextPack >= 1) {
        const newTotalPcs = Math.round(reqMain * nextPack + reqLoose);
        nextStock = roundQty(newTotalPcs / nextPack);
        nextLooseStock = 0;

        const oldTotalPcs =
          oldPack >= 1
            ? Math.round(oldStock * oldPack + oldLoose)
            : Math.round(oldStock * nextPack + oldLoose);

        if (newTotalPcs !== oldTotalPcs) {
          const deltaPcs = newTotalPcs - oldTotalPcs;
          const absPcs = Math.abs(deltaPcs);
          const adjQty = roundQty(absPcs / nextPack);
          const adjMain = Math.floor(absPcs / nextPack);
          const adjLoose = absPcs % nextPack;
          const oldDisp = formatStockDisplay({
            stock: oldStock,
            unit: existing.unit,
            piecesPerUnit: oldPack,
            looseStock: oldLoose,
          });
          const newDisp = formatStockDisplay({
            stock: nextStock,
            unit: nextUnit,
            piecesPerUnit: nextPack,
            looseStock: 0,
          });
          adjustmentTxn = {
            id: createId('txn'),
            itemId: existing.id,
            itemName: name,
            unit: nextUnit,
            type: deltaPcs > 0 ? 'IN' : 'OUT',
            reason: 'ADJUSTMENT',
            qty: adjQty,
            mainQty: adjMain,
            loosePcs: adjLoose,
            rate: buyPrice,
            total: roundMoney(adjQty * buyPrice),
            beforeStock: oldStock,
            afterStock: nextStock,
            beforeLooseStock: oldLoose,
            afterLooseStock: 0,
            party: 'Manual Edit',
            note: `Stock Adjustment (Manual Edit): ${oldDisp} → ${newDisp}`,
            date: todayDateStr(),
            createdAt: now,
          };
        }
      } else {
        nextStock = reqMain;
        nextLooseStock = isBulkUnit(nextUnit) ? reqLoose : 0;
        const mainChanged = Math.abs(nextStock - oldStock) > 1e-6;
        const looseChanged = nextLooseStock !== oldLoose;
        if (mainChanged || looseChanged) {
          const increased =
            nextStock > oldStock || (Math.abs(nextStock - oldStock) <= 1e-6 && nextLooseStock > oldLoose);
          const adjQty = roundQty(Math.abs(nextStock - oldStock));
          const adjLoose = Math.abs(nextLooseStock - oldLoose);
          const oldDisp = formatStockDisplay({
            stock: oldStock,
            unit: existing.unit,
            piecesPerUnit: oldPack,
            looseStock: oldLoose,
          });
          const newDisp = formatStockDisplay({
            stock: nextStock,
            unit: nextUnit,
            piecesPerUnit: 0,
            looseStock: nextLooseStock,
          });
          adjustmentTxn = {
            id: createId('txn'),
            itemId: existing.id,
            itemName: name,
            unit: nextUnit,
            type: increased ? 'IN' : 'OUT',
            reason: 'ADJUSTMENT',
            qty: adjQty,
            mainQty: adjQty,
            loosePcs: adjLoose,
            rate: buyPrice,
            total: roundMoney(adjQty * buyPrice),
            beforeStock: oldStock,
            afterStock: nextStock,
            beforeLooseStock: oldLoose,
            afterLooseStock: nextLooseStock,
            party: 'Manual Edit',
            note: `Stock Adjustment (Manual Edit): ${oldDisp} → ${newDisp}`,
            date: todayDateStr(),
            createdAt: now,
          };
        }
      }
    }

    const updated = {
      ...existing,
      name,
      sku: payload?.sku !== undefined ? String(payload.sku).trim() : existing.sku,
      category:
        payload?.category !== undefined
          ? String(payload.category).trim() || 'General'
          : existing.category,
      unit: nextUnit,
      piecesPerUnit: nextPack,
      stock: nextStock,
      looseStock: nextLooseStock,
      location:
        payload?.location !== undefined
          ? String(payload.location).trim() || 'Main Godown'
          : existing.location,
      minStock,
      buyPrice,
      sellPrice,
      updatedAt: now,
    };

    const nextItems = state.items.slice();
    nextItems[idx] = updated;
    let nextTransactions = state.transactions.map((t) =>
      t.itemId === id ? { ...t, itemName: updated.name, unit: updated.unit } : t
    );
    if (adjustmentTxn) {
      nextTransactions = [adjustmentTxn, ...nextTransactions];
    }

    return {
      state: {
        ...state,
        items: nextItems,
        transactions: nextTransactions,
        updatedAt: now,
      },
      item: updated,
      adjustmentTransaction: adjustmentTxn,
    };
  }

  function deleteItemFromState(rawState, id) {
    const state = normalizeState(rawState);
    const exists = state.items.some((it) => it.id === id);
    if (!exists) {
      throw new AppError('Item nahi mila.', 404);
    }

    return {
      state: {
        ...state,
        items: state.items.filter((it) => it.id !== id),
        transactions: state.transactions.filter((t) => t.itemId !== id),
        updatedAt: new Date().toISOString(),
      },
      deletedId: id,
    };
  }

  function recordTransactionInState(rawState, payload) {
    const state = normalizeState(rawState);
    const itemId = String(payload?.itemId || '').trim();
    const type = String(payload?.type || '').toUpperCase();
    if (type !== 'IN' && type !== 'OUT') {
      throw new AppError('Transaction type "IN" (Maal Aaya) ya "OUT" (Maal Bika) hona chahiye.');
    }

    const rawQty = Number(payload?.qty || 0);
    const rawLoose = Math.round(Number(payload?.loosePcs || 0));
    if (!Number.isFinite(rawQty) || rawQty < 0 || !Number.isFinite(rawLoose) || rawLoose < 0) {
      throw new AppError('Quantity invalid hai.');
    }
    const mainQty = roundQty(rawQty);

    const idx = state.items.findIndex((it) => it.id === itemId);
    if (idx === -1) {
      throw new AppError('Chuna gaya item nahi mila.', 404);
    }

    const item = state.items[idx];
    const pack = isBulkUnit(item.unit) ? Math.max(0, Number(item.piecesPerUnit || 0)) : 0;
    const loosePcs = isBulkUnit(item.unit) ? rawLoose : 0;

    if (mainQty <= 0 && loosePcs <= 0) {
      throw new AppError('Quantity 0 se zyada honi chahiye.');
    }

    const beforeStock = roundQty(item.stock);
    const beforeLoose = Math.max(0, Math.round(Number(item.looseStock || 0)));

    let effectiveQty = mainQty;
    let afterStock;
    let afterLooseStock = beforeLoose;

    if (pack >= 1 && (loosePcs > 0 || beforeLoose > 0)) {
      const beforeTotalPcs = Math.round(beforeStock * pack + beforeLoose);
      const deltaPcs = Math.round(mainQty * pack + loosePcs);
      if (type === 'OUT' && deltaPcs > beforeTotalPcs) {
        throw new AppError(
          `Godown mein "${item.name}" sirf ${formatStockDisplay(item)} bacha hai — itna stock nahi nikal sakte!`
        );
      }
      const afterTotalPcs = type === 'IN' ? beforeTotalPcs + deltaPcs : beforeTotalPcs - deltaPcs;
      effectiveQty = roundQty(deltaPcs / pack);
      afterStock = roundQty(afterTotalPcs / pack);
      afterLooseStock = 0;
    } else if (loosePcs > 0) {
      if (type === 'OUT' && (mainQty > beforeStock || loosePcs > beforeLoose)) {
        throw new AppError(
          `Godown mein "${item.name}" sirf ${formatStockDisplay(item)} bacha hai!`
        );
      }
      afterStock =
        type === 'IN' ? roundQty(beforeStock + mainQty) : roundQty(beforeStock - mainQty);
      afterLooseStock = type === 'IN' ? beforeLoose + loosePcs : beforeLoose - loosePcs;
    } else {
      if (type === 'OUT' && mainQty > beforeStock + 1e-6) {
        throw new AppError(
          `Godown mein "${item.name}" sirf ${roundDisplayQty(beforeStock)} ${item.unit} bacha hai — ${roundDisplayQty(mainQty)} ${item.unit} nahi bech sakte!`
        );
      }
      afterStock =
        type === 'IN' ? roundQty(beforeStock + mainQty) : roundQty(Math.max(0, beforeStock - mainQty));
    }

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
      qty: effectiveQty,
      mainQty,
      loosePcs,
      rate,
      total: roundMoney(effectiveQty * rate),
      beforeStock,
      afterStock,
      beforeLooseStock: beforeLoose,
      afterLooseStock,
      party: String(payload?.party || '').trim(),
      note: String(payload?.note || '').trim(),
      date,
      createdAt: now,
    };

    const updatedItem = {
      ...item,
      stock: afterStock,
      looseStock: afterLooseStock,
      updatedAt: now,
    };

    const nextItems = state.items.slice();
    nextItems[idx] = updatedItem;

    return {
      state: {
        ...state,
        items: nextItems,
        transactions: [txn, ...state.transactions],
        updatedAt: now,
      },
      transaction: txn,
      item: updatedItem,
    };
  }

  function deleteTransactionFromState(rawState, txnId) {
    const state = normalizeState(rawState);
    const txnIdx = state.transactions.findIndex((t) => t.id === txnId);
    if (txnIdx === -1) {
      throw new AppError('Entry nahi mili.', 404);
    }

    const txn = state.transactions[txnIdx];
    const itemIdx = state.items.findIndex((it) => it.id === txn.itemId);
    const nextItems = state.items.slice();
    let updatedItem = null;
    const now = new Date().toISOString();

    if (itemIdx !== -1) {
      const item = nextItems[itemIdx];
      const pack = isBulkUnit(item.unit) ? Math.max(0, Number(item.piecesPerUnit || 0)) : 0;
      const txnLoose = Math.round(Number(txn.loosePcs || 0));
      const beforeLoose = Math.max(0, Math.round(Number(item.looseStock || 0)));

      let reversedStock =
        txn.type === 'IN'
          ? roundQty(item.stock - txn.qty)
          : roundQty(item.stock + txn.qty);
      let reversedLoose = beforeLoose;

      if (pack === 0 && txnLoose > 0) {
        reversedLoose = txn.type === 'IN' ? beforeLoose - txnLoose : beforeLoose + txnLoose;
      }

      if (reversedStock < -1e-5 || reversedLoose < 0) {
        throw new AppError(
          `Is "Maal Aaya" entry ko delete nahi kar sakte kyunki iska maal pehle hi bik chuka hai (current stock: ${formatStockDisplay(item)}).`
        );
      }
      if (reversedStock < 0) reversedStock = 0;

      updatedItem = {
        ...item,
        stock: reversedStock,
        looseStock: reversedLoose,
        updatedAt: now,
      };
      nextItems[itemIdx] = updatedItem;
    }

    const nextTransactions = state.transactions.slice();
    nextTransactions.splice(txnIdx, 1);

    return {
      state: {
        ...state,
        items: nextItems,
        transactions: nextTransactions,
        updatedAt: now,
      },
      deletedId: txnId,
      item: updatedItem,
    };
  }

  function editTransactionInState(rawState, txnId, payload) {
    const state = normalizeState(rawState);
    const txnIdx = state.transactions.findIndex((t) => t.id === txnId);
    if (txnIdx === -1) {
      throw new AppError('Entry nahi mili.', 404);
    }

    const existingTxn = state.transactions[txnIdx];
    const itemIdx = state.items.findIndex((it) => it.id === existingTxn.itemId);
    if (itemIdx === -1) {
      throw new AppError('Is entry ka item godown mein nahi mila.', 404);
    }

    const item = state.items[itemIdx];
    const pack = isBulkUnit(item.unit) ? Math.max(0, Number(item.piecesPerUnit || 0)) : 0;

    const rawQty = payload?.qty !== undefined ? Number(payload.qty) : Number(existingTxn.mainQty ?? existingTxn.qty ?? 0);
    const rawLoose =
      isBulkUnit(item.unit) && payload?.loosePcs !== undefined
        ? Math.round(Number(payload.loosePcs || 0))
        : isBulkUnit(item.unit)
        ? Math.round(Number(existingTxn.loosePcs || 0))
        : 0;

    if (!Number.isFinite(rawQty) || rawQty < 0 || !Number.isFinite(rawLoose) || rawLoose < 0) {
      throw new AppError('Quantity invalid hai.');
    }

    const newMainQty = roundQty(rawQty);
    const newLoosePcs = isBulkUnit(item.unit) ? rawLoose : 0;
    if (newMainQty <= 0 && newLoosePcs <= 0) {
      throw new AppError('Quantity 0 se zyada honi chahiye.');
    }

    const newRate =
      payload?.rate !== undefined && payload.rate !== ''
        ? roundMoney(payload.rate)
        : roundMoney(existingTxn.rate || 0);
    if (!Number.isFinite(newRate) || newRate < 0) {
      throw new AppError('Rate negative nahi ho sakta.');
    }

    let nextItemStock = Number(item.stock || 0);
    let nextItemLoose = Math.max(0, Math.round(Number(item.looseStock || 0)));
    let newEffectiveQty = newMainQty;

    if (pack >= 1) {
      const oldPcs =
        Math.abs(Number(existingTxn.qty || 0) - Number(existingTxn.mainQty || 0)) < 1e-6 &&
        Number(existingTxn.loosePcs || 0) > 0
          ? Math.round(Number(existingTxn.mainQty || 0) * pack + Number(existingTxn.loosePcs || 0))
          : Math.round(Number(existingTxn.qty || 0) * pack);
      const newPcs = Math.round(newMainQty * pack + newLoosePcs);
      const oldSignedPcs = existingTxn.type === 'IN' ? oldPcs : -oldPcs;
      const newSignedPcs = existingTxn.type === 'IN' ? newPcs : -newPcs;
      const curTotalPcs = Math.round(nextItemStock * pack + nextItemLoose);
      const nextTotalPcs = curTotalPcs - oldSignedPcs + newSignedPcs;

      if (nextTotalPcs < 0) {
        throw new AppError(
          `Stock 0 se kam nahi ho sakta! "${item.name}" ka current stock ${formatStockDisplay(item)} hai.`
        );
      }

      nextItemStock = roundQty(nextTotalPcs / pack);
      nextItemLoose = 0;
      newEffectiveQty = roundQty(newPcs / pack);
    } else {
      const oldSignedMain = existingTxn.type === 'IN' ? Number(existingTxn.qty || 0) : -Number(existingTxn.qty || 0);
      const oldSignedLoose =
        existingTxn.type === 'IN'
          ? Math.round(Number(existingTxn.loosePcs || 0))
          : -Math.round(Number(existingTxn.loosePcs || 0));
      const newSignedMain = existingTxn.type === 'IN' ? newMainQty : -newMainQty;
      const newSignedLoose = existingTxn.type === 'IN' ? newLoosePcs : -newLoosePcs;

      nextItemStock = roundQty(nextItemStock - oldSignedMain + newSignedMain);
      nextItemLoose = Math.round(nextItemLoose - oldSignedLoose + newSignedLoose);

      if (nextItemStock < -1e-5 || nextItemLoose < 0) {
        throw new AppError(
          `Stock 0 se kam nahi ho sakta! "${item.name}" ka current stock ${formatStockDisplay(item)} hai.`
        );
      }
      if (nextItemStock < 0) nextItemStock = 0;
      newEffectiveQty = newMainQty;
    }

    const now = new Date().toISOString();
    const dateInput = payload?.date !== undefined ? String(payload.date || '').trim() : existingTxn.date;
    const nextDate = /^\d{4}-\d{2}-\d{2}$/.test(dateInput) ? dateInput : existingTxn.date;

    const updatedTxn = {
      ...existingTxn,
      qty: newEffectiveQty,
      mainQty: newMainQty,
      loosePcs: newLoosePcs,
      rate: newRate,
      total: roundMoney(newEffectiveQty * newRate),
      party: payload?.party !== undefined ? String(payload.party || '').trim() : existingTxn.party,
      note: payload?.note !== undefined ? String(payload.note || '').trim() : existingTxn.note,
      date: nextDate,
      updatedAt: now,
    };

    const nextTransactions = state.transactions.slice();
    nextTransactions[txnIdx] = updatedTxn;

    // Recompute running stock balances backward from nextItemStock for this item's transactions
    let cursorStock = nextItemStock;
    let cursorLoose = nextItemLoose;
    for (let i = 0; i < nextTransactions.length; i += 1) {
      const t = nextTransactions[i];
      if (t.itemId !== item.id) continue;
      const afterStock = cursorStock;
      const afterLoose = cursorLoose;
      const tQty = Number(t.qty || 0);
      const tLoose = pack === 0 ? Math.round(Number(t.loosePcs || 0)) : 0;

      const beforeStock =
        t.type === 'IN' ? roundQty(Math.max(0, afterStock - tQty)) : roundQty(afterStock + tQty);
      const beforeLoose =
        pack === 0
          ? t.type === 'IN'
            ? Math.max(0, afterLoose - tLoose)
            : afterLoose + tLoose
          : 0;

      nextTransactions[i] = {
        ...t,
        beforeStock,
        afterStock,
        beforeLooseStock: beforeLoose,
        afterLooseStock: afterLoose,
      };
      cursorStock = beforeStock;
      cursorLoose = beforeLoose;
    }

    const updatedItem = {
      ...item,
      stock: nextItemStock,
      looseStock: nextItemLoose,
      updatedAt: now,
    };
    const nextItems = state.items.slice();
    nextItems[itemIdx] = updatedItem;

    return {
      state: {
        ...state,
        items: nextItems,
        transactions: nextTransactions,
        updatedAt: now,
      },
      transaction: nextTransactions[txnIdx],
      item: updatedItem,
    };
  }

  function sanitizeImportPayload(payload) {
    if (!payload || !Array.isArray(payload.items) || !Array.isArray(payload.transactions)) {
      throw new AppError('Backup file format sahi nahi hai (items aur transactions missing).');
    }

    const items = payload.items
      .filter((it) => it && it.id && it.name)
      .map((it) => ({
        id: String(it.id),
        name: String(it.name).trim(),
        sku: String(it.sku || ''),
        category: String(it.category || 'General'),
        unit: String(it.unit || 'Pcs'),
        piecesPerUnit: Number(it.piecesPerUnit || 0) >= 1 ? Math.round(Number(it.piecesPerUnit)) : 0,
        looseStock: Math.max(0, Math.round(Number(it.looseStock || 0))),
        location: String(it.location || 'Main Godown'),
        stock: Math.max(0, roundQty(it.stock || 0)),
        minStock: Math.max(0, roundQty(it.minStock ?? 5)),
        buyPrice: Math.max(0, roundMoney(it.buyPrice || 0)),
        sellPrice: Math.max(0, roundMoney(it.sellPrice || 0)),
        createdAt: it.createdAt || new Date().toISOString(),
        updatedAt: it.updatedAt || new Date().toISOString(),
      }));

    const transactions = payload.transactions
      .filter((t) => t && t.id && t.itemId && (t.type === 'IN' || t.type === 'OUT'))
      .map((t) => ({
        ...t,
        id: String(t.id),
        itemId: String(t.itemId),
        qty: roundQty(t.qty || 0),
        rate: roundMoney(t.rate || 0),
        total: roundMoney(t.total || 0),
      }));

    return {
      items,
      transactions,
      customCategories: normalizeCategoriesList(payload.customCategories),
      updatedAt: new Date().toISOString(),
    };
  }

  function createDemoData() {
    const today = todayDateStr();
    const yesterdayDate = new Date(Date.now() - 86400000);
    const yesterday = `${yesterdayDate.getFullYear()}-${String(
      yesterdayDate.getMonth() + 1
    ).padStart(2, '0')}-${String(yesterdayDate.getDate()).padStart(2, '0')}`;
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

    return { items, transactions, updatedAt: now };
  }

  return {
    AppError,
    VALID_UNITS,
    BULK_PACK_UNITS,
    isBulkUnit,
    normalizeUnit,
    normalizeCategoriesList,
    smartAlphabetSearch,
    roundQty,
    roundDisplayQty,
    formatStockDisplay,
    roundMoney,
    computePerPcsRate,
    computeBulkAndLooseTotal,
    todayDateStr,
    normalizeState,
    addItemToState,
    updateItemInState,
    deleteItemFromState,
    recordTransactionInState,
    deleteTransactionFromState,
    editTransactionInState,
    sanitizeImportPayload,
    createDemoData,
  };
});

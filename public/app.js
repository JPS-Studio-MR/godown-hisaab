(() => {
  const I18N = {
    hinglish: {
      subtitle: 'Maal Aaya, Maal Bika aur Live Godown Stock — ek jagah',
      btnStockIn: 'Maal Aaya',
      btnStockOut: 'Maal Bika',
      btnNewItem: 'Naya Item',
      kpiTotalStock: 'Godown Mein Total Maal',
      kpiItemsCount: 'items registered',
      kpiStockValue: 'Godown Stock Ki Keemat',
      kpiTodaySummary: 'Aaj Ka Hisaab (Today)',
      kpiLowStock: 'Low Stock / Khatam Alert',
      tabStock: 'Live Godown Stock',
      tabLedger: 'Aaya / Bika Hisaab (Ledger)',
      tabReport: 'Kitna Aaya vs Bika Report',
    },
    english: {
      subtitle: 'Track Stock In, Stock Out & Live Warehouse Inventory',
      btnStockIn: 'Stock In',
      btnStockOut: 'Stock Out',
      btnNewItem: 'Add Item',
      kpiTotalStock: 'Total Warehouse Stock',
      kpiItemsCount: 'registered items',
      kpiStockValue: 'Inventory Cost Value',
      kpiTodaySummary: "Today's Movement",
      kpiLowStock: 'Low / Out of Stock Alert',
      tabStock: 'Live Warehouse Stock',
      tabLedger: 'Stock Movement Ledger',
      tabReport: 'In vs Out Report',
    },
  };

  let state = { items: [], transactions: [] };
  let currentUser = null;
  let authMode = 'login';
  let deferredInstallPrompt = null;
  let currentLang = localStorage.getItem('godown_lang') || 'hinglish';
  let activeTab = 'stock';
  let reportPeriod = 'today';
  let txnModalType = 'IN';
  let confirmCallback = null;
  let lastRev = 0;
  let eventSource = null;
  const CLIENT_ID = `dev_${Math.random().toString(36).slice(2, 10)}`;

  const $ = (id) => document.getElementById(id);

  function todayStr() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
      d.getDate()
    ).padStart(2, '0')}`;
  }

  function fmtNum(val) {
    const num = Math.round((Number(val || 0) + Number.EPSILON) * 1000) / 1000;
    return num.toLocaleString('en-IN');
  }

  function fmtMoney(val) {
    const num = Math.round((Number(val || 0) + Number.EPSILON) * 100) / 100;
    return '₹' + num.toLocaleString('en-IN', { maximumFractionDigits: 2 });
  }

  function esc(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function showToast(message, isError = false) {
    const el = document.createElement('div');
    el.className = `toast${isError ? ' error' : ''}`;
    el.textContent = message;
    $('toastContainer').appendChild(el);
    setTimeout(() => el.remove(), 3500);
  }

  async function api(url, options = {}) {
    const res = await fetch(url, {
      credentials: 'same-origin',
      ...options,
      headers: {
        'Content-Type': 'application/json',
        'x-client-id': CLIENT_ID,
        ...(options.headers || {}),
      },
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      if (res.status === 401 && !url.startsWith('/api/auth/')) {
        showAuthGate();
      }
      throw new Error(data.error || 'Request failed');
    }
    return data;
  }

  function isStandaloneMode() {
    return (
      window.matchMedia('(display-mode: standalone)').matches ||
      window.navigator.standalone === true
    );
  }

  function updateInstallButtons() {
    const shouldHide = isStandaloneMode();
    ['btnInstallApp', 'btnAuthInstall'].forEach((id) => {
      const btn = $(id);
      if (btn) btn.classList.toggle('hidden', shouldHide);
    });
  }

  async function triggerInstallPrompt() {
    if (deferredInstallPrompt) {
      deferredInstallPrompt.prompt();
      const choice = await deferredInstallPrompt.userChoice.catch(() => null);
      deferredInstallPrompt = null;
      if (choice && choice.outcome === 'accepted') {
        updateInstallButtons();
      }
      return;
    }
    openModal('installModal');
  }

  function setAuthMode(mode) {
    authMode = mode;
    const isReg = mode === 'register';
    $('authTabLogin').classList.toggle('active', !isReg);
    $('authTabRegister').classList.toggle('active', isReg);
    $('authShopGroup').classList.toggle('hidden', !isReg);
    $('authShopName').required = isReg;
    $('authPassword').setAttribute(
      'autocomplete',
      isReg ? 'new-password' : 'current-password'
    );
    $('authSubmitBtn').textContent = isReg ? 'Naya Account Banayein' : 'Login Karein';
    $('authError').classList.add('hidden');
  }

  function showAuthGate() {
    currentUser = null;
    lastRev = 0;
    if (eventSource) {
      eventSource.close();
      eventSource = null;
    }
    state = { items: [], transactions: [] };
    $('appShell').classList.add('hidden');
    $('authGate').classList.remove('hidden');
    $('authError').classList.add('hidden');
    setAuthMode(authMode);
    updateInstallButtons();
  }

  async function showAppShell(user) {
    currentUser = user;
    $('headerShopName').textContent = user.shopName || 'My Shop';
    $('headerShopBadge').title = `${user.shopName} (${user.phone})`;
    $('authGate').classList.add('hidden');
    $('appShell').classList.remove('hidden');
    updateInstallButtons();
    await loadState();
    connectLiveSync();
  }

  async function loadState(fromRemoteSync = false) {
    const data = await api('/api/state');
    const nextRev = Number(data.rev || 0);
    if (fromRemoteSync && nextRev && nextRev === lastRev) {
      return;
    }
    lastRev = nextRev || lastRev;
    state = { items: data.items || [], transactions: data.transactions || [] };
    renderAll();
    if (fromRemoteSync) {
      showToast('🔄 Dusre device se live sync hua!');
    }
  }

  function updateSyncBadge(online) {
    const badge = $('syncBadge');
    const modalStatus = $('modalSyncStatus');
    if (online) {
      badge.textContent = '🟢 Live Auto-Sync';
      badge.classList.remove('offline');
      if (modalStatus) modalStatus.textContent = '🟢 Connected (Real-time Auto-Sync Chalu Hai)';
    } else {
      badge.textContent = '🟡 Reconnecting...';
      badge.classList.add('offline');
      if (modalStatus) modalStatus.textContent = '🟡 Reconnecting to server...';
    }
  }

  function connectLiveSync() {
    if (typeof EventSource === 'undefined') return;
    if (eventSource) {
      eventSource.close();
    }
    eventSource = new EventSource('/api/events');
    eventSource.addEventListener('connected', (e) => {
      updateSyncBadge(true);
      try {
        const info = JSON.parse(e.data || '{}');
        if (info.rev && lastRev && info.rev !== lastRev) {
          loadState(true).catch(() => {});
        }
      } catch {}
    });
    eventSource.addEventListener('sync', (e) => {
      try {
        const info = JSON.parse(e.data || '{}');
        if (info.sourceClientId && info.sourceClientId === CLIENT_ID) {
          if (info.rev) lastRev = info.rev;
          return;
        }
      } catch {}
      loadState(true).catch(() => {});
    });
    eventSource.onerror = () => {
      updateSyncBadge(false);
    };
  }

  async function openPhoneSyncModal() {
    openModal('syncModal');
    const listEl = $('lanUrlList');
    listEl.innerHTML = '<div class="field-hint">Wi-Fi links check ho rahe hain...</div>';
    try {
      const info = await api('/api/network');
      const urls = info.urls && info.urls.length ? info.urls : [window.location.origin];
      listEl.innerHTML = urls
        .map(
          (u) => `
          <div class="lan-url-item">
            <code>${esc(u)}</code>
            <button type="button" class="btn btn-sm btn-primary" data-copy-url="${esc(u)}">Copy</button>
          </div>`
        )
        .join('');
    } catch {
      listEl.innerHTML = `
        <div class="lan-url-item">
          <code>${esc(window.location.origin)}</code>
          <button type="button" class="btn btn-sm btn-primary" data-copy-url="${esc(window.location.origin)}">Copy</button>
        </div>`;
    }
  }

  function applyLanguage() {
    const dict = I18N[currentLang] || I18N.hinglish;
    document.querySelectorAll('[data-i18n]').forEach((el) => {
      const key = el.getAttribute('data-i18n');
      if (dict[key]) el.textContent = dict[key];
    });
    $('btnLangToggle').textContent = currentLang === 'hinglish' ? 'EN / हिं' : 'हिं / EN';
  }

  function getItemTotals(itemId) {
    let totalIn = 0;
    let totalOut = 0;
    for (const t of state.transactions) {
      if (t.itemId !== itemId) continue;
      if (t.type === 'IN') totalIn += Number(t.qty || 0);
      else if (t.type === 'OUT') totalOut += Number(t.qty || 0);
    }
    return { totalIn, totalOut };
  }

  function renderKpis() {
    const today = todayStr();
    let totalQty = 0;
    let totalBuyVal = 0;
    let totalSellVal = 0;
    let lowItems = [];
    let zeroCount = 0;

    for (const it of state.items) {
      const stock = Number(it.stock || 0);
      totalQty += stock;
      totalBuyVal += stock * Number(it.buyPrice || 0);
      totalSellVal += stock * Number(it.sellPrice || 0);
      if (stock <= 0) zeroCount++;
      if (stock <= Number(it.minStock || 0)) lowItems.push(it);
    }

    let todayIn = 0;
    let todayOut = 0;
    let todaySaleAmt = 0;
    for (const t of state.transactions) {
      if (t.date !== today) continue;
      if (t.type === 'IN') todayIn += Number(t.qty || 0);
      if (t.type === 'OUT') {
        todayOut += Number(t.qty || 0);
        todaySaleAmt += Number(t.total || 0);
      }
    }

    $('kpiTotalQty').textContent = fmtNum(totalQty);
    $('kpiTotalItems').textContent = state.items.length;
    $('kpiStockValue').textContent = fmtMoney(totalBuyVal);
    $('kpiPotentialSale').textContent = `Bikri Value: ${fmtMoney(totalSellVal)}`;
    $('kpiTodayIn').textContent = `+${fmtNum(todayIn)} Aaya`;
    $('kpiTodayOut').textContent = `−${fmtNum(todayOut)} Bika`;
    $('kpiTodaySales').textContent = `Aaj ki Bikri: ${fmtMoney(todaySaleAmt)}`;

    $('kpiLowCount').textContent = lowItems.length;
    const kpiAlertCard = $('btnKpiLowStock');
    if (lowItems.length > 0) {
      kpiAlertCard.classList.add('has-alerts');
      $('kpiLowMeta').textContent = `${zeroCount} khatam (0), ${
        lowItems.length - zeroCount
      } kam bacha hai`;
    } else {
      kpiAlertCard.classList.remove('has-alerts');
      $('kpiLowMeta').textContent = 'Sab maal stock mein hai';
    }

    // Low stock banner
    const banner = $('lowStockBanner');
    if (lowItems.length === 0) {
      banner.classList.add('hidden');
    } else {
      banner.classList.remove('hidden');
      $('lowStockBannerTitle').textContent = `${lowItems.length} item(s) kam ya khatam ho rahe hain — Godown mein mangwane ki zaroorat!`;
      $('lowStockChips').innerHTML = lowItems
        .slice(0, 8)
        .map(
          (it) => `
          <span class="alert-chip">
            <strong>${esc(it.name)}</strong>: ${fmtNum(it.stock)} ${esc(it.unit)} bacha
            <button type="button" data-quick-in="${esc(it.id)}">+ Aaya</button>
          </span>`
        )
        .join('');
    }
  }

  function populateFilters() {
    const categories = [...new Set(state.items.map((i) => i.category).filter(Boolean))].sort();
    const catSelect = $('stockCategoryFilter');
    const prevCat = catSelect.value;
    catSelect.innerHTML =
      '<option value="ALL">All Categories</option>' +
      categories.map((c) => `<option value="${esc(c)}">${esc(c)}</option>`).join('');
    if (categories.includes(prevCat)) catSelect.value = prevCat;

    const itemSelect = $('ledgerItemFilter');
    const prevItem = itemSelect.value;
    itemSelect.innerHTML =
      '<option value="ALL">Sabhi Items</option>' +
      state.items
        .slice()
        .sort((a, b) => a.name.localeCompare(b.name))
        .map((i) => `<option value="${esc(i.id)}">${esc(i.name)}</option>`)
        .join('');
    if (state.items.some((i) => i.id === prevItem)) itemSelect.value = prevItem;
  }

  function renderStockTable() {
    const hasItems = state.items.length > 0;
    $('stockTableWrap').classList.toggle('hidden', !hasItems);
    $('stockEmptyState').classList.toggle('hidden', hasItems);
    if (!hasItems) return;

    const query = $('stockSearch').value.trim().toLowerCase();
    const catFilter = $('stockCategoryFilter').value;
    const statusFilter = $('stockStatusFilter').value;
    const sortMode = $('stockSort').value;

    let list = state.items.filter((it) => {
      if (catFilter !== 'ALL' && it.category !== catFilter) return false;
      const isZero = it.stock <= 0;
      const isLow = it.stock <= it.minStock;
      if (statusFilter === 'LOW' && !isLow) return false;
      if (statusFilter === 'OUT' && !isZero) return false;
      if (statusFilter === 'OK' && isLow) return false;
      if (query) {
        const hay = `${it.name} ${it.sku} ${it.category} ${it.location}`.toLowerCase();
        if (!hay.includes(query)) return false;
      }
      return true;
    });

    list.sort((a, b) => {
      if (sortMode === 'name') return a.name.localeCompare(b.name);
      if (sortMode === 'stockDesc') return b.stock - a.stock;
      if (sortMode === 'valueDesc')
        return b.stock * b.buyPrice - a.stock * a.buyPrice;
      // lowFirst: out of stock first, then low stock ratio, then name
      const aLow = a.stock <= a.minStock ? (a.stock <= 0 ? 0 : 1) : 2;
      const bLow = b.stock <= b.minStock ? (b.stock <= 0 ? 0 : 1) : 2;
      if (aLow !== bLow) return aLow - bLow;
      return a.name.localeCompare(b.name);
    });

    if (list.length === 0) {
      $('stockTableBody').innerHTML = `
        <tr><td colspan="8" style="text-align:center; padding: 28px; color: var(--text-muted);">
          Koi matching item nahi mila. Search ya filter badal kar dekhein.
        </td></tr>`;
      return;
    }

    $('stockTableBody').innerHTML = list
      .map((it) => {
        const totals = getItemTotals(it.id);
        const stockVal = it.stock * it.buyPrice;
        let badgeCls = 'stock-ok';
        let rowCls = '';
        let statusNote = 'OK';
        if (it.stock <= 0) {
          badgeCls = 'stock-zero';
          rowCls = 'row-out';
          statusNote = 'Khatam!';
        } else if (it.stock <= it.minStock) {
          badgeCls = 'stock-low';
          rowCls = 'row-low';
          statusNote = `Low (Min ${fmtNum(it.minStock)})`;
        }

        return `
          <tr class="${rowCls}">
            <td>
              <div class="item-title">${esc(it.name)}</div>
              <div class="item-meta">
                ${esc(it.category)}${it.sku ? ` · SKU: ${esc(it.sku)}` : ''}
              </div>
            </td>
            <td><span class="location-tag">${esc(it.location || 'Main Godown')}</span></td>
            <td class="num text-in"><strong>+${fmtNum(totals.totalIn)}</strong> ${esc(it.unit)}</td>
            <td class="num text-out"><strong>−${fmtNum(totals.totalOut)}</strong> ${esc(it.unit)}</td>
            <td class="num">
              <span class="stock-badge ${badgeCls}" title="${esc(statusNote)}">
                ${fmtNum(it.stock)} ${esc(it.unit)}
              </span>
              <div class="item-meta">${esc(statusNote)}</div>
            </td>
            <td class="num">
              <div>Kharid: ${fmtMoney(it.buyPrice)}</div>
              <div class="item-meta">Bikri: ${fmtMoney(it.sellPrice)}</div>
            </td>
            <td class="num"><strong>${fmtMoney(stockVal)}</strong></td>
            <td class="actions-col">
              <div class="row-actions">
                <button class="icon-btn in" type="button" data-quick-in="${esc(it.id)}" title="Maal Aaya">+ Aaya</button>
                <button class="icon-btn out" type="button" data-quick-out="${esc(it.id)}" title="Maal Bika">− Bika</button>
                <button class="icon-btn" type="button" data-view-ledger="${esc(it.id)}" title="Hisaab Dekhein">📒</button>
                <button class="icon-btn" type="button" data-edit-item="${esc(it.id)}" title="Edit Item">✏️</button>
                <button class="icon-btn del" type="button" data-delete-item="${esc(it.id)}" title="Delete Item">🗑</button>
              </div>
            </td>
          </tr>`;
      })
      .join('');
  }

  function getFilteredLedger() {
    const q = $('ledgerSearch').value.trim().toLowerCase();
    const type = $('ledgerTypeFilter').value;
    const itemId = $('ledgerItemFilter').value;
    const fromDate = $('ledgerFromDate').value;
    const toDate = $('ledgerToDate').value;

    return state.transactions.filter((t) => {
      if (type !== 'ALL' && t.type !== type) return false;
      if (itemId !== 'ALL' && t.itemId !== itemId) return false;
      if (fromDate && t.date < fromDate) return false;
      if (toDate && t.date > toDate) return false;
      if (q) {
        const hay = `${t.itemName} ${t.party} ${t.note} ${t.date}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }

  function renderLedgerTable() {
    const rows = getFilteredLedger();
    let inQty = 0;
    let inAmt = 0;
    let outQty = 0;
    let outAmt = 0;
    for (const r of rows) {
      if (r.type === 'IN') {
        inQty += Number(r.qty || 0);
        inAmt += Number(r.total || 0);
      } else {
        outQty += Number(r.qty || 0);
        outAmt += Number(r.total || 0);
      }
    }

    $('lsCount').textContent = rows.length;
    $('lsInQty').textContent = fmtNum(inQty);
    $('lsInAmt').textContent = fmtMoney(inAmt);
    $('lsOutQty').textContent = fmtNum(outQty);
    $('lsOutAmt').textContent = fmtMoney(outAmt);

    $('ledgerEmptyState').classList.toggle('hidden', rows.length > 0);
    if (rows.length === 0) {
      $('ledgerTableBody').innerHTML = '';
      return;
    }

    $('ledgerTableBody').innerHTML = rows
      .map((t) => {
        const isIn = t.type === 'IN';
        const timeStr = t.createdAt
          ? new Date(t.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
          : '';
        return `
          <tr>
            <td>
              <div><strong>${esc(t.date)}</strong></div>
              <div class="item-meta">${esc(timeStr)}</div>
            </td>
            <td>
              <span class="pill ${isIn ? 'pill-in' : 'pill-out'}">
                ${isIn ? '+ Maal Aaya' : '− Maal Bika'}
              </span>
            </td>
            <td><strong>${esc(t.itemName)}</strong></td>
            <td class="num ${isIn ? 'text-in' : 'text-out'}">
              <strong>${isIn ? '+' : '−'}${fmtNum(t.qty)} ${esc(t.unit)}</strong>
            </td>
            <td class="num">
              <div><strong>${fmtMoney(t.total)}</strong></div>
              <div class="item-meta">@ ${fmtMoney(t.rate)}/${esc(t.unit)}</div>
            </td>
            <td class="num">
              <span class="pill pill-neutral">${fmtNum(t.beforeStock)} → ${fmtNum(t.afterStock)}</span>
            </td>
            <td>
              <div>${esc(t.party || '—')}</div>
              ${t.note ? `<div class="item-meta">${esc(t.note)}</div>` : ''}
            </td>
            <td class="actions-col">
              <button class="icon-btn del" type="button" data-delete-txn="${esc(t.id)}" title="Undo / Delete Entry">Undo</button>
            </td>
          </tr>`;
      })
      .join('');
  }

  function getPeriodStartDate(period) {
    const now = new Date();
    if (period === 'today') return todayStr();
    if (period === '7days') {
      const d = new Date(now.getTime() - 6 * 86400000);
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
        d.getDate()
      ).padStart(2, '0')}`;
    }
    if (period === 'month') {
      return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-01`;
    }
    return '';
  }

  function renderReportTable() {
    const startDate = getPeriodStartDate(reportPeriod);
    if (state.items.length === 0) {
      $('reportTableBody').innerHTML = `
        <tr><td colspan="8" style="text-align:center; padding: 28px; color: var(--text-muted);">
          Report dekhne ke liye pehle items add karein.
        </td></tr>`;
      return;
    }

    $('reportTableBody').innerHTML = state.items
      .slice()
      .sort((a, b) => a.name.localeCompare(b.name))
      .map((it) => {
        let pInQty = 0;
        let pOutQty = 0;
        let pInAmt = 0;
        let pOutAmt = 0;

        for (const t of state.transactions) {
          if (t.itemId !== it.id) continue;
          if (startDate && t.date < startDate) continue;
          if (t.type === 'IN') {
            pInQty += Number(t.qty || 0);
            pInAmt += Number(t.total || 0);
          } else {
            pOutQty += Number(t.qty || 0);
            pOutAmt += Number(t.total || 0);
          }
        }

        let badge = '<span class="pill pill-in">Stock OK</span>';
        if (it.stock <= 0) badge = '<span class="pill pill-danger">Khatam (0)</span>';
        else if (it.stock <= it.minStock) badge = '<span class="pill pill-out">Low Stock</span>';

        return `
          <tr>
            <td><strong>${esc(it.name)}</strong></td>
            <td><span class="location-tag">${esc(it.location)}</span></td>
            <td class="num text-in"><strong>+${fmtNum(pInQty)}</strong> ${esc(it.unit)}</td>
            <td class="num text-out"><strong>−${fmtNum(pOutQty)}</strong> ${esc(it.unit)}</td>
            <td class="num">${fmtMoney(pInAmt)}</td>
            <td class="num">${fmtMoney(pOutAmt)}</td>
            <td class="num"><strong>${fmtNum(it.stock)} ${esc(it.unit)}</strong></td>
            <td>${badge}</td>
          </tr>`;
      })
      .join('');
  }

  function renderAll() {
    applyLanguage();
    renderKpis();
    populateFilters();
    renderStockTable();
    renderLedgerTable();
    renderReportTable();
  }

  function switchTab(tabName) {
    activeTab = tabName;
    document.querySelectorAll('.tab').forEach((btn) => {
      const isMatch = btn.dataset.tab === tabName;
      btn.classList.toggle('active', isMatch);
      btn.setAttribute('aria-selected', isMatch ? 'true' : 'false');
    });
    document.querySelectorAll('.tab-panel').forEach((panel) => {
      panel.classList.toggle('active', panel.id === `panel-${tabName}`);
    });
  }

  function openModal(id) {
    $(id).classList.remove('hidden');
  }
  function closeModal(id) {
    $(id).classList.add('hidden');
  }

  function setTxnType(type) {
    txnModalType = type;
    const isIn = type === 'IN';
    $('switchIn').className = `type-btn${isIn ? ' active-in' : ''}`;
    $('switchOut').className = `type-btn${!isIn ? ' active-out' : ''}`;
    $('txnModalTitle').textContent = isIn
      ? 'Maal Aaya (Godown Stock In)'
      : 'Maal Bika (Godown Stock Out)';
    $('txnPartyLabel').textContent = isIn
      ? 'Supplier / Kahan Se Aaya'
      : 'Customer / Kisko Becha';
    $('txnParty').placeholder = isIn ? 'e.g. ITC Distributor' : 'e.g. Sharma Kirana / Cash';
    $('txnSubmitBtn').className = `btn ${isIn ? 'btn-in' : 'btn-out'}`;
    $('txnSubmitBtn').textContent = isIn ? '+ Stock Add Karein' : '− Bikri Save Karein';
    updateTxnItemDetails();
  }

  function updateTxnItemDetails() {
    const itemId = $('txnItem').value;
    const item = state.items.find((i) => i.id === itemId);
    if (!item) {
      $('txnItemHint').textContent = '';
      $('txnUnitLabel').textContent = '';
      $('txnPreviewText').textContent = '—';
      return;
    }

    $('txnUnitLabel').textContent = `(${item.unit})`;
    $('txnItemHint').textContent = `Godown mein abhi: ${fmtNum(item.stock)} ${item.unit} | Jagah: ${
      item.location
    }`;
    const defaultRate = txnModalType === 'IN' ? item.buyPrice : item.sellPrice;
    if ($('txnRate').dataset.autoSet !== 'manual') {
      $('txnRate').value = defaultRate || '';
    }
    updateTxnPreview();
  }

  function updateTxnPreview() {
    const item = state.items.find((i) => i.id === $('txnItem').value);
    const qty = Number($('txnQty').value || 0);
    const box = $('txnPreviewBox');
    box.classList.remove('invalid');

    if (!item) {
      $('txnPreviewText').textContent = '—';
      return;
    }
    if (!qty || qty <= 0) {
      $('txnPreviewText').textContent = `${fmtNum(item.stock)} ${item.unit}`;
      return;
    }

    const next =
      txnModalType === 'IN'
        ? Math.round((item.stock + qty) * 1000) / 1000
        : Math.round((item.stock - qty) * 1000) / 1000;

    if (next < 0) {
      box.classList.add('invalid');
      $('txnPreviewText').textContent = `Kam stock! Sirf ${fmtNum(item.stock)} ${item.unit} bacha hai`;
    } else {
      const rate = Number($('txnRate').value || 0);
      const amtStr = rate > 0 ? ` (${fmtMoney(qty * rate)})` : '';
      $('txnPreviewText').textContent = `${fmtNum(item.stock)} → ${fmtNum(next)} ${item.unit}${amtStr}`;
    }
  }

  function openTxnModal(type = 'IN', preselectItemId = '') {
    if (state.items.length === 0) {
      showToast('Pehle kam se kam ek item add karein!', true);
      openItemModal();
      return;
    }

    const select = $('txnItem');
    select.innerHTML = state.items
      .slice()
      .sort((a, b) => a.name.localeCompare(b.name))
      .map(
        (i) =>
          `<option value="${esc(i.id)}">${esc(i.name)} (${fmtNum(i.stock)} ${esc(i.unit)})</option>`
      )
      .join('');

    if (preselectItemId && state.items.some((i) => i.id === preselectItemId)) {
      select.value = preselectItemId;
    }

    $('txnForm').reset();
    if (preselectItemId && state.items.some((i) => i.id === preselectItemId)) {
      select.value = preselectItemId;
    }
    $('txnDate').value = todayStr();
    $('txnRate').dataset.autoSet = 'auto';
    $('txnError').classList.add('hidden');

    setTxnType(type);
    openModal('txnModal');
    setTimeout(() => $('txnQty').focus(), 40);
  }

  function openItemModal(item = null) {
    $('itemForm').reset();
    $('itemError').classList.add('hidden');
    if (item) {
      $('editItemId').value = item.id;
      $('itemModalTitle').textContent = `Edit Item: ${item.name}`;
      $('itemSubmitBtn').textContent = 'Update Item';
      $('itemName').value = item.name;
      $('itemUnit').value = item.unit || 'Pcs';
      $('itemCategory').value = item.category || 'General';
      $('itemMinStock').value = item.minStock;
      $('itemBuyPrice').value = item.buyPrice;
      $('itemSellPrice').value = item.sellPrice;
      $('itemLocation').value = item.location || 'Main Godown';
      $('itemSku').value = item.sku || '';
      $('openingStockGroup').classList.add('hidden');
    } else {
      $('editItemId').value = '';
      $('itemModalTitle').textContent = 'Naya Item Add Karein';
      $('itemSubmitBtn').textContent = 'Save Item';
      $('itemMinStock').value = 5;
      $('itemOpeningStock').value = 0;
      $('itemBuyPrice').value = 0;
      $('itemSellPrice').value = 0;
      $('itemLocation').value = 'Main Godown';
      $('openingStockGroup').classList.remove('hidden');
    }
    openModal('itemModal');
    setTimeout(() => $('itemName').focus(), 40);
  }

  function askConfirm(title, message, onOk) {
    $('confirmTitle').textContent = title;
    $('confirmMessage').textContent = message;
    confirmCallback = onOk;
    openModal('confirmModal');
  }

  function downloadFile(filename, content, mimeType) {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  function csvCell(val) {
    const str = String(val ?? '');
    if (/[",\n]/.test(str)) return `"${str.replace(/"/g, '""')}"`;
    return str;
  }

  function exportStockCsv() {
    const header = [
      'Item Name',
      'SKU',
      'Category',
      'Godown Location',
      'Unit',
      'Total Maal Aaya',
      'Total Maal Bika',
      'Live Godown Stock',
      'Min Alert',
      'Purchase Rate',
      'Selling Rate',
      'Stock Value',
    ];
    const rows = state.items.map((it) => {
      const totals = getItemTotals(it.id);
      return [
        it.name,
        it.sku,
        it.category,
        it.location,
        it.unit,
        totals.totalIn,
        totals.totalOut,
        it.stock,
        it.minStock,
        it.buyPrice,
        it.sellPrice,
        Math.round(it.stock * it.buyPrice * 100) / 100,
      ].map(csvCell);
    });
    const csv = [header.join(','), ...rows.map((r) => r.join(','))].join('\n');
    downloadFile(`godown-stock-${todayStr()}.csv`, '\uFEFF' + csv, 'text/csv;charset=utf-8');
    showToast('Stock sheet CSV download ho gaya!');
  }

  function exportLedgerCsv() {
    const header = [
      'Date',
      'Type',
      'Item Name',
      'Quantity',
      'Unit',
      'Rate',
      'Total Amount',
      'Before Stock',
      'After Stock',
      'Party',
      'Note',
    ];
    const rows = getFilteredLedger().map((t) =>
      [
        t.date,
        t.type === 'IN' ? 'Maal Aaya' : 'Maal Bika',
        t.itemName,
        t.qty,
        t.unit,
        t.rate,
        t.total,
        t.beforeStock,
        t.afterStock,
        t.party,
        t.note,
      ].map(csvCell)
    );
    const csv = [header.join(','), ...rows.map((r) => r.join(','))].join('\n');
    downloadFile(`godown-ledger-${todayStr()}.csv`, '\uFEFF' + csv, 'text/csv;charset=utf-8');
    showToast('Ledger CSV download ho gaya!');
  }

  // Event Wiring
  function bindEvents() {
    // Auth events
    $('authTabLogin').addEventListener('click', () => setAuthMode('login'));
    $('authTabRegister').addEventListener('click', () => setAuthMode('register'));
    $('btnTogglePass').addEventListener('click', () => {
      const inp = $('authPassword');
      inp.type = inp.type === 'password' ? 'text' : 'password';
    });

    $('authForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      $('authError').classList.add('hidden');
      const submitBtn = $('authSubmitBtn');
      submitBtn.disabled = true;
      try {
        const endpoint =
          authMode === 'register' ? '/api/auth/register' : '/api/auth/login';
        const payload = {
          phone: $('authPhone').value.trim(),
          password: $('authPassword').value,
        };
        if (authMode === 'register') {
          payload.shopName = $('authShopName').value.trim();
        }
        const res = await api(endpoint, {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        $('authForm').reset();
        await showAppShell(res.user);
        showToast(`✓ Swagat hai, ${res.user.shopName}!`);
      } catch (err) {
        $('authError').textContent = err.message;
        $('authError').classList.remove('hidden');
      } finally {
        submitBtn.disabled = false;
      }
    });

    $('btnLogout').addEventListener('click', async () => {
      try {
        await api('/api/auth/logout', { method: 'POST' });
      } catch {}
      showAuthGate();
      showToast('Logout ho gaya.');
    });

    $('btnInstallApp').addEventListener('click', triggerInstallPrompt);
    $('btnAuthInstall').addEventListener('click', triggerInstallPrompt);

    $('btnQuickIn').addEventListener('click', () => openTxnModal('IN'));
    $('btnQuickOut').addEventListener('click', () => openTxnModal('OUT'));
    $('btnAddItem').addEventListener('click', () => openItemModal());
    $('btnMobIn').addEventListener('click', () => openTxnModal('IN'));
    $('btnMobOut').addEventListener('click', () => openTxnModal('OUT'));
    $('btnMobItem').addEventListener('click', () => openItemModal());
    $('btnPhoneSync').addEventListener('click', openPhoneSyncModal);
    $('btnEmptyAddItem').addEventListener('click', () => openItemModal());

    const seedHandler = async () => {
      try {
        state = await api('/api/seed', { method: 'POST' });
        renderAll();
        showToast('Sample godown data load ho gaya!');
      } catch (err) {
        showToast(err.message, true);
      }
    };
    $('btnEmptyLoadDemo').addEventListener('click', seedHandler);
    $('btnLoadDemo').addEventListener('click', () => {
      $('toolsDropdown').classList.remove('open');
      if (state.items.length > 0) {
        askConfirm(
          'Load Sample Data?',
          'Isse abhi ka data replace hokar demo godown data aa jayega. Continue karein?',
          seedHandler
        );
      } else {
        seedHandler();
      }
    });

    $('btnLangToggle').addEventListener('click', () => {
      currentLang = currentLang === 'hinglish' ? 'english' : 'hinglish';
      localStorage.setItem('godown_lang', currentLang);
      applyLanguage();
    });

    // Tools dropdown
    $('btnToolsMenu').addEventListener('click', (e) => {
      e.stopPropagation();
      const dropdown = $('toolsDropdown');
      const menu = $('toolsMenu');
      const isOpening = !dropdown.classList.contains('open');
      if (isOpening) {
        const rect = $('btnToolsMenu').getBoundingClientRect();
        if (rect.right < 240) {
          menu.style.left = '0';
          menu.style.right = 'auto';
        } else {
          menu.style.right = '0';
          menu.style.left = 'auto';
        }
      }
      dropdown.classList.toggle('open');
    });
    document.addEventListener('click', () => $('toolsDropdown').classList.remove('open'));

    $('btnExportStockCsv').addEventListener('click', exportStockCsv);
    $('btnExportLedgerCsv').addEventListener('click', exportLedgerCsv);
    $('btnReportCsv').addEventListener('click', exportStockCsv);
    $('btnPrintStock').addEventListener('click', () => window.print());
    $('btnReportPrint').addEventListener('click', () => window.print());

    $('btnBackupJson').addEventListener('click', () => {
      downloadFile(
        `godown-backup-${todayStr()}.json`,
        JSON.stringify(state, null, 2),
        'application/json'
      );
      showToast('Backup JSON download ho gaya!');
    });

    $('btnRestoreJson').addEventListener('click', () => $('restoreFileInput').click());
    $('restoreFileInput').addEventListener('change', async (e) => {
      const file = e.target.files[0];
      if (!file) return;
      try {
        const text = await file.text();
        const parsed = JSON.parse(text);
        state = await api('/api/import', {
          method: 'POST',
          body: JSON.stringify(parsed),
        });
        renderAll();
        showToast('Backup restore ho gaya!');
      } catch (err) {
        showToast('Backup restore fail: ' + err.message, true);
      } finally {
        e.target.value = '';
      }
    });

    $('btnResetAll').addEventListener('click', () => {
      askConfirm(
        'Sabhi Data Clear Karein?',
        'Saare items aur hisaab delete ho jayenge. Pehle JSON backup lena achha rahega!',
        async () => {
          state = await api('/api/reset', { method: 'POST' });
          renderAll();
          showToast('Saara data clear ho gaya.');
        }
      );
    });

    // Tabs
    document.querySelectorAll('.tab').forEach((btn) => {
      btn.addEventListener('click', () => switchTab(btn.dataset.tab));
    });

    // Low stock shortcuts
    const showLowOnly = () => {
      switchTab('stock');
      $('stockStatusFilter').value = 'LOW';
      renderStockTable();
    };
    $('btnKpiLowStock').addEventListener('click', showLowOnly);
    $('btnShowOnlyLow').addEventListener('click', showLowOnly);

    // Stock filters
    ['stockSearch', 'stockCategoryFilter', 'stockStatusFilter', 'stockSort'].forEach((id) => {
      $(id).addEventListener('input', renderStockTable);
      $(id).addEventListener('change', renderStockTable);
    });

    // Ledger filters
    [
      'ledgerSearch',
      'ledgerTypeFilter',
      'ledgerItemFilter',
      'ledgerFromDate',
      'ledgerToDate',
    ].forEach((id) => {
      $(id).addEventListener('input', renderLedgerTable);
      $(id).addEventListener('change', renderLedgerTable);
    });
    $('btnClearLedgerFilters').addEventListener('click', () => {
      $('ledgerSearch').value = '';
      $('ledgerTypeFilter').value = 'ALL';
      $('ledgerItemFilter').value = 'ALL';
      $('ledgerFromDate').value = '';
      $('ledgerToDate').value = '';
      renderLedgerTable();
    });

    // Report period buttons
    document.querySelectorAll('.period-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        document
          .querySelectorAll('.period-btn')
          .forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        reportPeriod = btn.dataset.period;
        renderReportTable();
      });
    });

    // Delegated clicks for tables & low-stock chips
    document.body.addEventListener('click', (e) => {
      const copyBtn = e.target.closest('[data-copy-url]');
      if (copyBtn) {
        const url = copyBtn.dataset.copyUrl;
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(url).then(
            () => showToast(`Copied: ${url}`),
            () => showToast(url)
          );
        } else {
          showToast(url);
        }
        return;
      }

      const closeTarget = e.target.closest('[data-close]');
      if (closeTarget) {
        closeModal(closeTarget.dataset.close);
        return;
      }

      const inBtn = e.target.closest('[data-quick-in]');
      if (inBtn) {
        openTxnModal('IN', inBtn.dataset.quickIn);
        return;
      }

      const outBtn = e.target.closest('[data-quick-out]');
      if (outBtn) {
        openTxnModal('OUT', outBtn.dataset.quickOut);
        return;
      }

      const ledgerBtn = e.target.closest('[data-view-ledger]');
      if (ledgerBtn) {
        $('ledgerItemFilter').value = ledgerBtn.dataset.viewLedger;
        switchTab('ledger');
        renderLedgerTable();
        return;
      }

      const editBtn = e.target.closest('[data-edit-item]');
      if (editBtn) {
        const item = state.items.find((i) => i.id === editBtn.dataset.editItem);
        if (item) openItemModal(item);
        return;
      }

      const delItemBtn = e.target.closest('[data-delete-item]');
      if (delItemBtn) {
        const item = state.items.find((i) => i.id === delItemBtn.dataset.deleteItem);
        if (!item) return;
        askConfirm(
          'Item Delete Karein?',
          `"${item.name}" aur iski saari entries delete ho jayengi. Kya aap pakka delete karna chahte hain?`,
          async () => {
            await api(`/api/items/${encodeURIComponent(item.id)}`, { method: 'DELETE' });
            await loadState();
            showToast(`"${item.name}" delete ho gaya.`);
          }
        );
        return;
      }

      const delTxnBtn = e.target.closest('[data-delete-txn]');
      if (delTxnBtn) {
        const txn = state.transactions.find((t) => t.id === delTxnBtn.dataset.deleteTxn);
        if (!txn) return;
        askConfirm(
          'Entry Undo / Delete Karein?',
          `"${txn.itemName}" ki ${txn.type === 'IN' ? '+' : '−'}${fmtNum(txn.qty)} ${
            txn.unit
          } entry hatakar stock wapas adjust ho jayega.`,
          async () => {
            try {
              await api(`/api/transactions/${encodeURIComponent(txn.id)}`, {
                method: 'DELETE',
              });
              await loadState();
              showToast('Entry undo ho gayi aur stock update ho gaya!');
            } catch (err) {
              showToast(err.message, true);
            }
          }
        );
      }
    });

    // Modal backdrop click & Escape key
    document.querySelectorAll('.modal-backdrop').forEach((backdrop) => {
      backdrop.addEventListener('click', (e) => {
        if (e.target === backdrop) backdrop.classList.add('hidden');
      });
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        document
          .querySelectorAll('.modal-backdrop')
          .forEach((b) => b.classList.add('hidden'));
      }
    });

    // Confirm OK
    $('confirmOkBtn').addEventListener('click', async () => {
      closeModal('confirmModal');
      if (typeof confirmCallback === 'function') {
        const fn = confirmCallback;
        confirmCallback = null;
        await fn();
      }
    });

    // Txn modal controls
    $('switchIn').addEventListener('click', () => setTxnType('IN'));
    $('switchOut').addEventListener('click', () => setTxnType('OUT'));
    $('txnItem').addEventListener('change', () => {
      $('txnRate').dataset.autoSet = 'auto';
      updateTxnItemDetails();
    });
    $('txnQty').addEventListener('input', updateTxnPreview);
    $('txnRate').addEventListener('input', () => {
      $('txnRate').dataset.autoSet = 'manual';
      updateTxnPreview();
    });

    $('txnForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      $('txnError').classList.add('hidden');
      try {
        const payload = {
          itemId: $('txnItem').value,
          type: txnModalType,
          qty: Number($('txnQty').value),
          rate: $('txnRate').value === '' ? undefined : Number($('txnRate').value),
          date: $('txnDate').value,
          party: $('txnParty').value.trim(),
          note: $('txnNote').value.trim(),
        };
        const res = await api('/api/transactions', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        closeModal('txnModal');
        await loadState();
        const verb = txnModalType === 'IN' ? 'godown mein add hua' : 'bik gaya';
        showToast(
          `✓ ${fmtNum(res.transaction.qty)} ${res.transaction.unit} ${res.transaction.itemName} ${verb}!`
        );
      } catch (err) {
        $('txnError').textContent = err.message;
        $('txnError').classList.remove('hidden');
      }
    });

    // Item modal submit
    $('itemForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      $('itemError').classList.add('hidden');
      const editId = $('editItemId').value;
      const payload = {
        name: $('itemName').value.trim(),
        unit: $('itemUnit').value,
        category: $('itemCategory').value.trim() || 'General',
        minStock: Number($('itemMinStock').value || 0),
        buyPrice: Number($('itemBuyPrice').value || 0),
        sellPrice: Number($('itemSellPrice').value || 0),
        location: $('itemLocation').value.trim() || 'Main Godown',
        sku: $('itemSku').value.trim(),
      };
      if (!editId) {
        payload.openingStock = Number($('itemOpeningStock').value || 0);
      }

      try {
        if (editId) {
          await api(`/api/items/${encodeURIComponent(editId)}`, {
            method: 'PUT',
            body: JSON.stringify(payload),
          });
          showToast(`✓ "${payload.name}" update ho gaya!`);
        } else {
          await api('/api/items', {
            method: 'POST',
            body: JSON.stringify(payload),
          });
          showToast(`✓ "${payload.name}" add ho gaya!`);
        }
        closeModal('itemModal');
        await loadState();
      } catch (err) {
        $('itemError').textContent = err.message;
        $('itemError').classList.remove('hidden');
      }
    });
  }

  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredInstallPrompt = e;
    updateInstallButtons();
  });

  window.addEventListener('appinstalled', () => {
    deferredInstallPrompt = null;
    updateInstallButtons();
    showToast('✓ Godown Hisaab app install ho gaya!');
  });

  bindEvents();
  updateInstallButtons();

  api('/api/auth/me')
    .then((res) => {
      if (res && res.user) {
        return showAppShell(res.user);
      }
      showAuthGate();
    })
    .catch((err) => {
      showAuthGate();
      updateSyncBadge(false);
      showToast('Server se connect nahi ho paya: ' + err.message, true);
    });

  // Instant sync when waking phone / switching back to app on Android or iOS
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && currentUser) {
      loadState(true).catch(() => {});
      if (!eventSource || eventSource.readyState === EventSource.CLOSED) {
        connectLiveSync();
      }
    }
  });

  // Register PWA Service Worker for Android & iOS Home Screen install
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('/sw.js').catch(() => {});
    });
  }
})();

(() => {
  const {
    addItemToState,
    updateItemInState,
    deleteItemFromState,
    recordTransactionInState,
    deleteTransactionFromState,
    sanitizeImportPayload,
    createDemoData,
    normalizeState,
  } = window.InventoryCore;

  const {
    GOOGLE_SCOPES,
    DriveAuthError,
    fetchGoogleUserProfile,
    findAppDataFile,
    downloadAppDataFile,
    loadOrCreateAppData,
    updateAppDataFile,
    createSyncQueue,
  } = window.DriveSync;

  const SESSION_STORAGE_KEY = 'godown_byod_session_v1';
  const CACHE_PREFIX = 'godown_byod_cache_v1_';

  const I18N = {
    hinglish: {
      navHome: 'Home',
      navStock: 'Stock',
      navLedger: 'Hisaab',
      navReport: 'Reports',
      btnStockIn: 'Maal Aaya',
      btnStockOut: 'Maal Bika',
      btnNewItem: 'Naya Item',
      subStockIn: 'Stock In / Kharid',
      subStockOut: 'Stock Out / Bikri',
      subNewItem: 'Godown mein jodein',
      quickActionsTitle: 'Turant Entry Karein',
      recentActivityTitle: 'Haal Ki Entries',
      pageStockTitle: 'Godown Stock',
      pageLedgerTitle: 'Aaya / Bika Hisaab',
      pageReportTitle: 'Kitna Aaya vs Bika Report',
      kpiTotalStock: 'Total Maal',
      kpiItemsCount: 'items',
      kpiStockValue: 'Stock Keemat',
      kpiTodaySummary: 'Aaj Ka Hisaab',
      kpiLowStock: 'Low Stock',
    },
    english: {
      navHome: 'Home',
      navStock: 'Stock',
      navLedger: 'Ledger',
      navReport: 'Reports',
      btnStockIn: 'Stock In',
      btnStockOut: 'Stock Out',
      btnNewItem: 'Add Item',
      subStockIn: 'Purchase / Receive',
      subStockOut: 'Sale / Dispatch',
      subNewItem: 'Register product',
      quickActionsTitle: 'Quick Actions',
      recentActivityTitle: 'Recent Activity',
      pageStockTitle: 'Warehouse Stock',
      pageLedgerTitle: 'Stock Ledger',
      pageReportTitle: 'In vs Out Report',
      kpiTotalStock: 'Total Stock',
      kpiItemsCount: 'items',
      kpiStockValue: 'Stock Value',
      kpiTodaySummary: "Today's Summary",
      kpiLowStock: 'Low Stock',
    },
  };

  let state = { items: [], transactions: [], updatedAt: '' };
  let googleClientId = '';
  let tokenClient = null;
  let accessToken = '';
  let tokenExpiresAt = 0;
  let currentUser = null;
  let driveFileId = '';
  let driveModifiedTime = '';
  let deferredInstallPrompt = null;
  let currentLang = localStorage.getItem('godown_lang') || 'hinglish';
  let activePage = 'home';
  let reportPeriod = 'today';
  let txnModalType = 'IN';
  let confirmCallback = null;
  let pollTimer = null;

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

  // --- Local Cache & Session ---

  function cacheKeyForUser(user) {
    const uid = user?.sub || user?.email || 'default';
    return `${CACHE_PREFIX}${uid}`;
  }

  function saveLocalCache(user, nextState) {
    if (!user) return;
    try {
      localStorage.setItem(cacheKeyForUser(user), JSON.stringify(nextState));
    } catch {}
  }

  function readLocalCache(user) {
    if (!user) return null;
    try {
      const raw = localStorage.getItem(cacheKeyForUser(user));
      return raw ? normalizeState(JSON.parse(raw)) : null;
    } catch {
      return null;
    }
  }

  function saveSession() {
    if (!currentUser || !accessToken) return;
    try {
      localStorage.setItem(
        SESSION_STORAGE_KEY,
        JSON.stringify({
          accessToken,
          expiresAt: tokenExpiresAt,
          user: currentUser,
          driveFileId,
          driveModifiedTime,
        })
      );
    } catch {}
  }

  function loadStoredSession() {
    try {
      const raw = localStorage.getItem(SESSION_STORAGE_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }

  function clearStoredSession() {
    try {
      localStorage.removeItem(SESSION_STORAGE_KEY);
    } catch {}
  }

  // --- Drive Sync Status & Queue ---

  function updateDriveStatus(mode, errMsg = '') {
    const pill = $('headerDriveStatus');
    const dotText = $('headerDriveText');
    const sheetStatus = $('sheetSyncStatus');
    const modalStatus = $('modalSyncStatus');

    pill.classList.remove('syncing', 'error');
    if (sheetStatus) sheetStatus.classList.remove('error');

    if (mode === 'syncing') {
      pill.classList.add('syncing');
      dotText.textContent = 'Syncing';
      pill.title = 'Google Drive mein save ho raha hai...';
      if (sheetStatus) sheetStatus.textContent = '🔄 Google Drive mein save ho raha hai...';
      if (modalStatus) modalStatus.textContent = '🔄 Google Drive mein save ho raha hai...';
    } else if (mode === 'error') {
      pill.classList.add('error');
      dotText.textContent = 'Retry';
      pill.title = errMsg || 'Tap to retry Google Drive sync';
      if (sheetStatus) {
        sheetStatus.classList.add('error');
        sheetStatus.textContent = `⚠️ Sync ruka hua hai: ${errMsg || 'Network error'}`;
      }
      if (modalStatus) {
        modalStatus.textContent = `⚠️ Sync ruka hua hai: ${errMsg || 'Network error'}`;
      }
    } else {
      dotText.textContent = 'Synced';
      pill.title = 'Synced to Google Drive (appDataFolder)';
      if (sheetStatus) sheetStatus.textContent = '☁️ Synced to Google Drive';
      if (modalStatus) {
        modalStatus.textContent = '☁️ Synced (Aapke Google Drive appDataFolder mein safe hai)';
      }
    }
  }

  const syncQueue = createSyncQueue(
    async (snapshot) => {
      if (!accessToken || !driveFileId) {
        throw new DriveAuthError('Google Drive token missing hai.');
      }
      const res = await updateAppDataFile(accessToken, driveFileId, snapshot);
      if (res && res.modifiedTime) {
        driveModifiedTime = res.modifiedTime;
        saveSession();
      }
    },
    (status, err) => {
      if (status === 'syncing') {
        updateDriveStatus('syncing');
      } else if (status === 'synced') {
        updateDriveStatus('synced');
      } else if (status === 'error') {
        const msg = err?.message || 'Drive sync failed';
        updateDriveStatus('error', msg);
        if (err instanceof DriveAuthError) {
          showToast('Google session expire ho gayi. Header mein Retry dabaye.', true);
        } else {
          showToast('Drive sync pending (local saved): ' + msg, true);
        }
      }
    }
  );

  function commitStateMutation(nextState) {
    state = normalizeState(nextState);
    saveLocalCache(currentUser, state);
    renderAll();
    syncQueue.enqueue(state).catch(() => {});
  }

  async function syncFromDriveIfChanged() {
    if (!currentUser || !accessToken || !driveFileId || syncQueue.isSyncing()) return;
    try {
      const remoteMeta = await findAppDataFile(accessToken);
      if (
        remoteMeta &&
        remoteMeta.id === driveFileId &&
        remoteMeta.modifiedTime &&
        remoteMeta.modifiedTime !== driveModifiedTime
      ) {
        const remoteData = await downloadAppDataFile(accessToken, driveFileId);
        driveModifiedTime = remoteMeta.modifiedTime;
        state = normalizeState(remoteData);
        saveLocalCache(currentUser, state);
        saveSession();
        renderAll();
        showToast('🔄 Google Drive se naya data sync hua!');
      }
    } catch (err) {
      if (err instanceof DriveAuthError) {
        updateDriveStatus('error', err.message);
      }
    }
  }

  // --- PWA Install ---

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
    closeMoreSheet();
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

  // --- Auth & User Profile ---

  function renderUserProfile(user) {
    const name = user?.name || user?.email || 'User';
    const email = user?.email || 'Google Drive Connected';
    $('sheetUserName').textContent = name;
    $('sheetUserEmail').textContent = email;
    $('sheetUserInitial').textContent = name.trim().charAt(0).toUpperCase() || 'G';

    const avatarEl = $('sheetUserAvatar');
    const initialEl = $('sheetUserInitial');
    if (user?.picture) {
      avatarEl.src = user.picture;
      avatarEl.classList.remove('hidden');
      initialEl.classList.add('hidden');
      avatarEl.onerror = () => {
        avatarEl.classList.add('hidden');
        initialEl.classList.remove('hidden');
      };
    } else {
      avatarEl.classList.add('hidden');
      initialEl.classList.remove('hidden');
    }
  }

  function showAuthGate(errorMsg = '') {
    if (pollTimer) {
      clearInterval(pollTimer);
      pollTimer = null;
    }
    closeMoreSheet();
    closeFullPage('txnPage');
    closeFullPage('itemPage');
    currentUser = null;
    accessToken = '';
    tokenExpiresAt = 0;
    driveFileId = '';
    driveModifiedTime = '';
    state = { items: [], transactions: [], updatedAt: '' };

    $('appShell').classList.add('hidden');
    $('authGate').classList.remove('hidden');
    $('authConfigNotice').classList.toggle('hidden', Boolean(googleClientId));

    if (errorMsg) {
      $('authError').textContent = errorMsg;
      $('authError').classList.remove('hidden');
    } else {
      $('authError').classList.add('hidden');
    }
    updateInstallButtons();
  }

  function enterAppShell(user) {
    currentUser = user;
    renderUserProfile(user);
    $('authGate').classList.add('hidden');
    $('appShell').classList.remove('hidden');
    updateInstallButtons();
    navigateTo(activePage || 'home');
    renderAll();

    if (pollTimer) clearInterval(pollTimer);
    pollTimer = setInterval(() => {
      if (document.visibilityState === 'visible') {
        syncFromDriveIfChanged();
      }
    }, 25000);
  }

  async function completeGoogleLogin(tokenResponse) {
    const loginBtn = $('btnGoogleLogin');
    const loginText = $('btnGoogleLoginText');
    try {
      accessToken = tokenResponse.access_token;
      const expiresIn = Number(tokenResponse.expires_in || 3500);
      tokenExpiresAt = Date.now() + expiresIn * 1000;

      loginText.textContent = 'Google Drive connect ho raha hai...';
      const profile = await fetchGoogleUserProfile(accessToken);

      const cached = readLocalCache(profile);
      if (cached) state = cached;

      const driveRes = await loadOrCreateAppData(accessToken);
      driveFileId = driveRes.fileId;
      driveModifiedTime = driveRes.modifiedTime;
      state = normalizeState(driveRes.data);

      saveLocalCache(profile, state);
      saveSession();
      enterAppShell(profile);
      updateDriveStatus('synced');

      showToast(
        driveRes.created
          ? `✓ Swagat hai ${profile.name}! Drive mein nayi backup file ban gayi.`
          : `✓ Swagat hai ${profile.name}! Google Drive se data load ho gaya.`
      );
    } catch (err) {
      showAuthGate(err.message || 'Google Drive se connect nahi ho paya.');
    } finally {
      loginBtn.disabled = false;
      loginText.textContent = 'Continue with Google';
    }
  }

  function startGoogleOAuth(promptMode = 'select_account') {
    $('authError').classList.add('hidden');
    if (!googleClientId) {
      $('authConfigNotice').classList.remove('hidden');
      $('authError').textContent =
        'GOOGLE_CLIENT_ID configured nahi hai. Server environment mein GOOGLE_CLIENT_ID set karein.';
      $('authError').classList.remove('hidden');
      return;
    }

    if (!window.google || !window.google.accounts || !window.google.accounts.oauth2) {
      $('authError').textContent =
        'Google Sign-In script load ho rahi hai ya internet offline hai. 2 second baad dubara try karein.';
      $('authError').classList.remove('hidden');
      return;
    }

    const loginBtn = $('btnGoogleLogin');
    const loginText = $('btnGoogleLoginText');
    loginBtn.disabled = true;
    loginText.textContent = 'Google account khul raha hai...';

    tokenClient = window.google.accounts.oauth2.initTokenClient({
      client_id: googleClientId,
      scope: GOOGLE_SCOPES,
      callback: (resp) => {
        if (resp && resp.error) {
          loginBtn.disabled = false;
          loginText.textContent = 'Continue with Google';
          showAuthGate(`Google login cancel ya fail hua: ${resp.error}`);
          return;
        }
        if (resp && resp.access_token) {
          completeGoogleLogin(resp);
        } else {
          loginBtn.disabled = false;
          loginText.textContent = 'Continue with Google';
        }
      },
      error_callback: () => {
        loginBtn.disabled = false;
        loginText.textContent = 'Continue with Google';
        showAuthGate('Google popup block ho gaya ya band ho gaya. Kripya dubara try karein.');
      },
    });

    tokenClient.requestAccessToken({ prompt: promptMode });
  }

  async function restoreSessionOnBoot() {
    try {
      const res = await fetch('/api/config', { cache: 'no-store' });
      const cfg = await res.json().catch(() => ({}));
      googleClientId = String(cfg.googleClientId || '').trim();
    } catch {
      googleClientId = '';
    }

    const stored = loadStoredSession();
    if (
      stored &&
      stored.accessToken &&
      stored.user &&
      Number(stored.expiresAt || 0) > Date.now() + 60000
    ) {
      accessToken = stored.accessToken;
      tokenExpiresAt = Number(stored.expiresAt);
      driveFileId = stored.driveFileId || '';
      driveModifiedTime = stored.driveModifiedTime || '';

      const cached = readLocalCache(stored.user);
      if (cached) state = cached;
      enterAppShell(stored.user);
      updateDriveStatus('syncing');

      try {
        const driveRes = await loadOrCreateAppData(accessToken);
        driveFileId = driveRes.fileId;
        driveModifiedTime = driveRes.modifiedTime;
        state = normalizeState(driveRes.data);
        saveLocalCache(stored.user, state);
        saveSession();
        renderAll();
        updateDriveStatus('synced');
      } catch (err) {
        if (err instanceof DriveAuthError) {
          clearStoredSession();
          showAuthGate('Google session expire ho gayi hai. Kripya dubara Continue with Google karein.');
        } else {
          updateDriveStatus('error', err.message);
        }
      }
      return;
    }

    showAuthGate();
  }

  // --- Navigation & Drawer ---

  function navigateTo(pageName) {
    activePage = pageName;
    document.querySelectorAll('[data-nav]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.nav === pageName);
    });
    document.querySelectorAll('.page-view').forEach((view) => {
      view.classList.toggle('active', view.id === `page-${pageName}`);
    });
    window.scrollTo({ top: 0, behavior: 'instant' });
  }

  function openMoreSheet() {
    $('moreSheet').classList.remove('hidden');
    $('btnMoreMenu').setAttribute('aria-expanded', 'true');
  }

  function closeMoreSheet() {
    $('moreSheet').classList.add('hidden');
    $('btnMoreMenu').setAttribute('aria-expanded', 'false');
  }

  function openFullPage(id) {
    $(id).classList.remove('hidden');
  }

  function closeFullPage(id) {
    $(id).classList.add('hidden');
  }

  function openModal(id) {
    $(id).classList.remove('hidden');
  }
  function closeModal(id) {
    $(id).classList.add('hidden');
  }

  // --- Rendering ---

  function applyLanguage() {
    const dict = I18N[currentLang] || I18N.hinglish;
    document.querySelectorAll('[data-i18n]').forEach((el) => {
      const key = el.getAttribute('data-i18n');
      if (dict[key]) el.textContent = dict[key];
    });
    $('sheetLangValue').textContent =
      currentLang === 'hinglish'
        ? 'Hinglish (tap for English)'
        : 'English (tap for Hinglish)';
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

  function renderHome() {
    const today = todayStr();
    let totalQty = 0;
    let totalBuyVal = 0;
    let totalSellVal = 0;
    const lowItems = [];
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
    $('kpiPotentialSale').textContent = `Bikri: ${fmtMoney(totalSellVal)}`;
    $('kpiTodayIn').textContent = `+${fmtNum(todayIn)} Aaya`;
    $('kpiTodayOut').textContent = `−${fmtNum(todayOut)} Bika`;
    $('kpiTodaySales').textContent = `Bikri: ${fmtMoney(todaySaleAmt)}`;

    $('kpiLowCount').textContent = lowItems.length;
    const kpiAlertCard = $('btnKpiLowStock');
    if (lowItems.length > 0) {
      kpiAlertCard.classList.add('has-alerts');
      $('kpiLowMeta').textContent = `${zeroCount} khatam, ${lowItems.length - zeroCount} kam`;
    } else {
      kpiAlertCard.classList.remove('has-alerts');
      $('kpiLowMeta').textContent = 'Sab OK hai';
    }

    const banner = $('lowStockBanner');
    if (lowItems.length === 0) {
      banner.classList.add('hidden');
    } else {
      banner.classList.remove('hidden');
      $('lowStockBannerTitle').textContent = `${lowItems.length} item(s) kam ya khatam ho rahe hain!`;
      $('lowStockChips').innerHTML = lowItems
        .slice(0, 6)
        .map(
          (it) => `
          <span class="alert-chip">
            <strong>${esc(it.name)}</strong>: ${fmtNum(it.stock)} ${esc(it.unit)}
            <button type="button" data-quick-in="${esc(it.id)}">+ Aaya</button>
          </span>`
        )
        .join('');
    }

    const hasItems = state.items.length > 0;
    $('homeEmptyState').classList.toggle('hidden', hasItems);

    const recent = state.transactions.slice(0, 5);
    const recentCard = $('homeRecentCard');
    if (!hasItems || recent.length === 0) {
      recentCard.classList.add('hidden');
    } else {
      recentCard.classList.remove('hidden');
      $('homeRecentList').innerHTML = recent
        .map((t) => {
          const isIn = t.type === 'IN';
          return `
            <div class="recent-row">
              <div class="recent-left">
                <div class="recent-item">${esc(t.itemName)}</div>
                <div class="recent-meta">${esc(t.date)}${t.party ? ` · ${esc(t.party)}` : ''}</div>
              </div>
              <div class="recent-right">
                <div class="${isIn ? 'text-in' : 'text-out'}" style="font-weight:800; font-size:0.88rem;">
                  ${isIn ? '+' : '−'}${fmtNum(t.qty)} ${esc(t.unit)}
                </div>
                <div class="recent-meta">${fmtMoney(t.total)}</div>
              </div>
            </div>`;
        })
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

  function renderStockPage() {
    const hasItems = state.items.length > 0;
    $('stockTableWrap').classList.toggle('hidden', !hasItems);
    $('stockCardsList').classList.toggle('hidden', !hasItems);
    $('stockEmptyState').classList.toggle('hidden', hasItems);
    if (!hasItems) return;

    const query = $('stockSearch').value.trim().toLowerCase();
    const catFilter = $('stockCategoryFilter').value;
    const statusFilter = $('stockStatusFilter').value;
    const sortMode = $('stockSort').value;

    const list = state.items.filter((it) => {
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
      if (sortMode === 'valueDesc') return b.stock * b.buyPrice - a.stock * a.buyPrice;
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
      $('stockCardsList').innerHTML = `<div class="m-empty-card">Koi matching item nahi mila.</div>`;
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
              <div class="item-meta">${esc(it.category)}${it.sku ? ` · SKU: ${esc(it.sku)}` : ''}</div>
            </td>
            <td><span class="location-tag">${esc(it.location || 'Main Godown')}</span></td>
            <td class="num text-in"><strong>+${fmtNum(totals.totalIn)}</strong> ${esc(it.unit)}</td>
            <td class="num text-out"><strong>−${fmtNum(totals.totalOut)}</strong> ${esc(it.unit)}</td>
            <td class="num">
              <span class="stock-badge ${badgeCls}">${fmtNum(it.stock)} ${esc(it.unit)}</span>
              <div class="item-meta">${esc(statusNote)}</div>
            </td>
            <td class="num">
              <div>Kharid: ${fmtMoney(it.buyPrice)}</div>
              <div class="item-meta">Bikri: ${fmtMoney(it.sellPrice)}</div>
            </td>
            <td class="num"><strong>${fmtMoney(stockVal)}</strong></td>
            <td class="actions-col">
              <div class="row-actions">
                <button class="icon-btn in" type="button" data-quick-in="${esc(it.id)}">+ Aaya</button>
                <button class="icon-btn out" type="button" data-quick-out="${esc(it.id)}">− Bika</button>
                <button class="icon-btn" type="button" data-view-ledger="${esc(it.id)}" title="Hisaab">📒</button>
                <button class="icon-btn" type="button" data-edit-item="${esc(it.id)}" title="Edit">✏️</button>
                <button class="icon-btn del" type="button" data-delete-item="${esc(it.id)}" title="Delete">🗑</button>
              </div>
            </td>
          </tr>`;
      })
      .join('');

    // Mobile Clean Item Cards
    $('stockCardsList').innerHTML = list
      .map((it) => {
        const totals = getItemTotals(it.id);
        let badgeCls = 'stock-ok';
        let rowCls = '';
        if (it.stock <= 0) {
          badgeCls = 'stock-zero';
          rowCls = 'row-out';
        } else if (it.stock <= it.minStock) {
          badgeCls = 'stock-low';
          rowCls = 'row-low';
        }

        return `
          <article class="m-card ${rowCls}">
            <div class="m-card-top">
              <div>
                <div class="m-card-title">${esc(it.name)}</div>
                <div class="m-card-sub">
                  <span class="location-tag">${esc(it.location || 'Main Godown')}</span>
                  ${it.category ? ` · ${esc(it.category)}` : ''}
                </div>
              </div>
              <span class="stock-badge ${badgeCls}">${fmtNum(it.stock)} ${esc(it.unit)}</span>
            </div>

            <div class="m-card-stats">
              <div>
                <div class="m-stat-label">Total Aaya</div>
                <div class="m-stat-val text-in">+${fmtNum(totals.totalIn)} ${esc(it.unit)}</div>
              </div>
              <div>
                <div class="m-stat-label">Total Bika</div>
                <div class="m-stat-val text-out">−${fmtNum(totals.totalOut)} ${esc(it.unit)}</div>
              </div>
              <div>
                <div class="m-stat-label">Kharid / Bikri</div>
                <div class="m-stat-val">${fmtMoney(it.buyPrice)} / ${fmtMoney(it.sellPrice)}</div>
              </div>
            </div>

            <div class="m-card-actions">
              <div class="m-card-actions-left">
                <button class="icon-btn in" type="button" data-quick-in="${esc(it.id)}">+ Aaya</button>
                <button class="icon-btn out" type="button" data-quick-out="${esc(it.id)}">− Bika</button>
              </div>
              <div class="m-card-actions-right">
                <button class="icon-btn" type="button" data-view-ledger="${esc(it.id)}" title="Hisaab">📒</button>
                <button class="icon-btn" type="button" data-edit-item="${esc(it.id)}" title="Edit">✏️</button>
                <button class="icon-btn del" type="button" data-delete-item="${esc(it.id)}" title="Delete">🗑</button>
              </div>
            </div>
          </article>`;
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

  function renderLedgerPage() {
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
      $('ledgerCardsList').innerHTML = '';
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
              <button class="icon-btn del" type="button" data-delete-txn="${esc(t.id)}">Undo</button>
            </td>
          </tr>`;
      })
      .join('');

    $('ledgerCardsList').innerHTML = rows
      .map((t) => {
        const isIn = t.type === 'IN';
        return `
          <article class="m-card">
            <div class="m-card-top">
              <div>
                <div class="m-card-title">${esc(t.itemName)}</div>
                <div class="m-card-sub">${esc(t.date)}${t.party ? ` · ${esc(t.party)}` : ''}</div>
              </div>
              <span class="pill ${isIn ? 'pill-in' : 'pill-out'}">
                ${isIn ? '+' : '−'}${fmtNum(t.qty)} ${esc(t.unit)}
              </span>
            </div>

            <div class="m-card-stats">
              <div>
                <div class="m-stat-label">Amount</div>
                <div class="m-stat-val">${fmtMoney(t.total)}</div>
              </div>
              <div>
                <div class="m-stat-label">Rate</div>
                <div class="m-stat-val">${fmtMoney(t.rate)}/${esc(t.unit)}</div>
              </div>
              <div>
                <div class="m-stat-label">Stock Balance</div>
                <div class="m-stat-val">${fmtNum(t.beforeStock)} → ${fmtNum(t.afterStock)}</div>
              </div>
            </div>

            <div class="m-card-actions">
              <span class="m-card-sub">${esc(t.note || '—')}</span>
              <button class="icon-btn del" type="button" data-delete-txn="${esc(t.id)}">Undo</button>
            </div>
          </article>`;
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

  function renderReportPage() {
    const startDate = getPeriodStartDate(reportPeriod);
    if (state.items.length === 0) {
      $('reportTableBody').innerHTML = `
        <tr><td colspan="8" style="text-align:center; padding: 28px; color: var(--text-muted);">
          Report dekhne ke liye pehle items add karein.
        </td></tr>`;
      $('reportCardsList').innerHTML = `<div class="m-empty-card">Report dekhne ke liye pehle items add karein.</div>`;
      return;
    }

    const rowsData = state.items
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

        return { it, pInQty, pOutQty, pInAmt, pOutAmt, badge };
      });

    $('reportTableBody').innerHTML = rowsData
      .map(
        ({ it, pInQty, pOutQty, pInAmt, pOutAmt, badge }) => `
          <tr>
            <td><strong>${esc(it.name)}</strong></td>
            <td><span class="location-tag">${esc(it.location)}</span></td>
            <td class="num text-in"><strong>+${fmtNum(pInQty)}</strong> ${esc(it.unit)}</td>
            <td class="num text-out"><strong>−${fmtNum(pOutQty)}</strong> ${esc(it.unit)}</td>
            <td class="num">${fmtMoney(pInAmt)}</td>
            <td class="num">${fmtMoney(pOutAmt)}</td>
            <td class="num"><strong>${fmtNum(it.stock)} ${esc(it.unit)}</strong></td>
            <td>${badge}</td>
          </tr>`
      )
      .join('');

    $('reportCardsList').innerHTML = rowsData
      .map(
        ({ it, pInQty, pOutQty, pInAmt, pOutAmt, badge }) => `
          <article class="m-card">
            <div class="m-card-top">
              <div>
                <div class="m-card-title">${esc(it.name)}</div>
                <div class="m-card-sub"><span class="location-tag">${esc(it.location)}</span></div>
              </div>
              ${badge}
            </div>
            <div class="m-card-stats">
              <div>
                <div class="m-stat-label">Period Aaya</div>
                <div class="m-stat-val text-in">+${fmtNum(pInQty)} ${esc(it.unit)}</div>
                <div class="m-stat-label">${fmtMoney(pInAmt)}</div>
              </div>
              <div>
                <div class="m-stat-label">Period Bika</div>
                <div class="m-stat-val text-out">−${fmtNum(pOutQty)} ${esc(it.unit)}</div>
                <div class="m-stat-label">${fmtMoney(pOutAmt)}</div>
              </div>
              <div>
                <div class="m-stat-label">Godown Stock</div>
                <div class="m-stat-val">${fmtNum(it.stock)} ${esc(it.unit)}</div>
              </div>
            </div>
          </article>`
      )
      .join('');
  }

  function renderAll() {
    applyLanguage();
    renderHome();
    populateFilters();
    renderStockPage();
    renderLedgerPage();
    renderReportPage();
  }

  // --- Dedicated Full-Screen Action Pages ---

  function setTxnType(type) {
    txnModalType = type;
    const isIn = type === 'IN';
    $('switchIn').className = `type-btn${isIn ? ' active-in' : ''}`;
    $('switchOut').className = `type-btn${!isIn ? ' active-out' : ''}`;
    $('txnModalTitle').textContent = isIn
      ? 'Maal Aaya (Stock In)'
      : 'Maal Bika (Stock Out)';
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
    $('txnItemHint').textContent = `Godown mein abhi: ${fmtNum(item.stock)} ${item.unit} | Jagah: ${item.location}`;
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

  function openTxnPage(type = 'IN', preselectItemId = '') {
    if (state.items.length === 0) {
      showToast('Pehle kam se kam ek item add karein!', true);
      openItemPage();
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

    $('txnForm').reset();
    if (preselectItemId && state.items.some((i) => i.id === preselectItemId)) {
      select.value = preselectItemId;
    }
    $('txnDate').value = todayStr();
    $('txnRate').dataset.autoSet = 'auto';
    $('txnError').classList.add('hidden');

    setTxnType(type);
    openFullPage('txnPage');
    setTimeout(() => $('txnQty').focus(), 40);
  }

  function openItemPage(item = null) {
    $('itemForm').reset();
    $('itemError').classList.add('hidden');
    if (item) {
      $('editItemId').value = item.id;
      $('itemModalTitle').textContent = `Edit Item: ${item.name}`;
      $('itemSubmitBtn').textContent = 'Update Item';
      $('itemName').value = item.name;
      $('itemUnit').value = item.unit || 'Pcs';
      $('itemCategory').value = item.category || 'General';
      $('itemMinStock').value = item.minStock > 0 ? item.minStock : '';
      $('itemBuyPrice').value = item.buyPrice > 0 ? item.buyPrice : '';
      $('itemSellPrice').value = item.sellPrice > 0 ? item.sellPrice : '';
      $('itemLocation').value = item.location || 'Main Godown';
      $('itemSku').value = item.sku || '';
      $('openingStockGroup').classList.add('hidden');
    } else {
      $('editItemId').value = '';
      $('itemModalTitle').textContent = 'Naya Item Add Karein';
      $('itemSubmitBtn').textContent = 'Save Item';
      $('itemMinStock').value = '';
      $('itemOpeningStock').value = '';
      $('itemBuyPrice').value = '';
      $('itemSellPrice').value = '';
      $('itemLocation').value = 'Main Godown';
      $('openingStockGroup').classList.remove('hidden');
    }
    openFullPage('itemPage');
    setTimeout(() => $('itemName').focus(), 40);
  }

  function askConfirm(title, message, onOk) {
    $('confirmTitle').textContent = title;
    $('confirmMessage').textContent = message;
    confirmCallback = onOk;
    openModal('confirmModal');
  }

  async function openPhoneSyncModal() {
    closeMoreSheet();
    openModal('syncModal');
    const listEl = $('lanUrlList');
    listEl.innerHTML = `
      <div class="lan-url-item">
        <code>${esc(window.location.origin)}</code>
        <button type="button" class="btn btn-sm btn-primary" data-copy-url="${esc(window.location.origin)}">Copy</button>
      </div>`;
    try {
      const res = await fetch('/api/network');
      const info = await res.json();
      if (info.urls && info.urls.length) {
        listEl.innerHTML = info.urls
          .map(
            (u) => `
            <div class="lan-url-item">
              <code>${esc(u)}</code>
              <button type="button" class="btn btn-sm btn-primary" data-copy-url="${esc(u)}">Copy</button>
            </div>`
          )
          .join('');
      }
    } catch {}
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
    closeMoreSheet();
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
    closeMoreSheet();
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

  // --- Event Wiring ---

  function bindEvents() {
    $('btnGoogleLogin').addEventListener('click', () => startGoogleOAuth('select_account'));

    $('headerDriveStatus').addEventListener('click', () => {
      if ($('headerDriveStatus').classList.contains('error')) {
        if (!accessToken || Date.now() > tokenExpiresAt - 30000) {
          startGoogleOAuth('');
        } else {
          syncQueue.enqueue(state).catch(() => {});
        }
      } else {
        syncFromDriveIfChanged();
      }
    });

    // More drawer / bottom sheet
    $('btnMoreMenu').addEventListener('click', openMoreSheet);
    $('btnCloseMoreSheet').addEventListener('click', closeMoreSheet);
    $('moreSheet').addEventListener('click', (e) => {
      if (e.target === $('moreSheet')) closeMoreSheet();
    });

    $('btnLogout').addEventListener('click', () => {
      const tokenToRevoke = accessToken;
      clearStoredSession();
      showAuthGate();
      if (
        tokenToRevoke &&
        window.google &&
        window.google.accounts &&
        window.google.accounts.oauth2
      ) {
        try {
          window.google.accounts.oauth2.revoke(tokenToRevoke, () => {});
        } catch {}
      }
      showToast('Logout ho gaya.');
    });

    $('btnInstallApp').addEventListener('click', triggerInstallPrompt);
    $('btnAuthInstall').addEventListener('click', triggerInstallPrompt);
    $('btnPhoneSync').addEventListener('click', openPhoneSyncModal);

    // Navigation (Sidebar + Bottom Nav)
    document.querySelectorAll('[data-nav]').forEach((btn) => {
      btn.addEventListener('click', () => navigateTo(btn.dataset.nav));
    });
    $('btnViewAllLedger').addEventListener('click', () => navigateTo('ledger'));

    // Quick Actions (Home, Sidebar, Stock header, Empty states)
    $('btnQuickIn').addEventListener('click', () => openTxnPage('IN'));
    $('btnQuickOut').addEventListener('click', () => openTxnPage('OUT'));
    $('btnAddItem').addEventListener('click', () => openItemPage());
    $('btnSidebarIn').addEventListener('click', () => openTxnPage('IN'));
    $('btnSidebarOut').addEventListener('click', () => openTxnPage('OUT'));
    $('btnSidebarItem').addEventListener('click', () => openItemPage());
    $('btnStockAddItem').addEventListener('click', () => openItemPage());
    $('btnEmptyAddItem').addEventListener('click', () => openItemPage());
    $('btnHomeEmptyAdd').addEventListener('click', () => openItemPage());

    // Dedicated full-screen page back buttons
    $('btnCloseTxnPage').addEventListener('click', () => closeFullPage('txnPage'));
    $('btnCloseItemPage').addEventListener('click', () => closeFullPage('itemPage'));
    document.querySelectorAll('[data-close-page]').forEach((btn) => {
      btn.addEventListener('click', () => closeFullPage(btn.dataset.closePage));
    });

    // Demo Data
    const seedHandler = () => {
      closeMoreSheet();
      commitStateMutation(createDemoData());
      showToast('Sample godown data load ho gaya!');
    };
    $('btnEmptyLoadDemo').addEventListener('click', seedHandler);
    $('btnHomeEmptyDemo').addEventListener('click', seedHandler);
    $('btnLoadDemo').addEventListener('click', () => {
      closeMoreSheet();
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
      closeMoreSheet();
    });

    $('btnExportStockCsv').addEventListener('click', exportStockCsv);
    $('btnExportLedgerCsv').addEventListener('click', exportLedgerCsv);
    $('btnReportCsv').addEventListener('click', exportStockCsv);
    $('btnPrintStock').addEventListener('click', () => {
      closeMoreSheet();
      window.print();
    });
    $('btnReportPrint').addEventListener('click', () => window.print());

    $('btnBackupJson').addEventListener('click', () => {
      closeMoreSheet();
      downloadFile(
        `godown-backup-${todayStr()}.json`,
        JSON.stringify(state, null, 2),
        'application/json'
      );
      showToast('Backup JSON download ho gaya!');
    });

    $('btnRestoreJson').addEventListener('click', () => {
      closeMoreSheet();
      $('restoreFileInput').click();
    });
    $('restoreFileInput').addEventListener('change', async (e) => {
      const file = e.target.files[0];
      if (!file) return;
      try {
        const text = await file.text();
        const parsed = JSON.parse(text);
        const nextState = sanitizeImportPayload(parsed);
        commitStateMutation(nextState);
        showToast('Backup restore ho gaya aur Google Drive mein sync ho raha hai!');
      } catch (err) {
        showToast('Backup restore fail: ' + err.message, true);
      } finally {
        e.target.value = '';
      }
    });

    $('btnResetAll').addEventListener('click', () => {
      closeMoreSheet();
      askConfirm(
        'Sabhi Data Clear Karein?',
        'Saare items aur hisaab delete ho jayenge. Pehle JSON backup lena achha rahega!',
        () => {
          commitStateMutation({ items: [], transactions: [], updatedAt: new Date().toISOString() });
          showToast('Saara data clear ho gaya.');
        }
      );
    });

    // Low stock shortcuts
    const showLowOnly = () => {
      navigateTo('stock');
      $('stockStatusFilter').value = 'LOW';
      renderStockPage();
    };
    $('btnKpiLowStock').addEventListener('click', showLowOnly);
    $('btnShowOnlyLow').addEventListener('click', showLowOnly);

    // Stock filters
    ['stockSearch', 'stockCategoryFilter', 'stockStatusFilter', 'stockSort'].forEach((id) => {
      $(id).addEventListener('input', renderStockPage);
      $(id).addEventListener('change', renderStockPage);
    });

    // Ledger filters
    [
      'ledgerSearch',
      'ledgerTypeFilter',
      'ledgerItemFilter',
      'ledgerFromDate',
      'ledgerToDate',
    ].forEach((id) => {
      $(id).addEventListener('input', renderLedgerPage);
      $(id).addEventListener('change', renderLedgerPage);
    });
    $('btnClearLedgerFilters').addEventListener('click', () => {
      $('ledgerSearch').value = '';
      $('ledgerTypeFilter').value = 'ALL';
      $('ledgerItemFilter').value = 'ALL';
      $('ledgerFromDate').value = '';
      $('ledgerToDate').value = '';
      renderLedgerPage();
    });

    // Report period buttons
    document.querySelectorAll('.period-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        document
          .querySelectorAll('.period-btn')
          .forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        reportPeriod = btn.dataset.period;
        renderReportPage();
      });
    });

    // Delegated clicks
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
        openTxnPage('IN', inBtn.dataset.quickIn);
        return;
      }

      const outBtn = e.target.closest('[data-quick-out]');
      if (outBtn) {
        openTxnPage('OUT', outBtn.dataset.quickOut);
        return;
      }

      const ledgerBtn = e.target.closest('[data-view-ledger]');
      if (ledgerBtn) {
        $('ledgerItemFilter').value = ledgerBtn.dataset.viewLedger;
        navigateTo('ledger');
        renderLedgerPage();
        return;
      }

      const editBtn = e.target.closest('[data-edit-item]');
      if (editBtn) {
        const item = state.items.find((i) => i.id === editBtn.dataset.editItem);
        if (item) openItemPage(item);
        return;
      }

      const delItemBtn = e.target.closest('[data-delete-item]');
      if (delItemBtn) {
        const item = state.items.find((i) => i.id === delItemBtn.dataset.deleteItem);
        if (!item) return;
        askConfirm(
          'Item Delete Karein?',
          `"${item.name}" aur iski saari entries delete ho jayengi. Kya aap pakka delete karna chahte hain?`,
          () => {
            const res = deleteItemFromState(state, item.id);
            commitStateMutation(res.state);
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
          () => {
            try {
              const res = deleteTransactionFromState(state, txn.id);
              commitStateMutation(res.state);
              showToast('Entry undo ho gayi aur stock update ho gaya!');
            } catch (err) {
              showToast(err.message, true);
            }
          }
        );
      }
    });

    // Modal backdrop & Escape
    document.querySelectorAll('.modal-backdrop').forEach((backdrop) => {
      backdrop.addEventListener('click', (e) => {
        if (e.target === backdrop) backdrop.classList.add('hidden');
      });
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        document.querySelectorAll('.modal-backdrop').forEach((b) => b.classList.add('hidden'));
        closeMoreSheet();
        closeFullPage('txnPage');
        closeFullPage('itemPage');
      }
    });

    $('confirmOkBtn').addEventListener('click', async () => {
      closeModal('confirmModal');
      if (typeof confirmCallback === 'function') {
        const fn = confirmCallback;
        confirmCallback = null;
        await fn();
      }
    });

    // Txn page controls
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

    $('txnForm').addEventListener('submit', (e) => {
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
        const res = recordTransactionInState(state, payload);
        closeFullPage('txnPage');
        commitStateMutation(res.state);
        const verb = txnModalType === 'IN' ? 'godown mein add hua' : 'bik gaya';
        showToast(
          `✓ ${fmtNum(res.transaction.qty)} ${res.transaction.unit} ${res.transaction.itemName} ${verb}!`
        );
      } catch (err) {
        $('txnError').textContent = err.message;
        $('txnError').classList.remove('hidden');
      }
    });

    // Item page submit
    $('itemForm').addEventListener('submit', (e) => {
      e.preventDefault();
      $('itemError').classList.add('hidden');
      const editId = $('editItemId').value;
      const minRaw = $('itemMinStock').value.trim();
      const buyRaw = $('itemBuyPrice').value.trim();
      const sellRaw = $('itemSellPrice').value.trim();
      const openRaw = $('itemOpeningStock').value.trim();

      const payload = {
        name: $('itemName').value.trim(),
        unit: $('itemUnit').value,
        category: $('itemCategory').value.trim() || 'General',
        minStock: minRaw === '' ? (editId ? 0 : 5) : Number(minRaw),
        buyPrice: buyRaw === '' ? 0 : Number(buyRaw),
        sellPrice: sellRaw === '' ? 0 : Number(sellRaw),
        location: $('itemLocation').value.trim() || 'Main Godown',
        sku: $('itemSku').value.trim(),
      };
      if (!editId) {
        payload.openingStock = openRaw === '' ? 0 : Number(openRaw);
      }

      try {
        if (editId) {
          const res = updateItemInState(state, editId, payload);
          commitStateMutation(res.state);
          showToast(`✓ "${payload.name}" update ho gaya!`);
        } else {
          const res = addItemToState(state, payload);
          commitStateMutation(res.state);
          showToast(`✓ "${payload.name}" add ho gaya!`);
        }
        closeFullPage('itemPage');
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

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      syncFromDriveIfChanged();
    }
  });

  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('/sw.js').catch(() => {});
    });
  }

  bindEvents();
  updateInstallButtons();
  restoreSessionOnBoot();
})();

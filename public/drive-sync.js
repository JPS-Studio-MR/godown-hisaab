(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.DriveSync = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  const DATA_FILE_NAME = 'godown_hisaab_data.json';
  const DRIVE_APPDATA_SCOPE = 'https://www.googleapis.com/auth/drive.appdata';
  const GOOGLE_SCOPES = [
    DRIVE_APPDATA_SCOPE,
    'https://www.googleapis.com/auth/userinfo.profile',
    'https://www.googleapis.com/auth/userinfo.email',
  ].join(' ');

  class DriveAuthError extends Error {
    constructor(message, status = 401) {
      super(message);
      this.status = status;
    }
  }

  async function driveFetchJson(url, accessToken, options = {}, fetchFn = fetch) {
    const res = await fetchFn(url, {
      ...options,
      headers: {
        Authorization: `Bearer ${accessToken}`,
        ...(options.headers || {}),
      },
    });

    if (res.status === 401) {
      throw new DriveAuthError('Google Drive session expire ho gayi hai. Kripya dubara Continue with Google karein.', 401);
    }

    const text = await res.text();
    let parsed = null;
    try {
      parsed = text ? JSON.parse(text) : {};
    } catch {
      parsed = { raw: text };
    }

    if (!res.ok) {
      const msg =
        parsed?.error?.message ||
        parsed?.error_description ||
        `Google Drive error (${res.status})`;
      throw new Error(msg);
    }

    return parsed;
  }

  async function fetchGoogleUserProfile(accessToken, fetchFn = fetch) {
    const profile = await driveFetchJson(
      'https://www.googleapis.com/oauth2/v3/userinfo',
      accessToken,
      { method: 'GET' },
      fetchFn
    );
    return {
      sub: profile.sub || profile.email || '',
      name: profile.name || profile.email || 'Google User',
      email: profile.email || '',
      picture: profile.picture || '',
    };
  }

  async function findAppDataFile(accessToken, fetchFn = fetch) {
    const q = encodeURIComponent(
      `name='${DATA_FILE_NAME}' and trashed=false`
    );
    const url = `https://www.googleapis.com/drive/v3/files?spaces=appDataFolder&q=${q}&fields=files(id,name,modifiedTime)&orderBy=modifiedTime desc&pageSize=5`;
    const res = await driveFetchJson(url, accessToken, { method: 'GET' }, fetchFn);
    const files = Array.isArray(res.files) ? res.files : [];
    return files[0] || null;
  }

  function normalizeBusinessProfile(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const ownerName = String(raw.ownerName || raw.name || '').trim();
    const email = String(raw.email || '').trim();
    const shopName = String(raw.shopName || '').trim();
    const phone = String(raw.phone || '').trim();
    const address = String(raw.address || '').trim();
    const city = String(raw.city || '').trim();
    const businessType = String(raw.businessType || '').trim();
    const updatedAt = String(raw.updatedAt || raw.profileUpdatedAt || '').trim();
    if (!ownerName && !email && !shopName && !phone && !address && !city && !businessType) {
      return null;
    }
    return {
      ownerName,
      email,
      shopName,
      phone,
      address,
      city,
      businessType: businessType || (shopName || phone || address || city ? 'Wholesaler' : ''),
      updatedAt,
    };
  }

  function hasBusinessDetails(bp) {
    if (!bp || typeof bp !== 'object') return false;
    return Boolean(
      String(bp.shopName || '').trim() ||
        String(bp.phone || '').trim() ||
        String(bp.address || '').trim() ||
        String(bp.city || '').trim()
    );
  }

  function mergeBusinessProfiles(localProfile, remoteProfile) {
    const local = normalizeBusinessProfile(localProfile);
    const remote = normalizeBusinessProfile(remoteProfile);
    if (!local) return remote;
    if (!remote) return local;

    const localHasBiz = hasBusinessDetails(local);
    const remoteHasBiz = hasBusinessDetails(remote);

    let primary = local;
    let fallback = remote;
    if (remoteHasBiz && !localHasBiz) {
      primary = remote;
      fallback = local;
    } else if (remoteHasBiz && localHasBiz) {
      const localTs = Date.parse(local.updatedAt || '') || 0;
      const remoteTs = Date.parse(remote.updatedAt || '') || 0;
      if (remoteTs > localTs) {
        primary = remote;
        fallback = local;
      }
    }

    const pick = (a, b) => String(a || '').trim() || String(b || '').trim();
    const pTs = Date.parse(primary.updatedAt || '') || 0;
    const fTs = Date.parse(fallback.updatedAt || '') || 0;
    return {
      ownerName: pick(primary.ownerName, fallback.ownerName),
      email: pick(primary.email, fallback.email),
      shopName: pick(primary.shopName, fallback.shopName),
      phone: pick(primary.phone, fallback.phone),
      address: pick(primary.address, fallback.address),
      city: pick(primary.city, fallback.city),
      businessType: pick(primary.businessType, fallback.businessType) || 'Wholesaler',
      updatedAt: pTs >= fTs ? primary.updatedAt || fallback.updatedAt : fallback.updatedAt || primary.updatedAt,
    };
  }

  function normalizeCategoriesArray(list) {
    if (!Array.isArray(list)) return [];
    const seen = new Set();
    const out = [];
    for (const raw of list) {
      const clean = String(raw || '').trim();
      if (!clean) continue;
      const lower = clean.toLowerCase();
      if (seen.has(lower)) continue;
      seen.add(lower);
      out.push(clean);
    }
    return out;
  }

  function buildDrivePayload(data) {
    const payload = {
      items: Array.isArray(data?.items) ? data.items : [],
      transactions: Array.isArray(data?.transactions) ? data.transactions : [],
      customCategories: normalizeCategoriesArray(data?.customCategories),
      updatedAt: data?.updatedAt || new Date().toISOString(),
    };
    const bp = normalizeBusinessProfile(data?.businessProfile);
    if (bp) {
      payload.businessProfile = bp;
    }
    return payload;
  }

  async function downloadAppDataFile(accessToken, fileId, fetchFn = fetch) {
    const url = `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(
      fileId
    )}?alt=media`;
    const data = await driveFetchJson(url, accessToken, { method: 'GET' }, fetchFn);
    return {
      items: Array.isArray(data?.items) ? data.items : [],
      transactions: Array.isArray(data?.transactions) ? data.transactions : [],
      customCategories: normalizeCategoriesArray(data?.customCategories),
      businessProfile: normalizeBusinessProfile(data?.businessProfile),
      updatedAt: data?.updatedAt || new Date().toISOString(),
    };
  }

  async function createAppDataFile(accessToken, initialData, fetchFn = fetch) {
    const boundary = `godown_boundary_${Date.now()}`;
    const metadata = {
      name: DATA_FILE_NAME,
      parents: ['appDataFolder'],
      mimeType: 'application/json',
    };
    const payload = buildDrivePayload(initialData);

    const body =
      `--${boundary}\r\n` +
      `Content-Type: application/json; charset=UTF-8\r\n\r\n` +
      `${JSON.stringify(metadata)}\r\n` +
      `--${boundary}\r\n` +
      `Content-Type: application/json; charset=UTF-8\r\n\r\n` +
      `${JSON.stringify(payload)}\r\n` +
      `--${boundary}--`;

    return driveFetchJson(
      'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,modifiedTime',
      accessToken,
      {
        method: 'POST',
        headers: {
          'Content-Type': `multipart/related; boundary=${boundary}`,
        },
        body,
      },
      fetchFn
    );
  }

  async function updateAppDataFile(accessToken, fileId, data, fetchFn = fetch) {
    const payload = buildDrivePayload(data);
    return driveFetchJson(
      `https://www.googleapis.com/upload/drive/v3/files/${encodeURIComponent(
        fileId
      )}?uploadType=media&fields=id,name,modifiedTime`,
      accessToken,
      {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json; charset=UTF-8',
        },
        body: JSON.stringify(payload),
      },
      fetchFn
    );
  }

  async function loadOrCreateAppData(accessToken, fetchFn = fetch) {
    const existing = await findAppDataFile(accessToken, fetchFn);
    if (existing && existing.id) {
      const data = await downloadAppDataFile(accessToken, existing.id, fetchFn);
      return {
        fileId: existing.id,
        modifiedTime: existing.modifiedTime || '',
        data,
        created: false,
      };
    }

    const emptyData = {
      items: [],
      transactions: [],
      updatedAt: new Date().toISOString(),
    };
    const created = await createAppDataFile(accessToken, emptyData, fetchFn);
    return {
      fileId: created.id,
      modifiedTime: created.modifiedTime || '',
      data: emptyData,
      created: true,
    };
  }

  /**
   * Serializes background uploads so rapid edits always flush in order
   * and never overwrite newer local state with stale writes.
   */
  function createSyncQueue(saveFn, onStatus) {
    let inFlight = false;
    let latestSnapshot = null;
    let hasPending = false;

    async function flush() {
      if (inFlight || !hasPending) return;
      inFlight = true;
      if (onStatus) onStatus('syncing');

      try {
        while (hasPending) {
          const snap = latestSnapshot;
          hasPending = false;
          await saveFn(snap);
        }
        if (onStatus) onStatus('synced');
      } catch (err) {
        hasPending = false;
        if (onStatus) onStatus('error', err);
        throw err;
      } finally {
        inFlight = false;
      }
    }

    return {
      enqueue(snapshot) {
        latestSnapshot = snapshot;
        hasPending = true;
        return flush();
      },
      isSyncing() {
        return inFlight || hasPending;
      },
    };
  }

  /**
   * Executes a Drive API operation and transparently refreshes the access token
   * once if a 401 DriveAuthError occurs.
   */
  async function withAutoRefresh(getToken, refreshTokenFn, operation) {
    let token = getToken();
    try {
      return await operation(token);
    } catch (err) {
      if (err instanceof DriveAuthError && typeof refreshTokenFn === 'function') {
        const nextToken = await refreshTokenFn();
        if (nextToken) {
          return await operation(nextToken);
        }
      }
      throw err;
    }
  }

  /**
   * Debounces rapid state mutations (default 2000 ms) before invoking syncFn.
   */
  function createDebouncedSync(syncFn, delayMs = 2000) {
    let timer = null;
    let pendingPayload = null;

    function trigger(payload) {
      pendingPayload = payload;
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        timer = null;
        const snap = pendingPayload;
        pendingPayload = null;
        if (snap !== null) syncFn(snap);
      }, delayMs);
    }

    function flushNow() {
      if (timer) {
        clearTimeout(timer);
        timer = null;
      }
      if (pendingPayload !== null) {
        const snap = pendingPayload;
        pendingPayload = null;
        return syncFn(snap);
      }
      return Promise.resolve();
    }

    function cancel() {
      if (timer) {
        clearTimeout(timer);
        timer = null;
      }
      pendingPayload = null;
    }

    return { trigger, flushNow, cancel };
  }

  return {
    DATA_FILE_NAME,
    DRIVE_APPDATA_SCOPE,
    GOOGLE_SCOPES,
    DriveAuthError,
    fetchGoogleUserProfile,
    findAppDataFile,
    downloadAppDataFile,
    createAppDataFile,
    updateAppDataFile,
    loadOrCreateAppData,
    normalizeBusinessProfile,
    hasBusinessDetails,
    mergeBusinessProfiles,
    createSyncQueue,
    withAutoRefresh,
    createDebouncedSync,
  };
});

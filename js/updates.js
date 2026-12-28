// SPDX-License-Identifier: MIT
// P11.0 Smart Updates: multi-tab coordinated Service Worker updates with durable
// per-tab state preservation before reload. Never forces a reload on save failure,
// old clients without this listener, or when offline.

export const CACHE_PREFIX = 'map-poster-studio-world-';
export const UPDATE_CHANNEL = 'mps-updates-v1';
export const TAB_ID_KEY = 'mps:tab-id:v1';
export const TAB_SNAPSHOT_PREFIX = 'mps:tab-snapshot:v1:';
export const SNOOZE_KEY = 'mps:update-snooze:v1';
const STORAGE_PING_KEY = 'mps:update-bus:v1';

/** True only for caches owned by this app that do not match the active version. */
export function isOwnObsoleteCache(key, prefix = CACHE_PREFIX, activeVersion = '') {
  return typeof key === 'string' && key.startsWith(prefix) && key !== prefix + activeVersion;
}

/** Serialize a per-tab snapshot with schema tag and integrity timestamp. */
export function makeTabSnapshot(tabId, projectJson, meta = {}) {
  return JSON.stringify({
    v: 1,
    tabId: String(tabId || ''),
    savedAt: Date.now(),
    projectJson: String(projectJson || ''),
    meta: meta && typeof meta === 'object' ? meta : {},
  });
}

/** Parse and validate a per-tab snapshot string. Returns null on mismatch/damage. */
export function parseTabSnapshot(raw, expectedTabId) {
  if (!raw || typeof raw !== 'string') return null;
  try {
    const obj = JSON.parse(raw);
    if (!obj || obj.v !== 1 || typeof obj.projectJson !== 'string' || !obj.projectJson) return null;
    if (expectedTabId && obj.tabId !== expectedTabId) return null;
    return obj;
  } catch {
    return null;
  }
}

/** Build a stable per-tab ID preserved across reloads of the same tab. */
export function getTabId() {
  try {
    let id = sessionStorage.getItem(TAB_ID_KEY);
    if (!id) {
      id = (typeof crypto !== 'undefined' && crypto.randomUUID)
        ? crypto.randomUUID()
        : `tab-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
      sessionStorage.setItem(TAB_ID_KEY, id);
    }
    return id;
  } catch {
    return `tab-mem-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  }
}

/** Save this tab's state durably to localStorage (+ optional IndexedDB hook) and verify readback. */
export async function saveTabSnapshot(tabId, projectJson, meta = {}, idbSave = null) {
  const key = TAB_SNAPSHOT_PREFIX + tabId;
  const serialized = makeTabSnapshot(tabId, projectJson, meta);
  try {
    localStorage.setItem(key, serialized);
    const verify = localStorage.getItem(key);
    if (verify !== serialized) {
      return { ok: false, error: 'Snapshot verification failed.' };
    }
  } catch (err) {
    return { ok: false, error: err?.name === 'QuotaExceededError' ? 'Storage is full on this device.' : (err?.message || 'Storage unavailable.') };
  }
  if (typeof idbSave === 'function') {
    try { await idbSave(tabId, projectJson, meta); } catch { /* localStorage verified backup already succeeded */ }
  }
  return { ok: true, key };
}

/** Read a pending snapshot for this tab (does not delete until caller explicitly clears it). */
export function readTabSnapshot(tabId) {
  try {
    return parseTabSnapshot(localStorage.getItem(TAB_SNAPSHOT_PREFIX + tabId), tabId);
  } catch {
    return null;
  }
}

/** Clear this tab's pending snapshot after successful restoration into the editor. */
export function clearTabSnapshot(tabId) {
  try { localStorage.removeItem(TAB_SNAPSHOT_PREFIX + tabId); } catch { /* ignore */ }
}

/** Query a Service Worker instance for its VERSION constant via MessageChannel. */
export function querySwVersion(worker, timeoutMs = 1500) {
  return new Promise((resolve) => {
    if (!worker || typeof worker.postMessage !== 'function') return resolve(null);
    let done = false;
    const finish = (v) => { if (!done) { done = true; resolve(v); } };
    const timer = setTimeout(() => finish(null), timeoutMs);
    try {
      const ch = new MessageChannel();
      ch.port1.onmessage = (e) => {
        clearTimeout(timer);
        finish(e.data?.type === 'VERSION' ? e.data.version : null);
      };
      worker.postMessage({ type: 'GET_VERSION' }, [ch.port2]);
    } catch {
      clearTimeout(timer);
      finish(null);
    }
  });
}

/** Pure helper: decide whether an update should abort given collected ACKs. */
export function evaluatePrepareAcks(acks = []) {
  const failed = acks.filter((a) => !a || a.ok !== true);
  return {
    ok: failed.length === 0,
    failedCount: failed.length,
    ackCount: acks.length,
    reason: failed.length ? (failed[0]?.error || 'Another tab could not save its changes.') : '',
  };
}

/**
 * Mount Smart Updates in the browser.
 * Options:
 *   base: URL object of the app root (handles both / and /map-poster-studio-web/)
 *   getSnapshot: () => { projectJson, meta }
 *   saveSnapshotIdb?: async (tabId, projectJson, meta) => void
 *   onVersion?: (version) => void
 *   onStatus?: (msg) => void
 *   onBanner?: ({ show, version, waiting, busy, message }) => void
 */
export function initSmartUpdates({
  base,
  getSnapshot,
  saveSnapshotIdb = null,
  onVersion = () => {},
  onStatus = () => {},
  onBanner = () => {},
}) {
  const tabId = getTabId();
  let reg = null;
  let activeVersion = null;
  let waitingVersion = null;
  let updating = false;
  let reloading = false;
  const acksByReq = new Map();
  const approvedReqs = new Set();

  // Cross-tab bus: BroadcastChannel with localStorage event fallback
  let bc = null;
  try { if (typeof BroadcastChannel === 'function') bc = new BroadcastChannel(UPDATE_CHANNEL); } catch { bc = null; }

  const postBus = (msg) => {
    const packet = { ...msg, sender: tabId, ts: Date.now() };
    if (bc) {
      try { bc.postMessage(packet); } catch { /* ignore */ }
    } else {
      try {
        localStorage.setItem(STORAGE_PING_KEY, JSON.stringify({ ...packet, nonce: Math.random() }));
      } catch { /* ignore */ }
    }
  };

  const snoozedFor = (ver) => {
    try { return ver && sessionStorage.getItem(SNOOZE_KEY) === ver; } catch { return false; }
  };
  const setSnooze = (ver) => {
    try { if (ver) sessionStorage.setItem(SNOOZE_KEY, ver); else sessionStorage.removeItem(SNOOZE_KEY); } catch { /* ignore */ }
  };

  const showUpdateBanner = (ver) => {
    waitingVersion = ver || waitingVersion || 'new';
    if (snoozedFor(waitingVersion)) return;
    onBanner({ show: true, version: waitingVersion, activeVersion, busy: updating, message: '' });
  };

  const doReload = () => {
    if (reloading) return;
    reloading = true;
    location.reload();
  };

  const handleBus = async (msg) => {
    if (!msg || typeof msg !== 'object' || msg.sender === tabId) return;
    if (msg.type === 'UPDATE_AVAILABLE') {
      if (reg) reg.update().catch(() => {});
      showUpdateBanner(msg.version);
    } else if (msg.type === 'PREPARE_UPDATE' && msg.reqId) {
      try {
        const snap = getSnapshot();
        const res = await saveTabSnapshot(tabId, snap.projectJson, snap.meta, saveSnapshotIdb);
        if (res.ok) approvedReqs.add(msg.reqId);
        postBus({ type: 'PREPARE_ACK', reqId: msg.reqId, tabId, ok: res.ok, error: res.error || '' });
      } catch (err) {
        postBus({ type: 'PREPARE_ACK', reqId: msg.reqId, tabId, ok: false, error: err?.message || 'Save failed.' });
      }
    } else if (msg.type === 'PREPARE_ACK' && msg.reqId) {
      const list = acksByReq.get(msg.reqId);
      if (list) list.push(msg);
    } else if (msg.type === 'RELOAD_FOR_UPDATE' && msg.reqId) {
      if (approvedReqs.has(msg.reqId)) {
        doReload();
      }
    } else if (msg.type === 'UPDATE_ABORTED' && msg.reqId) {
      approvedReqs.delete(msg.reqId);
    }
  };

  if (bc) bc.addEventListener('message', (e) => { handleBus(e.data); });
  window.addEventListener('storage', (e) => {
    if (e.key === STORAGE_PING_KEY && e.newValue) {
      try { handleBus(JSON.parse(e.newValue)); } catch { /* ignore */ }
    }
  });

  const inspectWaiting = async (r) => {
    if (!r?.waiting) return;
    const ver = await querySwVersion(r.waiting);
    waitingVersion = ver || 'new';
    showUpdateBanner(waitingVersion);
    postBus({ type: 'UPDATE_AVAILABLE', version: waitingVersion });
  };

  const trackInstalling = (worker, r) => {
    if (!worker) return;
    worker.addEventListener('statechange', () => {
      if (worker.state === 'installed' && navigator.serviceWorker.controller) {
        inspectWaiting(r);
      }
    });
  };

  const checkForUpdates = async ({ manual = false } = {}) => {
    if (!('serviceWorker' in navigator)) {
      if (manual) onStatus('Offline updates are not supported in this browser.');
      return { status: 'unsupported' };
    }
    if (!navigator.onLine) {
      if (manual) onStatus('You appear to be offline. Your current version stays ready.');
      return { status: 'offline' };
    }
    try {
      if (!reg) reg = await navigator.serviceWorker.getRegistration(base.href);
      if (!reg) {
        if (manual) onStatus('No service worker registered yet.');
        return { status: 'none' };
      }
      if (manual) {
        setSnooze('');
        onStatus('Checking for updates…');
      }
      await reg.update();
      if (reg.waiting) {
        await inspectWaiting(reg);
        if (manual) onStatus('A new version is ready. Click Update now when you are ready.');
        return { status: 'available', version: waitingVersion };
      }
      if (reg.installing) {
        trackInstalling(reg.installing, reg);
        if (manual) onStatus('Downloading a new version in the background…');
        return { status: 'installing' };
      }
      if (manual) onStatus(`Up to date${activeVersion ? ` (${activeVersion})` : ''}.`);
      return { status: 'current', version: activeVersion };
    } catch (err) {
      console.warn('Update check failed:', err);
      if (manual) onStatus('Could not check for updates right now. Try again when online.');
      return { status: 'error' };
    }
  };

  const updateNow = async () => {
    if (updating) return;
    if (!reg?.waiting) {
      onBanner({ show: false, version: waitingVersion, activeVersion, busy: false, message: '' });
      return;
    }
    if (!navigator.onLine) {
      onBanner({ show: true, version: waitingVersion, activeVersion, busy: false, message: 'Cannot switch versions while offline. Your work is safe.' });
      return;
    }
    updating = true;
    onBanner({ show: true, version: waitingVersion, activeVersion, busy: true, message: 'Saving open tabs before updating…' });

    const reqId = `upd-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    // 1. Durably save and verify THIS tab first
    let ownSnap;
    try {
      ownSnap = getSnapshot();
    } catch (err) {
      updating = false;
      onBanner({ show: true, version: waitingVersion, activeVersion, busy: false, message: `Update cancelled: could not read current poster (${err?.message || 'error'}).` });
      return;
    }
    const ownSave = await saveTabSnapshot(tabId, ownSnap.projectJson, ownSnap.meta, saveSnapshotIdb);
    if (!ownSave.ok) {
      updating = false;
      onBanner({ show: true, version: waitingVersion, activeVersion, busy: false, message: `Update cancelled to protect your work: ${ownSave.error}` });
      return;
    }

    // 2. Ask all other open P11 tabs to save & verify their own state
    const acks = [];
    acksByReq.set(reqId, acks);
    postBus({ type: 'PREPARE_UPDATE', reqId });
    await new Promise((r) => setTimeout(r, 900));
    acksByReq.delete(reqId);

    const verdict = evaluatePrepareAcks(acks);
    if (!verdict.ok) {
      updating = false;
      postBus({ type: 'UPDATE_ABORTED', reqId });
      onBanner({ show: true, version: waitingVersion, activeVersion, busy: false, message: `Update cancelled to protect another tab: ${verdict.reason}` });
      return;
    }

    // 3. Activate waiting SW cleanly and reload only approved P11 tabs after controllerchange
    const onControllerChange = () => {
      navigator.serviceWorker.removeEventListener('controllerchange', onControllerChange);
      postBus({ type: 'RELOAD_FOR_UPDATE', reqId });
      doReload();
    };
    navigator.serviceWorker.addEventListener('controllerchange', onControllerChange);
    // Safety fallback if controllerchange already happened or doesn't fire within 4s
    setTimeout(() => {
      if (!reloading && reg?.active && !reg?.waiting) {
        postBus({ type: 'RELOAD_FOR_UPDATE', reqId });
        doReload();
      }
    }, 4000);
    reg.waiting.postMessage({ type: 'SKIP_WAITING' });
  };

  const dismiss = () => {
    setSnooze(waitingVersion);
    onBanner({ show: false, version: waitingVersion, activeVersion, busy: false, message: '' });
  };

  const register = async () => {
    if (!('serviceWorker' in navigator)) return null;
    try {
      reg = await navigator.serviceWorker.register(new URL('sw.js', base), { scope: base });
      reg.addEventListener('updatefound', () => trackInstalling(reg.installing, reg));
      if (reg.installing) trackInstalling(reg.installing, reg);
      if (reg.waiting) await inspectWaiting(reg);
      navigator.serviceWorker.addEventListener('message', (e) => {
        if (e.data?.type === 'ACTIVATED' && e.data.version) {
          activeVersion = e.data.version;
          onVersion(activeVersion);
        }
      });
      await navigator.serviceWorker.ready;
      const ctrl = navigator.serviceWorker.controller || reg.active;
      if (ctrl) {
        const v = await querySwVersion(ctrl);
        if (v) { activeVersion = v; onVersion(v); }
      }
      onStatus('Saved on this device. Warsaw now works without a connection; other places need one.');
      // Periodic + visibility update checks (only when online)
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible' && navigator.onLine) checkForUpdates({ manual: false });
      });
      setInterval(() => {
        if (navigator.onLine) checkForUpdates({ manual: false });
      }, 30 * 60 * 1000);
      return reg;
    } catch (err) {
      console.warn('Offline copy not available:', err);
      return null;
    }
  };

  return { tabId, register, checkForUpdates, updateNow, dismiss, getActiveVersion: () => activeVersion, getWaitingVersion: () => waitingVersion };
}

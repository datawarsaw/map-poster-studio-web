// SPDX-License-Identifier: MIT
// P11.1 My Studio: local-only IndexedDB project library with autosave, thumbnails,
// favorites, duplicate/rename/delete, revision history & restore, optimistic conflict
// detection, quota/availability errors, and validated ZIP backup/import.
import { archive, readZip } from './zip.js';

export const STUDIO_DB_NAME = 'cartographication-studio-v1';
export const STUDIO_DB_VERSION = 2;
export const LIBRARY_FORMAT = 'cartographication-library';
export const LIBRARY_VERSION = 2;
export const MAX_HISTORY_PER_PROJECT = 25;
export const MAX_LIBRARY_ZIP_BYTES = 40 * 1024 * 1024;

export class StudioError extends Error { name = 'StudioError'; }
export class StudioConflictError extends StudioError {
  name = 'StudioConflictError';
  constructor(message, latest) { super(message); this.latest = latest; }
}
export class StudioQuotaError extends StudioError { name = 'StudioQuotaError'; }
export class StudioUnavailableError extends StudioError { name = 'StudioUnavailableError'; }

const genId = (prefix = 'p') => (
  (typeof crypto !== 'undefined' && crypto.randomUUID)
    ? `${prefix}-${crypto.randomUUID()}`
    : `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`
);

const mapStorageError = (err) => {
  if (err instanceof StudioError) return err;
  const name = err?.name || '';
  if (name === 'QuotaExceededError') {
    return new StudioQuotaError('Browser storage is full. Export a ZIP backup and delete unused projects to free space.');
  }
  return new StudioError(err?.message || 'Could not access local project library.');
};

/** Wrap a raw IndexedDB database into a simple async KV/table backend. */
function openIdbBackend() {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      return reject(new StudioUnavailableError('IndexedDB is unavailable in this browser or private mode.'));
    }
    let req;
    try { req = indexedDB.open(STUDIO_DB_NAME, STUDIO_DB_VERSION); }
    catch (err) { return reject(new StudioUnavailableError(err?.message || 'Could not open local database.')); }

    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains('projects')) {
        db.createObjectStore('projects', { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains('history')) {
        const hs = db.createObjectStore('history', { keyPath: 'id' });
        hs.createIndex('byProject', 'projectId', { unique: false });
      }
      if (!db.objectStoreNames.contains('meta')) {
        db.createObjectStore('meta', { keyPath: 'key' });
      }
      if (!db.objectStoreNames.contains('tab_snapshots')) {
        db.createObjectStore('tab_snapshots', { keyPath: 'tabId' });
      }
      if (!db.objectStoreNames.contains('compositions')) {
        db.createObjectStore('compositions', { keyPath: 'id' });
      }
    };
    req.onerror = () => reject(mapStorageError(req.error));
    req.onblocked = () => reject(new StudioUnavailableError('Local database is busy in another tab.'));
    req.onsuccess = () => {
      const db = req.result;
      const run = (store, mode, fn) => new Promise((res, rej) => {
        try {
          const tx = db.transaction(store, mode);
          const os = tx.objectStore(store);
          const out = fn(os, tx);
          if (out && typeof out.onsuccess !== 'undefined') {
            out.onsuccess = () => res(out.result);
            out.onerror = () => rej(mapStorageError(out.error));
          } else {
            tx.oncomplete = () => res(out);
          }
          tx.onerror = () => rej(mapStorageError(tx.error));
          tx.onabort = () => rej(mapStorageError(tx.error || new Error('Transaction aborted.')));
        } catch (err) { rej(mapStorageError(err)); }
      });
      resolve({
        get: (store, key) => run(store, 'readonly', (os) => os.get(key)),
        getAll: (store) => run(store, 'readonly', (os) => os.getAll()),
        put: (store, val) => run(store, 'readwrite', (os) => { os.put(val); }),
        // Compare and write in the same transaction, even if another tab saved
        // between preparing the thumbnail and committing this version.
        replaceProject: (value, rev) => new Promise((resolve, reject) => {
          const tx = db.transaction('projects', 'readwrite');
          const table = tx.objectStore('projects');
          const read = table.get(value.id);
          read.onsuccess = () => {
            const latest = read.result;
            if (latest?.rev !== rev) {
              reject(new StudioConflictError(latest ? 'Another tab saved this project.' : 'This project was deleted.', latest));
              tx.abort();
            } else table.put(value);
          };
          tx.oncomplete = () => resolve();
          tx.onabort = () => reject(mapStorageError(tx.error));
        }),
        del: (store, key) => run(store, 'readwrite', (os) => { os.delete(key); }),
        close: () => { try { db.close(); } catch { /* ignore */ } },
      });
    };
  });
}

/** In-memory backend (used by deterministic Node unit tests and testing quota errors). */
export function createMemoryBackend({ quotaBytes = Infinity, failWrite = false } = {}) {
  const stores = { projects: new Map(), history: new Map(), meta: new Map(), tab_snapshots: new Map(), compositions: new Map() };
  const keyOf = (s) => (s === 'meta' ? 'key' : s === 'tab_snapshots' ? 'tabId' : 'id');
  const approxSize = () => {
    let n = 0;
    for (const m of Object.values(stores)) for (const v of m.values()) n += JSON.stringify(v).length;
    return n;
  };
  return {
    get: async (store, key) => { const v = stores[store].get(key); return v ? structuredClone(v) : undefined; },
    getAll: async (store) => [...stores[store].values()].map((v) => structuredClone(v)),
    put: async (store, val) => {
      if (failWrite) throw Object.assign(new Error('Simulated write error'), { name: 'QuotaExceededError' });
      const copy = structuredClone(val);
      const prev = stores[store].get(copy[keyOf(store)]);
      stores[store].set(copy[keyOf(store)], copy);
      if (approxSize() > quotaBytes) {
        if (prev) stores[store].set(copy[keyOf(store)], prev); else stores[store].delete(copy[keyOf(store)]);
        throw Object.assign(new Error('Quota exceeded'), { name: 'QuotaExceededError' });
      }
    },
    del: async (store, key) => { stores[store].delete(key); },
    close: () => {},
  };
}

/**
 * Create a My Studio library store instance.
 * Pass `{ backend }` for unit tests; omit to use browser IndexedDB.
 */
export function createStudioStore({ backend = null } = {}) {
  let dbPromise = backend ? Promise.resolve(backend) : null;
  const getDb = async () => {
    if (!dbPromise) dbPromise = openIdbBackend();
    return dbPromise;
  };

  const addHistoryInternal = async (db, projectId, rev, projectJson, label) => {
    const entry = { id: genId('h'), projectId, rev, label: label || 'Saved', projectJson, createdAt: Date.now() };
    await db.put('history', entry);
    // Keep only last MAX_HISTORY_PER_PROJECT entries for this project
    const all = (await db.getAll('history')).filter((h) => h.projectId === projectId).sort((a, b) => b.createdAt - a.createdAt || b.rev - a.rev);
    for (const old of all.slice(MAX_HISTORY_PER_PROJECT)) await db.del('history', old.id);
    return entry;
  };

  const listProjects = async ({ favoritesOnly = false, query = '' } = {}) => {
    const db = await getDb();
    let list = await db.getAll('projects');
    if (favoritesOnly) list = list.filter((p) => p.favorite === true);
    const q = query.trim().toLowerCase();
    if (q) list = list.filter((p) => `${p.name || ''} ${p.place || ''}`.toLowerCase().includes(q));
    return list.sort((a, b) => (b.favorite ? 1 : 0) - (a.favorite ? 1 : 0) || (b.updatedAt || 0) - (a.updatedAt || 0));
  };

  const getProject = async (id) => {
    const db = await getDb();
    return (await db.get('projects', id)) || null;
  };

  const saveProject = async ({
    id = null,
    name = 'Untitled poster',
    projectJson,
    thumbnail = null,
    place = '',
    favorite = null,
    expectedRev = null,
    reason = 'Manual save',
    recordHistory = true,
    force = false,
  }) => {
    if (!projectJson || typeof projectJson !== 'string') throw new StudioError('Project data is missing.');
    const db = await getDb();
    const now = Date.now();
    const cleanName = String(name || 'Untitled poster').trim().slice(0, 80) || 'Untitled poster';
    const existing = id ? await db.get('projects', id) : null;

    if (id && expectedRev !== null && !existing) {
      throw new StudioConflictError('This project was deleted. Save your draft as a copy.', null);
    }
    if (existing && !force && expectedRev !== null && existing.rev !== expectedRev) {
      throw new StudioConflictError(`“${existing.name}” was modified in another tab (rev ${existing.rev}, yours ${expectedRev}).`, existing);
    }

    const rev = existing ? (existing.rev || 0) + 1 : 1;
    const saved = {
      id: existing ? existing.id : (id || genId('p')),
      name: cleanName,
      projectJson,
      thumbnail: thumbnail !== null ? thumbnail : (existing?.thumbnail || null),
      place: place || existing?.place || '',
      favorite: favorite !== null ? Boolean(favorite) : Boolean(existing?.favorite),
      rev,
      createdAt: existing?.createdAt || now,
      updatedAt: now,
    };
    try {
      if (existing && db.replaceProject) await db.replaceProject(saved, existing.rev);
      else await db.put('projects', saved);
      if (recordHistory) await addHistoryInternal(db, saved.id, rev, projectJson, reason);
    } catch (err) {
      if (err instanceof StudioConflictError) throw err;
      throw mapStorageError(err);
    }
    return saved;
  };

  const renameProject = async (id, newName) => {
    const db = await getDb();
    const existing = await db.get('projects', id);
    if (!existing) throw new StudioError('Project not found.');
    const clean = String(newName || '').trim().slice(0, 80);
    if (!clean) throw new StudioError('Project name cannot be empty.');
    const updated = { ...existing, name: clean, rev: (existing.rev || 0) + 1, updatedAt: Date.now() };
    await db.put('projects', updated);
    return updated;
  };

  const duplicateProject = async (id, newName = null) => {
    const db = await getDb();
    const existing = await db.get('projects', id);
    if (!existing) throw new StudioError('Project not found.');
    return saveProject({
      id: genId('p'),
      name: newName || `${existing.name} (copy)`.slice(0, 80),
      projectJson: existing.projectJson,
      thumbnail: existing.thumbnail,
      place: existing.place,
      favorite: false,
      reason: `Duplicated from “${existing.name}”`,
      recordHistory: true,
    });
  };

  const toggleFavorite = async (id) => {
    const db = await getDb();
    const existing = await db.get('projects', id);
    if (!existing) throw new StudioError('Project not found.');
    const updated = { ...existing, favorite: !existing.favorite, rev: (existing.rev || 0) + 1, updatedAt: Date.now() };
    await db.put('projects', updated);
    return updated;
  };

  const deleteProject = async (id) => {
    const db = await getDb();
    await db.del('projects', id);
    const hist = (await db.getAll('history')).filter((h) => h.projectId === id);
    for (const h of hist) await db.del('history', h.id);
  };

  const listHistory = async (projectId) => {
    const db = await getDb();
    return (await db.getAll('history'))
      .filter((h) => h.projectId === projectId)
      .sort((a, b) => b.createdAt - a.createdAt || b.rev - a.rev);
  };

  const restoreHistoryVersion = async (projectId, historyId) => {
    const db = await getDb();
    const existing = await db.get('projects', projectId);
    const snap = await db.get('history', historyId);
    if (!existing || !snap || snap.projectId !== projectId) throw new StudioError('History version not found.');
    return saveProject({
      id: projectId,
      name: existing.name,
      projectJson: snap.projectJson,
      thumbnail: existing.thumbnail,
      place: existing.place,
      favorite: existing.favorite,
      reason: `Restored revision from ${new Date(snap.createdAt).toLocaleString()}`,
      recordHistory: true,
      force: true,
    });
  };

  const setLastSession = async (session) => {
    const db = await getDb();
    await db.put('meta', { key: 'lastSession', value: { ...session, updatedAt: Date.now() } });
  };

  const getLastSession = async () => {
    const db = await getDb();
    const rec = await db.get('meta', 'lastSession');
    return rec?.value || null;
  };

  const saveTabSnapshotIdb = async (tabId, projectJson, meta = {}) => {
    const db = await getDb();
    await db.put('tab_snapshots', { tabId, projectJson, meta, updatedAt: Date.now() });
  };

  /* ---------- P11.2 Saved Mockup Compositions ---------- */
  const listCompositions = async () => {
    const db = await getDb();
    return (await db.getAll('compositions')).sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
  };

  const getComposition = async (id) => {
    const db = await getDb();
    return (await db.get('compositions', id)) || null;
  };

  const saveComposition = async (comp) => {
    if (!comp || !Array.isArray(comp.slots) || comp.slots.length < 1 || comp.slots.length > 3) {
      throw new StudioError('Composition must contain 1 to 3 poster slots.');
    }
    const db = await getDb();
    const now = Date.now();
    const cleanName = String(comp.name || 'Wall composition').trim().slice(0, 80) || 'Wall composition';
    const existing = comp.id ? await db.get('compositions', comp.id) : null;
    const saved = {
      id: existing ? existing.id : (comp.id || genId('c')),
      name: cleanName,
      roomId: String(comp.roomId || 'photo_plaster'),
      frameId: String(comp.frameId || 'black'),
      sizeId: String(comp.sizeId || 'a3'),
      landscape: Boolean(comp.landscape),
      compare: Boolean(comp.compare),
      customZone: comp.customZone && typeof comp.customZone === 'object' ? {
        x: Number(comp.customZone.x) || 0.14,
        y: Number(comp.customZone.y) || 0.10,
        w: Number(comp.customZone.w) || 0.72,
        h: Number(comp.customZone.h) || 0.72,
      } : null,
      customRoom: comp.customRoom?.dataUrl ? {
        dataUrl: String(comp.customRoom.dataUrl),
        name: String(comp.customRoom.name || 'Custom photo').slice(0, 80),
        width: Number(comp.customRoom.width) || 0,
        height: Number(comp.customRoom.height) || 0,
      } : null,
      thumbnail: comp.thumbnail || existing?.thumbnail || null,
      slots: comp.slots.slice(0, 3).map((s) => ({
        kind: String(s.kind || 'current'),
        value: String(s.value || 'current'),
        refId: s.refId ? String(s.refId) : null,
        label: String(s.label || 'Poster').slice(0, 120),
        ratio: Number.isFinite(s.ratio) && s.ratio > 0 ? s.ratio : (297 / 420),
        snapshotJson: typeof s.snapshotJson === 'string' ? s.snapshotJson : null,
        localDataUrl: typeof s.localDataUrl === 'string' ? s.localDataUrl : null,
        localWidth: Number(s.localWidth) || 0,
        localHeight: Number(s.localHeight) || 0,
      })),
      createdAt: existing?.createdAt || now,
      updatedAt: now,
    };
    try {
      await db.put('compositions', saved);
    } catch (err) {
      throw mapStorageError(err);
    }
    return saved;
  };

  const deleteComposition = async (id) => {
    const db = await getDb();
    await db.del('compositions', id);
  };

  const dataUrlToBlob = (url) => {
    const m = /^data:(image\/(png|jpeg|webp));base64,(.+)$/.exec(url || '');
    if (!m) return null;
    const ext = m[2] === 'jpeg' ? 'jpg' : m[2];
    const bin = Uint8Array.from(atob(m[3]), (c) => c.charCodeAt(0));
    return { blob: new Blob([bin], { type: m[1] }), ext };
  };

  const bytesToDataUrl = (bytes, path) => {
    const ext = path.endsWith('.jpg') ? 'jpeg' : path.endsWith('.webp') ? 'webp' : 'png';
    let b64 = '';
    for (let i = 0; i < bytes.length; i++) b64 += String.fromCharCode(bytes[i]);
    return `data:image/${ext};base64,${btoa(b64)}`;
  };

  const exportLibraryZip = async () => {
    const db = await getDb();
    const projects = await db.getAll('projects');
    const history = await db.getAll('history');
    const compositions = await db.getAll('compositions');
    const files = [];
    const manifestProjects = [];
    const manifestComps = [];
    const enc = (s) => new Blob([s], { type: 'application/json' });

    for (const p of projects) {
      const safeId = String(p.id).replace(/[^a-zA-Z0-9_-]/g, '_');
      const projPath = `projects/${safeId}.json`;
      files.push([projPath, enc(p.projectJson)]);

      const pHist = history.filter((h) => h.projectId === p.id).sort((a, b) => b.createdAt - a.createdAt);
      const histPath = pHist.length ? `history/${safeId}.json` : null;
      if (histPath) files.push([histPath, enc(JSON.stringify(pHist))]);

      let thumbPath = null;
      const tb = dataUrlToBlob(p.thumbnail);
      if (tb) {
        thumbPath = `thumbs/${safeId}.${tb.ext}`;
        files.push([thumbPath, tb.blob]);
      }
      manifestProjects.push({
        id: p.id, name: p.name, place: p.place || '', favorite: Boolean(p.favorite),
        rev: p.rev || 1, createdAt: p.createdAt || Date.now(), updatedAt: p.updatedAt || Date.now(),
        projectPath: projPath, historyPath: histPath, thumbPath,
      });
    }

    for (const c of compositions) {
      const safeId = String(c.id).replace(/[^a-zA-Z0-9_-]/g, '_');
      const compPath = `compositions/${safeId}.json`;
      let roomPath = null;
      const rb = dataUrlToBlob(c.customRoom?.dataUrl);
      if (rb) {
        roomPath = `composition-rooms/${safeId}.${rb.ext}`;
        files.push([roomPath, rb.blob]);
      }
      let compThumbPath = null;
      const ctb = dataUrlToBlob(c.thumbnail);
      if (ctb) {
        compThumbPath = `composition-thumbs/${safeId}.${ctb.ext}`;
        files.push([compThumbPath, ctb.blob]);
      }
      const slotsOut = [];
      for (let i = 0; i < (c.slots || []).length; i++) {
        const s = c.slots[i];
        let artPath = null;
        const ab = dataUrlToBlob(s.localDataUrl);
        if (ab) {
          artPath = `composition-art/${safeId}-${i}.${ab.ext}`;
          files.push([artPath, ab.blob]);
        }
        slotsOut.push({ ...s, localDataUrl: null, artPath });
      }
      const payload = {
        ...c,
        thumbnail: null,
        customRoom: c.customRoom ? { name: c.customRoom.name, width: c.customRoom.width, height: c.customRoom.height, roomPath } : null,
        slots: slotsOut,
      };
      files.push([compPath, enc(JSON.stringify(payload, null, 2))]);
      manifestComps.push({ id: c.id, name: c.name, compPath, roomPath, compThumbPath });
    }

    const manifest = {
      format: LIBRARY_FORMAT,
      version: LIBRARY_VERSION,
      exportedAt: new Date().toISOString(),
      projects: manifestProjects,
      compositions: manifestComps,
    };
    files.unshift(['manifest.json', enc(JSON.stringify(manifest, null, 2))]);
    return { blob: await archive(files), count: projects.length, historyCount: history.length, compositionCount: compositions.length };
  };

  /**
   * Validate and import a library ZIP safely without overwriting existing user data.
   * Compatible with both v1 (projects only) and v2 (projects + compositions) backups.
   */
  const importLibraryZip = async (arrayBuffer, { validateProject = (t) => JSON.parse(t) } = {}) => {
    if (!arrayBuffer || arrayBuffer.byteLength > MAX_LIBRARY_ZIP_BYTES) {
      throw new StudioError('Library ZIP exceeds the 40 MB safety limit.');
    }
    const entries = await readZip(arrayBuffer, { maxEntries: 1500, maxEntryBytes: 10 * 1024 * 1024, maxTotalBytes: 60 * 1024 * 1024 });
    const manifestBytes = entries.get('manifest.json');
    if (!manifestBytes) throw new StudioError('Backup ZIP is missing manifest.json.');

    let manifest;
    const td = new TextDecoder('utf-8');
    try { manifest = JSON.parse(td.decode(manifestBytes)); }
    catch { throw new StudioError('Backup manifest.json is damaged.'); }
    if (!manifest || manifest.format !== LIBRARY_FORMAT || !Number.isInteger(manifest.version) || manifest.version > LIBRARY_VERSION || !Array.isArray(manifest.projects)) {
      throw new StudioError('Not a compatible Cartographication library backup ZIP.');
    }

    // Validate ALL entries BEFORE mutating IndexedDB (atomic safety against partial bad imports)
    const staged = [];
    const stagedComps = [];
    const warnings = [];
    for (const meta of manifest.projects) {
      if (!meta || typeof meta.projectPath !== 'string') { warnings.push('Skipped malformed manifest entry.'); continue; }
      const pBytes = entries.get(meta.projectPath);
      if (!pBytes) { warnings.push(`Missing project file: ${meta.projectPath}`); continue; }
      const projectJson = td.decode(pBytes);
      try { validateProject(projectJson); }
      catch (err) { warnings.push(`Skipped invalid project “${meta.name || meta.id}”: ${err.message}`); continue; }

      const thumbnail = meta.thumbPath && entries.has(meta.thumbPath) ? bytesToDataUrl(entries.get(meta.thumbPath), meta.thumbPath) : null;
      let hist = [];
      if (meta.historyPath && entries.has(meta.historyPath)) {
        try {
          const parsedH = JSON.parse(td.decode(entries.get(meta.historyPath)));
          if (Array.isArray(parsedH)) hist = parsedH.filter((h) => h && typeof h.projectJson === 'string');
        } catch { warnings.push(`Skipped damaged history for “${meta.name || meta.id}”.`); }
      }
      staged.push({ meta, projectJson, thumbnail, hist });
    }

    for (const cm of (Array.isArray(manifest.compositions) ? manifest.compositions : [])) {
      if (!cm || typeof cm.compPath !== 'string' || !entries.has(cm.compPath)) {
        warnings.push('Skipped missing composition entry.');
        continue;
      }
      try {
        const parsed = JSON.parse(td.decode(entries.get(cm.compPath)));
        if (!parsed || !Array.isArray(parsed.slots) || !parsed.slots.length) continue;
        const customRoom = parsed.customRoom && cm.roomPath && entries.has(cm.roomPath)
          ? { name: parsed.customRoom.name, width: parsed.customRoom.width, height: parsed.customRoom.height, dataUrl: bytesToDataUrl(entries.get(cm.roomPath), cm.roomPath) }
          : null;
        const thumbnail = cm.compThumbPath && entries.has(cm.compThumbPath) ? bytesToDataUrl(entries.get(cm.compThumbPath), cm.compThumbPath) : null;
        const slots = parsed.slots.map((s) => ({
          ...s,
          localDataUrl: s.artPath && entries.has(s.artPath) ? bytesToDataUrl(entries.get(s.artPath), s.artPath) : null,
        }));
        stagedComps.push({ ...parsed, customRoom, thumbnail, slots });
      } catch {
        warnings.push(`Skipped damaged composition “${cm.name || cm.id}”.`);
      }
    }

    if (!staged.length && !stagedComps.length && (manifest.projects.length > 0 || (manifest.compositions || []).length > 0)) {
      throw new StudioError('No valid projects or compositions found in backup ZIP. Your library was not changed.');
    }

    const db = await getDb();
    const existingAll = await db.getAll('projects');
    const existingById = new Map(existingAll.map((p) => [p.id, p]));
    let added = 0, skipped = 0, compositionsAdded = 0;

    for (const item of staged) {
      const { meta, projectJson, thumbnail, hist } = item;
      const prev = existingById.get(meta.id);
      if (prev && prev.projectJson === projectJson && prev.name === meta.name) {
        skipped++;
        continue;
      }
      // Never overwrite an existing project with different content: assign a fresh ID!
      const newId = prev ? genId('p') : (meta.id || genId('p'));
      const newName = prev ? `${String(meta.name || 'Imported').slice(0, 68)} (imported)` : String(meta.name || 'Imported').slice(0, 80);
      await db.put('projects', {
        id: newId,
        name: newName,
        projectJson,
        thumbnail,
        place: meta.place || '',
        favorite: Boolean(meta.favorite),
        rev: 1,
        createdAt: meta.createdAt || Date.now(),
        updatedAt: Date.now(),
      });
      for (const h of hist.slice(0, MAX_HISTORY_PER_PROJECT)) {
        await db.put('history', {
          id: genId('h'),
          projectId: newId,
          rev: h.rev || 1,
          label: String(h.label || 'Imported snapshot').slice(0, 120),
          projectJson: h.projectJson,
          createdAt: h.createdAt || Date.now(),
        });
      }
      added++;
    }

    const existingComps = new Map((await db.getAll('compositions')).map((c) => [c.id, c]));
    for (const c of stagedComps) {
      const prev = existingComps.get(c.id);
      if (prev && prev.name === c.name && JSON.stringify(prev.slots) === JSON.stringify(c.slots)) {
        skipped++;
        continue;
      }
      const newId = prev ? genId('c') : (c.id || genId('c'));
      const newName = prev ? `${String(c.name || 'Composition').slice(0, 68)} (imported)` : String(c.name || 'Composition').slice(0, 80);
      await db.put('compositions', { ...c, id: newId, name: newName, updatedAt: Date.now() });
      compositionsAdded++;
    }
    return { added, compositionsAdded, skipped, failed: warnings.length, warnings };
  };

  return {
    listProjects, getProject, saveProject, renameProject, duplicateProject,
    toggleFavorite, deleteProject, listHistory, restoreHistoryVersion,
    setLastSession, getLastSession, saveTabSnapshotIdb,
    listCompositions, getComposition, saveComposition, deleteComposition,
    exportLibraryZip, importLibraryZip,
  };
}

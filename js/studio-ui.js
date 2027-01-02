// SPDX-License-Identifier: MIT
// P11.1 My Studio UI: modal library, revision history, conflict handling,
// and validated ZIP backup/import. All data stays locally in IndexedDB.
import { createStudioStore, StudioConflictError, StudioQuotaError, StudioUnavailableError } from './studio-db.js';

export function mountMyStudio({
  getCurrentProject,
  getThumbnail,
  applyProject,
  validateProject,
  download,
  onStatus = () => {},
}) {
  const store = createStudioStore();
  const modal = document.getElementById('my-studio-modal');
  const opener = document.getElementById('my-studio-open');
  const closeBtn = document.getElementById('my-studio-close');
  const listEl = document.getElementById('my-studio-list');
  const statusEl = document.getElementById('my-studio-status');
  const conflictEl = document.getElementById('my-studio-conflict');
  const histWrap = document.getElementById('my-studio-history');
  const histTitle = document.getElementById('my-studio-history-title');
  const histList = document.getElementById('my-studio-history-list');
  const searchIn = document.getElementById('my-studio-search');
  const favFilter = document.getElementById('my-studio-fav-only');
  const zipIn = document.getElementById('my-studio-zip-file');

  let activeProject = null; // { id, name, rev }
  let historyProjectId = null;
  let lastSavedJson = null;
  let autosaveTimer = null;
  let available = true;

  const setMsg = (msg, warn = false) => {
    if (!statusEl) return;
    statusEl.textContent = msg || '';
    statusEl.classList.toggle('warn', warn);
  };

  const handleErr = (err) => {
    if (err instanceof StudioUnavailableError) available = false;
    const msg = err?.message || 'Could not access My Studio library.';
    setMsg(msg, true);
    if (err instanceof StudioQuotaError || err instanceof StudioUnavailableError) onStatus(msg);
  };

  const renderConflict = (err, pendingPayload) => {
    if (!conflictEl) return;
    conflictEl.hidden = false;
    conflictEl.replaceChildren();
    const p = document.createElement('p');
    p.textContent = `${err.message} Choose how to keep both edits safely:`;
    const row = document.createElement('div');
    row.className = 'pair';

    const saveCopy = document.createElement('button');
    saveCopy.type = 'button'; saveCopy.className = 'primary'; saveCopy.textContent = 'Save as copy';
    saveCopy.addEventListener('click', async () => {
      try {
        const copy = await store.saveProject({ ...pendingPayload, id: null, name: `${pendingPayload.name} (mine)`, expectedRev: null, reason: 'Saved as copy after conflict' });
        activeProject = { id: copy.id, name: copy.name, rev: copy.rev };
        lastSavedJson = copy.projectJson;
        conflictEl.hidden = true;
        setMsg(`Saved as new copy “${copy.name}”.`);
        await renderList();
      } catch (e) { handleErr(e); }
    });

    const openLatest = document.createElement('button');
    openLatest.type = 'button'; openLatest.textContent = 'Load latest';
    openLatest.addEventListener('click', async () => {
      try {
        const latest = err.latest || await store.getProject(pendingPayload.id);
        if (latest) {
          applyProject(latest.projectJson, latest);
          activeProject = { id: latest.id, name: latest.name, rev: latest.rev };
          lastSavedJson = latest.projectJson;
          conflictEl.hidden = true;
          setMsg(`Loaded latest version of “${latest.name}” (rev ${latest.rev}).`);
        }
      } catch (e) { handleErr(e); }
    });

    const overwrite = document.createElement('button');
    overwrite.type = 'button'; overwrite.className = 'quiet'; overwrite.textContent = 'Overwrite';
    overwrite.addEventListener('click', async () => {
      try {
        const saved = await store.saveProject({ ...pendingPayload, force: true, reason: 'Overwrote after conflict' });
        activeProject = { id: saved.id, name: saved.name, rev: saved.rev };
        lastSavedJson = saved.projectJson;
        conflictEl.hidden = true;
        setMsg(`Overwrote “${saved.name}” (rev ${saved.rev}).`);
        await renderList();
      } catch (e) { handleErr(e); }
    });

    row.append(saveCopy);
    if (err.latest) row.append(openLatest, overwrite);
    conflictEl.append(p, row);
  };

  const renderHistory = async (project) => {
    if (!histWrap || !histList) return;
    historyProjectId = project.id;
    histWrap.hidden = false;
    histTitle.textContent = `History: ${project.name}`;
    histList.replaceChildren();
    try {
      const items = await store.listHistory(project.id);
      if (!items.length) {
        const empty = document.createElement('p');
        empty.className = 'note'; empty.textContent = 'No saved revisions yet.';
        histList.append(empty);
        return;
      }
      for (const h of items) {
        const row = document.createElement('div');
        row.className = 'studio-hist-row';
        const info = document.createElement('div');
        const t = document.createElement('strong');
        t.textContent = `rev ${h.rev} · ${h.label}`;
        const d = document.createElement('small');
        d.textContent = new Date(h.createdAt).toLocaleString();
        info.append(t, d);

        const btn = document.createElement('button');
        btn.type = 'button'; btn.textContent = 'Restore';
        btn.addEventListener('click', async () => {
          try {
            const restored = await store.restoreHistoryVersion(project.id, h.id);
            applyProject(restored.projectJson, restored);
            activeProject = { id: restored.id, name: restored.name, rev: restored.rev };
            lastSavedJson = restored.projectJson;
            setMsg(`Restored rev ${h.rev} of “${restored.name}”.`);
            await renderList();
            await renderHistory(restored);
          } catch (e) { handleErr(e); }
        });
        row.append(info, btn);
        histList.append(row);
      }
    } catch (e) { handleErr(e); }
  };

  const renderList = async () => {
    if (!listEl) return;
    listEl.replaceChildren();
    try {
      const items = await store.listProjects({
        favoritesOnly: Boolean(favFilter?.checked),
        query: searchIn?.value || '',
      });
      if (!items.length) {
        const empty = document.createElement('p');
        empty.className = 'note';
        empty.textContent = favFilter?.checked
          ? 'No favorite posters yet. Star any saved project to keep it here.'
          : 'Your local library is empty. Save your current poster or import a backup ZIP.';
        listEl.append(empty);
        return;
      }
      for (const p of items) {
        const card = document.createElement('article');
        card.className = 'studio-lib-card' + (activeProject?.id === p.id ? ' active' : '');
        const thumbWrap = document.createElement('div');
        thumbWrap.className = 'studio-lib-thumb';
        if (p.thumbnail) {
          const img = document.createElement('img');
          img.src = p.thumbnail; img.alt = p.name;
          thumbWrap.append(img);
        } else {
          thumbWrap.textContent = 'Map';
        }
        const meta = document.createElement('div');
        meta.className = 'studio-lib-meta';
        const title = document.createElement('h3');
        title.textContent = p.name;
        const sub = document.createElement('p');
        sub.className = 'note';
        sub.textContent = `${p.place || 'Warsaw'} · rev ${p.rev || 1} · ${new Date(p.updatedAt).toLocaleDateString()}`;
        meta.append(title, sub);

        const actions = document.createElement('div');
        actions.className = 'studio-lib-actions';

        const openB = document.createElement('button');
        openB.type = 'button'; openB.className = 'primary'; openB.textContent = 'Open';
        openB.addEventListener('click', () => {
          applyProject(p.projectJson, p);
          activeProject = { id: p.id, name: p.name, rev: p.rev };
          lastSavedJson = p.projectJson;
          store.setLastSession({ projectId: p.id, projectJson: p.projectJson, name: p.name, rev: p.rev }).catch(() => {});
          setMsg(`Opened “${p.name}” (rev ${p.rev}).`);
          modal?.close();
        });

        const favB = document.createElement('button');
        favB.type = 'button'; favB.textContent = p.favorite ? '★' : '☆';
        favB.setAttribute('aria-label', p.favorite ? `Remove ${p.name} from favorites` : `Add ${p.name} to favorites`);
        favB.setAttribute('aria-pressed', p.favorite ? 'true' : 'false');
        favB.addEventListener('click', async () => {
          try {
            const u = await store.toggleFavorite(p.id);
            if (activeProject?.id === p.id) activeProject.rev = u.rev;
            await renderList();
          } catch (e) { handleErr(e); }
        });

        const dupB = document.createElement('button');
        dupB.type = 'button'; dupB.textContent = 'Duplicate';
        dupB.addEventListener('click', async () => {
          try {
            const copy = await store.duplicateProject(p.id);
            setMsg(`Duplicated as “${copy.name}”.`);
            await renderList();
          } catch (e) { handleErr(e); }
        });

        const renB = document.createElement('button');
        renB.type = 'button'; renB.textContent = 'Rename';
        renB.addEventListener('click', async () => {
          const next = prompt('Rename project:', p.name);
          if (next === null || !next.trim()) return;
          try {
            const u = await store.renameProject(p.id, next.trim());
            if (activeProject?.id === p.id) activeProject = { id: u.id, name: u.name, rev: u.rev };
            setMsg(`Renamed to “${u.name}”.`);
            await renderList();
          } catch (e) { handleErr(e); }
        });

        const histB = document.createElement('button');
        histB.type = 'button'; histB.textContent = 'History';
        histB.addEventListener('click', () => renderHistory(p));

        const delB = document.createElement('button');
        delB.type = 'button'; delB.className = 'quiet'; delB.textContent = 'Delete';
        delB.addEventListener('click', async () => {
          if (!confirm(`Delete “${p.name}” and its history from this browser?`)) return;
          try {
            await store.deleteProject(p.id);
            if (activeProject?.id === p.id) activeProject = null;
            if (historyProjectId === p.id && histWrap) histWrap.hidden = true;
            setMsg(`Deleted “${p.name}”.`);
            await renderList();
          } catch (e) { handleErr(e); }
        });

        actions.append(openB, favB, dupB, renB, histB, delB);
        card.append(thumbWrap, meta, actions);
        listEl.append(card);
      }
    } catch (e) { handleErr(e); }
  };

  const saveCurrent = async ({ asNew = false, reason = 'Manual save' } = {}) => {
    const cur = getCurrentProject();
    if (!cur?.projectJson) return;
    let thumb = null;
    try { thumb = getThumbnail(); } catch { thumb = null; }
    const payload = {
      id: asNew ? null : (activeProject?.id || null),
      name: asNew ? `${cur.name || 'Poster'} (copy)` : (activeProject?.name || cur.name || 'Poster'),
      projectJson: cur.projectJson,
      thumbnail: thumb,
      place: cur.place || '',
      expectedRev: asNew ? null : (activeProject?.rev ?? null),
      reason,
      recordHistory: reason !== 'Autosave' || lastSavedJson !== cur.projectJson,
    };
    try {
      const saved = await store.saveProject(payload);
      activeProject = { id: saved.id, name: saved.name, rev: saved.rev };
      lastSavedJson = saved.projectJson;
      await store.setLastSession({ projectId: saved.id, projectJson: saved.projectJson, name: saved.name, rev: saved.rev }).catch(() => {});
      if (conflictEl) conflictEl.hidden = true;
      if (reason !== 'Autosave') {
        setMsg(`Saved “${saved.name}” (rev ${saved.rev}).`);
        await renderList();
      }
      return saved;
    } catch (err) {
      if (err instanceof StudioConflictError) {
        if (modal && !modal.open) modal.showModal();
        renderConflict(err, payload);
        setMsg(err.message, true);
      } else {
        handleErr(err);
      }
      return null;
    }
  };

  const scheduleAutosave = () => {
    if (!available) return;
    clearTimeout(autosaveTimer);
    autosaveTimer = setTimeout(async () => {
      try {
        const cur = getCurrentProject();
        if (!cur?.projectJson) return;
        await store.setLastSession({
          projectId: activeProject?.id || null,
          name: activeProject?.name || cur.name || 'Poster',
          rev: activeProject?.rev ?? null,
          projectJson: cur.projectJson,
        });
        if (activeProject?.id && cur.projectJson !== lastSavedJson) {
          await saveCurrent({ asNew: false, reason: 'Autosave' });
        }
      } catch (err) {
        if (err instanceof StudioUnavailableError) available = false;
      }
    }, 1500);
  };

  if (modal && opener) {
    opener.addEventListener('click', async () => {
      if (conflictEl) conflictEl.hidden = true;
      if (histWrap) histWrap.hidden = true;
      setMsg('');
      await renderList();
      if (!modal.open) modal.showModal();
    });
    closeBtn?.addEventListener('click', () => modal.close());
    document.getElementById('my-studio-save')?.addEventListener('click', () => saveCurrent({ asNew: false, reason: 'Manual save' }));
    document.getElementById('my-studio-save-new')?.addEventListener('click', () => saveCurrent({ asNew: true, reason: 'Saved new copy' }));
    document.getElementById('my-studio-history-close')?.addEventListener('click', () => { if (histWrap) histWrap.hidden = true; });
    searchIn?.addEventListener('input', () => renderList());
    favFilter?.addEventListener('change', () => renderList());

    document.getElementById('my-studio-export-zip')?.addEventListener('click', async () => {
      try {
        const { blob, count, historyCount } = await store.exportLibraryZip();
        download(blob, 'cartographication-library-backup.zip');
        setMsg(`Exported backup ZIP (${count} project${count === 1 ? '' : 's'}, ${historyCount} revisions).`);
      } catch (e) { handleErr(e); }
    });

    document.getElementById('my-studio-import-zip')?.addEventListener('click', () => zipIn?.click());
    zipIn?.addEventListener('change', async () => {
      const [file] = zipIn.files;
      zipIn.value = '';
      if (!file) return;
      try {
        const buf = await file.arrayBuffer();
        const res = await store.importLibraryZip(buf, { validateProject });
        const compPart = res.compositionsAdded ? `, ${res.compositionsAdded} composition(s)` : '';
        const msg = `Imported ${res.added} project(s)${compPart}, skipped ${res.skipped} duplicate(s)${res.failed ? `, ${res.failed} warning(s)` : ''}. Existing projects were protected.`;
        setMsg(msg, res.failed > 0);
        await renderList();
      } catch (e) { handleErr(e); }
    });
  }

  return {
    store,
    scheduleAutosave,
    saveCurrent,
    getSavedJson: () => lastSavedJson,
    getActiveMeta: () => activeProject ? { ...activeProject } : null,
    resumeProject: async (meta) => {
      if (!meta?.id) return;
      try {
        const saved = await store.getProject(meta.id);
        // A stale tab can still edit and save a copy. Never resurrect a deleted project.
        if (!saved || saved.rev !== meta.rev) {
          onStatus('This project changed in another tab. Your draft will save as a new project.');
          return;
        }
        activeProject = { id: saved.id, name: saved.name, rev: saved.rev };
        lastSavedJson = saved.projectJson;
      } catch (error) { handleErr(error); }
    },
    setActiveMeta: (meta, previousJson = null) => {
      lastSavedJson = previousJson;
      activeProject = meta?.id ? { id: meta.id, name: meta.name || 'Poster', rev: meta.rev || 1 } : null;
    },
    /** The poster on screen as a new saved project; nothing saved before is written over. */
    saveNew: () => saveCurrent({ asNew: true, reason: 'Saved from the gallery' }),
    restoreLastSession: async () => {
      try { return await store.getLastSession(); } catch { return null; }
    },
    saveTabSnapshotIdb: (tabId, projectJson, meta) => store.saveTabSnapshotIdb(tabId, projectJson, meta),
  };
}

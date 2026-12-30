// SPDX-License-Identifier: MIT
// Collections: two to four posters edited side by side. Every print is an ordinary poster project
// (js/project.js), so a set file is a list of projects and nothing about a print is stored twice.
import { PRESETS } from '../gallery/presets.js';
import { makeSVGFile } from './export.js';
import { projectText, readProject, ProjectError, MAX_BYTES, FORMAT as PROJECT } from './project.js';
import {
  SIZES, THEMES, LETTERING, LAYOUTS, LAYERS, MIN_HALF, LIVE_MAX_HALF, layout, clampView, draw, canvasPen,
  toLatLon, fromLatLon, missingGlyphs, themeOf,
} from './scene.js';
import { atHome, covers, explain, loadWorld } from './world.js';
import { STORY_SHAPES } from './story.js';
import { routeLength } from './route.js';
import { styleText } from './style.js';
import { archive } from './zip.js';

const FORMAT = 'map-poster-collection', VERSION = 1, MIN = 2, MAX = 4;
const STORE = 'map-poster-studio-collection:v1';
const COUNT = ['', '', 'Two', 'Three', 'Four'], NTH = { 3: 'third', 4: 'fourth' };
const FULL = 3000; // half the map width that counts as 100% zoom: the studio's own starting width
const two = (n) => String(n).padStart(2, '0');
const slug = (s) => s.normalize('NFD').replace(/\p{M}/gu, '').replace(/[łŁ]/g, 'l').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

/** Shorthand for an element. Children may be text or elements. */
function make(tag, props = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) if (/-|^(role|for)$/.test(k)) el.setAttribute(k, v); else el[k] = v;
  el.append(...children);
  return el;
}
const button = (text, act, props) => make('button', { type: 'button', textContent: text, onclick: act, ...props });

const setText = (items) => `${JSON.stringify({ format: FORMAT, version: VERSION, items }, null, 2)}\n`;

/** Check one project and return it as a plain copy, sharing nothing with whoever made it. A personal story, a route and a style of its own sit beside `poster`. */
function checked(text, home) {
  const { poster, view, place } = readProject(text, home);
  return JSON.parse(projectText({ ...poster, half: view.half }, view.lat, view.lon, place));
}

/** Check a whole set before anything is changed. Throws a ProjectError with a message meant for people. */
export function readSet(text, home) {
  const bad = (why) => { throw new ProjectError(why); };
  let file;
  try { file = JSON.parse(text.replace(/^\uFEFF/, '')); } catch { bad('It is not a set file, or it is damaged.'); }
  if (file?.format === PROJECT) bad('It holds a single poster. Close Collections and use Open project instead.');
  if (file?.format !== FORMAT) bad('It is not a Cartographication set.');
  if (!Number.isInteger(file.version) || file.version < 1) bad('Its version number is missing or damaged.');
  if (file.version > VERSION) bad('It was made by a newer version of the studio. Reload this page to update, then try again.');
  const { items } = file;
  if (!Array.isArray(items) || items.length < MIN || items.length > MAX) bad(`A set holds ${MIN} to ${MAX} prints.`);
  return items.map((item, i) => {
    try { return checked(JSON.stringify(item), home); } catch (err) { return bad(`Print ${i + 1}: ${err.message}`); }
  });
}

const preset = (p) => JSON.parse(projectText({ ...p, autoSubtitle: false }, p.lat, p.lon, { label: p.city, country: p.country }));

/** What a print's personal story holds, in words. */
const storyText = ({ shape, date, dedication }) => [`${STORY_SHAPES[shape].name} marker`, date, dedication && `“${dedication}”`].filter(Boolean).join(', ');

/** current: the studio's poster now, as { text: its project file, map: what is loaded for it, or null }. */
export function collections(home, download, current) {
  /* ---------- the set ---------- */

  // item: the project. map: what is drawn, null while there is none. The rest belongs to loading and drawing.
  const print = (item, map = null) => ({
    item, map, job: null, wait: 0, error: '',
    canvas: make('canvas', { 'aria-hidden': 'true' }), cache: document.createElement('canvas'), cached: null, cost: 0, frame: 0, settle: 0,
  });
  let prints = [], focus = -1, before = null, note = '', exporting = false, saving = 0;
  /** What the items hold of a private nature, in words, or ''. */
  const personal = (items) => [items.some((item) => item.story) && 'personal story', items.some((item) => item.route) && 'travel route'].filter(Boolean).join(' and ');
  const nameOf = (p) => p.item.poster.title.trim() || p.item.place?.label || 'Untitled';

  function restore() {
    let items;
    try {
      const saved = localStorage.getItem(STORE);
      if (saved) items = readSet(saved, home.meta);
    } catch (err) { console.warn('Saved collection ignored:', err); }
    items ||= ['warsaw', 'paris', 'tokyo'].map((id) => preset({ ...PRESETS.find((p) => p.id === id), layout: 'gallery' }));
    prints = items.map((item) => print(item));
  }
  const text = () => setText(prints.map((p) => p.item));
  function commit() {
    clearTimeout(saving); saving = 0;
    try { localStorage.setItem(STORE, text()); } catch { /* still usable unsaved */ }
  }

  /** Remember the set before a change that would lose something. A run of style changes counts as one. */
  function keep(what) {
    if (what === 'style' && before?.what === what) return;
    before = { what, prints: prints.map((p) => ({ item: structuredClone(p.item), map: p.map })) };
  }
  /** Undo would also take back an edit made since, so such an edit ends it. */
  const edited = () => { before = null; note = ''; };

  function replace(next) {
    prints.forEach(rest);
    prints = next;
    focus = -1;
    commit(); view();
    for (const p of prints) want(p);
  }

  /* ---------- maps ---------- */

  /** A print's settings, measured from a map's origin. */
  function stateOf({ item: { poster, view: v, story = null, route = null, style, line = null } }, { meta }) {
    const [cx, cy] = fromLatLon(meta.origin, v.lat, v.lon);
    return { ...poster, story, route, line, palette: style?.palette || null, hidden: style?.hidden || [], half: v.half, cx, cy };
  }
  const nowhere = Object.fromEntries(LAYERS.map((name) => [name, []]));
  /** Stands in until there is a map: the right place, no streets. */
  const blank = ({ item: { view: { lat, lon } } }) => ({
    type: home.type, layers: nowhere,
    meta: { origin: { lat, lon, mPerLat: 111320, mPerLon: 111320 * Math.cos((lat * Math.PI) / 180) } },
  });

  /** Does the packaged map hold this print's frame? */
  function packaged(p) {
    const s = stateOf(p, home);
    if (!p.item.place) {
      const fit = clampView(s, home.meta);
      if (Math.hypot(fit.cx - s.cx, fit.cy - s.cy) <= 1 && Math.abs(fit.half - s.half) <= 1) return true;
      // Moved past the packaged map. With a place it stays a valid project, and the crop is kept.
      p.item.place = { label: 'Warszawa', country: 'Poland' };
    }
    return atHome(home, p.item.view.lat, p.item.view.lon, s);
  }
  /** My Line draws its own map from the poster's data: no streets to wait for. */
  const complete = (p) => !!p.map && (p.item.line ? true : p.map === home ? packaged(p) : covers(p.map, stateOf(p, p.map)));
  const loading = (p) => !!(p.job || p.wait);

  function rest(p) {
    p.job?.abort(); p.job = null;
    clearTimeout(p.wait); clearTimeout(p.settle); cancelAnimationFrame(p.frame);
    p.wait = 0;
  }

  /** Make sure a print has the map its frame needs. What it shows now stays until the new one is whole. */
  function want(p, delay = 0) {
    clearTimeout(p.wait); p.wait = 0;
    p.error = '';
    if (p.item.line) {
      if (!p.map) { p.map = blank(p); paint(p); }
    } else if (packaged(p)) {
      p.job?.abort(); p.job = null;
      if (p.map !== home) { p.map = home; paint(p); }
    } else if (!complete(p) && !p.job) p.wait = setTimeout(load, delay, p);
    sync();
  }

  async function load(p) {
    p.wait = 0;
    const job = p.job = new AbortController(), { poster, view: { lat, lon, half } } = p.item;
    try {
      const map = await loadWorld({ lat, lon, view: { ...poster, half }, signal: job.signal });
      if (p.job !== job) return;
      p.job = null;
      p.map = { ...map, type: home.type };
      want(p); // the frame may have moved on meanwhile
    } catch (err) {
      if (p.job !== job) return;
      p.job = null;
      p.error = explain(err);
      console.warn('Map not loaded:', err);
    }
    paint(p); sync();
  }

  const retry = () => { for (const p of prints) if (p.error) want(p); };

  /* ---------- drawing ---------- */

  /** quick: while the map is moving, slide the last full drawing, as the studio does. */
  function paint(p, quick = false) {
    const { canvas, cache } = p, map = p.map || blank(p), s = stateOf(p, map), L = layout(s), T = themeOf(s);
    canvas.style.setProperty('--ratio', L.w / L.h);
    const width = Math.round(canvas.clientWidth * Math.min(window.devicePixelRatio || 1, 2));
    if (!width) return; // not on screen
    const scale = width / L.w, height = Math.round(L.h * scale), ctx = canvas.getContext('2d', { alpha: false });
    if (canvas.width !== width || canvas.height !== height) { canvas.width = width; canvas.height = height; p.cached = null; }
    const c = p.cached, m = L.map;
    if (quick && c?.map === map && c.layout === s.layout) {
      const k = c.half / s.half, mm = m.w / 2 / s.half;
      const x = m.x + m.w / 2 + (c.cx - s.cx) * mm, y = m.y + m.h / 2 - (c.cy - s.cy) * mm;
      ctx.setTransform(scale, 0, 0, scale, 0, 0);
      ctx.fillStyle = T.bg; ctx.fillRect(0, 0, L.w + 1, L.h + 1);
      ctx.save();
      ctx.beginPath(); ctx.rect(m.x, m.y, m.w, m.h); ctx.clip();
      if (T.land) { ctx.fillStyle = T.land; ctx.fillRect(m.x, m.y, m.w, m.h); }
      ctx.drawImage(cache, m.x * scale, m.y * scale, m.w * scale, m.h * scale, x - (m.w * k) / 2, y - (m.h * k) / 2, m.w * k, m.h * k);
      ctx.restore();
      draw(canvasPen(ctx, scale), s, map, null, { skipMap: true });
      return;
    }
    const t = performance.now(), pen = () => ({ ...canvasPen(ctx, scale), px: 1 / scale });
    draw(pen(), { ...s, marker: false, story: null }, map); // the dot and the story are drawn live, over the cached map
    cache.width = width; cache.height = height;
    cache.getContext('2d', { alpha: false }).drawImage(canvas, 0, 0);
    if (s.marker || s.story) draw(pen(), s, map, null, { skipMap: true });
    p.cost = performance.now() - t;
    p.cached = { map, layout: s.layout, half: s.half, cx: s.cx, cy: s.cy };
  }

  function schedule(p, moving = false) {
    clearTimeout(p.settle); cancelAnimationFrame(p.frame);
    const quick = moving && p.cost > 12;
    if (quick) p.settle = setTimeout(schedule, 140, p);
    p.frame = requestAnimationFrame(() => paint(p, quick));
  }

  /* ---------- framing ---------- */

  /** Move by map half-widths and zoom by a factor around (fx, fy). Works without a map too: the crop is a setting. */
  function reframe(p, dx, dy, factor = 1, fx = 0, fy = 0) {
    const map = p.map || blank(p), s = stateOf(p, map);
    const half = Math.min(LIVE_MAX_HALF, Math.max(MIN_HALF, s.half * factor));
    const [lat, lon] = toLatLon(map.meta.origin, s.cx + dx * s.half + fx * (s.half - half), s.cy + dy * s.half + fy * (s.half - half));
    Object.assign(p.item.view, { lat: Math.max(-85, Math.min(85, lat)), lon, half });
    clearTimeout(saving); saving = setTimeout(commit, 140); // its own timer: a redraw must not cancel it
    edited(); schedule(p, true); want(p, 350);
  }

  /** The studio's own gestures and keys, on the large print. */
  function framing(p) {
    const el = make('div', { className: 'cs-frame', tabIndex: 0, role: 'group', 'aria-describedby': 'cs-help' }, p.canvas), pointers = new Map();
    const at = (e) => { // position in map half-widths from the map centre
      const r = p.canvas.getBoundingClientRect(), L = layout(p.item.poster), k = L.w / r.width;
      return [((e.clientX - r.left) * k - L.map.x - L.map.w / 2) / (L.map.w / 2),
        -((e.clientY - r.top) * k - L.map.y - L.map.h / 2) / (L.map.w / 2)];
    };
    el.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      el.setPointerCapture(e.pointerId);
      pointers.set(e.pointerId, at(e));
    });
    el.addEventListener('pointermove', (e) => {
      const was = pointers.get(e.pointerId);
      if (!was) return;
      const now = at(e), other = [...pointers].find(([id]) => id !== e.pointerId)?.[1];
      pointers.set(e.pointerId, now);
      if (!other) return reframe(p, was[0] - now[0], was[1] - now[1]);
      const mid = (q) => [(q[0] + other[0]) / 2, (q[1] + other[1]) / 2], a = mid(was), b = mid(now);
      const dist = (q) => Math.hypot(q[0] - other[0], q[1] - other[1]);
      reframe(p, a[0] - b[0], a[1] - b[1]);
      reframe(p, 0, 0, dist(was) / Math.max(dist(now), 0.02), b[0], b[1]);
    });
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) el.addEventListener(type, (e) => pointers.delete(e.pointerId));
    el.addEventListener('wheel', (e) => {
      e.preventDefault();
      const px = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 400 : 1);
      reframe(p, 0, 0, Math.exp(Math.max(-120, Math.min(120, px)) * (e.ctrlKey ? 0.01 : 0.0018)), ...at(e));
    }, { passive: false });
    el.addEventListener('keydown', (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const step = e.shiftKey ? 0.4 : 0.1;
      const act = {
        ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, step], ArrowDown: [0, -step],
        '+': [0, 0, 0.87], '=': [0, 0, 0.87], '-': [0, 0, 1.15], _: [0, 0, 1.15],
      }[e.key];
      if (act) { e.preventDefault(); reframe(p, ...act); }
    });
    return el;
  }

  /* ---------- the page ---------- */

  const dialog = make('dialog', { id: 'collection', 'aria-label': 'Collections' });
  dialog.innerHTML = `<header>
    <p class="cs-brand">Cartographication<span class="byline">by Warsaw Digital Studio</span></p><p class="cs-crumbs">Collections <span aria-hidden="true">/</span> City Series</p>
    <button type="button" id="cs-open">Open set</button><button type="button" id="cs-save">Save set</button>
    <div class="cs-out"><p id="cs-status" role="status"></p><button type="button" class="primary" id="cs-export">Export set</button></div>
    <button type="button" id="cs-close" aria-label="Close Collections"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="m3 3 10 10M13 3 3 13"/></svg></button>
  </header>
  <section id="cs-wall" aria-labelledby="cs-count">
    <div class="cs-head"><h2 id="cs-count" tabindex="-1"></h2><p id="cs-spec"></p></div>
    <div id="cs-alert" role="alert"></div>
    <div id="cs-row"></div>
    <div class="cs-foot" id="cs-foot"></div>
  </section>
  <section id="cs-panel" aria-labelledby="cs-title"></section>
  <input id="cs-file" type="file" accept=".json,application/json" aria-label="Set file" hidden>`;
  const ask = make('dialog', { id: 'cs-ask', 'aria-labelledby': 'cs-ask-title' });
  document.body.append(dialog, ask);
  const $ = (id) => dialog.querySelector(`#cs-${id}`);
  const put = (el, words) => { if (el && el.textContent !== words) el.textContent = words; };
  const still = { preventScroll: true };
  /** The one value all prints share, or null. */
  const shared = (key) => (prints.every((p) => p.item.poster[key] === prints[0].item.poster[key]) ? prints[0].item.poster[key] : null);

  /** The theme all prints share, or null. Own colours are not a theme's. */
  const sharedTheme = () => (prints.some((p) => p.item.style?.palette) ? null : shared('theme'));

  /** Bring words, buttons and messages in line with the set. Never rebuilds, so focus and typing are safe. */
  function sync() {
    const n = prints.length, busy = prints.filter(loading);
    put($('count'), `${COUNT[n]} cities`);
    const size = shared('size'), wide = shared('landscape');
    const spec = [`${two(n)} prints`, size ? SIZES[size].label.split(' · ')[0] : 'Mixed sizes'];
    if (size !== 'square' && wide !== null) spec.push(wide ? 'Landscape' : 'Portrait');
    put($('spec'), spec.join(' / '));
    prints.forEach((p, i) => {
      p.canvas.parentElement?.setAttribute('data-map', p.map ? '' : p.error ? 'No map' : 'Loading…');
      put(p.caption, nameOf(p));
      p.side?.setAttribute('aria-label', `Edit print ${i + 1}, ${nameOf(p)}`);
    });
    syncAlert();
    put($('status'), exporting ? 'Preparing the set…' : busy.length ? `Loading the streets of ${busy.map(nameOf).join(', ')}…` : note);
    $('export').setAttribute('aria-disabled', exporting || !prints.every(complete));
    if (focus < 0) syncStyle(size); else syncPrint(prints[focus]);
  }

  function syncAlert() {
    const failed = prints.filter((p) => p.error), alert = $('alert');
    const why = failed.length ? `${failed.map(nameOf).join(', ')}: ${failed.some((p) => p.map) ? 'part of the frame has no map yet' : 'the map could not be loaded'}. ${failed[0].error} Your edits are kept.` : '';
    if ((alert.firstChild?.textContent || '') === why) return;
    const held = alert.contains(document.activeElement);
    alert.replaceChildren(...(why ? [make('p', { textContent: why }), button('Try again', retry)] : []));
    if (held) (alert.querySelector('button') || $('count')).focus(still);
  }

  function syncPrint(p) {
    const { poster, view: { half } } = p.item, percent = `${Math.round((100 * FULL) / half)}%`;
    put($('title'), nameOf(p));
    p.canvas.parentElement.setAttribute('aria-label', `Map framing, ${nameOf(p)}`);
    $('zoom').value = (100 * Math.log(LIVE_MAX_HALF / half)) / Math.log(LIVE_MAX_HALF / MIN_HALF);
    $('zoom').setAttribute('aria-valuetext', `${percent}, ${((half * 2) / 1000).toFixed(1)} km across`);
    for (const out of dialog.querySelectorAll('.cs-percent')) put(out, percent);
    const bad = missingGlyphs(home.type, poster.title + poster.subtitle);
    put($('glyphs'), bad.length ? `The poster typefaces have no ${bad.map((c) => `“${c}”`).join(', ')}, so ${bad.length > 1 ? 'they are' : 'it is'} left out.` : '');
  }

  function syncStyle(size) {
    for (const key of ['theme', 'layout', 'lettering']) {
      const value = key === 'theme' ? sharedTheme() : shared(key);
      for (const input of dialog.querySelectorAll(`input[name=cs-${key}]`)) input.checked = input.value === value;
    }
    const theme = sharedTheme(), select = $('size'), mixed = select.querySelector('[value=""]');
    put($('palette'), theme ? THEMES[theme].name : 'Original city colours');
    if (size) mixed?.remove();
    else if (!mixed) select.prepend(make('option', { value: '', textContent: 'Mixed sizes', disabled: true }));
    select.value = size || '';
    $('undo').hidden = !before;
    put($('undo'), `Undo ${before?.what || ''}`);
  }

  function restyle(key, value) {
    keep('style'); note = '';
    for (const p of prints) {
      p.item.poster[key] = value;
      if (key === 'theme' && p.item.style?.palette) { // the palette is for the whole set; Undo brings own colours back
        const { palette, ...rest } = p.item.style;
        if (rest.hidden) p.item.style = rest; else delete p.item.style;
      }
      schedule(p);
      if (key === 'layout' || key === 'size') want(p);
    }
    commit(); sync();
  }

  /** Open a print in the focus editor, or the wall with -1. The new part of the page takes the focus. */
  function go(i, target = () => $('row').querySelector('.cs-frame')) {
    focus = i; note = '';
    view();
    target().focus(still);
  }

  /** Build the wall or the focus editor. Prints keep their canvas, map and running downloads. */
  function view() {
    for (const p of prints) p.caption = p.side = null;
    dialog.classList.toggle('cs-focus', focus >= 0);
    $('row').dataset.count = prints.length;
    if (focus < 0) wall(); else editor(prints[focus]);
    dialog.scrollTop = 0;
    sync();
    for (const p of prints) paint(p);
  }

  function wall() {
    const n = prints.length;
    $('row').replaceChildren(...prints.map((p, i) => {
      p.caption = make('span', { className: 'cs-name' });
      return make('button', { type: 'button', className: 'cs-pick', onclick: () => go(i) }, p.canvas,
        make('span', { className: 'cs-caption' }, make('span', { className: 'cs-no', textContent: two(i + 1) }), ' ', p.caption, ' ', make('span', { className: 'cs-edit', textContent: 'Edit print' })));
    }));
    $('foot').replaceChildren(
      ...(n < MAX ? [button(`+   Add a ${NTH[n + 1]} city`, chooseCity, { className: 'cs-plain' }),
        button('Add current poster', addCurrent, { id: 'cs-add-current', className: 'cs-plain', title: 'A copy of the poster open in the studio, any personal story or route included' })] : []),
      button('Undo', undo, { id: 'cs-undo', className: 'cs-plain', hidden: true }),
      make('p', { textContent: `${n} of ${MAX} places` }),
    );
    const group = (key, legend, options) => make('fieldset', { id: `cs-${key}s` }, make('legend', {}, ...legend),
      make('div', {}, ...Object.entries(options).map(([id, { name }]) => make('label', { className: `f-${id}`, title: name },
        make('input', { type: 'radio', name: `cs-${key}`, value: id, onchange: () => restyle(key, id) }),
        make('span', { className: key === 'theme' ? 'vh' : '', textContent: name })))));
    $('panel').replaceChildren(
      make('p', { className: 'cs-eyebrow', textContent: 'Entire set' }),
      make('h3', { id: 'cs-title', textContent: 'Shared style' }),
      group('theme', ['Palette / ', make('span', { id: 'cs-palette' })], THEMES),
      group('layout', ['Layout'], LAYOUTS),
      group('lettering', ['Lettering'], LETTERING),
      make('label', { className: 'cs-field' }, 'Paper size',
        make('select', { id: 'cs-size', onchange: (e) => restyle('size', e.target.value) }, ...Object.entries(SIZES).filter(([id]) => id !== 'custom').map(([id, s]) => new Option(s.label, id)))),
      make('p', { className: 'cs-hint', textContent: `Choose a colour to update all ${COUNT[n].toLowerCase()} prints. Each city keeps its crop and caption.` }),
      button('Edit individual prints', () => go(0), { className: 'cs-main' }),
    );
  }

  function editor(p) {
    const n = prints.length, turn = (k) => (focus + k + n) % n;
    const side = (i) => (prints[i].side = make('button', { type: 'button', className: 'cs-pick', onclick: () => go(i) }, prints[i].canvas));
    const step = (words, k) => button(words, () => go(turn(k), () => $('row').querySelector(`.cs-step[data-way="${k}"]`) || $('row').querySelector('.cs-step')), { className: 'cs-step', 'data-way': k });
    // With two prints the other one keeps its own side; with four the right side holds two.
    const left = n > 2 ? [turn(-1)] : focus ? [0] : [];
    const right = n > 2 ? Array.from({ length: n - 2 }, (_, k) => turn(k + 1)) : focus ? [] : [1];
    $('row').replaceChildren(
      make('div', { className: 'cs-side' }, ...left.map(side), ...(left.length ? [step('Previous', -1)] : [])),
      framing(p),
      make('div', { className: 'cs-side' }, ...right.map(side), ...(right.length ? [step('Next', 1)] : [])),
    );
    const percent = () => make('output', { className: 'cs-percent', 'aria-hidden': 'true' });
    const nudge = (words, name, ...by) => button(words, () => reframe(p, ...by), { 'aria-label': name });
    $('foot').replaceChildren(nudge('−', 'Zoom out', 0, 0, 1.25), percent(), nudge('+', 'Zoom in', 0, 0, 0.8));

    const field = (key, words, max) => make('label', { className: 'cs-field' }, words, make('input', {
      type: 'text', name: `cs-${key}`, value: p.item.poster[key], maxLength: max, autocomplete: 'off', 'aria-describedby': 'cs-glyphs',
      oninput: (e) => {
        p.item.poster[key] = e.target.value;
        if (key === 'subtitle') p.item.poster.autoSubtitle = false;
        edited(); commit(); schedule(p); sync();
      },
    }));
    const width = (e) => LIVE_MAX_HALF * (MIN_HALF / LIVE_MAX_HALF) ** (e.target.value / 100);
    $('panel').replaceChildren(
      make('p', { className: 'cs-eyebrow', textContent: `Print ${two(focus + 1)} / ${two(n)}` }),
      make('h3', { id: 'cs-title' }),
      field('title', 'City title', 40), field('subtitle', 'Subtitle', 60),
      make('p', { id: 'cs-glyphs', className: 'note warn', role: 'status' }),
      make('div', { className: 'cs-field' }, make('label', { for: 'cs-zoom', textContent: 'Map zoom' }),
        make('div', { className: 'cs-zoom' },
          make('input', { type: 'range', id: 'cs-zoom', min: 0, max: 100, step: 0.5, oninput: (e) => reframe(p, 0, 0, width(e) / p.item.view.half) }),
          percent())),
      make('div', { className: 'cs-pan', role: 'group', 'aria-label': 'Move the map' },
        nudge('←', 'Move west', -0.25, 0), nudge('↑', 'Move north', 0, 0.25), nudge('↓', 'Move south', 0, -0.25), nudge('→', 'Move east', 0.25, 0)),
      make('p', { id: 'cs-help', className: 'cs-hint' }, 'Drag the map to adjust its position.',
        make('span', { className: 'vh', textContent: ' Scroll or pinch to zoom. With the keyboard: arrow keys, plus and minus.' })),
      ...(p.item.story ? [make('p', { id: 'cs-story', className: 'cs-hint', textContent: `${storyText(p.item.story)}. To change it, save this print as a project and open that in the studio.` })] : []),
      ...(p.item.route ? [make('p', { id: 'cs-route', className: 'cs-hint', textContent: `Travel route, ${routeLength(p.item.route)}. To change it, save this print as a project and open that in the studio.` })] : []),
      ...(p.item.style ? [make('p', { id: 'cs-own', className: 'cs-hint', textContent: `Its own map style: ${styleText(p.item.style)}. To change it, save this print as a project and open that in the studio.` })] : []),
      button('Save as project', () => saveProject(p), { className: 'cs-plain' }),
      ...(n > MIN ? [button('Remove print', remove, { className: 'cs-plain' })] : []),
      button('Return to collection', () => { const i = focus; go(-1, () => $('row').children[i]); }, { className: 'cs-main' }),
    );
  }

  /* ---------- adding, removing, opening ---------- */

  /** A small dialog over this one. The focus starts on Cancel and goes back where it was. */
  function question(title, about, content, ...actions) {
    ask.replaceChildren(make('h2', { id: 'cs-ask-title', textContent: title }), make('p', { textContent: about }), ...content,
      make('div', { className: actions.length ? 'pair' : '' }, button('Cancel', () => ask.close(), { autofocus: true }), ...actions));
    ask.showModal();
  }

  function chooseCity() {
    question('Add a city', 'It joins the set with its own colours, crop and caption.', [make('div', { className: 'cs-cities' }, ...PRESETS.map((c) => button(c.city, () => {
      ask.close();
      add(print(preset(c)));
    })))]);
  }

  function add(next, words = '') {
    edited();
    prints.push(next);
    commit();
    go(-1, () => $('row').lastElementChild);
    note = words;
    want(next);
  }

  /** A copy of the studio's poster. Its loaded map comes along, so this works without a connection too. */
  function addCurrent() {
    let next;
    try {
      const { text: file, map } = current();
      next = print(checked(file, home.meta), map);
    } catch (err) {
      console.warn('Poster not added:', err);
      note = `The poster was not added. ${err instanceof ProjectError ? err.message : ''} Your prints are unchanged.`;
      return sync();
    }
    add(next, `${nameOf(next)} was added${personal([next.item]) && ` with its ${personal([next.item])}`}.`);
  }

  function remove() {
    const gone = prints[focus];
    keep('remove');
    rest(gone);
    prints.splice(focus, 1);
    go(-1, () => $('undo'));
    note = `${nameOf(gone)} was removed.`;
    commit(); sync();
  }

  function undo() {
    const old = before;
    before = null; note = 'Undone.';
    replace(old.prints.map(({ item, map }) => print(item, map)));
    $('count').focus(still);
  }

  $('file').addEventListener('change', async (e) => {
    const [file] = e.target.files;
    if (!file) return;
    let items;
    try {
      if (file.size > MAX * MAX_BYTES) throw new ProjectError('It is too large to be a set.');
      items = readSet(await file.text(), home.meta);
    } catch (err) {
      if (!(err instanceof ProjectError)) console.warn('Set not opened:', err);
      note = `${file.name} was not opened. ${err instanceof ProjectError ? err.message : 'The file could not be read.'} Your prints are unchanged.`;
      return sync();
    } finally {
      e.target.value = ''; // so that the same file can be chosen again
    }
    question(`Open “${items.map((i) => i.poster.title.trim() || 'Untitled').join(', ')}”?`,
      `It replaces the ${COUNT[prints.length].toLowerCase()} prints here. You can undo this until your next edit.${personal(items) && ` The file holds a ${personal(items)}.`}`, [],
      button('Open set', () => {
        ask.close();
        keep('open'); note = 'Set opened.';
        replace(items.map((item) => print(item)));
      }, { className: 'primary' }));
  });

  /* ---------- files ---------- */

  /** One print as an ordinary project file, for Open project in the studio. */
  function saveProject(p) {
    try {
      const file = `${JSON.stringify(p.item, null, 2)}\n`, name = `${slug(nameOf(p)) || 'map-poster'}-project.json`;
      readProject(file, home.meta);
      download(new Blob([file], { type: 'application/json' }), name);
      note = `${name} is ready. Open it in the studio with Open project.`;
    } catch (err) {
      console.error(err);
      note = 'The project could not be saved. Your prints are unchanged.';
    }
    sync();
  }

  /** Marker positions, dates, dedications and routes leave with a file, so say so. */
  const warning = () => {
    const what = personal(prints.map((p) => p.item));
    return what && ` It holds your ${what}, so mind who gets it.`;
  };

  function saveSet() {
    try {
      const file = text();
      readSet(file, home.meta); // never hand out a file that could not be opened again
      download(new Blob([file], { type: 'application/json' }), 'city-series.json');
      note = `city-series.json is ready. Use Open set to come back to these prints.${warning()}`;
    } catch (err) {
      console.error(err);
      note = 'The set could not be saved. Your prints are unchanged.';
    }
    sync();
  }

  async function exportSet() {
    if (exporting) return;
    if (!prints.every(complete)) {
      note = 'A print has no complete map yet. Try loading it again first.';
      return sync();
    }
    // Fixed now, whatever happens on screen.
    const jobs = prints.map((p, i) => [[two(i + 1), slug(nameOf(p))].filter(Boolean).join('-'), stateOf(p, p.map), p.map]), project = text(), warn = warning();
    exporting = true; sync();
    try {
      const files = [];
      for (const [name, state, map] of jobs) {
        await new Promise((r) => { setTimeout(r, 30); }); // let the page breathe
        files.push([`${name}.svg`, makeSVGFile(state, map)]);
      }
      const zip = await archive([...files, ['collection.json', new Blob([project])]]);
      download(zip, 'city-series.zip');
      note = `city-series.zip is ready: ${files.length} SVG prints and the set file, ${(zip.size / 1e6).toFixed(1)} MB.${warn}`;
    } catch (err) {
      console.error(err);
      note = 'The set could not be exported. Close other tabs to free memory, then try again.';
    }
    exporting = false; sync();
  }

  $('open').addEventListener('click', () => $('file').click());
  $('save').addEventListener('click', saveSet);
  $('export').addEventListener('click', exportSet);
  $('close').addEventListener('click', () => dialog.close());
  dialog.addEventListener('close', () => { prints.forEach(rest); commit(); }); // Esc and the Back gesture end here too
  window.addEventListener('pagehide', () => { if (saving) commit(); });
  window.addEventListener('online', () => { if (dialog.open) retry(); });
  new ResizeObserver(() => { if (dialog.open) for (const p of prints) schedule(p); }).observe($('row'));
  document.getElementById('collections').addEventListener('click', () => {
    if (!prints.length) restore();
    note = '';
    dialog.showModal();
    view();
    for (const p of prints) want(p);
  });
}

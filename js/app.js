// SPDX-License-Identifier: MIT
import {
  SIZES, THEMES, LETTERING, MIN_HALF, loadData, layout, clampView, draw, canvasPen,
  toLatLon, fromLatLon, missingGlyphs, scaleOf,
} from './scene.js';
import { makePNG, makePDF, makeSVG, pixelSize } from './export.js';

const $ = (id) => document.getElementById(id);
const BASE = new URL('../', import.meta.url);
const STORE = 'map-poster-studio-web:v1';
const PLACES = [ // name, lat, lon, half width in metres
  ['Śródmieście', 52.2330, 21.0160, 3000], ['Stare Miasto', 52.2497, 21.0125, 1100],
  ['Praga', 52.2535, 21.0400, 1900], ['Saska Kępa', 52.2325, 21.0560, 1500],
  ['Żoliborz', 52.2690, 20.9830, 1700], ['Wola', 52.2370, 20.9650, 2200],
  ['Ochota', 52.2130, 20.9780, 1700], ['Mokotów', 52.1935, 21.0230, 2600],
  ['Ursynów', 52.1490, 21.0400, 2600], ['Wilanów', 52.1650, 21.0880, 2200],
  ['Whole city', 52.2350, 21.0150, 12500, 'Miasto stołeczne'],
];
const DEFAULTS = {
  title: 'Warszawa', subtitle: 'Śródmieście', autoSubtitle: true, lettering: 'didone', theme: 'ivory',
  size: 'a3', landscape: false, border: true, marker: false, dpi: 300, lat: 52.2330, lon: 21.0160, half: 3000,
};

let data, state, exporting = false;

/* ---------- state ---------- */

function restore() {
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem(STORE)) || {}; } catch { /* private mode or damaged entry */ }
  const s = { ...DEFAULTS };
  for (const k in s) if (typeof saved[k] === typeof s[k]) s[k] = saved[k];
  if (!Object.hasOwn(SIZES, s.size)) s.size = DEFAULTS.size;
  if (!Object.hasOwn(THEMES, s.theme)) s.theme = DEFAULTS.theme;
  if (!Object.hasOwn(LETTERING, s.lettering)) s.lettering = DEFAULTS.lettering;
  if (![150, 300].includes(s.dpi)) s.dpi = DEFAULTS.dpi;
  return s;
}

const withXY = ({ lat, lon, ...s }) => {
  const [cx, cy] = fromLatLon(data.meta.origin, lat, lon);
  return { ...s, cx, cy };
};

function save() {
  const { cx, cy, ...rest } = state, [lat, lon] = toLatLon(data.meta.origin, cx, cy);
  try { localStorage.setItem(STORE, JSON.stringify({ ...rest, lat, lon })); } catch { /* still usable unsaved */ }
}

/** Apply a change, keep the framing inside the data, refresh what depends on it. */
function set(change, { moving = false } = {}) {
  Object.assign(state, change);
  const v = clampView(state, data.meta.half);
  Object.assign(state, { half: v.half, cx: v.cx, cy: v.cy });
  if (moving) $('place').value = $('street-note').textContent = '';
  syncOutputs(v.max);
  schedule(moving);
}

function syncOutputs(max) {
  const km = (state.half * 2) / 1000, text = `${km < 10 ? km.toFixed(1) : Math.round(km)} km`;
  $('span').value = (100 * Math.log(state.half / MIN_HALF)) / Math.log(max / MIN_HALF);
  $('span').setAttribute('aria-valuetext', text);
  $('span-out').textContent = `${text} · 1:${scaleOf(state).toLocaleString('en-GB')}`;
  const [lat, lon] = toLatLon(data.meta.origin, state.cx, state.cy);
  $('poster').setAttribute('aria-label', `Poster preview: “${state.title}”, ${THEMES[state.theme].name} theme, ${text} of streets around ${lat.toFixed(4)}° N, ${lon.toFixed(4)}° E`);
  const bad = missingGlyphs(data.type, state.title + state.subtitle);
  const note = bad.length ? `The poster typefaces have no ${bad.map((c) => `“${c}”`).join(', ')}, so ${bad.length > 1 ? 'they are' : 'it is'} left out. Latin letters, including Polish, all work.` : '';
  if ($('glyph-note').textContent !== note) $('glyph-note').textContent = note;
  for (const o of $('dpi').options) {
    const [w, h] = pixelSize(state, Number(o.value));
    o.textContent = `${o.value} dpi · ${w} × ${h} px`;
  }
}

function syncInputs() {
  for (const id of ['title', 'subtitle', 'size', 'dpi']) $(id).value = state[id];
  for (const id of ['landscape', 'border', 'marker']) $(id).checked = state[id];
  for (const id of ['theme', 'lettering']) document.querySelector(`input[name=${id}][value=${state[id]}]`).checked = true;
}

/* ---------- preview ---------- */

const canvas = $('poster'), ctx = canvas.getContext('2d', { alpha: false });
const cache = document.createElement('canvas');
let cached = null, frame = 0, settle = 0, cost = 0;

function fit() {
  const L = layout(state), wall = $('wall').getBoundingClientRect();
  const css = Math.max(0.1, Math.min(wall.width / L.w, wall.height / L.h));
  const ratio = Math.min(window.devicePixelRatio || 1, 2);
  const w = Math.round(L.w * css * ratio), h = Math.round(L.h * css * ratio);
  if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
  canvas.style.width = `${w / ratio}px`;
  canvas.style.height = `${h / ratio}px`;
  return { L, scale: w / L.w };
}

function render(quick) {
  const { L, scale } = fit();
  if (quick && cached && cached.scale === scale) {
    // While the map is moving, slide the last full drawing; redraw when it rests.
    const k = cached.half / state.half, m = L.map, T = THEMES[state.theme], mm = m.w / 2 / state.half;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(cache, 0, 0);
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    ctx.save();
    ctx.beginPath(); ctx.rect(m.x, m.y, m.w, m.h); ctx.clip();
    ctx.fillStyle = T.bg; ctx.fillRect(m.x, m.y, m.w, m.h);
    const cx = m.x + m.w / 2 + (cached.cx - state.cx) * mm, cy = m.y + m.h / 2 - (cached.cy - state.cy) * mm;
    ctx.drawImage(cache, m.x * scale, m.y * scale, m.w * scale, m.h * scale, cx - (m.w * k) / 2, cy - (m.h * k) / 2, m.w * k, m.h * k);
    ctx.restore();
    ctx.fillStyle = T.bg; ctx.fillRect(0, m.y + m.h, L.w, L.h);
    draw(canvasPen(ctx, scale), state, data, null, { skipMap: true });
    return;
  }
  const t = performance.now();
  // The dot stays put while the map moves, so it is kept out of the cached drawing.
  draw(canvasPen(ctx, scale), { ...state, marker: false }, data);
  cache.width = canvas.width; cache.height = canvas.height;
  cache.getContext('2d', { alpha: false }).drawImage(canvas, 0, 0);
  if (state.marker) draw(canvasPen(ctx, scale), state, data, null, { skipMap: true });
  cost = performance.now() - t;
  cached = { scale, half: state.half, cx: state.cx, cy: state.cy };
  save();
}

function schedule(moving) {
  clearTimeout(settle);
  const quick = moving && cost > 12;
  if (quick) settle = setTimeout(() => schedule(false), 110);
  cancelAnimationFrame(frame);
  frame = requestAnimationFrame(() => render(quick));
}

/* ---------- framing by hand ---------- */

function pan(dx, dy) { set({ cx: state.cx + dx * state.half, cy: state.cy + dy * state.half }, { moving: true }); }

/** Zoom by a factor, keeping the point (fx, fy), in map half-widths from the centre, where it is. */
function zoom(factor, fx = 0, fy = 0) {
  const old = state.half, { max } = clampView(state, data.meta.half);
  const half = Math.min(max, Math.max(MIN_HALF, old * factor));
  set({ half, cx: state.cx + fx * (old - half), cy: state.cy + fy * (old - half) }, { moving: true });
}

function setupFraming() {
  const el = $('frame'), pointers = new Map();
  const at = (e) => { // position in map half-widths from the map centre
    const r = canvas.getBoundingClientRect(), L = layout(state), k = L.w / r.width;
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
    if (!other) return pan(was[0] - now[0], was[1] - now[1]);
    const mid = (p) => [(p[0] + other[0]) / 2, (p[1] + other[1]) / 2], a = mid(was), b = mid(now);
    const dist = (p) => Math.hypot(p[0] - other[0], p[1] - other[1]);
    pan(a[0] - b[0], a[1] - b[1]);
    zoom(dist(was) / Math.max(dist(now), 0.02), b[0], b[1]);
  });
  for (const type of ['pointerup', 'pointercancel']) el.addEventListener(type, (e) => pointers.delete(e.pointerId));
  el.addEventListener('wheel', (e) => {
    e.preventDefault();
    const px = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 400 : 1);
    zoom(Math.exp(Math.max(-120, Math.min(120, px)) * (e.ctrlKey ? 0.01 : 0.0018)), ...at(e));
  }, { passive: false });
  el.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const step = e.shiftKey ? 0.4 : 0.1;
    const act = {
      ArrowLeft: () => pan(-step, 0), ArrowRight: () => pan(step, 0),
      ArrowUp: () => pan(0, step), ArrowDown: () => pan(0, -step),
      '+': () => zoom(0.87), '=': () => zoom(0.87), '-': () => zoom(1.15), _: () => zoom(1.15),
    }[e.key];
    if (act) { e.preventDefault(); act(); }
  });
  for (const b of document.querySelectorAll('[data-pan]')) {
    const [x, y] = b.dataset.pan.split(',').map(Number);
    b.addEventListener('click', () => pan(x * 0.25, y * 0.25));
  }
  for (const b of document.querySelectorAll('[data-zoom]')) b.addEventListener('click', () => zoom(Number(b.dataset.zoom)));
}

/* ---------- places ---------- */

const fold = (s) => s.normalize('NFD').replace(/\p{M}/gu, '').replace(/[łŁ]/g, 'l').toLowerCase().trim();

function goTo(name, x, y, half) {
  $('street-note').textContent = '';
  const change = { cx: x, cy: y, half };
  if (state.autoSubtitle) $('subtitle').value = change.subtitle = name;
  set(change);
}

function setupStreets() {
  const raw = data.meta.streets, seen = new Map();
  for (const [name] of raw) seen.set(name, (seen.get(name) || 0) + 1);
  const [ox, oy] = fromLatLon(data.meta.origin, DEFAULTS.lat, DEFAULTS.lon);
  const wind = ['E', 'NE', 'N', 'NW', 'W', 'SW', 'S', 'SE'];
  const streets = raw.map(([name, x, y]) => {
    const dx = x - ox, dy = y - oy, d = Math.hypot(dx, dy);
    const where = `${(d / 1000).toFixed(1)} km ${wind[(Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) + 8) % 8]}`;
    const label = seen.get(name) > 1 ? `${name} · ${where}` : name;
    return { name, x, y, d, label, key: fold(name), full: fold(label) };
  });
  const find = (q) => {
    const rank = (s) => (s.full === q ? 0 : s.key === q ? 1 : s.key.startsWith(q) ? 2 : s.key.includes(` ${q}`) ? 3 : s.full.includes(q) ? 4 : 9);
    return streets.map((s) => [rank(s), s]).filter(([r]) => r < 9)
      .sort((a, b) => a[0] - b[0] || a[1].d - b[1].d).slice(0, 12).map(([, s]) => s);
  };
  const input = $('street'), note = $('street-note');
  const go = (s) => {
    goTo(s.name, s.x, s.y, 1000);
    $('place').value = '';
    note.textContent = `Centred on ${s.label}.`;
  };
  input.addEventListener('input', (e) => {
    const q = fold(input.value);
    note.textContent = '';
    if (q.length < 2) return $('street-list').replaceChildren();
    const hits = find(q);
    // Picking a suggestion replaces the whole text at once; typing never does.
    const picked = !/^(insertText|insertComp|delete)/.test(e.inputType || '') && hits.find((s) => s.label === input.value);
    if (picked) return go(picked);
    $('street-list').replaceChildren(...hits.map((s) => new Option('', s.label)));
  });
  const submit = () => {
    const q = fold(input.value), hit = q && find(q)[0];
    if (hit) go(hit);
    else note.textContent = q ? `No street called “${input.value.trim()}” within 20 km of the centre. Check the spelling, or pick a district.` : 'Type a street name first.';
  };
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); submit(); } });
  $('street-go').addEventListener('click', submit);
}

/* ---------- controls ---------- */

function buildControls() {
  for (const [id, s] of Object.entries(SIZES)) $('size').add(new Option(s.label, id));
  for (const d of [300, 150]) $('dpi').add(new Option(`${d} dpi`, d));
  PLACES.forEach(([name], i) => $('place').add(new Option(name, i)));
  const radio = (box, group, id, name, art) => {
    const label = document.createElement('label'), input = document.createElement('input'), span = document.createElement('span');
    Object.assign(input, { type: 'radio', name: group, value: id });
    span.textContent = name;
    label.append(input, ...(art ? [art] : []), span);
    box.append(label);
    return span;
  };
  for (const [id, l] of Object.entries(LETTERING)) radio($('lettering'), 'lettering', id, l.name).className = `f-${id}`;
  const NS = 'http://www.w3.org/2000/svg';
  for (const [id, t] of Object.entries(THEMES)) {
    const svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('viewBox', '0 0 60 44');
    svg.setAttribute('aria-hidden', 'true');
    const add = (d, stroke, width, fill = 'none') => {
      const p = document.createElementNS(NS, 'path');
      for (const [k, v] of Object.entries({ d, stroke, 'stroke-width': width, fill })) p.setAttribute(k, v);
      svg.append(p);
    };
    add('M0 0h60v44H0z', 'none', 0, t.bg);
    add('M44-4c-6 12 4 20 0 30s4 14 2 22', t.water, 9);
    add('M0 9h36M0 18h34M0 36h38M8 0v44M26 0v44M53 0v44M53 14h7M53 34h7', t.roads[4], 0.9);
    add('M17 0v44M0 27h60', t.roads[2], 1.7);
    add('M0 42 60 6', t.roads[0], 2.8);
    radio($('themes'), 'theme', id, t.name, svg);
  }
}

function setupControls() {
  $('controls').addEventListener('submit', (e) => e.preventDefault());
  $('title').addEventListener('input', (e) => set({ title: e.target.value }));
  $('subtitle').addEventListener('input', (e) => set({ subtitle: e.target.value, autoSubtitle: false }));
  $('size').addEventListener('change', (e) => set({ size: e.target.value }));
  $('dpi').addEventListener('change', (e) => set({ dpi: Number(e.target.value) }));
  for (const id of ['landscape', 'border', 'marker']) $(id).addEventListener('change', (e) => set({ [id]: e.target.checked }));
  for (const id of ['themes', 'lettering']) $(id).addEventListener('change', (e) => set({ [e.target.name]: e.target.value }));
  $('span').addEventListener('input', (e) => {
    const { max } = clampView(state, data.meta.half);
    set({ half: MIN_HALF * (max / MIN_HALF) ** (e.target.value / 100) }, { moving: true });
  });
  $('place').addEventListener('change', (e) => {
    if (e.target.value === '') return;
    const [name, lat, lon, half, line] = PLACES[e.target.value];
    goTo(line || name, ...fromLatLon(data.meta.origin, lat, lon), half);
  });
  $('reset').addEventListener('click', () => {
    state = withXY(DEFAULTS);
    syncInputs();
    $('place').value = '0'; $('street').value = ''; $('street-note').textContent = '';
    set({});
    say('Back to the starting poster.');
  });
}

/* ---------- export ---------- */

const say = (text) => { if ($('status').textContent !== text) $('status').textContent = text; };

function fileName(ext, extra = '') {
  const slug = fold(state.title).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'map-poster';
  return `${slug}-${state.size}${state.landscape ? '-landscape' : ''}${extra}.${ext}`;
}

async function exportFile(kind, name, make) {
  if (exporting) return;
  const mark = (busy) => { exporting = busy; for (const id of ['png', 'pdf', 'print']) $(id).setAttribute('aria-disabled', busy); };
  mark(true);
  say(`Preparing the ${kind}…`);
  try {
    await new Promise((r) => setTimeout(r, 30)); // let the message paint
    const blob = await make(structuredClone(state));
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 60000);
    say(`${name} is ready, ${(blob.size / 1e6).toFixed(1)} MB.`);
  } catch (err) {
    console.error(err);
    say(`The ${kind} could not be made. Try a smaller paper size${kind === 'PNG' ? ' or 150 dpi' : ''}, or close other tabs to free memory.`);
  } finally {
    mark(false);
  }
}

let pageRule;
function fillSheet() {
  const { w, h } = layout(state), { sheet } = document.querySelector('link[rel=stylesheet]');
  $('sheet').innerHTML = makeSVG(state, data);
  document.body.classList.add('has-sheet');
  if (pageRule !== undefined) sheet.deleteRule(pageRule);
  pageRule = sheet.insertRule(`@page { size: ${w}mm ${h}mm; margin: 0 }`, sheet.cssRules.length);
}

function setupExport() {
  if (!('CompressionStream' in window)) {
    $('png').disabled = $('pdf').disabled = true;
    say('This browser is too old to make files. Update it, or use Print.');
  }
  $('png').addEventListener('click', () => {
    const { dpi } = state;
    exportFile('PNG', fileName('png', `-${dpi}dpi`), (s) => makePNG(s, data, dpi, (p) => say(`Drawing the PNG, ${Math.floor(p * 5) * 20}%`)));
  });
  $('pdf').addEventListener('click', () => exportFile('PDF', fileName('pdf'), (s) => makePDF(s, data)));
  $('print').addEventListener('click', () => { if (!exporting) window.print(); });
  window.addEventListener('beforeprint', fillSheet); // also covers Ctrl+P
  window.addEventListener('afterprint', () => { $('sheet').replaceChildren(); document.body.classList.remove('has-sheet'); });
}

async function setupOffline() {
  if (!('serviceWorker' in navigator)) return;
  try {
    await navigator.serviceWorker.register(new URL('sw.js', BASE), { scope: BASE });
    await navigator.serviceWorker.ready;
    $('offline').textContent = 'Saved on this device. The studio now works without a connection.';
  } catch (err) { console.warn('Offline copy not available:', err); }
}

/* ---------- start ---------- */

async function start() {
  const offerRetry = (text) => {
    const b = Object.assign(document.createElement('button'), { type: 'button', textContent: 'Try again' });
    b.addEventListener('click', () => location.reload());
    $('loading').replaceChildren(`${text} `, b);
  };
  const slow = setTimeout(offerRetry, 15000, 'Still loading. The connection may be slow.');
  try {
    data = await loadData(BASE);
  } catch (err) {
    console.error(err);
    offerRetry('The map could not be loaded.');
    return;
  } finally {
    clearTimeout(slow);
  }
  buildControls();
  state = withXY(restore());
  syncInputs();
  const here = PLACES.findIndex(([, lat, lon, half]) => {
    const [x, y] = fromLatLon(data.meta.origin, lat, lon);
    return Math.hypot(x - state.cx, y - state.cy) < 5 && Math.abs(half - state.half) < 1;
  });
  $('place').value = here < 0 ? '' : here;
  setupControls(); setupFraming(); setupStreets(); setupExport();
  $('loading').hidden = true;
  $('panel').inert = false;
  $('studio').removeAttribute('aria-busy');
  set({});
  new ResizeObserver(() => schedule(false)).observe($('wall'));
  setupOffline();
}
start();

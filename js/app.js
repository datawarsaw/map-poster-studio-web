// SPDX-License-Identifier: MIT
import {
  SIZES, THEMES, LETTERING, LAYOUTS, MIN_HALF, loadData, layout, clampView, draw, canvasPen,
  toLatLon, fromLatLon, missingGlyphs, scaleOf, coordinates, simplify,
} from './scene.js';
import { makePNG, makePDF, makeSVG, pixelSize } from './export.js';
import { loadWorld, covers, atHome, carry, explain, mountWorldPicker } from './world.js';

const $ = (id) => document.getElementById(id);
const BASE = new URL('../', import.meta.url);
const STORE = 'map-poster-studio-world:v1';
const PLACES = [ // name, lat, lon, half width in metres
  ['Śródmieście', 52.2330, 21.0160, 3000], ['Stare Miasto', 52.2497, 21.0125, 1100],
  ['Praga', 52.2535, 21.0400, 1900], ['Saska Kępa', 52.2325, 21.0560, 1500],
  ['Żoliborz', 52.2690, 20.9830, 1700], ['Wola', 52.2370, 20.9650, 2200],
  ['Ochota', 52.2130, 20.9780, 1700], ['Mokotów', 52.1935, 21.0230, 2600],
  ['Ursynów', 52.1490, 21.0400, 2600], ['Wilanów', 52.1650, 21.0880, 2200],
  ['Whole city', 52.2350, 21.0150, 12500, 'Miasto stołeczne'],
];
const DEFAULTS = {
  title: 'Warszawa', subtitle: 'Śródmieście', autoSubtitle: true, layout: 'gallery', lettering: 'didone', theme: 'ivory',
  size: 'a3', landscape: false, border: true, marker: false, dpi: 300, lat: 52.2330, lon: 21.0160, half: 3000,
};

// home: the packaged Warsaw map, always there. data: the map on screen, null while there is none.
// place: the live place being shown or fetched, null for Warsaw. Only one of the two maps is ever drawn.
let home, data = null, place = null, state, picker, exporting = false;

/* ---------- state ---------- */

function restore() {
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem(STORE)) || {}; } catch { /* private mode or damaged entry */ }
  const s = { ...DEFAULTS };
  for (const k in s) if (typeof saved[k] === typeof s[k]) s[k] = saved[k];
  if (!Object.hasOwn(SIZES, s.size)) s.size = DEFAULTS.size;
  if (!Object.hasOwn(THEMES, s.theme)) s.theme = DEFAULTS.theme;
  if (!Object.hasOwn(LETTERING, s.lettering)) s.lettering = DEFAULTS.lettering;
  // Posters saved before there was a choice were all Classic, and stay so.
  if (!Object.hasOwn(saved, 'layout') && Object.keys(DEFAULTS).some((k) => Object.hasOwn(saved, k))) s.layout = 'classic';
  if (!Object.hasOwn(LAYOUTS, s.layout)) s.layout = DEFAULTS.layout;
  if (![150, 300].includes(s.dpi)) s.dpi = DEFAULTS.dpi;
  const p = saved.place;
  if (p && Number.isFinite(p.lat) && Number.isFinite(p.lon) && Math.abs(p.lat) <= 90 && Math.abs(p.lon) <= 180) {
    place = { lat: p.lat, lon: p.lon, label: String(p.label ?? ''), country: String(p.country ?? '') };
  }
  return s;
}

const withXY = ({ lat, lon, ...s }) => {
  const [cx, cy] = fromLatLon(home.meta.origin, lat, lon);
  return { ...s, cx, cy };
};

function save() {
  const { cx, cy, ...rest } = state, [lat, lon] = data ? toLatLon(data.meta.origin, cx, cy) : [aim.lat, aim.lon];
  try { localStorage.setItem(STORE, JSON.stringify({ ...rest, lat, lon, place })); } catch { /* still usable unsaved */ }
}

/** Apply a change, keep the framing inside the data, refresh what depends on it. */
function set(change, { moving = false } = {}) {
  Object.assign(state, change);
  if (!data) { syncOutputs(); save(); return; } // words and colours can be set while a map is on its way
  if (moving) stuck = false;
  const v = clampView(state, data.meta);
  Object.assign(state, { half: v.half, cx: v.cx, cy: v.cy });
  if (moving) $('place').value = $('street-note').textContent = '';
  syncOutputs(v.max);
  schedule(moving);
}

/** Change the layout without losing the place. Near the edge of the Warsaw map a layout may need the
 *  frame nudged; going on to another layout starts again from where the frame was put by hand. */
let put = null, nudged = null;
function setLayout(layout) {
  const same = (v) => v && ['cx', 'cy', 'half'].every((k) => v[k] === state[k]);
  if (!same(nudged)) put = { cx: state.cx, cy: state.cy, half: state.half };
  set({ layout, ...put });
  nudged = { cx: state.cx, cy: state.cy, half: state.half };
}

function syncOutputs(max) {
  drawMinis();
  syncExport();
  $('span').disabled = !data;
  const km = (state.half * 2) / 1000, text = `${km < 10 ? km.toFixed(1) : Math.round(km)} km`;
  if (data) $('span').value = (100 * Math.log(state.half / MIN_HALF)) / Math.log(max / MIN_HALF);
  $('span').setAttribute('aria-valuetext', text);
  $('span-out').textContent = `${text} · 1:${scaleOf(state).toLocaleString('en-GB')}`;
  const [lat, lon] = data ? toLatLon(data.meta.origin, state.cx, state.cy) : [0, 0];
  $('poster').setAttribute('aria-label', !data ? 'Poster preview, no map loaded' : `Poster preview: “${state.title}”, ${THEMES[state.theme].name} theme, ${state.layout === 'classic' ? '' : `${LAYOUTS[state.layout].name} layout, `}${text} of streets around ${coordinates(lat, lon, ', ')}`);
  const bad = missingGlyphs(home.type, state.title + state.subtitle);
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
  for (const id of ['layout', 'theme', 'lettering']) document.querySelector(`input[name=${id}][value=${state[id]}]`).checked = true;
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
  if (!data) return;
  const { L, scale } = fit();
  if (quick && cached && cached.scale === scale && cached.layout === state.layout) {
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
    if (L.head) ctx.fillRect(0, 0, L.w, L.head); // the masthead carries the coordinates
    draw(canvasPen(ctx, scale), state, data, null, { skipMap: true });
    return;
  }
  const t = performance.now();
  // The dot stays put while the map moves, so it is kept out of the cached drawing.
  draw(canvasPen(ctx, scale), { ...state, marker: false }, data);
  // The sheet can end inside the last row and column. Fill them last: a larger sheet fill first would
  // let the graphics card round pixels elsewhere differently from one repaint to the next.
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = THEMES[state.theme].bg;
  ctx.fillRect(0, canvas.height - 1, canvas.width, 1);
  if (state.border) ctx.fillRect(canvas.width - 1, 0, 1, canvas.height);
  cache.width = canvas.width; cache.height = canvas.height;
  cache.getContext('2d', { alpha: false }).drawImage(canvas, 0, 0);
  if (state.marker) draw(canvasPen(ctx, scale), state, data, null, { skipMap: true });
  cost = performance.now() - t;
  cached = { scale, layout: state.layout, half: state.half, cx: state.cx, cy: state.cy };
  save();
  clearTimeout(wait);
  if (covers(data, state)) { if (gap) describe(); } else if (!stuck) {
    gap = true;
    mapNote('Loading the rest of the map…');
    wait = setTimeout(extend, 350);
  }
}

function schedule(moving) {
  clearTimeout(settle);
  const quick = moving && cost > 12;
  if (quick) settle = setTimeout(() => schedule(false), 110);
  cancelAnimationFrame(frame);
  frame = requestAnimationFrame(() => render(quick));
}

/* ---------- live maps ---------- */

let loader = null, wait = 0, stuck = false, gap = false, aim = DEFAULTS;

const button = (text, act) => {
  const b = Object.assign(document.createElement('button'), { type: 'button', textContent: text });
  b.addEventListener('click', act);
  return b;
};

/** Empty the stage and say why. No map, old or partial, is left on screen or in the export. */
function blank(text, ...buttons) {
  data = cached = null;
  clearTimeout(wait); clearTimeout(settle); cancelAnimationFrame(frame);
  canvas.width = canvas.height = cache.width = cache.height = 1;
  $('stage').classList.add('blank');
  const p = Object.assign(document.createElement('p'), { textContent: text }), row = document.createElement('div');
  row.append(...buttons);
  const held = $('loading').contains(document.activeElement);
  $('loading').replaceChildren(p, row);
  if (held) buttons[0]?.focus();
  $('loading').hidden = false;
  mapNote('');
  syncOutputs();
}

function showMap(map) {
  data = map;
  cached = null; stuck = false;
  $('stage').classList.remove('blank');
  $('loading').hidden = true;
  $('home-tools').hidden = !!map.meta.live;
  $('go-home').hidden = !map.meta.live;
}

function mapNote(text, ...more) {
  const note = $('map-note');
  if (note.textContent !== text || more.length) note.replaceChildren(text, ...more);
}

function describe() {
  gap = false;
  const { live, snapshot, hasStreets } = data.meta;
  if (!live) return mapNote('');
  if (hasStreets === false) return mapNote('No streets are mapped here, so the poster shows only land and water.');
  const day = snapshot && new Date(`${snapshot}T00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
  mapNote(day ? `Streets as mapped on ${day}.` : '');
}

function stopLoading() { loader?.abort(); loader = null; clearTimeout(wait); }

/** Show a live place from scratch. Resolves when it is on screen, replaced or has failed. */
async function goLive(next, lat = next.lat, lon = next.lon) {
  stopLoading();
  const job = loader = new AbortController();
  place = next; aim = { lat, lon };
  $('home-tools').hidden = true; $('go-home').hidden = false;
  const name = next.label || 'this place';
  blank(`Loading the streets of ${name}…`, button('Back to Warsaw', leave));
  save();
  try {
    const map = await loadWorld({ lat, lon, view: state, signal: job.signal });
    if (loader !== job) return;
    loader = null;
    showMap({ ...map, type: home.type });
    set({ cx: 0, cy: 0 });
    describe();
  } catch (err) {
    if (loader !== job) return;
    loader = null;
    console.warn('Map not loaded:', err);
    blank(`The map of ${name} could not be loaded. ${explain(err)}`, button('Try again', () => goLive(next, lat, lon)), button('Back to Warsaw', leave));
  }
}

/** The frame moved past the loaded part of a live map: fetch around the new centre, then swap. */
async function extend() {
  if (loader || stuck || !data || covers(data, state)) return;
  const job = loader = new AbortController(), [lat, lon] = toLatLon(data.meta.origin, state.cx, state.cy);
  try {
    const map = await loadWorld({ lat, lon, view: state, signal: job.signal });
    if (loader !== job) return;
    loader = null;
    const at = carry(state, data.meta.origin, map.meta.origin); // it may have moved on meanwhile
    showMap({ ...map, type: home.type });
    set(at);
    if (covers(data, state)) describe();
  } catch (err) {
    if (loader !== job) return;
    loader = null; stuck = true;
    console.warn('Map not extended:', err);
    mapNote(`Part of the frame has no map yet. ${explain(err)} `, button('Try again', () => { stuck = false; extend(); }));
    syncExport();
  }
}

function showHome(lat, lon) {
  stopLoading();
  place = null;
  showMap(home);
  const [cx, cy] = fromLatLon(home.meta.origin, lat, lon);
  set({ cx, cy });
  describe();
}

function goHome() {
  const { title, subtitle, autoSubtitle, half, lat, lon } = DEFAULTS;
  Object.assign(state, { title, subtitle, autoSubtitle, half });
  syncInputs();
  picker.clear(); picker.show(null);
  $('place').value = '0'; $('street').value = $('street-note').textContent = '';
  showHome(lat, lon);
}

const leave = () => { goHome(); $('frame').focus({ preventScroll: true }); }; // the button just used is gone

/** A new place starts afresh: its own name and the starting width. Colours, lettering and paper stay. */
function choosePlace(next) {
  const neat = (s, max) => [...simplify(home.type, s)].slice(0, max).join('').trim();
  Object.assign(state, { title: neat(next.label, 40), subtitle: neat(next.country, 60), autoSubtitle: true, half: DEFAULTS.half });
  syncInputs();
  $('place').value = $('street').value = $('street-note').textContent = '';
  say('');
  if (atHome(home, next.lat, next.lon, state)) showHome(next.lat, next.lon);
  else goLive(next);
}

/* ---------- framing by hand ---------- */

function pan(dx, dy) { if (data) set({ cx: state.cx + dx * state.half, cy: state.cy + dy * state.half }, { moving: true }); }

/** Zoom by a factor, keeping the point (fx, fy), in map half-widths from the centre, where it is. */
function zoom(factor, fx = 0, fy = 0) {
  if (!data) return;
  const old = state.half, { max } = clampView(state, data.meta);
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
  const raw = home.meta.streets, seen = new Map();
  for (const [name] of raw) seen.set(name, (seen.get(name) || 0) + 1);
  const [ox, oy] = fromLatLon(home.meta.origin, DEFAULTS.lat, DEFAULTS.lon);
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

/* ---------- layout miniatures ---------- */

// Drawn by the poster's own code from a few made-up streets, so they show the real composition
// in the current words, colours, lettering and paper.
const MINI = (() => {
  const shape = (...rings) => {
    const xs = rings.flatMap((r) => r.filter((_, i) => !(i % 2))), ys = rings.flatMap((r) => r.filter((_, i) => i % 2));
    return { rings, box: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)] };
  };
  const E = 4000, lanes = [];
  for (let i = -9; i <= 9; i++) lanes.push(shape([i * 420, -E, i * 420 + 260, E]), shape([-E, i * 420 - 300, E, i * 420 + 300]));
  return {
    water: [shape([700, E, 1250, E, 820, 900, 1300, -500, 1000, -E, 480, -E, 780, -500, 300, 900])],
    parks: [shape([-1500, 300, -620, 420, -560, 1200, -1440, 1080])],
    road0: [shape([-E, -2100, E, 1700])], road1: [shape([-420, -E, -160, E])],
    road2: [shape([-E, 900, E, 500]), shape([-E, -1300, E, -700])], road3: [], road4: lanes,
  };
})();
let miniKey = '';
function drawMinis() {
  const { title, subtitle, lettering, theme, size, landscape, border } = state;
  const key = JSON.stringify([title, subtitle, lettering, theme, size, landscape, border]);
  if (key === miniKey) return;
  miniKey = key;
  for (const c of document.querySelectorAll('#layouts canvas')) {
    const s = { ...state, layout: c.dataset.layout, marker: false, half: 1700, cx: 0, cy: 0 }, L = layout(s);
    c.width = 264; c.height = Math.round((264 * L.h) / L.w);
    draw({ ...canvasPen(c.getContext('2d', { alpha: false }), 264 / L.w), px: L.w / 264 }, s, { type: home.type, layers: MINI, meta: { origin: home.meta.origin } });
  }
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
  for (const [id, l] of Object.entries(LAYOUTS)) {
    const mini = document.createElement('canvas');
    mini.dataset.layout = id;
    mini.setAttribute('aria-hidden', 'true');
    radio($('layouts'), 'layout', id, l.name, mini);
    const about = Object.assign(document.createElement('span'), { id: `about-${id}`, className: 'vh', textContent: l.about });
    $('layouts').append(about);
    document.querySelector(`input[name=layout][value=${id}]`).setAttribute('aria-describedby', about.id);
  }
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
  $('layouts').addEventListener('change', (e) => setLayout(e.target.value));
  $('span').addEventListener('input', (e) => {
    if (!data) return;
    const { max } = clampView(state, data.meta);
    set({ half: MIN_HALF * (max / MIN_HALF) ** (e.target.value / 100) }, { moving: true });
  });
  $('place').addEventListener('change', (e) => {
    if (e.target.value === '') return;
    const [name, lat, lon, half, line] = PLACES[e.target.value];
    goTo(line || name, ...fromLatLon(home.meta.origin, lat, lon), half);
  });
  $('go-home').addEventListener('click', leave);
  $('reset').addEventListener('click', () => {
    state = withXY(DEFAULTS);
    goHome();
    say('Back to the starting poster.');
  });
}

/* ---------- export ---------- */

const say = (text) => { if ($('status').textContent !== text) $('status').textContent = text; };

function fileName(ext, extra = '') {
  const slug = fold(state.title).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'map-poster';
  return `${slug}-${state.size}${state.landscape ? '-landscape' : ''}${state.layout === 'classic' ? '' : `-${state.layout}`}${extra}.${ext}`;
}

/** Why the poster cannot be saved right now, or ''. */
function notReady() {
  if (!data) return 'There is no map to save yet.';
  if (!covers(data, state)) return stuck ? 'Part of the frame has no map yet. Try loading it again, or move back.' : 'The rest of the map is still loading. Try again in a moment.';
  return '';
}

function syncExport() {
  const busy = exporting || !!notReady();
  for (const id of ['png', 'pdf', 'print']) $(id).setAttribute('aria-disabled', busy);
}

async function exportFile(kind, name, make) {
  if (exporting) return;
  if (notReady()) return say(notReady());
  const map = data, view = structuredClone(state); // both fixed now, whatever happens on screen
  const mark = (busy) => { exporting = busy; syncExport(); };
  mark(true);
  say(`Preparing the ${kind}…`);
  try {
    await new Promise((r) => setTimeout(r, 30)); // let the message paint
    const blob = await make(view, map);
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
  if (notReady()) return;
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
    exportFile('PNG', fileName('png', `-${dpi}dpi`), (s, map) => makePNG(s, map, dpi, (p) => say(`Drawing the PNG, ${Math.floor(p * 5) * 20}%`)));
  });
  $('pdf').addEventListener('click', () => exportFile('PDF', fileName('pdf'), makePDF));
  $('print').addEventListener('click', () => { if (notReady()) say(notReady()); else if (!exporting) window.print(); });
  window.addEventListener('beforeprint', fillSheet); // also covers Ctrl+P
  window.addEventListener('afterprint', () => { $('sheet').replaceChildren(); document.body.classList.remove('has-sheet'); });
}

async function setupOffline() {
  if (!('serviceWorker' in navigator)) return;
  try {
    await navigator.serviceWorker.register(new URL('sw.js', BASE), { scope: BASE });
    await navigator.serviceWorker.ready;
    $('offline').textContent = 'Saved on this device. Warsaw now works without a connection; other places need one.';
  } catch (err) { console.warn('Offline copy not available:', err); }
}

/* ---------- start ---------- */

async function start() {
  const offerRetry = (text) => {
    $('loading').replaceChildren(`${text} `, button('Try again', () => location.reload()));
  };
  const slow = setTimeout(offerRetry, 15000, 'Still loading. The connection may be slow.');
  try {
    home = await loadData(BASE);
  } catch (err) {
    console.error(err);
    offerRetry('The studio could not be loaded.');
    return;
  } finally {
    clearTimeout(slow);
  }
  buildControls();
  const saved = restore();
  state = withXY(saved);
  syncInputs();
  const here = place ? -1 : PLACES.findIndex(([, lat, lon, half]) => {
    const [x, y] = fromLatLon(home.meta.origin, lat, lon);
    return Math.hypot(x - state.cx, y - state.cy) < 5 && Math.abs(half - state.half) < 1;
  });
  $('place').value = here < 0 ? '' : here;
  setupControls(); setupFraming(); setupStreets(); setupExport();
  picker = mountWorldPicker($('picker'), choosePlace);
  $('panel').inert = false;
  $('studio').removeAttribute('aria-busy');
  if (place) { picker.show(place); goLive(place, saved.lat, saved.lon); } else { showMap(home); set({}); }
  new ResizeObserver(() => { if (data) schedule(false); }).observe($('wall'));
  setupOffline();
}
start();

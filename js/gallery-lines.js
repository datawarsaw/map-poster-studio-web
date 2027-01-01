// SPDX-License-Identifier: MIT
import { local } from './navigation.js';
// P17.2 Transit Gallery: the My Line posters of the gallery page, and since P18 the Metro and Tram
// Collections above them. Each miniature is the poster itself, drawn by the same code as the studio and
// its files, from the current library.
import { LINE_PRESETS, presetLine } from '../gallery/lines.js';
import { SERIES_PRESETS } from '../gallery/metro-tram.js';
import { SERIES } from './line-atlas.js';
import { library } from './line-ui.js';
import { draw, layout, canvasPen, simplify } from './scene.js';
import { MODES, VIEWS, autoTitle, autoSubtitle, lineSummary, lineCentre } from './line.js';

const $ = (id) => document.getElementById(id);
const el = (tag, props = {}, ...children) => {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
};
const M = 111195.08, FRAME = [400, Math.round((400 * 420) / 297)];

// Every miniature asks which data is current: once for the page is enough.
let current = null;
const shelf = { ...library, index: () => (current ??= library.index().catch((err) => { current = null; throw err; })) };

let typeData = null;
export const typeFace = () => (typeData ??= fetch(new URL('../data/type.json', import.meta.url)).then((r) => {
  if (!r.ok) throw new Error(`type: HTTP ${r.status}`);
  return r.json();
}).catch((err) => { typeData = null; throw err; }));

/** The poster a preset opens as, at A3. No street tiles: a line draws its own map. */
export function posterOf(preset, line, face, landscape) {
  const neat = (s, max) => [...simplify(face, s)].slice(0, max).join('').trim();
  const { lat, lon } = lineCentre(line);
  const state = {
    city: null, line, theme: preset.theme, lettering: preset.lettering, layout: 'classic', size: 'a3', landscape, border: true, marker: false,
    title: neat(autoTitle(line), 40), subtitle: neat(autoSubtitle(line), 60), autoSubtitle: false, custom: { w: 300, h: 400 }, dpi: 300, half: 600, cx: 0, cy: 0,
    story: null, places: [], travel: null, typography: null, route: null, transit: null, palette: null, hidden: [], topo: null, outdoor: null, rail: null,
  };
  const data = { type: face, layers: {}, meta: { regional: true, origin: { lat, lon, mPerLat: M, mPerLon: M * Math.cos((lat * Math.PI) / 180) }, half: 2e6, credit: { text: '', url: '', links: [] } } };
  return { state, data };
}

function paint(card) {
  const { canvas, preset, made } = card;
  if (!made) return;
  const { state, data } = posterOf(preset, made.line, made.face, card.landscape);
  const ratio = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = FRAME[0] * ratio; canvas.height = FRAME[1] * ratio;
  const ctx = canvas.getContext('2d', { alpha: false });
  ctx.fillStyle = '#ebe4d6';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  const { w, h } = layout(state), scale = Math.min(canvas.width / w, canvas.height / h);
  const sheet = document.createElement('canvas');
  sheet.width = Math.round(w * scale); sheet.height = Math.round(h * scale);
  draw({ ...canvasPen(sheet.getContext('2d', { alpha: false }), scale), px: 1 / scale }, state, data);
  ctx.drawImage(sheet, Math.round((canvas.width - sheet.width) / 2), Math.round((canvas.height - sheet.height) / 2));
  canvas.setAttribute('aria-label', `${lineSummary(made.line)}, ${card.landscape ? 'landscape' : 'portrait'}`);
  card.node.dataset.drawn = card.landscape ? 'landscape' : 'portrait';
}

function links(card) {
  const base = local(`./?line=${card.preset.id}${card.landscape ? '&o=landscape' : ''}`);
  card.open.href = base;
  card.wall.href = `${base}&wall=1`;
  card.save.href = `${base}&save=1`;
}

/** What a card is called: a collection's network poster is of a city, the others of a line. */
const heading = (preset, line) => (preset.series && preset.view === 'network'
  ? `${MODES[preset.mode]} network · ${preset.cityName}`
  : `${MODES[preset.mode]} ${line?.name ?? preset.line} · ${line?.cityName ?? preset.cityName}`);

async function load(card) {
  card.note.textContent = 'Drawing the poster…';
  card.retry.hidden = true;
  try {
    const [{ line }, face] = await Promise.all([presetLine(card.preset, shelf), typeFace()]);
    card.made = { line, face };
    paint(card);
    card.note.textContent = '';
    card.title.textContent = heading(card.preset, line);
  } catch (err) {
    console.warn('Gallery poster not drawn:', err);
    card.note.textContent = 'This preview could not be loaded. Check your connection.';
    card.retry.hidden = false;
  }
}

function build(preset) {
  const card = { preset, landscape: Boolean(preset.landscape), made: null };
  const title = el(preset.series ? 'h4' : 'h3', { className: 'gallery-card-city', textContent: heading(preset) });
  card.title = title;
  card.canvas = el('canvas', { width: FRAME[0], height: FRAME[1] });
  card.canvas.setAttribute('role', 'img');
  card.canvas.setAttribute('aria-label', `${title.textContent} poster`);
  card.note = el('p', { className: 'note' });
  card.retry = el('button', { type: 'button', textContent: 'Try again', hidden: true });
  card.retry.addEventListener('click', () => load(card));
  const orient = el('fieldset', { className: 'line-orient' });
  orient.setAttribute('aria-label', `Paper of ${title.textContent}`);
  for (const [value, label] of [['portrait', 'Portrait'], ['landscape', 'Landscape']]) {
    const input = el('input', { type: 'radio', name: `orient-${preset.id}`, value, checked: (value === 'landscape') === card.landscape });
    input.addEventListener('change', () => { card.landscape = value === 'landscape'; links(card); paint(card); });
    orient.append(el('label', {}, input, el('span', { textContent: label })));
  }
  const action = (textContent, quiet) => {
    const a = el('a', { className: `gallery-open-link${quiet ? ' quiet' : ''}`, textContent });
    a.setAttribute('aria-label', `${textContent}: ${title.textContent}`);
    return a;
  };
  card.open = action('Open in editor', false);
  card.wall = action('Preview on a wall', true);
  card.save = action('Save to My Studio', true);
  links(card);
  const shows = preset.series && preset.view === 'line' ? 'One line, every stop' : VIEWS[preset.view];
  const meta = el('div', { className: 'gallery-card-meta' }, el('span', { textContent: shows }), el('span', { textContent: preset.note }));
  card.node = el('div', { className: 'gallery-card transit-card line-card' },
    card.canvas,
    el('div', { className: 'gallery-card-body' }, title, meta, card.note, card.retry),
    el('div', { className: 'gallery-card-actions line-actions' }, orient, card.open, card.wall, card.save));
  card.node.setAttribute('role', 'listitem');
  card.node.dataset.line = preset.id;
  return card;
}

/** One row of choices; exactly one is taken, '' for all. */
function row(id, name, options, choose) {
  for (const [value, label] of [['', 'All'], ...options]) {
    const input = el('input', { type: 'radio', name, value, checked: value === '' });
    input.addEventListener('change', () => choose(value));
    $(id).append(el('label', {}, input, el('span', { textContent: label })));
  }
}
const unique = (presets, key, label) => [...new Map(presets.map((p) => [p[key], label(p)]))];
const posters = (n) => `${n} ${n === 1 ? 'poster' : 'posters'}`;

/** The two collections: which of them, and which city. */
function seriesFilters(cards) {
  const chosen = { series: '', city: '' };
  const apply = () => {
    const shown = new Map(Object.keys(SERIES).map((k) => [k, 0]));
    for (const c of cards) {
      c.node.hidden = Boolean((chosen.series && c.preset.series !== chosen.series) || (chosen.city && c.preset.city !== chosen.city));
      if (!c.node.hidden) shown.set(c.preset.series, shown.get(c.preset.series) + 1);
    }
    for (const [key, n] of shown) {
      $(`series-${key}`).hidden = Boolean(chosen.series && chosen.series !== key);
      $(`series-${key}-none`).hidden = n > 0;
    }
    $('series-count').textContent = posters([...shown.values()].reduce((a, b) => a + b, 0));
  };
  row('filter-series', 'filter-series', Object.entries(SERIES), (v) => { chosen.series = v; apply(); });
  row('filter-series-city', 'filter-series-city', unique(SERIES_PRESETS, 'city', (p) => p.cityName), (v) => { chosen.city = v; apply(); });
  apply();
}

function filters(cards) {
  const chosen = { city: '', mode: '' };
  const apply = () => {
    let n = 0;
    for (const c of cards) {
      c.node.hidden = Boolean((chosen.city && c.preset.city !== chosen.city) || (chosen.mode && c.preset.mode !== chosen.mode));
      if (!c.node.hidden) n++;
    }
    $('line-count').textContent = posters(n);
  };
  row('filter-city', 'filter-city', unique(LINE_PRESETS, 'city', (p) => p.cityName), (v) => { chosen.city = v; apply(); });
  row('filter-mode', 'filter-mode', unique(LINE_PRESETS, 'mode', (p) => MODES[p.mode]), (v) => { chosen.mode = v; apply(); });
  apply();
}

/** Who made the data, under what terms: the current library says, not the page. */
async function credits() {
  try {
    const index = await shelf.index();
    const parts = Object.values(index.cities).flatMap((c) => [`${c.name}: ${c.source.short}`]);
    for (const id of ['series-credits', 'line-credits']) $(id).textContent = parts.join(' · ');
  } catch (err) { console.warn('Credits not read:', err); }
}

const grid = $('line-gallery-grid');
if (grid) {
  const cards = LINE_PRESETS.map(build), collected = SERIES_PRESETS.map(build);
  grid.append(...cards.map((c) => c.node));
  for (const card of collected) $(`series-${card.preset.series}-grid`).append(card.node);
  filters(cards);
  seriesFilters(collected);
  credits();
  const seen = new IntersectionObserver((entries) => {
    for (const e of entries) {
      if (!e.isIntersecting) continue;
      seen.unobserve(e.target);
      load([...cards, ...collected].find((c) => c.node === e.target));
    }
  }, { rootMargin: '600px' });
  for (const c of [...collected, ...cards]) seen.observe(c.node);
  if (location.hash === '#my-line' || location.hash === '#metro-tram') $(location.hash.slice(1)).scrollIntoView();
}

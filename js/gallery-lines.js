// SPDX-License-Identifier: MIT
// P17.2 Transit Gallery: the My Line posters of the gallery page. Each miniature is the poster itself,
// drawn by the same code as the studio and its files, from the current library.
import { LINE_PRESETS, presetLine } from '../gallery/lines.js';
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
  const base = `./?line=${card.preset.id}${card.landscape ? '&o=landscape' : ''}`;
  card.open.href = base;
  card.wall.href = `${base}&wall=1`;
  card.save.href = `${base}&save=1`;
}

async function load(card) {
  card.note.textContent = 'Drawing the poster…';
  card.retry.hidden = true;
  try {
    const [{ line }, face] = await Promise.all([presetLine(card.preset, library), typeFace()]);
    card.made = { line, face };
    paint(card);
    card.note.textContent = '';
    card.title.textContent = `${MODES[line.mode]} ${line.name} · ${line.cityName}`;
  } catch (err) {
    console.warn('Gallery poster not drawn:', err);
    card.note.textContent = 'This preview could not be loaded. Check your connection.';
    card.retry.hidden = false;
  }
}

function build(preset) {
  const card = { preset, landscape: false, made: null };
  const title = el('h3', { className: 'gallery-card-city', textContent: `${MODES[preset.mode]} ${preset.line} · ${preset.cityName}` });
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
    const input = el('input', { type: 'radio', name: `orient-${preset.id}`, value, checked: value === 'portrait' });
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
  const meta = el('div', { className: 'gallery-card-meta' }, el('span', { textContent: VIEWS[preset.view] }), el('span', { textContent: preset.note }));
  card.node = el('div', { className: 'gallery-card transit-card line-card' },
    card.canvas,
    el('div', { className: 'gallery-card-body' }, title, meta, card.note, card.retry),
    el('div', { className: 'gallery-card-actions line-actions' }, orient, card.open, card.wall, card.save));
  card.node.setAttribute('role', 'listitem');
  card.node.dataset.line = preset.id;
  return card;
}

function filters(cards) {
  const chosen = { city: '', mode: '' };
  const apply = () => {
    let n = 0;
    for (const c of cards) {
      c.node.hidden = Boolean((chosen.city && c.preset.city !== chosen.city) || (chosen.mode && c.preset.mode !== chosen.mode));
      if (!c.node.hidden) n++;
    }
    $('line-count').textContent = `${n} ${n === 1 ? 'poster' : 'posters'}`;
  };
  const row = (id, key, options) => {
    for (const [value, label] of [['', 'All'], ...options]) {
      const input = el('input', { type: 'radio', name: `filter-${key}`, value, checked: value === '' });
      input.addEventListener('change', () => { chosen[key] = value; apply(); });
      $(id).append(el('label', {}, input, el('span', { textContent: label })));
    }
  };
  const unique = (key, label) => [...new Map(LINE_PRESETS.map((p) => [p[key], label(p)]))];
  row('filter-city', 'city', unique('city', (p) => p.cityName));
  row('filter-mode', 'mode', unique('mode', (p) => MODES[p.mode]));
  apply();
}

/** Who made the data, under what terms: the current library says, not the page. */
async function credits() {
  try {
    const index = await library.index();
    const parts = Object.values(index.cities).flatMap((c) => [`${c.name}: ${c.source.short}`]);
    $('line-credits').textContent = parts.join(' · ');
  } catch (err) { console.warn('Credits not read:', err); }
}

const grid = $('line-gallery-grid');
if (grid) {
  const cards = LINE_PRESETS.map(build);
  grid.append(...cards.map((c) => c.node));
  filters(cards);
  credits();
  const seen = new IntersectionObserver((entries) => {
    for (const e of entries) {
      if (!e.isIntersecting) continue;
      seen.unobserve(e.target);
      load(cards.find((c) => c.node === e.target));
    }
  }, { rootMargin: '600px' });
  for (const c of cards) seen.observe(c.node);
  if (location.hash === '#my-line') $('my-line').scrollIntoView();
}

// SPDX-License-Identifier: MIT
import { local } from './navigation.js';
// P19 gallery section: Legendary Railways & Historical Networks.
// Draws faithful live thumbnails using the studio's own draw()/layout()/canvasPen() engine, with
// collection, era and country filters, portrait/landscape switching, source credits and A3 proof links.
import { P19_PRESETS, P19_COLLECTIONS, P19_ERAS } from '../gallery/p19.js';
import { validateHistNet, histNetCentre, histNetSummary } from './history-network.js';
import { validateRail, railBox } from './rail.js';
import { validateRoute } from './route.js';
import { loadBasemap } from './rail-base.js';
import { draw, layout, canvasPen, simplify } from './scene.js';

const $ = (id) => document.getElementById(id);
const el = (tag, props = {}, ...children) => {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
};
const M = 111195.08;
const FRAME = [400, Math.round((400 * 420) / 297)];

let typeData = null;
const typeFace = () => (typeData ??= fetch(new URL('../data/type.json', import.meta.url)).then((r) => {
  if (!r.ok) throw new Error(`type: HTTP ${r.status}`);
  return r.json();
}).catch((err) => { typeData = null; throw err; }));

const baseReady = () => loadBasemap(new URL('../maps/basemap.json', import.meta.url));

const EMPTY_LAYERS = { water: [], parks: [], road0: [], road1: [], road2: [], road3: [], road4: [] };
function posterOf(preset, payload, face, landscape) {
  const neat = (s, max) => [...simplify(face, s)].slice(0, max).join('').trim();
  const base = {
    city: null, line: null, histNet: null, rail: null, route: null,
    theme: preset.theme, lettering: preset.lettering, layout: 'classic', size: 'a3', landscape,
    border: true, marker: false,
    title: neat(payload.title || preset.title, 40),
    subtitle: neat(payload.subtitle || preset.subtitle, 60),
    autoSubtitle: false, custom: { w: 300, h: 400 }, dpi: 300,
    half: 600, cx: 0, cy: 0,
    story: null, places: [], travel: null, typography: null, transit: null,
    palette: null, hidden: [], topo: null, outdoor: null,
  };
  if (payload.histNet) {
    const net = payload.histNet;
    const { lat, lon } = histNetCentre(net);
    return {
      state: { ...base, histNet: net },
      data: { type: face, layers: EMPTY_LAYERS, meta: { regional: true, origin: { lat, lon, mPerLat: M, mPerLon: M * Math.cos((lat * Math.PI) / 180) }, half: 2e6, credit: { text: '', url: '', links: [] } } },
    };
  }
  const rail = payload.rail, route = payload.route;
  const box = railBox(rail, route) || { lat: 52.0, lon: 19.0, w: 400000, h: 400000 };
  const state = { ...base, rail, route };
  const L = layout(state);
  const half = Math.min(2e6, Math.max(box.w / 2, box.h / 2 / (L.map.h / L.map.w)) * 1.18) / L.zoom;
  return {
    state: { ...state, half },
    data: { type: face, layers: EMPTY_LAYERS, meta: { regional: true, origin: { lat: box.lat, lon: box.lon, mPerLat: M, mPerLon: M * Math.cos((box.lat * Math.PI) / 180) }, half: 2e6, credit: { text: '', url: '', links: [] } } },
  };
}

function paint(card) {
  const { canvas, preset, made } = card;
  if (!made) return;
  const { state, data } = posterOf(preset, made.payload, made.face, card.landscape);
  const ratio = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = FRAME[0] * ratio; canvas.height = FRAME[1] * ratio;
  const ctx = canvas.getContext('2d', { alpha: false });
  ctx.fillStyle = '#ebe4d6';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  const { w, h } = layout(state), sc = Math.min(canvas.width / w, canvas.height / h);
  const sheet = document.createElement('canvas');
  sheet.width = Math.round(w * sc); sheet.height = Math.round(h * sc);
  draw({ ...canvasPen(sheet.getContext('2d', { alpha: false }), sc), px: 1 / sc }, state, data);
  ctx.drawImage(sheet, Math.round((canvas.width - sheet.width) / 2), Math.round((canvas.height - sheet.height) / 2));
  const label = made.payload.histNet ? histNetSummary(made.payload.histNet) : `${preset.title} (${preset.year})`;
  canvas.setAttribute('aria-label', `${label}, ${card.landscape ? 'landscape' : 'portrait'}`);
  card.node.dataset.drawn = card.landscape ? 'landscape' : 'portrait';
}

function links(card) {
  const base = local(`./?p19=${card.preset.id}${card.landscape ? '&o=landscape' : '&o=portrait'}`);
  card.open.href = base;
  card.wall.href = `${base}&wall=1`;
  card.save.href = `${base}&save=1`;
}

async function load(card) {
  card.note.textContent = 'Drawing the poster…';
  card.retry.hidden = true;
  try {
    const [resp, face] = await Promise.all([
      fetch(new URL(`../${card.preset.file}`, import.meta.url)),
      typeFace(),
      card.preset.collection === 'legendary' ? baseReady() : Promise.resolve(),
    ]);
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
    const d = await resp.json();
    const payload = d.histNet
      ? { title: d.title, subtitle: d.subtitle, histNet: validateHistNet(d.histNet, { strict: true }) }
      : { title: d.title, subtitle: d.subtitle, rail: validateRail(d.rail, { strict: true }), route: validateRoute(d.route, { strict: true }) };
    card.made = { payload, face };
    paint(card);
    card.note.textContent = '';
  } catch (err) {
    console.warn('P19 preview failed:', err);
    card.note.textContent = 'This preview could not be loaded.';
    card.retry.hidden = false;
  }
}

function build(preset) {
  const card = { preset, landscape: Boolean(preset.landscape), made: null };
  const title = el('h4', { className: 'gallery-card-city', textContent: `${preset.title} (${preset.year})` });
  card.canvas = el('canvas', { width: FRAME[0], height: FRAME[1] });
  card.canvas.setAttribute('role', 'img');
  card.canvas.setAttribute('aria-label', `${preset.title} (${preset.year}) poster`);
  card.note = el('p', { className: 'note' });
  card.retry = el('button', { type: 'button', textContent: 'Try again', hidden: true });
  card.retry.addEventListener('click', () => load(card));

  const orient = el('fieldset', { className: 'line-orient' });
  orient.setAttribute('aria-label', `Paper of ${preset.title}`);
  for (const [value, label] of [['portrait', 'Portrait'], ['landscape', 'Landscape']]) {
    const input = el('input', { type: 'radio', name: `orient-p19-${preset.id}`, value, checked: (value === 'landscape') === card.landscape });
    input.addEventListener('change', () => { card.landscape = value === 'landscape'; links(card); paint(card); });
    orient.append(el('label', {}, input, el('span', { textContent: label })));
  }

  const action = (textContent, quiet) => {
    const a = el('a', { className: `gallery-open-link${quiet ? ' quiet' : ''}`, textContent });
    a.setAttribute('aria-label', `${textContent}: ${preset.title} (${preset.year})`);
    return a;
  };
  card.open = action('Open in editor', false);
  card.wall = action('Preview on a wall', true);
  card.save = action('Save to My Studio', true);
  links(card);

  const srcLinks = el('p', { className: 'note p19-sources' },
    `Verified ${preset.verified} · `,
    ...preset.sources.flatMap((s, i) => [
      ...(i > 0 ? [' · '] : []),
      el('a', { href: s.url, target: '_blank', rel: 'noopener noreferrer', textContent: s.name.split(',')[0] }),
    ]),
  );

  const meta = el('div', { className: 'gallery-card-meta' },
    el('span', { textContent: `${preset.country} · ${P19_ERAS[preset.era]}` }),
    el('span', { textContent: preset.note }),
  );
  card.node = el('div', { className: 'gallery-card transit-card line-card p19-card' },
    card.canvas,
    el('div', { className: 'gallery-card-body' }, title, meta, srcLinks, card.note, card.retry),
    el('div', { className: 'gallery-card-actions line-actions' }, orient, card.open, card.wall, card.save));
  card.node.setAttribute('role', 'listitem');
  card.node.dataset.p19 = preset.id;
  card.node.dataset.collection = preset.collection;
  card.node.dataset.era = preset.era;
  card.node.dataset.country = preset.country;
  return card;
}

function row(id, name, options, choose) {
  const host = $(id);
  if (!host) return;
  for (const [value, label] of [['', 'All'], ...options]) {
    const input = el('input', { type: 'radio', name, value, checked: value === '' });
    input.addEventListener('change', () => choose(value));
    host.append(el('label', {}, input, el('span', { textContent: label })));
  }
}

const section = $('legendary-railways');
if (section) {
  const cards = P19_PRESETS.map(build);
  for (const c of cards) $(`p19-${c.preset.collection}-grid`).append(c.node);

  const chosen = { collection: '', era: '', country: '' };
  const apply = () => {
    const shown = new Map(Object.keys(P19_COLLECTIONS).map((k) => [k, 0]));
    for (const c of cards) {
      const hide = Boolean(
        (chosen.collection && c.preset.collection !== chosen.collection)
        || (chosen.era && c.preset.era !== chosen.era)
        || (chosen.country && c.preset.country !== chosen.country),
      );
      c.node.hidden = hide;
      if (!hide) shown.set(c.preset.collection, shown.get(c.preset.collection) + 1);
    }
    for (const [key, n] of shown) {
      $(`p19-${key}`).hidden = Boolean((chosen.collection && chosen.collection !== key) || n === 0);
    }
    const total = [...shown.values()].reduce((a, b) => a + b, 0);
    $('p19-count').textContent = `${total} ${total === 1 ? 'poster' : 'posters'}`;
  };

  row('filter-p19-collection', 'filter-p19-collection', Object.entries(P19_COLLECTIONS), (v) => { chosen.collection = v; apply(); });
  row('filter-p19-era', 'filter-p19-era', Object.entries(P19_ERAS), (v) => { chosen.era = v; apply(); });
  const countries = [...new Set(P19_PRESETS.map((p) => p.country))].map((c) => [c, c]);
  row('filter-p19-country', 'filter-p19-country', countries, (v) => { chosen.country = v; apply(); });
  apply();

  // Render all 8 P19 thumbnails eagerly so desktop and mobile never stall on lazy placeholders.
  for (const c of cards) load(c);

  if (location.hash === '#legendary-railways') section.scrollIntoView();
}

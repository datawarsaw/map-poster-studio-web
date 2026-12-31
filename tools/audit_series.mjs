// SPDX-License-Identifier: MIT
// Draws every Metro and Tram Collection poster on every kind of paper, without a browser, and looks for
// what would spoil a print: ink outside the margins, names on one another or off their map, a name that
// must stand and does not, lists running into the small print, lettering too small to read, letters the
// typefaces do not have, and a poster that does not survive saving.
//   node tools/audit_series.mjs            the ready-made posters on five papers, both ways up
//   node tools/audit_series.mjs --lines    every variant of every metro and tram line as a collection poster
import { readFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { SERIES_PRESETS } from '../gallery/metro-tram.js';
import { presetLine } from '../gallery/lines.js';
import { buildLine, validateLine, lineCentre, autoTitle, autoSubtitle } from '../js/line.js';
import { loadAtlas } from '../js/line-atlas.js';
import { draw, layout, simplify } from '../js/scene.js';

const root = fileURLToPath(new URL('..', import.meta.url));
const read = (p) => JSON.parse(readFileSync(root + p, 'utf8'));
export const library = {
  index: async () => read('transit/index.json'),
  city: async (e) => read(`transit/${e.path}city.json`),
  line: async (e, r) => read(`transit/${e.path}${r.file}`),
  net: async (e, city, mode) => (city.modes[mode] ? read(`transit/${e.path}${city.modes[mode]}`) : []),
};
export const SIZES = ['a5', 'a4', 'a3', '50x70', 'square'];

/** The studio's state for a preset, as js/app.js opens it. */
export function posterOf(type, preset, line, size, landscape, extra = {}) {
  const neat = (s, max) => [...simplify(type, s)].slice(0, max).join('').trim();
  const { lat, lon } = lineCentre(line), M = 111195.08;
  const state = {
    city: null, line, theme: preset.theme, lettering: preset.lettering, layout: 'classic', size, landscape, border: true, marker: false,
    title: neat(autoTitle(line), 40), subtitle: neat(autoSubtitle(line), 60), autoSubtitle: false, custom: { w: 300, h: 400 }, dpi: 300, half: 600, cx: 0, cy: 0,
    story: null, places: [], travel: null, typography: null, route: null, transit: null, palette: null, hidden: [], topo: null, outdoor: null, rail: null, ...extra,
  };
  const data = { type, layers: {}, meta: { regional: true, origin: { lat, lon, mPerLat: M, mPerLon: M * Math.cos((lat * Math.PI) / 180) }, half: 2e6, credit: { text: '', url: '', links: [] } } };
  return { state, data };
}

const apart = (A, B) => {
  for (const P of [A, B]) for (let i = 0; i < 2; i++) {
    const nx = -(P[i + 1][1] - P[i][1]), ny = P[i + 1][0] - P[i][0];
    const span = (Q) => Q.map(([x, y]) => x * nx + y * ny);
    if (Math.max(...span(A)) <= Math.min(...span(B)) + 1e-6 || Math.max(...span(B)) <= Math.min(...span(A)) + 1e-6) return true;
  }
  return false;
};

/** One poster: what is wrong with it (none: []), and a few figures. */
export function check(state, data) {
  const problems = [], L = layout(state), seen = [];
  let clipped = 0, out = 0, ink = 0, bad = 0;
  const corner = (x, y) => (x < 0.01 || x > L.w - 0.01) && (y < 0.01 || y > L.h - 0.01);
  const point = (x, y) => {
    ink++;
    if (!Number.isFinite(x) || !Number.isFinite(y)) bad++;
    else if (!clipped && !corner(x, y) && (x < L.m * 0.5 || x > L.w - L.m * 0.5 || y < L.m * 0.3 || y > L.h - L.m * 0.3)) out++;
  };
  draw({ eps: 0.2, M: point, L: point, Q: (a, b, x, y) => point(x, y), Z() {}, fill() {}, stroke() {}, clip() { clipped++; }, unclip() { clipped--; }, link() {}, audit: (a) => seen.push(a) }, state, data);
  const a = seen.find((x) => x.series)?.series;
  if (!a) return { problems: ['not drawn as a collection poster'] };
  if (bad) problems.push(`${bad} points are not numbers`);
  if (out) problems.push(`${out} points of lettering or art outside the margin`);
  if (clipped) problems.push('a clip left open');
  if (a.bottom > a.footTop + 0.3 * L.u) problems.push(`the list runs ${((a.bottom - a.footTop) / L.u).toFixed(1)}u into what stands under it`);
  const must = a.lost.filter((id) => a.must.includes(id));
  if (must.length) problems.push(`names that must stand are missing: ${must.join(' ')}`);
  for (const [i, p] of a.labels.entries()) {
    if (p.poly.some(([x, y]) => x < a.area.x - 0.01 || x > a.area.x + a.area.w + 0.01 || y < a.area.y - 0.01 || y > a.area.y + a.area.h + 0.01)) problems.push(`name ${p.id} leaves its map`);
    if (a.labels.slice(i + 1).some((q) => !apart(p.poly, q.poly))) problems.push(`name ${p.id} lies on another`);
    if (p.crossing && !a.must.includes(p.id)) problems.push(`name ${p.id} lies on a line`);
  }
  for (const [i, row] of (a.rows || []).entries()) { // the ladder and the ticket: a row ends before the next begins
    const next = a.rows[i + 1];
    if (next && next.col === row.col && next.top < row.bottom + 0.15 * L.u) problems.push(`${row.stop} runs into ${next.stop}`);
  }
  if (a.smallest !== undefined && a.smallest < 0.72 * L.u) problems.push(`a name set at ${(a.smallest / L.u).toFixed(2)}u`);
  return { problems, ink, audit: a, unit: L.u };
}

export async function audit({ sizes = SIZES, presets = SERIES_PRESETS, extra = {} } = {}) {
  const type = read('data/type.json');
  const stats = { posters: 0, problems: [], smallest: 99, namesPlaced: 0, namesLeftOut: 0 };
  for (const preset of presets) {
    const { line, exact } = await presetLine(preset, library);
    if (!exact) stats.problems.push(`${preset.id}: ${preset.from} → ${preset.to} is no longer one trip`);
    const saved = validateLine(JSON.parse(JSON.stringify(line)), { strict: true });
    if (JSON.stringify(saved) !== JSON.stringify(line)) stats.problems.push(`${preset.id}: does not survive saving`);
    const names = [...line.stops.map((s) => s[0]), ...line.atlas.stations.map((s) => s[0]), ...line.atlas.lines.map((l) => l.n)];
    for (const name of names) for (const c of simplify(type, name)) if (!['text', 'grotesk', 'condensed', 'didone'].every((f) => type[f].g[c])) stats.problems.push(`${preset.id}: no glyph for ${c}`);
    for (const view of [preset.view, ...(preset.view === 'line' ? ['segment'] : [])]) {
      for (const size of sizes) {
        for (const landscape of [false, true]) {
          const { state, data } = posterOf(type, preset, { ...line, view, dedication: 'Every morning — zażółć gęślą jaźń, hyvää matkaa', date: '2015-06-12' }, size, landscape, extra);
          const r = check(state, data), where = `${preset.id} ${view} ${size} ${landscape ? 'landscape' : 'portrait'}`;
          stats.posters++;
          for (const p of r.problems) stats.problems.push(`${where}: ${p}`);
          if (r.audit) {
            stats.namesPlaced += r.audit.labels.length;
            stats.namesLeftOut += r.audit.lost.length;
            if (r.audit.smallest !== undefined) stats.smallest = Math.min(stats.smallest, r.audit.smallest / r.unit);
          }
        }
      }
    }
  }
  return stats;
}

/** Any line a visitor may choose, as a collection poster: A3, both views, portrait and landscape. sample:
 *  the longest and the most used variant of each line only. */
export async function auditLines({ sample = false } = {}) {
  const type = read('data/type.json'), index = await library.index();
  const stats = { posters: 0, lines: 0, problems: [], smallest: 99 };
  for (const [key, entry] of Object.entries(index.cities)) {
    const city = await library.city(entry);
    for (const series of ['metro', 'tram']) {
      if (!city.lines.some((l) => l.mode === series)) continue;
      const atlas = await loadAtlas(library, key, entry, city, series), net = await library.net(entry, city, series);
      for (const route of city.lines.filter((l) => l.mode === series)) {
        const file = await library.line(entry, route);
        let variants = file.variants;
        if (sample) variants = [...new Set([variants.reduce((a, b) => (b.stops.length > a.stops.length ? b : a)), variants.reduce((a, b) => (b.trips > a.trips ? b : a))])];
        stats.lines++;
        for (const [n, variant] of variants.entries()) {
          const plain = buildLine({ key, city, route, file, variant, from: 0, to: variant.stops.length - 1, net });
          const line = validateLine({ ...plain, series, atlas }, { strict: true });
          const preset = { theme: series === 'metro' ? 'ink' : 'ivory', lettering: series === 'metro' ? 'grotesk' : 'didone' };
          for (const view of n ? ['line'] : ['line', 'network']) {
            for (const landscape of [false, true]) {
              const { state, data } = posterOf(type, preset, { ...line, view }, 'a3', landscape);
              const r = check(state, data);
              stats.posters++;
              for (const p of r.problems) stats.problems.push(`${key} ${route.short} ${variant.key} ${view} ${landscape ? 'landscape' : 'portrait'}: ${p}`);
              if (r.audit?.smallest !== undefined) stats.smallest = Math.min(stats.smallest, r.audit.smallest / r.unit);
            }
          }
        }
      }
    }
  }
  return stats;
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const started = Date.now(), s = process.argv.includes('--lines') ? await auditLines() : await audit();
  console.log(s.problems.slice(0, 60).join('\n'));
  console.log(JSON.stringify({ ...s, problems: s.problems.length, smallest: Number(s.smallest.toFixed(2)), seconds: Math.round((Date.now() - started) / 1000) }));
  process.exitCode = s.problems.length ? 1 : 0;
}

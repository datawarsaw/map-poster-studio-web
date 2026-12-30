// SPDX-License-Identifier: MIT
// Draws My Line posters from the published sets without a browser and looks for what would spoil a print:
// ink outside the sheet's margins, a stop list running into the small print, names that cover each other
// or the line, ends of a ride left without a name, and letters the typefaces do not have.
//   node tools/audit_posters.mjs            every variant of both cities
//   node tools/audit_posters.mjs --sample   the longest variant of every line
import { readFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { buildLine } from '../js/line.js';
import { draw, layout, simplify } from '../js/scene.js';

const root = fileURLToPath(new URL('..', import.meta.url));
const read = (p) => JSON.parse(readFileSync(root + p, 'utf8'));

const BASE = { lettering: 'didone', theme: 'ivory', custom: { w: 300, h: 400 }, border: true, dpi: 300, autoSubtitle: false, half: 600 };

export const FORMATS = [
  { size: 'a3', landscape: false }, { size: 'a3', landscape: true },
  { size: '50x70', landscape: false }, { size: 'square', landscape: false },
];

export function audit({ sample = false, formats = FORMATS, only = null } = {}) {
  const type = read('data/type.json'), index = read('transit/index.json');
  // no street tiles are drawn under a line: the map is only an origin
  const data = { type, layers: {}, meta: { regional: true, origin: { lat: 52.23, lon: 21.016, mPerLat: 111195.08, mPerLon: 68000 }, half: 2e6, credit: { text: 'x', url: '', links: [] } } };
  const stats = { posters: 0, labels: 0, dropped: 0, endCrossings: 0, listMin: 99, problems: [] };
  const fail = (where, why) => { if (stats.problems.length < 60) stats.problems.push(`${where}: ${why}`); else stats.problems.push(''); };

  for (const [key, entry] of Object.entries(index.cities)) {
    const city = read(`transit/${entry.path}city.json`);
    const nets = Object.fromEntries(Object.entries(city.modes).map(([mode, f]) => [mode, read(`transit/${entry.path}${f}`)]));
    for (const [name] of city.lines.flatMap((r) => Object.values(read(`transit/${entry.path}${r.file}`).stops))) {
      for (const c of simplify(type, name)) if (!type.text.g[c]) fail(`${key} ${name}`, `no glyph for ${c}`);
    }
    for (const route of city.lines) {
      if (only && !only(key, route)) continue;
      const file = read(`transit/${entry.path}${route.file}`);
      let variants = file.variants;
      if (sample) variants = [variants.reduce((a, b) => (b.stops.length > a.stops.length ? b : a))];
      for (const variant of variants) {
        const base = buildLine({ key, city, route, file, variant, from: 0, to: variant.stops.length - 1, net: nets[route.mode] });
        for (const format of formats) {
          for (const view of ['segment', 'line']) {
            const line = { ...base, view, dedication: 'Every morning — zażółć gęślą jaźń, hyvää matkaa', date: '2015-06-12' };
            const state = { ...BASE, ...format, layout: 'classic', line, title: `${route.short}`, subtitle: 'x', marker: false, route: null, story: null, places: [], travel: null, typography: null, transit: null, palette: null, hidden: [], topo: null, outdoor: null, rail: null, city: null, cx: 0, cy: 0 };
            const where = `${key} ${route.short} ${variant.key} ${format.size}${format.landscape ? ' landscape' : ''} ${view}`;
            const L = layout(state), seen = [];
            let clipped = 0, out = 0;
            const corner = (x, y) => (x < 0.01 || x > L.w - 0.01) && (y < 0.01 || y > L.h - 0.01); // the paper itself
            const point = (x, y) => { if (!clipped && !corner(x, y) && (x < L.m * 0.5 || x > L.w - L.m * 0.5 || y < L.m * 0.3 || y > L.h - L.m * 0.3)) out++; };
            const pen = {
              eps: 0.2, M: point, L: point, Q: (a, b, x, y) => point(x, y), Z() {}, fill() {}, stroke() {},
              clip() { clipped++; }, unclip() { clipped--; }, link() {}, audit: (a) => seen.push(a),
            };
            draw(pen, state, data);
            stats.posters++;
            if (out) fail(where, `${out} points of lettering or art outside the margin`);
            for (const a of seen) {
              if (a.bottom !== undefined && a.bottom > a.footTop + 0.3 * L.u) fail(where, `the stop list runs ${((a.bottom - a.footTop) / L.u).toFixed(1)}u into the small print`);
              if (a.plan?.list) {
                const { list, info } = a.plan, colW = info.w / list.cols;
                for (let i = line.from; i <= line.to; i++) {
                  const set = simplify(type, line.stops[i][0]);
                  let w = 0, prev = '';
                  for (const c of set) { w += (type.text.k[prev + c] || 0) + type.text.g[c][0] + 0.02 * type.text.upm; prev = c; }
                  const real = Math.min(list.size, (colW - 1.55 * list.size - 0.8 * L.u) / (w / type.text.upm)) / L.u;
                  if (real < stats.listMin) { stats.listMin = real; stats.worst = `${where}: ${line.stops[i][0]} (${list.cols} columns, size ${(list.size / L.u).toFixed(2)}u)`; }
                }
              }
              if (a.labels) {
                const { labels, map } = a;
                stats.labels += labels.length;
                stats.dropped += a.wanted - labels.length;
                labels.forEach((p, i) => {
                  if (p.x < map.x - 0.01 || p.y < map.y - 0.01 || p.x + p.w > map.x + map.w + 0.01 || p.y + p.h > map.y + map.h + 0.01) fail(where, 'a name leaves the map');
                  if (p.crossing && !p.end) fail(where, 'a name lies on the line');
                  if (p.crossing && p.end) stats.endCrossings++;
                  for (const q of labels.slice(i + 1)) if (p.x < q.x + q.w - 0.01 && p.x + p.w > q.x + 0.01 && p.y < q.y + q.h - 0.01 && p.y + p.h > q.y + 0.01) fail(where, 'two names overlap');
                });
                const ends = new Set([String(line.from), String(line.to)]);
                const projected = a.markers.filter((m) => ends.has(m.id) && m.x >= map.x && m.x <= map.x + map.w);
                const need = view === 'line' && line.stops[line.from][0] === line.stops[line.to][0] ? 1 : projected.length; // a loop is named once
                if (labels.filter((p) => p.end).length < Math.min(need, a.wanted)) { stats.endsUnnamed = (stats.endsUnnamed || 0) + 1; stats.unnamed = where; }
              }
            }
          }
        }
      }
    }
  }
  return stats;
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const started = Date.now();
  const s = audit({ sample: process.argv.includes('--sample') });
  const count = s.problems.length;
  console.log(s.problems.filter(Boolean).join('\n'));
  console.log(JSON.stringify({ ...s, problems: count, listMin: Number(s.listMin.toFixed(2)), seconds: Math.round((Date.now() - started) / 1000) }));
  process.exitCode = count ? 1 : 0;
}

// Deterministic checks of P17 on the published sets of both cities (real data, no network).
//   node --test tests/
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import {
  buildLine, validateLine, between, lengthOf, geometry, stopLabels, variantLabels, calendarText, clockText, weekdays, autoTitle, autoSubtitle, metres,
} from '../js/line.js';
import { draw, layout } from '../js/scene.js';
import { makeSVG, makePDF, makePrintPDF } from '../js/export.js';
import { projectText, readProject } from '../js/project.js';

const root = fileURLToPath(new URL('..', import.meta.url));
const read = (p) => JSON.parse(readFileSync(root + p, 'utf8'));
const index = read('transit/index.json');
const type = read('data/type.json'), home = read('data/warsaw.json');

const cities = Object.entries(index.cities).map(([key, entry]) => {
  const city = read(`transit/${entry.path}city.json`);
  const files = new Map(city.lines.map((l) => [l.id, read(`transit/${entry.path}${l.file}`)]));
  const nets = Object.fromEntries(Object.entries(city.modes).map(([mode, f]) => [mode, read(`transit/${entry.path}${f}`)]));
  return { key, entry, city, files, nets };
});

const make = (c, route, variant, from = 0, to = variant.stops.length - 1, keep = null) => buildLine({
  key: c.key, city: c.city, route, file: c.files.get(route.id), variant, from, to, net: c.nets[route.mode], keep,
});

export const SAMPLES = { warsaw: ['17', 'M2', '180'], helsinki: ['4', 'M1', '500'], krakow: ['18'], tampere: ['3'] };
/** The two directions' most used variants of a line. */
function directions(c, short) {
  const route = c.city.lines.find((l) => l.short === short);
  assert.ok(route, `${c.key} has line ${short}`);
  const file = c.files.get(route.id);
  const dirs = [...new Set(file.variants.map((v) => v.dir))].sort();
  assert.equal(dirs.length, 2, `${c.key} ${short} runs both ways`);
  return dirs.map((d) => ({ route, file, variant: file.variants.find((v) => v.dir === d) }));
}

test('every city is in the library, with sources, licences, dates and every file', () => {
  assert.deepEqual(cities.map((c) => c.key).sort(), ['helsinki', 'krakow', 'tampere', 'warsaw']);
  for (const c of cities) {
    const s = c.city.source;
    assert.equal(c.city.version, c.entry.version);
    for (const k of ['operator', 'url', 'produced', 'retrieved', 'validFrom', 'validTo', 'short', 'footer', 'modified', 'sha256']) assert.ok(s[k], `${c.key} ${k}`);
    assert.ok(s.validFrom <= s.validTo && s.licences.length && s.credits.length);
    for (const l of c.city.lines) assert.ok(existsSync(`${root}transit/${c.entry.path}${l.file}`));
    if (c.entry.only) assert.ok(c.city.lines.length >= 2 && c.city.lines.every((l) => c.entry.only.includes(l.mode)), c.key);
    else assert.ok(c.city.lines.length > 300);
  }
  assert.match(cities.find((c) => c.key === 'warsaw').city.source.footer, /OpenStreetMap/);
  assert.match(cities.find((c) => c.key === 'helsinki').city.source.footer, /HSL \d{4}.*CC BY 4\.0/);
});

test('every variant of every city makes a valid poster, whole and in parts, stops in order along the line', () => {
  let n = 0, loops = 0, night = 0, repeats = 0;
  for (const c of cities) {
    for (const route of c.city.lines) {
      const file = c.files.get(route.id);
      for (const v of file.variants) {
        const line = make(c, route, v);
        n++;
        const g = geometry(line);
        assert.ok(g.path, 'these feeds have a shape for every variant');
        assert.ok(line.at.every((x, i) => !i || x >= line.at[i - 1]));
        line.stops.forEach((s, i) => assert.ok(metres([s[1], s[2]], g.path[line.at[i]]) < 400, `${c.key} ${route.short} stop ${i}`));
        // a part: the middle third
        const from = Math.floor((v.stops.length - 1) / 3), to = Math.max(from + 1, Math.floor((2 * (v.stops.length - 1)) / 3));
        const part = make(c, route, v, from, to);
        assert.deepEqual(between(part), g.path.slice(line.at[from], line.at[to] + 1));
        assert.ok(lengthOf(between(part)) <= lengthOf(between(line)) + 1);
        if (v.stops[0] === v.stops.at(-1)) { loops++; assert.ok(lengthOf(between(line)) > 1000, 'a loop keeps its whole way round'); assert.match(autoSubtitle(line), /^A loop from/); }
        if (v.night) { night++; assert.match(calendarText(v), /after midnight/); }
        const labels = stopLabels(line.stops);
        assert.equal(new Set(labels).size, labels.length, 'repeated names are told apart');
        if (new Set(line.stops.map((s) => s[0])).size < line.stops.length) repeats++;
      }
      const words = variantLabels(file.variants.filter((x) => x.dir === file.variants[0].dir), file.stops);
      assert.equal(words.length, file.variants.filter((x) => x.dir === file.variants[0].dir).length);
    }
  }
  console.log(`${n} variants, ${loops} loops, ${night} with trips after midnight, ${repeats} with a repeated name`);
  assert.ok(n > 3000 && loops > 0 && night > 500 && repeats > 1000);
});

test('the Warsaw metro runs by frequency: minutes between trains and real hours, not a count of patterns', () => {
  const c = cities.find((x) => x.key === 'warsaw');
  for (const route of c.city.lines.filter((l) => l.mode === 'metro')) {
    for (const v of c.files.get(route.id).variants) {
      assert.ok(v.every && v.every[0] >= 1 && v.every[1] <= 30, `${route.short} every ${v.every}`);
      assert.ok(v.trips > 500 && v.first !== v.last && Number(v.first.slice(0, 2)) >= 4 && Number(v.last.slice(0, 2)) >= 23);
      assert.match(calendarText(v), /^Runs every \d+(–\d+)? min on /);
      assert.deepEqual(make(c, route, v).every, v.every);
    }
  }
});

test('no variant claims to leave only at midnight', () => {
  for (const c of cities) for (const [, file] of c.files) for (const v of file.variants) assert.ok(!(v.first === '00:00:00' && v.last === '00:00:00' && v.trips > 1));
});

test('times past 24:00 and weekday masks read as people say them', () => {
  assert.equal(clockText('25:10:00'), '01:10 (+1 day)');
  assert.equal(clockText('04:35:00'), '04:35');
  assert.equal(weekdays('1111100'), 'Mon–Fri');
  assert.equal(weekdays('0000011'), 'Sat, Sun');
  assert.equal(weekdays('1111111'), 'every day');
  assert.equal(weekdays('1010100'), 'Mon, Wed, Fri');
});

/* ---------- drawing and files ---------- */

const base = { city: null, title: 'T', subtitle: 'S', autoSubtitle: false, layout: 'classic', lettering: 'didone', theme: 'ivory', size: 'a3', custom: { w: 300, h: 400 }, landscape: false, border: true, marker: false, dpi: 300, story: null, places: [], travel: null, typography: null, route: null, transit: null, palette: null, hidden: [], topo: null, outdoor: null, rail: null, half: 600, cx: 0, cy: 0 };
const mapFor = (line) => {
  const lat = line.stops[line.from][1], lon = line.stops[line.from][2];
  return { type, layers: {}, meta: { regional: true, origin: { lat, lon, mPerLat: 111195.08, mPerLon: 111195.08 * Math.cos((lat * Math.PI) / 180) }, half: 2e6, credit: { text: 'x', url: '', links: [] } } };
};

/** Every point the composition draws, to see that nothing leaves the sheet and nothing is NaN. */
function record(state, data) {
  const pts = [];
  let clipped = 0;
  const at = (x, y) => { assert.ok(Number.isFinite(x) && Number.isFinite(y), 'no NaN'); if (!clipped) pts.push([x, y]); };
  draw({ eps: 0.05, M: at, L: at, Q: (a, b, x, y) => { at(a, b); at(x, y); }, Z() {}, fill() {}, stroke() {}, clip() { clipped++; }, unclip() { clipped--; } }, state, data);
  return pts;
}

test('32 compositions (lines of four cities × 2 directions × 2 orientations) in every view and layout stay on the sheet', () => {
  let n = 0;
  for (const c of cities) {
    for (const short of SAMPLES[c.key]) {
      for (const { route, variant } of directions(c, short)) {
        for (const landscape of [false, true]) {
          n++;
          for (const view of ['network', 'line', 'segment']) {
            for (const [size, layoutName] of [['a3', 'classic'], ['a3', 'gallery'], ['a3', 'editorial'], ['a5', 'classic'], ['square', 'gallery'], ['3x1', 'classic']]) {
              const line = validateLine({ ...make(c, route, variant), view, art: true, date: '2015-06-12', dedication: 'Every morning to you, zażółć gęślą jaźń, Hyvää matkaa ystäväni!' });
              const state = { ...base, line, size, layout: layoutName, landscape: size === '3x1' ? true : landscape, title: autoTitle(line), subtitle: autoSubtitle(line) };
              const L = layout(state);
              assert.ok(L.card.line);
              for (const [x, y] of record(state, mapFor(line))) assert.ok(x > -0.5 && x < L.w + 0.5 && y > -0.5 && y < L.h + 0.5, `${c.key} ${short} ${view} ${size} ${layoutName}: ${x},${y} leaves ${L.w}×${L.h}`);
            }
          }
        }
      }
    }
  }
  assert.equal(n, 32);
});

test('a trip without route geometry is drawn as a marked schematic', () => {
  const c = cities[0], { route, variant } = directions(c, SAMPLES[c.key][0])[0];
  const line = make(c, route, { ...variant, path: null, at: null });
  assert.equal(line.path, null);
  assert.equal(between(line).length, line.stops.length);
  const state = { ...base, line: { ...line, view: 'segment' } };
  assert.ok(record(state, mapFor(line)).length > 100);
  assert.match(makeSVG(state, mapFor(line), true), /SCHEMATIC|<path/);
});

test('a poster survives saving and reopening, and every export carries source, licence and changes', async () => {
  for (const c of cities) {
    const { route, variant } = directions(c, SAMPLES[c.key][0])[1];
    const line = validateLine({ ...make(c, route, variant, 2, 9), view: 'segment', date: '2001-02-03', dedication: 'Dla mamy', ink: '#1C3F75' });
    const state = { ...base, line, title: 'Moja linia', subtitle: autoSubtitle(line) };
    const text = projectText(state, 52, 21, { label: 'x', country: '', regional: true, lat: 52, lon: 21 });
    assert.ok(text.length < 1_000_000, `${text.length} bytes`);
    const back = readProject(text, home);
    assert.deepEqual(back.poster.line, line);
    assert.equal(back.place.regional, true);
    const svg = makeSVG(state, mapFor(line), true);
    const owed = { warsaw: ['Zarząd Transportu Miejskiego', 'OpenStreetMap'], helsinki: ['HSL', 'creativecommons.org'], krakow: ['ZTP w Krakowie', 'creativecommons.org'], tampere: ['City of Tampere', 'creativecommons.org'] }[c.key];
    for (const needle of [...owed, 'Processed for poster drawing', line.source.url]) {
      assert.ok(svg.includes(needle) || svg.includes(needle.replace(/[^\x20-\x7e]/g, (ch) => `&#${ch.charCodeAt(0)};`)), `${c.key} SVG says ${needle}`);
    }
    for (const blob of [await makePDF(state, mapFor(line)), await makePrintPDF(state, mapFor(line))]) assert.ok(blob.size > 5000);
  }
});

test('damaged line data is refused, older projects open as before', () => {
  const c = cities[0], { route, variant } = directions(c, SAMPLES[c.key][0])[0];
  const line = make(c, route, variant);
  for (const bad of [{ from: 5, to: 5 }, { at: [1, 0] }, { path: '!!!' }, { stops: [line.stops[0]] }, { cityName: '' }, { mode: 'rocket' }]) {
    assert.equal(validateLine({ ...line, ...bad }), null, JSON.stringify(bad).slice(0, 40));
    assert.throws(() => validateLine({ ...line, ...bad }, { strict: true }));
  }
  for (const file of ['warsaw-transit', 'helsinki-trams']) {
    const old = readProject(readFileSync(`${root}gallery/transit/${file}.json`, 'utf8'), home);
    assert.ok(old.poster.transit && !old.poster.line);
  }
});

test('a snapshot that has run out says so', async () => {
  const { validity } = await import('../js/line-ui.js');
  const s = cities[0].city.source;
  assert.doesNotMatch(validity(s, s.validFrom), /run out/);
  assert.match(validity(s, '2099-01-01'), /run out/);
});

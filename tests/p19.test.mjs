// SPDX-License-Identifier: MIT
// P19 deterministic unit tests: Legendary Railways & Historical Networks.
// Verifies dataset integrity, station ordering, network graph consistency, dates, HTTPS sources,
// zero duplicates with P16/P18, separation from transit/ (Auto GTFS), project round-trip, editability,
// and SVG generation across orientations and paper sizes.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { P19_PRESETS, P19_COLLECTIONS, P19_ERAS } from '../gallery/p19.js';
import { LINE_PRESETS } from '../gallery/lines.js';
import { SERIES_PRESETS } from '../gallery/metro-tram.js';
import { EXAMPLES, EDITIONS, validateRail, railBox } from '../js/rail.js';
import { COLLECTION } from '../js/rail-ui.js';
import { validateRoute } from '../js/route.js';
import { validateHistNet, histNetCentre, histNetCredits, usedNetKinds, drawHistNetCard, histNetLineCount } from '../js/history-network.js';
import { HISTORY_ART_IDS, historyTrainArt } from '../js/history-art.js';
import { setBasemap } from '../js/rail-base.js';
import { projectText, readProject } from '../js/project.js';
import { makeSVG } from '../js/export.js';
import { layout, fromLatLon, setLine, simplify, SIZES } from '../js/scene.js';

const read = (p) => JSON.parse(readFileSync(new URL(`../${p}`, import.meta.url), 'utf8'));
const face = read('data/type.json');
const warsawMeta = read('data/warsaw.json');
const basemap = read('maps/basemap.json');
setBasemap(basemap);

const M = 111195.08;
const regionalData = (lat, lon) => ({
  type: face,
  layers: { water: [], parks: [], road0: [], road1: [], road2: [], road3: [], road4: [] },
  meta: { regional: true, origin: { lat, lon, mPerLat: M, mPerLon: M * Math.cos((lat * Math.PI) / 180) }, half: 2e6, credit: { text: '', url: '', links: [] } },
});

const baseState = (overrides = {}) => ({
  city: null, line: null, histNet: null, rail: null, route: null,
  theme: 'atlas', lettering: 'didone', layout: 'classic', size: 'a3', landscape: false,
  border: true, marker: false, title: 'Test', subtitle: '', autoSubtitle: false,
  custom: { w: 300, h: 400 }, dpi: 300, half: 600, cx: 0, cy: 0,
  story: null, places: [], travel: null, typography: null, transit: null,
  palette: null, hidden: [], topo: null, outdoor: null,
  ...overrides,
});

test('two collections with >= 4 new posters each, Poland & Finland represented, zero duplicates with P16/P18', () => {
  const legend = P19_PRESETS.filter((p) => p.collection === 'legendary');
  const nets = P19_PRESETS.filter((p) => p.collection === 'historical-network');
  assert.ok(legend.length >= 4, `legendary count ${legend.length}`);
  assert.ok(nets.length >= 4, `networks count ${nets.length}`);

  for (const group of [legend, nets]) {
    const countries = new Set(group.map((p) => p.country));
    assert.ok(countries.has('Poland'), 'Poland included');
    assert.ok(countries.has('Finland'), 'Finland included');
    assert.ok(countries.size >= 4, 'Global examples included');
  }

  const p19Ids = P19_PRESETS.map((p) => p.id);
  assert.equal(new Set(p19Ids).size, p19Ids.length, 'no duplicate P19 ids');

  const priorIds = new Set([
    ...Object.keys(EXAMPLES),
    ...Object.keys(EDITIONS),
    ...Object.keys(COLLECTION),
    ...LINE_PRESETS.map((p) => p.id),
    ...SERIES_PRESETS.map((p) => p.id),
  ]);
  for (const id of p19Ids) {
    assert.ok(!priorIds.has(id), `P19 id ${id} collides with P16/P18`);
  }
  assert.deepEqual(Object.keys(P19_COLLECTIONS), ['legendary', 'historical-network']);
  for (const p of P19_PRESETS) {
    assert.ok(Object.hasOwn(P19_ERAS, p.era), `valid era for ${p.id}`);
    assert.ok(Number.isInteger(p.year) && p.year >= 1840 && p.year <= 1979, `valid year for ${p.id}`);
    assert.match(p.verified, /^\d{4}-\d{2}-\d{2}$/, `valid verification date for ${p.id}`);
    assert.ok(p.sources.length >= 1, `sources present for ${p.id}`);
    for (const s of p.sources) {
      assert.match(s.url, /^https:\/\//, `HTTPS source URL for ${p.id}`);
      assert.ok(s.name.length > 3, `source name for ${p.id}`);
    }
  }
});

test('historical data is completely separated from transit/ (Auto GTFS)', () => {
  const index = read('history/p19/index.json');
  assert.equal(index.separatedFromGtfs, true);
  assert.equal(index.posters.length, P19_PRESETS.length);
  for (const p of P19_PRESETS) {
    assert.ok(p.file.startsWith('history/p19/'), `file outside transit/: ${p.file}`);
    assert.ok(!p.file.includes('transit/'), `must not reference transit/: ${p.file}`);
    assert.ok(existsSync(new URL(`../${p.file}`, import.meta.url)), `exists: ${p.file}`);
  }
  const transitIdx = read('transit/index.json');
  const transitIds = new Set(Object.keys(transitIdx.cities));
  assert.ok(!transitIds.has('p19'));
  assert.ok(!transitIds.has('history'));
});

test('Legendary Railways: station order, cumulative km, vehicle art, sources, and export metadata', () => {
  const legend = P19_PRESETS.filter((p) => p.collection === 'legendary');
  assert.equal(HISTORY_ART_IDS.length, 4);

  for (const preset of legend) {
    const raw = read(preset.file);
    const rail = validateRail(raw.rail, { strict: true });
    const route = validateRoute(raw.route, { strict: true });

    assert.equal(rail.history.id, preset.id);
    assert.equal(rail.history.year, preset.year);
    assert.equal(rail.history.verified, preset.verified);
    for (const src of rail.sources) assert.ok(src.url, `${preset.id}: the link of "${src.name}" survives loading`);
    assert.ok(HISTORY_ART_IDS.includes(rail.art.train), `original art for ${preset.id}`);
    const spec = historyTrainArt(rail.art.train);
    assert.ok(spec && spec.shapes.length > 10 && spec.length > 10 && spec.height > 2, `detailed train shapes for ${preset.id}`);

    // Monotonic cumulative km along stations
    assert.ok(rail.stations.length >= 6, `key stations for ${preset.id}`);
    for (let i = 1; i < rail.stations.length; i++) {
      assert.ok(rail.stations[i].km > rail.stations[i - 1].km, `${preset.id}: monotonic km at ${rail.stations[i].name}`);
    }
    assert.equal(rail.spans.length, rail.stations.length - 1);
    assert.equal(rail.kinds.length, rail.stations.length - 1);
    // Honest: no invented timetables when clock is null
    assert.equal(rail.clock, null, `${preset.id}: no invented clock timetable`);
    // Schematic / reconstruction marking present
    assert.ok(rail.kinds.every((k) => ['link', 'approx', 'rail', 'ferry', 'sea'].includes(k)));
    assert.ok(rail.history.credit.join(' ').includes(String(preset.year)));
    assert.ok(rail.history.credit.join(' ').includes(preset.verified));

    // Renders clean SVG in both orientations + all 3 illustration styles
    const box = railBox(rail, route);
    const data = regionalData(box.lat, box.lon);
    for (const landscape of [false, true]) {
      for (const variant of ['profile', 'poster', 'technical']) {
        const s = baseState({ title: raw.title, subtitle: raw.subtitle, theme: preset.theme, lettering: preset.lettering, landscape, rail: { ...rail, art: { ...rail.art, variant } }, route });
        const L = layout(s);
        s.half = Math.min(2e6, Math.max(box.w / 2, box.h / 2 / (L.map.h / L.map.w)) * 1.18) / L.zoom;
        const svg = makeSVG(s, data, true);
        assert.ok(svg.length > 15000, `${preset.id} ${landscape} ${variant} svg length`);
        assert.ok(!svg.includes('NaN'), `${preset.id} ${landscape} ${variant} no NaN`);
        assert.ok(svg.includes(String(preset.year)), `${preset.id} includes year`);
      }
    }

    // Project save / load round-trip
    const place = { lat: box.lat, lon: box.lon, label: raw.title, country: preset.country, regional: true };
    const s = baseState({ title: raw.title, subtitle: raw.subtitle, theme: preset.theme, lettering: preset.lettering, rail, route, half: 100000 });
    const txt = projectText(s, box.lat, box.lon, place);
    const loaded = readProject(txt, warsawMeta);
    assert.equal(loaded.poster.rail.history.id, preset.id);
    assert.equal(loaded.poster.title, raw.title);
  }
});

test('Historical Networks: graph consistency, unique hubs, honest schematic flags, editability, and SVG', () => {
  const nets = P19_PRESETS.filter((p) => p.collection === 'historical-network');

  for (const preset of nets) {
    const raw = read(preset.file);
    const net = validateHistNet(raw.histNet, { strict: true });

    assert.equal(net.id, preset.id);
    assert.equal(net.year, preset.year);
    assert.equal(net.verified, preset.verified);
    for (const src of net.sources) assert.ok(src.url, `${preset.id}: the link of "${src.name}" survives loading`);
    assert.equal(net.schematic, true, `${preset.id} marked schematic`);
    assert.ok(net.schematicNote.length > 20, `${preset.id} explains schematic nature`);
    assert.ok(net.lines.length >= 4, `${preset.id} has >= 4 distinguishable lines`);
    assert.equal(new Set(net.lines.map((l) => l.color)).size >= 4, true, `${preset.id} distinct line colours`);
    assert.ok(net.stations.filter((s) => s.hub).length >= 3, `${preset.id} has >= 3 interchange hubs`);
    assert.ok(usedNetKinds(net).length >= 1);

    // Every hub station referenced by >= 2 lines (or documented)
    const countByStation = new Map();
    for (const l of net.lines) {
      for (const sid of new Set(l.stations)) countByStation.set(sid, (countByStation.get(sid) || 0) + 1);
    }
    for (const st of net.stations) {
      assert.ok((countByStation.get(st.id) || 0) >= 1, `${preset.id}: orphan station ${st.id}`);
    }
    for (const st of net.stations.filter((s) => s.hub)) {
      assert.ok((countByStation.get(st.id) || 0) >= 2, `${preset.id}: hub ${st.id} must connect >= 2 lines`);
    }

    // Export credits include year, sources, verification date & schematic note
    const cred = histNetCredits(net).join(' | ');
    assert.ok(cred.includes(String(preset.year)), `${preset.id} credit includes year`);
    assert.ok(cred.includes(preset.verified), `${preset.id} credit includes verified date`);
    assert.ok(/schematic/i.test(cred), `${preset.id} credit mentions schematic`);

    // Renders cleanly on both orientations across 5 papers
    const { lat, lon } = histNetCentre(net);
    const data = regionalData(lat, lon);
    for (const landscape of [false, true]) {
      for (const size of ['a4', 'a3', 'a2', '50x70', 'square']) {
        const s = baseState({ title: raw.title, subtitle: raw.subtitle, theme: preset.theme, lettering: preset.lettering, size, landscape, histNet: net });
        const svg = makeSVG(s, data, true);
        assert.ok(svg.length > 10000, `${preset.id} ${size} ${landscape}`);
        assert.ok(!svg.includes('NaN'), `${preset.id} ${size} ${landscape} no NaN`);
        assert.ok(svg.includes(String(preset.year)), `${preset.id} SVG carries year`);
        assert.ok(svg.includes(preset.verified), `${preset.id} SVG carries verified date`);
      }
    }

    // Editability: custom title, colours, line highlight, caption change output
    const baseSvg = makeSVG(baseState({ title: raw.title, subtitle: raw.subtitle, theme: preset.theme, histNet: net }), data, true);
    const edited = baseState({ title: 'Custom Title', subtitle: 'Edited', theme: 'ink', histNet: { ...net, caption: 'My note', show: { ...net.show, highlight: net.lines[0].id } } });
    const editedSvg = makeSVG(edited, data, true);
    assert.notEqual(editedSvg, baseSvg, `${preset.id} edits change SVG`);

    // Project save / load round-trip
    const place = { lat, lon, label: raw.title, country: preset.country, regional: true };
    const txt = projectText(edited, lat, lon, place);
    const loaded = readProject(txt, warsawMeta);
    assert.equal(loaded.poster.histNet.id, preset.id);
    assert.equal(loaded.poster.histNet.caption, 'My note');
    assert.equal(loaded.poster.histNet.show.highlight, net.lines[0].id);
  }
});

test('Historical Networks: descriptions and the source line are drawn on every paper size, never cut off', () => {
  const noop = () => {};
  const pen = { M: noop, L: noop, Q: noop, Z: noop, fill: noop, stroke: noop, clip: noop, unclip: noop };
  const T = { bg: '#faf7ef', text: '#22201d', accent: '#9a1f2b', water: '#9bc0d0' };
  const plain = (s) => simplify(face, s);
  const words = (s) => plain(s).split(/\s+/).filter(Boolean);
  for (const preset of P19_PRESETS.filter((p) => p.collection === 'historical-network')) {
    const net = validateHistNet(read(preset.file).histNet, { strict: true });
    for (const size of Object.keys(SIZES).filter((k) => SIZES[k].w)) {
      for (const landscape of [false, true]) {
        for (const caption of ['', 'W'.repeat(40) + ' ' + 'W'.repeat(45)]) {
          const drawn = new Set();
          const helpers = {
            face: face.text, plain,
            setLine: (F, str, track) => { const set = setLine(F, str, track); return { ...set, run: set.run.map(([dx]) => [dx, str]) }; },
            glyph: (_, str) => drawn.add(str),
          };
          const own = { ...net, caption };
          const L = layout(baseState({ size, landscape, histNet: own }));
          drawHistNetCard(pen, own, L, T, helpers);
          const bag = new Set([...drawn].join(' ').split(/\s+/));
          for (const line of [...net.credit, net.snapshotNote, net.schematicNote]) {
            const lost = words(line).filter((w) => !bag.has(w));
            assert.deepEqual(lost, [], `${preset.id} ${size} ${landscape ? 'landscape' : 'portrait'}${caption ? ' with a note' : ''}: text cut`);
          }
        }
      }
    }
  }
});

test('validation rejects damaged historical networks and preserves Warsaw 1908 / Paris 1910 honesty', () => {
  assert.throws(() => validateHistNet({ id: 'bad', year: 1908, era: '1900-1919', mode: 'tram', stations: [], lines: [] }, { strict: true }));
  const warsaw = read('history/p19/networks/warsaw-trams-1908.json').histNet;
  assert.match(warsaw.gauge, /1525/);
  assert.ok(/omitted/i.test(warsaw.snapshotNote), 'Warsaw 1908 discloses omitted unverified lines');

  const paris = read('history/p19/networks/paris-metro-1910.json').histNet;
  const line5 = paris.lines.find((l) => l.id === 'm5');
  assert.ok(line5.stations.includes('etoile'), 'Paris 1910 Line 5 includes western Étoile leg (pre-1942)');
  const line6 = paris.lines.find((l) => l.id === 'm6');
  assert.deepEqual(line6.stations, ['italie', 'nation'], 'Paris 1910 Line 6 is Place d’Italie–Nation');

  // Trasbus line histories: the 10th and 11th electric lines opened were numbers 7 and 22.
  assert.deepEqual(warsaw.lines.map((l) => l.badge), ['1', '2', '3', '4', '7', '9', '22']);
  assert.equal(warsaw.lines.find((l) => l.id === 'l9').stations.at(-1), 'unii', 'line 9 ran on to pl. Unii Lubelskiej in 1908');
  assert.ok(line5.stations.includes('nord'), 'Paris 1910 Line 5 ran to Gare du Nord');
  assert.equal(read('history/p19/legendary/riihimaki-petersburg-1870.json').rail.distanceM, 371000, 'the length of 1870, not of today (385 km)');
  const helsinki = read('history/p19/networks/helsinki-trams-1913.json').histNet;
  assert.equal(helsinki.lines.find((l) => l.id === 'kulosaari').opened, '1910');
  assert.match(helsinki.snapshotNote, /Katajanokka.*omitted/);
  const london = read('history/p19/networks/london-underground-1908.json').histNet;
  assert.equal(london.lines.find((l) => l.id === 'wc').kind, 'uncertain', 'Waterloo & City marked independent/uncertain on 1908 joint map');
  assert.ok(london.lines.find((l) => l.id === 'hamp').stations.includes('golders'), 'the Hampstead line ran to Golders Green from 1907');
  assert.equal(london.lines.find((l) => l.id === 'bak').stations[0], 'edgware_rd', 'the Bakerloo reached Edgware Road in 1907');
  assert.equal(histNetLineCount(validateHistNet(london, { strict: true })), 9, 'the Highgate branch is not a line of its own');
});

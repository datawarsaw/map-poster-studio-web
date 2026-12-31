// P18: the Metro and Tram Collections on the published sets of every city. Only what must hold for any
// timetable is asserted, so that the daily refresh is not stopped by an ordinary change.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { SERIES_PRESETS } from '../gallery/metro-tram.js';
import { LINE_PRESETS, presetLine } from '../gallery/lines.js';
import { validateLine, metres, decode, autoTitle, autoSubtitle } from '../js/line.js';
import { buildAtlas, readAtlas, regularLines, routeVariants, stationName, stationsOfLine, asSeries, NEAR_M, SAME_STATION_M } from '../js/line-atlas.js';
import { smallPrint } from '../js/line-poster.js';
import { makeSVG } from '../js/export.js';
import { library, posterOf, check, audit, auditLines } from '../tools/audit_series.mjs';

const read = (p) => JSON.parse(readFileSync(new URL(`../${p}`, import.meta.url), 'utf8'));
const index = read('transit/index.json');
const CITIES = ['warsaw', 'helsinki', 'krakow', 'tampere'];
const made = new Map(); // preset id -> line
const lineOf = async (id) => {
  if (!made.has(id)) made.set(id, (await presetLine(SERIES_PRESETS.find((p) => p.id === id), library)).line);
  return made.get(id);
};
async function linesOf(key, mode) {
  const entry = index.cities[key], city = await library.city(entry);
  return Promise.all(city.lines.filter((l) => l.mode === mode).map(async (route) => ({ route, file: await library.line(entry, route) })));
}

test('two collections: four or more new posters each, of networks and of single lines, four cities', () => {
  const ids = [...SERIES_PRESETS, ...LINE_PRESETS].map((p) => p.id);
  assert.equal(new Set(ids).size, ids.length, 'ids are not shared with the earlier presets');
  for (const series of ['metro', 'tram']) {
    const own = SERIES_PRESETS.filter((p) => p.series === series);
    assert.ok(own.length >= 4, `${series} ${own.length}`);
    assert.ok(own.every((p) => p.mode === series));
    assert.deepEqual(new Set(own.map((p) => p.view)), new Set(['network', 'line']));
  }
  assert.deepEqual(new Set(SERIES_PRESETS.map((p) => p.city)), new Set(CITIES));
  assert.deepEqual(new Set(SERIES_PRESETS.filter((p) => p.series === 'metro').map((p) => p.city)), new Set(['warsaw', 'helsinki']));
});

test('every city carries its source, licence, credit and terms of its feed', () => {
  assert.deepEqual(Object.keys(index.cities), CITIES);
  for (const [key, c] of Object.entries(index.cities)) {
    const s = c.source;
    assert.match(s.url, /^https:\/\//, key);
    assert.match(s.sha256, /^[0-9a-f]{64}$/, key);
    assert.ok(s.licences.length && s.licences.every((l) => l.name && /^https:\/\//.test(l.url)), key);
    assert.ok(s.credits.length && s.credits.every((l) => l.text && /^https:\/\//.test(l.url)), key);
    assert.ok(s.footer && s.short && s.short.length <= 260 && s.footer.length <= 120, `${key}: the small print is not cut`);
    assert.ok(s.modified && s.validFrom <= s.validTo && s.produced <= s.retrieved, key);
    assert.equal(read(`transit/${c.path}city.json`).source.footer, s.footer);
  }
  for (const key of ['krakow', 'tampere']) {
    const s = index.cities[key].source;
    assert.deepEqual(index.cities[key].only, ['tram']);
    assert.equal(s.licences[0].url, 'https://creativecommons.org/licenses/by/4.0/');
    assert.match(s.short, /CC BY 4\.0 \(creativecommons\.org\/licenses\/by\/4\.0\), processed$/);
  }
  assert.match(index.cities.krakow.source.credits[0].text, /ZTP w Krakowie - www\.ztp\.krakow\.pl/);
  assert.match(index.cities.tampere.source.credits[0].text, /Tampereen joukkoliikenteen aikataulut ja reitit \(GTFS\)/);
  for (const key of ['warsaw', 'helsinki']) assert.equal(index.cities[key].only, undefined);
});

test('regular lines: temporary lines and depot runs are told apart by their days, trips and routes', () => {
  const line = (short, days, ...trips) => ({ route: { short, mode: 'tram' }, file: { variants: trips.map((n, i) => ({ key: `${i}`, dir: '0', trips: n, days: { n: days }, stops: [] })) } });
  const set = [line('1', 30, 500, 480), line('2', 30, 500, 500), line('10', 30, 450, 440), line('3', 12, 400, 400), line('1H', 30, 20, 9), line('H', 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30), line('17', 30, 300, 280, 90, 90, 90, 90)];
  assert.deepEqual(regularLines(set).left, ['H', '1H', '3']);
  assert.deepEqual(regularLines(set).regular.map((l) => l.route.short), ['1', '2', '10', '17']);
  assert.deepEqual(routeVariants(set[6].file).map((v) => v.trips), [300, 280, 90, 90, 90, 90]);
});

for (const key of CITIES) {
  test(`${key}: stations, lines, junctions and changes follow the data`, async () => {
    const entry = index.cities[key], city = await library.city(entry);
    for (const mode of ['metro', 'tram']) {
      const lines = await linesOf(key, mode);
      if (!lines.length) continue;
      const others = mode === 'metro' ? [...await linesOf(key, 'tram'), ...await linesOf(key, 'rail')] : [];
      const atlas = buildAtlas({ city: key, mode, lines, others });
      assert.deepEqual(buildAtlas({ city: key, mode, lines: [...lines].reverse(), others: [...others].reverse() }), atlas, 'the order of the files does not matter');
      const { regular, left } = regularLines(lines);
      assert.equal(atlas.lines.length, regular.length);
      assert.equal(regular.length + left.length, city.lines.filter((l) => l.mode === mode).length, 'every line is drawn or named as left out');
      const data = readAtlas(atlas);
      const stationOf = (stop) => atlas.stations.findIndex((s) => s[0] === stationName(key, stop[0]) && metres([stop[1], stop[2]], [s[1], s[2]]) <= 2 * SAME_STATION_M);
      regular.forEach((l, li) => {
        assert.equal(atlas.lines[li].n, l.route.short);
        const calls = new Set();
        for (const v of routeVariants(l.file)) {
          const ids = v.stops.map((id) => stationOf(l.file.stops[id]));
          assert.ok(ids.every((i) => i >= 0), `${mode} ${l.route.short}: a stop has no station`);
          ids.forEach((i) => calls.add(i));
          for (let n = 1; n < ids.length; n++) {
            if (ids[n] === ids[n - 1]) continue;
            const pair = [ids[n - 1], ids[n]].sort((a, b) => a - b);
            assert.ok(atlas.segments.some((s) => s[0] === pair[0] && s[1] === pair[1] && s[2].includes(li)), `${l.route.short}: ${atlas.stations[pair[0]][0]} – ${atlas.stations[pair[1]][0]} is not drawn`);
          }
        }
        // nothing is added: the line is at no station its trips do not call at
        atlas.stations.forEach((s, i) => { if (data.at[i].includes(li)) assert.ok(calls.has(i), `${l.route.short} does not call at ${s[0]}`); });
        const names = new Set(routeVariants(l.file).flatMap((v) => v.stops.map((id) => stationName(key, l.file.stops[id][0]))));
        for (const end of [atlas.lines[li].a, atlas.lines[li].b]) assert.ok(names.has(atlas.stations[end][0]));
      });
      for (const s of atlas.segments) assert.ok(decode(s[3]).length >= 2);
      if (key === 'tampere') assert.ok(atlas.stations.every((s) => !/ [A-Z]$/.test(s[0])), 'platform letters are not station names');
      // a change within 200 m is one the data has: a tram or train stop that near one of the station's platforms
      for (const [i, tram, rail] of atlas.near) {
        const own = regular.flatMap((l) => routeVariants(l.file).flatMap((v) => v.stops.map((id) => l.file.stops[id]))).filter((s) => stationOf(s) === i);
        for (const [kind, list] of [['tram', tram], ['rail', rail]]) for (const short of list) {
          const other = others.find((l) => l.route.mode === kind && l.route.short === short);
          assert.ok(Object.values(other.file.stops).some((s) => own.some((p) => metres([p[1], p[2]], [s[1], s[2]]) <= NEAR_M)), `${kind} ${short} is not near ${atlas.stations[i][0]}`);
        }
      }
    }
  });
}

test('every new poster: credits of its city, editable, saved and reopened as it was', async () => {
  for (const preset of SERIES_PRESETS) {
    const { line, exact } = await presetLine(preset, library);
    made.set(preset.id, line);
    if (!exact) console.log(`::warning::gallery ${preset.id}: ${preset.from} → ${preset.to} is no longer one trip`);
    assert.equal(line.series, preset.series);
    assert.equal(line.name, preset.line);
    assert.ok(stationsOfLine(line).filter((i) => i >= 0).length >= line.stops.length * 0.9, `${preset.id}: its stops are in the atlas`);
    assert.deepEqual(validateLine(JSON.parse(JSON.stringify(line)), { strict: true }), line);
    const source = index.cities[preset.city].source;
    assert.ok(smallPrint(line)[0] === source.short);
    const { state, data } = posterOf(read('data/type.json'), preset, line, 'a3', false);
    const svg = makeSVG(state, data, true);
    assert.ok(svg.length > 20000, preset.id);
    assert.equal(state.title, preset.view === 'network' ? line.cityName : autoTitle(line));
    assert.ok(autoSubtitle(line).length <= 60);
    // the words, the colour and the stretch are the visitor's to change
    const other = validateLine({ ...line, ink: '#1C5F3A', dedication: 'Dla Ani', from: 1 });
    const changed = posterOf(read('data/type.json'), preset, other, 'a3', false);
    assert.notEqual(makeSVG(changed.state, changed.data, true), svg, preset.id);
  }
});

test('a collection drawing is taken off without a trace, and only fits its own kind of transport', async () => {
  const line = await lineOf('tram-krakow');
  const plain = await asSeries(library, line, '');
  assert.ok(!('series' in plain) && !('atlas' in plain), 'a My Line poster is written as before');
  assert.equal(await asSeries(library, line, 'metro'), null);
  assert.deepEqual(await asSeries(library, plain, 'tram'), line);
  assert.equal(validateLine({ ...line, atlas: { ...line.atlas, segments: [[0, 99999, [0], 'x']] } }).series, undefined);
  assert.throws(() => validateLine({ ...line, atlas: null }, { strict: true }), /damaged/);
  assert.throws(() => validateLine({ ...line, series: 'metro' }, { strict: true }), /damaged/);
});

test('My Line posters from before the collections have no new fields', async () => {
  for (const preset of LINE_PRESETS) {
    const { line } = await presetLine(preset, library);
    assert.ok(!('series' in line) && !('atlas' in line), preset.id);
  }
});

test('every collection poster prints cleanly on five papers, both ways up', async () => {
  const s = await audit();
  assert.ok(s.posters >= 120, `${s.posters}`);
  assert.deepEqual(s.problems.filter((p) => !/no longer one trip/.test(p)).slice(0, 20), []);
  assert.ok(s.smallest >= 0.85, `smallest name ${s.smallest} of the sheet's unit`);
});

test('any metro or tram line a visitor chooses makes a clean collection poster, regular or not', async () => {
  const s = await auditLines({ sample: true });
  assert.ok(s.lines > 80, `${s.lines} lines`);
  assert.deepEqual(s.problems.slice(0, 20), []);
});

test('a poster without stop names still carries its stations on the ladder and the ticket', async () => {
  for (const id of ['metro-warsaw-m2', 'tram-krakow-18']) {
    const preset = SERIES_PRESETS.find((p) => p.id === id), line = await lineOf(id);
    const { state, data } = posterOf(read('data/type.json'), preset, { ...line, names: false, art: false }, 'a3', false);
    const r = check(state, data);
    assert.deepEqual(r.problems, []);
    assert.equal(r.audit.labels.length, 0);
    assert.equal(r.audit.rows.length, line.to - line.from + 1);
  }
});

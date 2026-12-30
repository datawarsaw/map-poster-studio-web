// P17.2: the ready-made posters of the gallery and the print quality of My Line, on the published sets.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { LINE_PRESETS, presetLine, presetTrip } from '../gallery/lines.js';
import { validateLine } from '../js/line.js';
import { crosses, placeNames } from '../js/line-poster.js';
import { audit } from '../tools/audit_posters.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const read = (p) => JSON.parse(readFileSync(`${root}transit/${p}`, 'utf8'));
const library = {
  index: async () => read('index.json'),
  city: async (e) => read(`${e.path}city.json`),
  line: async (e, r) => read(`${e.path}${r.file}`),
  net: async (e, city, mode) => read(`${e.path}${city.modes[mode]}`),
};

test('six ready-made posters: both cities, three kinds of transport, all three views', async () => {
  assert.ok(LINE_PRESETS.length >= 6);
  assert.equal(new Set(LINE_PRESETS.map((p) => p.id)).size, LINE_PRESETS.length);
  for (const city of ['warsaw', 'helsinki']) {
    const own = LINE_PRESETS.filter((p) => p.city === city);
    assert.deepEqual(own.map((p) => p.mode).sort(), ['bus', 'metro', 'tram']);
    assert.deepEqual(new Set(own.map((p) => p.view)), new Set(['network', 'line', 'segment']));
  }
  for (const preset of LINE_PRESETS) {
    const { line, exact } = await presetLine(preset, library);
    // a detour may take a named ride away for a while: the gallery then shows the main trip, and we are told
    if (!exact) console.log(`::warning::gallery ${preset.id}: ${preset.from} → ${preset.to} is no longer one trip`);
    assert.equal(line.name, preset.line);
    assert.equal(line.view, preset.view);
    assert.ok(line.source.footer && line.source.licences.length, `${preset.id} carries its credits`);
    assert.deepEqual(validateLine(JSON.parse(JSON.stringify(line)), { strict: true }), line, `${preset.id} survives saving`);
  }
});

test('a preset whose stops are gone shows the main trip whole and says it is not exact', () => {
  const file = { stops: { a: ['A'], b: ['B'], c: ['C'] }, variants: [{ dir: '1', trips: 9, stops: ['c', 'b', 'a'] }, { dir: '0', trips: 5, stops: ['a', 'b', 'c'] }] };
  assert.deepEqual(presetTrip({ from: 'A', to: 'Gone' }, file), { variant: file.variants[1], from: 0, to: 2, exact: false });
  assert.deepEqual(presetTrip({ from: 'B', to: 'C' }, file), { variant: file.variants[1], from: 1, to: 2, exact: true });
  assert.equal(presetTrip({}, file).exact, true);
});

test('a name never lies on the line, and an end of the ride is still named among crowded stops', () => {
  const box = { x: 0, y: 0, w: 4, h: 2 };
  assert.ok(crosses([-1, 1], [5, 1], box));
  assert.ok(crosses([1, 1], [2, 1], box));
  assert.ok(!crosses([-1, 3], [5, 3], box));
  assert.ok(crosses([-1, 3], [5, 3], box, 1.5));
  const map = { x: 0, y: 0, w: 100, h: 100 };
  const crowd = Array.from({ length: 9 }, (_, i) => ({ id: `m${i}`, x: 46 + (i % 3) * 3, y: 46 + Math.floor(i / 3) * 3, w: 2, h: 2 }));
  const item = { id: 'end', mx: 50, my: 50, r: 1, w: 8, h: 3 };
  assert.equal(placeNames([item], map, crowd).length, 0);
  assert.equal(placeNames([{ ...item, must: true }], map, crowd).length, 1);
});

test('the longest trip of every line of both cities prints cleanly in four formats', () => {
  const s = audit({ sample: true });
  assert.ok(s.posters > 6000, `${s.posters}`);
  assert.deepEqual(s.problems.filter(Boolean), []);
  assert.equal(s.endsUnnamed ?? 0, 0);
  assert.ok(s.listMin >= 0.6, `smallest stop name ${s.listMin} of the sheet's unit`);
});

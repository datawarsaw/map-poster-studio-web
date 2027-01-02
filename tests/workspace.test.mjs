// SPDX-License-Identifier: MIT
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { productOf } from '../js/workspace.js';
import { local } from '../js/navigation.js';
import { TRANSIT_PRESETS } from '../gallery/transit-presets.js';
import { validateTransit } from '../js/transit.js';

test('editor groups follow project data, including older and mixed projects', () => {
  for (const [s, product] of [
    [{},'place'], [{places:[]},'place'], [{places:[{}]},'places'],
    [{transit:{}},'transit'], [{line:{},transit:{}},'line'], [{city:{}},'city'],
    [{rail:{},route:{}},'rail'], [{journey:{},route:{}},'journey'],
    [{histNet:{}},'p19'], [{topo:{enabled:true}},'topo'], [{coachAtlas:{}},'coach-atlas'],
  ]) assert.equal(productOf(s), product);
});

test('same-origin gallery links preserve QA mode without leaking private fields', () => {
  globalThis.location = { href:'https://example.test/studio/', origin:'https://example.test', search:'?pilot_qa=1&title=private' };
  try {
    assert.equal(local('gallery.html#more'), 'https://example.test/studio/gallery.html?pilot_qa=1#more');
    assert.equal(local('./?line=warsaw-m2'), 'https://example.test/studio/?line=warsaw-m2&pilot_qa=1');
    assert.equal(local('https://example.org/'), 'https://example.org/');
    location.search = '';
    assert.equal(local('./?edit=1'), 'https://example.test/studio/?edit=1');
  } finally { delete globalThis.location; }
});

test('a route from each featured network is a valid standalone layer with its source', () => {
  for (const preset of TRANSIT_PRESETS) {
    const {transit} = JSON.parse(readFileSync(new URL('../' + preset.file, import.meta.url)));
    const single = validateTransit({...transit, routes:transit.routes.slice(0,1)}, { strict:true });
    assert.equal(single.attribution,transit.attribution);
    assert.deepEqual(single.routes[0].lines,transit.routes[0].lines);
    assert.equal(transit.routes.length,preset.routeCount);
  }
});

import { createStudioStore, createMemoryBackend, StudioConflictError } from '../js/studio-db.js';

test('a stale editor cannot replace a newer revision or resurrect a deleted project', async () => {
  const store = createStudioStore({ backend:createMemoryBackend() });
  const a = await store.saveProject({ projectJson:'{"title":"A"}' });
  const stale = { id:a.id, expectedRev:a.rev, projectJson:'{"title":"B"}' };
  const b = await store.saveProject(stale);
  await assert.rejects(store.saveProject(stale), StudioConflictError);
  assert.equal((await store.getProject(a.id)).rev,b.rev);
  await store.deleteProject(a.id);
  await assert.rejects(store.saveProject(stale), StudioConflictError);
  assert.equal(await store.getProject(a.id),null);
});

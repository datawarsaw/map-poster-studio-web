// SPDX-License-Identifier: MIT
// Adapter between the world modules (maps/, search/, ui/) and the studio. The modules are
// copied in unchanged; everything the studio needs to know about them is in this file.
import { createMapLoader, MAX_LAT } from '../maps/maps.js';
import { searchPlaces } from '../search/search.js';
import { mountPicker } from '../ui/picker.js';
import { LAYERS, reach, toLatLon, fromLatLon } from './scene.js';

const SPARE = 1.3; // load a little more than the frame shows, so small moves need no request
const FINEST = 14, WIDEST = 20000; // tile detail, metres

/* ---------- maps ---------- */

// maps.js reads 404 as an empty tile. OpenFreeMap answers 200 for empty ones, so here a 404 is a
// fault, and must fail the map instead of leaving a hole in the poster.
const loadMap = createMapLoader({
  fetch: async (...ask) => {
    const answer = await fetch(...ask);
    return answer.status === 404 ? new Response(null, { status: 502 }) : answer;
  },
});

function credit({ attribution, source }) {
  const cut = attribution.lastIndexOf(' · '), url = attribution.slice(cut + 3);
  let text = attribution.slice(0, cut);
  if (cut < 0 || !/^www\.\S+$/.test(url) || !text.includes('OpenStreetMap')) throw new Error('map source without a usable credit');
  // OpenFreeMap words its own credit for printed media; the licence is added after it.
  if (source.name === 'OpenFreeMap') text = 'OpenFreeMap © OpenMapTiles Data from OpenStreetMap, ODbL';
  return { text, url, links: source.links.filter((l) => l.label === '© OpenMapTiles' && text.includes(l.label)).map((l) => [l.label, l.url]) };
}

/** The map for a view centred on lat, lon, in the shape scene.js draws. Throws rather than return part of a map. */
export async function loadWorld({ lat, lon, view, signal }) {
  const { scene, attribution, source } = await loadMap({ lat, lon, radiusM: Math.min(WIDEST, Math.ceil(reach(view) * SPARE)), signal });
  signal?.throwIfAborted();
  for (const name of LAYERS) if (!Array.isArray(scene.layers[name])) throw new Error(`map layer missing: ${name}`);
  return {
    layers: scene.layers,
    meta: {
      ...scene.meta, live: true, origin: { ...scene.meta.origin, lat, lon }, detail: source.zoom, credit: credit({ attribution, source }),
      snapshot: /\/(\d{4})(\d\d)(\d\d)_/.exec(source.tiles)?.slice(1).join('-') || '',
    },
  };
}

/** True when every part of the frame has data at a fitting level of detail. */
export function covers({ meta }, state) {
  if (!meta.live) return true;
  const r = reach(state);
  return Math.abs(state.cx) + r <= meta.half && Math.abs(state.cy) + r <= meta.half
    && !(meta.detail < FINEST && meta.half > r * SPARE * 2.2);
}

/** Can the packaged map show this point with this frame? */
export function atHome({ meta }, lat, lon, view) {
  const [x, y] = fromLatLon(meta.origin, lat, lon), r = reach(view);
  return Math.abs(x) + r <= meta.half && Math.abs(y) + r <= meta.half;
}

/** The same view, measured from another map's origin. */
export function carry(state, from, to) {
  const [cx, cy] = fromLatLon(to, ...toLatLon(from, state.cx, state.cy));
  return { cx, cy };
}

/** What to tell people when a map does not come. */
export function explain(err) {
  if (err?.code === 'bad-input') return `Maps reach from ${MAX_LAT}° south to ${MAX_LAT}° north.`;
  if (err?.code === 'budget') return 'There is too much map data here for one poster. Choose a smaller map width.';
  if (err?.code === 'network') return 'The map server could not be reached. Check your connection.';
  return /^Map/.test(err?.name || '') ? err.message : 'Something went wrong while reading the map.';
}

/* ---------- search ---------- */

/** search/ puts name, region and country in one label; the picker and the poster want them apart. */
export async function findPlaces(query, options) {
  return (await searchPlaces(query, options)).map(({ lat, lon, label, country }) => {
    if (!country) return { lat, lon, label, country };
    const parts = label.split(', ');
    if (parts.length > 1 && parts.at(-1) === country) parts.pop();
    return { lat, lon, label: parts[0], region: parts.slice(1).join(', '), country };
  });
}

export function mountWorldPicker(root, onSelect) {
  const picker = mountPicker(root, {
    searchPlaces: findPlaces,
    idPrefix: 'world',
    attribution: { prefix: 'Place names © ', text: 'GeoNames', url: 'https://www.geonames.org/', license: 'CC BY 4.0', licenseUrl: 'https://creativecommons.org/licenses/by/4.0/' },
    onSelect(place) {
      // The picker keeps the last name in its label field; left there, it would name the next coordinates.
      document.getElementById('world-coord-label').value = '';
      onSelect(place);
    },
  });
  const show = (place) => { picker.setSelection(place); document.getElementById('world-coord-label').value = ''; };
  return { show, clear: picker.clear };
}

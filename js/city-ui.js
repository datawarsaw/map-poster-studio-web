// SPDX-License-Identifier: MIT
// P15 City Art: the panel. The poster's state lives in app.js; this module only reads and asks to change it.
import {
  CITY_FRAMES, CityError, MAX_DATA_BYTES, MIN_RADIUS, MAX_RADIUS, fetchCity, loadPackaged, cropData,
} from './city-data.js';
import {
  CITY_STYLES, HIGHLIGHTS, DEFAULT_CITY, validateCity, cityData, cityStats, prepare, heightText, pickBuilding, shiftCity, viewOf,
} from './city-scene.js';
import { loadDemForFrame, sampleGridElev } from './topo.js';

export const CITY_SIZES = { house: { name: 'House and neighbours', radius: 70 }, estate: { name: 'Housing estate or block', radius: 200 }, district: { name: 'District', radius: 420 } };
const M_DEG = 111195.08;
const $ = (id) => document.getElementById(id);

/** The ground of a place of one's own, from the open terrain tiles also used by Topographic Art
 *  (about 30 m, coarser than the packaged frames). null when they cannot be had: the ground is then level. */
export async function liveTerrain(lat, lon, reach, signal, load = loadDemForFrame) {
  const dLat = reach / M_DEG, dLon = reach / (M_DEG * Math.cos((lat * Math.PI) / 180));
  let dem;
  try { dem = await load({ west: lon - dLon, south: lat - dLat, east: lon + dLon, north: lat + dLat, cellWidthM: (2 * reach) / 96 }, signal, 96); } catch { return null; }
  if (dem?.status !== 'ready') return null; // a grid with holes is not used
  const step = 100, n = Math.ceil((reach * 10 * 2) / step) + 1, x0 = -Math.round((step * (n - 1)) / 2);
  const heights = [];
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const x = (x0 + i * step) / 10, y = (x0 + j * step) / 10;
      const h = sampleGridElev(dem, Math.max(lat - dLat, Math.min(lat + dLat, lat + y / M_DEG)), Math.max(lon - dLon, Math.min(lon + dLon, lon + x / (M_DEG * Math.cos((lat * Math.PI) / 180)))));
      if (!Number.isFinite(h)) return null;
      heights.push(h);
    }
  }
  const base = Math.floor(Math.min(...heights));
  return { x0, y0: x0, step, nx: n, ny: n, base, z: heights.map((h) => Math.round((h - base) * 10)), source: 'AWS Terrain Tiles (about 30 m)', datum: 'approximate sea level' };
}

/** app: { city(), update(patch, { moving }), enter(city, words), leave(), centre() → [lat, lon], say(text), redraw() } */
export function setupCity(app) {
  const section = $('city-section');
  if (!section) return null;
  const editor = $('city-editor'), note = $('city-note');
  let loading = null, building = null, listKey = '';

  const tell = (text, warn = false) => {
    note.textContent = text;
    note.classList.toggle('warn', warn);
  };

  /* ---------- data ---------- */

  /** Fetch a packaged extract the poster refers to, once, and draw again when it is here. */
  function ensure() {
    const c = app.city();
    if (!c?.data.ref || cityData(c)) return;
    const id = c.data.ref;
    if (loading === id) return;
    loading = id;
    tell('Loading the buildings…');
    loadPackaged(id).then(() => {
      loading = null;
      tell('');
      app.redraw();
    }, (err) => {
      loading = null;
      tell(`${err instanceof CityError ? err.message : 'The city data could not be loaded.'} Choose the frame again to retry.`, true);
    });
  }

  /* ---------- entering ---------- */

  async function openFrame(id) {
    const f = CITY_FRAMES[id];
    tell(`Loading ${f.title}…`);
    try {
      await loadPackaged(id);
    } catch (err) {
      return tell(err instanceof CityError ? err.message : 'The city data could not be loaded. Check your connection and try again.', true);
    }
    tell('');
    const city = validateCity({ ...DEFAULT_CITY, ...app.city(), ...f.view, lat: f.lat, lon: f.lon, radius: f.radius, selected: '', data: { ref: id } });
    app.enter(city, { title: f.title, subtitle: f.subtitle, country: f.country });
  }

  async function build() {
    if (building) { // the same button stops a request
      building.abort();
      building = null;
      $('city-build').textContent = 'Build from the current map centre';
      return tell('Stopped. Your poster is unchanged.');
    }
    const size = CITY_SIZES[$('city-size').value], [lat, lon] = app.centre();
    const job = building = new AbortController();
    $('city-build').textContent = 'Stop loading';
    tell('Asking OpenStreetMap (Overpass) for the buildings here…');
    try {
      const reach = Math.min(MAX_RADIUS + 50, size.radius * 1.25 + 40);
      let data = await fetchCity(lat, lon, reach, { signal: job.signal });
      if (building !== job) return;
      data = cropData(data, reach);
      tell('Asking for the ground heights…');
      const terrain = data.b.length ? await liveTerrain(data.o[0], data.o[1], reach, job.signal) : null;
      if (building !== job) return;
      if (terrain) data = { ...data, terrain, credits: ['Terrain: AWS Terrain Tiles (Mapzen; SRTM and other open sources)'] };
      if (!data.b.length) return tell('OpenStreetMap has no buildings mapped here. Nothing is made up; move the map and try again.', true);
      if (JSON.stringify(data).length > MAX_DATA_BYTES) return tell('This area is too dense to keep in one project. Choose a smaller size.', true);
      const city = validateCity({ ...DEFAULT_CITY, ...app.city(), lat, lon, radius: size.radius, selected: '', data: { own: data } });
      // For one house, the building nearest the centre is marked.
      if ($('city-size').value === 'house') {
        const near = [...prepare(city.data.own).groups.values()].sort((a, b) => Math.hypot(a.cx, a.cy) - Math.hypot(b.cx, b.cy))[0];
        if (near) city.selected = near.id;
      }
      tell(terrain ? '' : 'The ground heights could not be loaded, so the ground is drawn level.', !terrain);
      app.enter(city, { title: size === CITY_SIZES.house ? 'Home' : 'Neighbourhood', subtitle: '', country: '' });
    } catch (err) {
      if (!job.signal.aborted) tell(`${err instanceof CityError ? err.message : 'The buildings could not be loaded.'} Your poster is unchanged.`, true);
    } finally {
      if (building === job) building = null;
      if (!building) $('city-build').textContent = 'Build from the current map centre';
    }
  }

  /* ---------- editing ---------- */

  /** Drag or arrow keys: dx, dy in map half-widths, turned with the view so the model follows the hand. */
  function pan(dx, dy) {
    const c = app.city(), data = cityData(c);
    if (!data) return;
    const reachM = c.radius; // one half-width of the map is about the frame's radius
    const [east, north] = viewOf(c.yaw).back(dx * reachM, (-dy * reachM) / Math.sin((c.pitch * Math.PI) / 180));
    let { lat, lon } = shiftCity(c, east, north);
    // The frame's centre stays where there is data.
    const kx = M_DEG * Math.cos((data.o[0] * Math.PI) / 180);
    const x = (lon - data.o[1]) * kx, y = (lat - data.o[0]) * M_DEG, far = Math.hypot(x, y);
    if (far > data.r) { lat = data.o[0] + ((y / far) * data.r) / M_DEG; lon = data.o[1] + ((x / far) * data.r) / kx; }
    app.update({ lat, lon }, { moving: true });
  }

  const zoom = (factor) => app.update({ radius: Math.round(Math.max(MIN_RADIUS, Math.min(MAX_RADIUS, app.city().radius * factor))) }, { moving: true });

  /** A tap on the poster, in sheet mm. */
  function tap(x, y, L) {
    const c = app.city(), data = cityData(c);
    if (!data) return;
    const inMap = x >= L.map.x && x <= L.map.x + L.map.w && y >= L.map.y && y <= L.map.y + L.map.h;
    if (!inMap) return;
    const id = pickBuilding(c, data, L, x, y);
    if (id === c.selected) return;
    app.update({ selected: id });
    const g = id && prepare(data).groups.get(id);
    app.say(g ? `${g.name || 'Building without a name'} selected. ${heightText(g)}.` : 'Selection cleared.');
  }

  function frameSelected() {
    const c = app.city(), data = cityData(c), g = data && prepare(data).groups.get(c.selected);
    if (!g) return;
    const kx = M_DEG * Math.cos((data.o[0] * Math.PI) / 180);
    const across = Math.hypot(g.box[2] - g.box[0], g.box[3] - g.box[1]) / 10;
    app.update({ lat: data.o[0] + g.cy / 10 / M_DEG, lon: data.o[1] + g.cx / 10 / kx, radius: Math.round(Math.max(70, Math.min(MAX_RADIUS, across * 1.6))) });
  }

  /* ---------- panel ---------- */

  const out = (id, text) => { const el = $(id); if (el.textContent !== text) el.textContent = text; };
  const value = (id, v) => { const el = $(id); if (document.activeElement !== el && el.value !== String(v)) el.value = v; };

  function sync() {
    const c = app.city();
    editor.hidden = !c;
    if (!c) return;
    ensure();
    value('city-style', c.style);
    for (const [id, v] of [['city-yaw', c.yaw], ['city-pitch', c.pitch], ['city-sun-az', c.sunAz], ['city-sun-alt', c.sunAlt], ['city-radius', c.radius]]) value(id, v);
    out('city-yaw-out', `${c.yaw}°`);
    out('city-pitch-out', `${c.pitch}°`);
    out('city-sun-az-out', `${c.sunAz}°`);
    out('city-sun-alt-out', `${c.sunAlt}°`);
    out('city-radius-out', `${c.radius} m`);
    value('city-shape', c.shape);
    value('city-highlight', c.highlight);
    for (const [id, on] of [['city-shadows', c.shadows], ['city-marks', c.marks], ['city-legend', c.legend]]) $(id).checked = on;
    const data = cityData(c);
    if (!data) return;
    const st = cityStats(c, data), known = st.total ? Math.round((100 * (st.surveyed + st.mapped + st.levels)) / st.total) : 0;
    out('city-stats', `${st.total} buildings in the frame${st.parts ? ` (${st.parts} parts)` : ''}. Height: ${st.surveyed} surveyed, ${st.mapped} from OpenStreetMap, ${st.levels} estimated from floors, ${st.unknown} unknown (${known}% covered). ${st.roofs} with a roof shape. Data of ${data.asOf || 'unknown date'}.`);
    out('city-limits', [
      st.terrain ? `Ground: ${data.terrain.source}.` : 'No terrain data for this frame: the ground is drawn level.',
      data.modelSource ? `Roofs and heights: ${data.modelSource}.` : 'Roofs follow OpenStreetMap tags where mapped, else they are flat.',
      'Overhangs, roof windows below a metre and shadows of the terrain itself are not modelled.',
    ].join(' '));
    const { groups } = prepare(data), g = groups.get(c.selected);
    // The list is the keyboard way to choose a building: named ones, the highest first.
    const key = `${data.o} ${data.b.length}`;
    const list = $('city-building');
    if (key !== listKey) {
      listKey = key;
      const named = [...groups.values()].filter((x) => x.name).sort((a, b) => (b.h ?? 0) - (a.h ?? 0) || a.name.localeCompare(b.name, 'pl')).slice(0, 250);
      list.replaceChildren(new Option('None', ''), ...named.map((x) => new Option(x.h === null ? x.name : `${x.name} · ${Math.round(x.h)} m`, x.id)));
    }
    if (g && ![...list.options].some((o) => o.value === g.id)) list.add(new Option(g.name || 'Selected building without a name', g.id));
    list.value = g ? g.id : '';
    $('city-selected').hidden = !g;
    if (g) {
      out('city-selected-text', `${g.name || 'Building without a name'}: ${heightText(g)}.${g.roofZ === null ? '' : ` Roof top at ${g.roofZ.toFixed(1)} m ${data.terrain?.datum || ''}`.trimEnd() + '.'} ${g.rest && g.roof !== 'surveyed' ? ' Where it has no mapped parts it is drawn at the height of the whole.' : ''}`);
      $('city-selected-link').href = `https://www.openstreetmap.org/${g.id[0] === 'w' ? 'way' : 'relation'}/${g.id.slice(1)}`;
    }
  }

  for (const [id, f] of Object.entries(CITY_FRAMES)) $(`city-open-${id}`).addEventListener('click', () => openFrame(id));
  $('city-build').addEventListener('click', build);
  for (const [key, s] of Object.entries(CITY_SIZES)) $('city-size').add(new Option(`${s.name} · ${s.radius} m`, key, false, key === 'estate'));
  for (const [key, s] of Object.entries(CITY_STYLES)) $('city-style').add(new Option(s.name, key));
  for (const key of Object.keys(HIGHLIGHTS)) $('city-highlight').add(new Option(key[0].toUpperCase() + key.slice(1), key));
  for (const [id, key] of [['city-style', 'style'], ['city-shape', 'shape'], ['city-highlight', 'highlight']]) $(id).addEventListener('change', (e) => app.update({ [key]: e.target.value }));
  for (const [id, key] of [['city-yaw', 'yaw'], ['city-pitch', 'pitch'], ['city-sun-az', 'sunAz'], ['city-sun-alt', 'sunAlt'], ['city-radius', 'radius']]) {
    $(id).addEventListener('input', (e) => app.update({ [key]: Number(e.target.value) }, { moving: true }));
  }
  for (const [id, key] of [['city-shadows', 'shadows'], ['city-marks', 'marks'], ['city-legend', 'legend']]) $(id).addEventListener('change', (e) => app.update({ [key]: e.target.checked }));
  $('city-turn-left').addEventListener('click', () => app.update({ yaw: app.city().yaw - 45 }));
  $('city-turn-right').addEventListener('click', () => app.update({ yaw: app.city().yaw + 45 }));
  $('city-building').addEventListener('change', (e) => app.update({ selected: e.target.value }));
  $('city-frame-selected').addEventListener('click', frameSelected);
  $('city-leave').addEventListener('click', () => app.leave());

  sync();
  return { sync, pan, zoom, tap, ensure };
}

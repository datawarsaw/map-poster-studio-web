// SPDX-License-Identifier: MIT
// P16.1: the Railway Poster Studio panel: the three examples, importing a journey, and editing its words.
import { parseTravelFile, MAX_TRAVEL_BYTES, TravelError } from './travel-story.js';
import { makeRoute, validateRoute, RouteError } from './route.js';
import { TransitError } from './transit.js';
import { EXAMPLES, EDITIONS, SILHOUETTES, RailError, validateRail, railFromFile, statsText, heightText } from './rail.js';
import { ART_VARIANTS } from './rail-art.js';
import { openRailFeed, tripsOf, tripLabels, journeyOf } from './rail-gtfs.js';

const $ = (id) => document.getElementById(id);
const known = (err) => [RailError, RouteError, TravelError, TransitError].some((T) => err instanceof T);
const why = (err) => (known(err) ? err.message : 'The file could not be read.');

/** The Railway Art Collection (rail/stock/<id>.json). */
export const COLLECTION = { transsiberian: 'Trans-Siberian Express', 'golden-arrow': 'Golden Arrow', century: '20th Century Limited', 'shinkansen-0': 'Shinkansen 0 Series', 'tgv-sud-est': 'TGV Sud-Est', eu07: 'EU07', et22: 'ET22', en57: 'EN57' };

/** app: { rail(), route(), update(patch), adopt(journey) → Promise, remove(), fit(), say(text) } */
export function setupRail(app) {
  if (!$('rail-section')) return null;
  const note = $('rail-note'), input = $('rail-file'), zipInput = $('rail-zip'), dialog = $('railer');
  const tell = (text, warn = false) => { note.textContent = text; note.classList.toggle('warn', warn); };
  let turn = 0, feed = null, trips = null, listKey = '';

  async function adopt(journey, mine) {
    if (mine !== turn) return;
    tell('Preparing the map…');
    try {
      await app.adopt(journey);
      if (mine === turn) tell(journey.warning || '', Boolean(journey.warning));
    } catch (err) {
      console.warn('Railway not added:', err);
      if (mine === turn) tell(`It was not added. ${known(err) ? err.message : 'The map could not be loaded.'} Your poster is unchanged.`, true);
    }
  }

  const packaged = [...Object.entries(EXAMPLES).map(([id, name]) => [id, name, `../rail/${id}.json`]), ...Object.entries(EDITIONS).map(([id, name]) => [id, name, `../rail/history/${id}.json`]), ...Object.entries(COLLECTION).map(([id, name]) => [id, name, `../rail/stock/${id}.json`])];
  for (const [id, name, path] of packaged) {
    $(`rail-open-${id}`).addEventListener('click', async () => {
      const mine = ++turn;
      tell(`Opening ${name}…`);
      try {
        const r = await fetch(new URL(path, import.meta.url));
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        const d = await r.json();
        await adopt({ rail: validateRail(d.rail, { strict: true }), route: validateRoute(d.route, { strict: true }), title: d.title, subtitle: d.subtitle, landscape: d.landscape ?? id === 'glacier' }, mine);
      } catch (err) {
        console.warn('Example not opened:', err);
        if (mine === turn) tell('The example could not be loaded. Your poster is unchanged.', true);
      }
    });
  }

  $('rail-import').addEventListener('click', () => input.click());
  input.addEventListener('change', async () => {
    const [file] = input.files;
    if (!file) return;
    const mine = ++turn;
    tell(`Reading ${file.name}…`);
    try {
      if (file.size > MAX_TRAVEL_BYTES) throw new RailError(`It is larger than ${MAX_TRAVEL_BYTES / 1e6} MB.`);
      const { rail, lines } = railFromFile(parseTravelFile(await file.text(), file.name), file.name);
      const route = lines.length ? makeRoute(lines) : null;
      await adopt({
        rail, route, title: rail.stations.length > 1 && rail.stations[0].name && rail.stations.at(-1).name ? `${rail.stations[0].name} – ${rail.stations.at(-1).name}`.slice(0, 40) : 'By train', subtitle: '',
        warning: route ? '' : 'The file holds only points far apart, not the track. Stations are shown and no line is drawn: a straight line between stations is not the railway.',
      }, mine);
    } catch (err) {
      if (!known(err)) console.warn('Railway not read:', err);
      if (mine === turn) tell(`${file.name} was not added. ${why(err)} Your poster is unchanged.`, true);
    } finally {
      input.value = '';
    }
  });

  /* ---------- GTFS: choose the line, then the train ---------- */

  const lineSelect = $('railer-line'), tripSelect = $('railer-trip'), find = $('railer-find'), say = $('railer-note'), yes = $('railer-yes');
  const listLines = () => {
    const words = find.value.trim().toLowerCase();
    const hits = feed.routes.filter((r) => !words || `${r.short} ${r.long} ${r.agency}`.toLowerCase().includes(words));
    lineSelect.replaceChildren(new Option(hits.length ? `Choose a line (${hits.length})` : 'No line matches', ''), ...hits.slice(0, 500).map((r) => new Option([r.short, r.long, r.agency].filter(Boolean).join(' · '), r.id)));
    tripSelect.replaceChildren(); trips = null; yes.disabled = true;
  };
  $('rail-gtfs').addEventListener('click', () => zipInput.click());
  zipInput.addEventListener('change', async () => {
    const [file] = zipInput.files;
    if (!file) return;
    const mine = ++turn;
    tell(`Reading ${file.name}…`);
    try {
      const opened = await openRailFeed(file);
      if (mine !== turn) return;
      feed = opened;
      tell('');
      find.value = '';
      say.textContent = feed.onlyRail ? '' : 'The feed marks no line as a railway, so all its lines are listed.';
      listLines();
      dialog.showModal();
    } catch (err) {
      if (!known(err)) console.warn('GTFS not read:', err);
      if (mine === turn) tell(`${file.name} was not read. ${why(err)}`, true);
    } finally {
      zipInput.value = '';
    }
  });
  find.addEventListener('input', listLines);
  lineSelect.addEventListener('change', async () => {
    const id = lineSelect.value, mine = ++turn;
    tripSelect.replaceChildren(); trips = null; yes.disabled = true;
    if (!id) return;
    say.textContent = 'Reading the trains of this line…';
    try {
      const found = await tripsOf(feed, id);
      if (mine !== turn) return;
      trips = found;
      tripSelect.replaceChildren(...tripLabels(found.list.slice(0, 1000), found.names).map((label, i) => new Option(label, String(i))));
      say.textContent = `${found.list.length} different trains.`;
      yes.disabled = false;
    } catch (err) {
      if (mine === turn) say.textContent = why(err);
    }
  });
  yes.addEventListener('click', async () => {
    if (!trips) return;
    const mine = ++turn, route = feed.routes.find((r) => r.id === lineSelect.value), trip = trips.list[Number(tripSelect.value)];
    yes.disabled = true;
    say.textContent = 'Reading this train…';
    try {
      const { rail, lines } = await journeyOf(feed, route, trip, trips.names, new Date().toISOString().slice(0, 10));
      if (mine !== turn) return;
      dialog.close();
      const first = rail.stations[0], last = rail.stations.at(-1);
      await adopt({
        rail, route: lines.length ? makeRoute(lines) : null, title: `${first.name} – ${last.name}`.slice(0, 40), subtitle: rail.name.slice(0, 60),
        warning: lines.length ? '' : 'This feed has no track geometry for this train. Stations are shown and no line is drawn: a straight line between stations is not the railway. Import a GPX or GeoJSON of the line instead to draw it.',
      }, mine);
    } catch (err) {
      console.warn('Train not added:', err);
      if (mine === turn) { say.textContent = why(err); yes.disabled = false; }
    }
  });
  $('railer-no').addEventListener('click', () => dialog.close());
  dialog.addEventListener('close', () => { if (dialog.returnValue !== 'keep') trips = null; });

  /* ---------- editing ---------- */

  const change = (patch) => { const rail = app.rail(); if (rail) app.update({ ...rail, ...patch }); };
  for (const key of ['number', 'operator', 'date', 'caption']) $(`rail-${key}`).addEventListener('input', (e) => change({ [key]: e.target.value }));
  for (const [key, label] of Object.entries(SILHOUETTES)) $('rail-silhouette').add(new Option(label, key));
  $('rail-silhouette').addEventListener('change', (e) => change({ silhouette: e.target.value }));
  for (const key of ['map', 'stations', 'times', 'profile']) $(`rail-show-${key}`).addEventListener('change', (e) => { const rail = app.rail(); if (rail) change({ show: { ...rail.show, [key]: e.target.checked } }); });
  for (const [key, label] of Object.entries(ART_VARIANTS)) $('rail-art').add(new Option(label, key));
  $('rail-art').addEventListener('change', (e) => { const rail = app.rail(); if (rail?.art) change({ art: { ...rail.art, variant: e.target.value } }); });

  /** One station of the list: whether it is on the poster, its name there, and what is known of it. */
  function stationRow(i) {
    const li = document.createElement('li'), on = document.createElement('input'), name = document.createElement('input'), more = document.createElement('span');
    on.type = 'checkbox'; name.type = 'text'; name.maxLength = 48; name.autocomplete = 'off'; more.className = 'note';
    on.name = `rail-stop-on-${i}`; name.name = `rail-stop-${i}`;
    const patch = (p) => { const rail = app.rail(); if (rail?.stations[i]) change({ stations: rail.stations.map((s, at) => (at === i ? { ...s, ...p } : s)) }); };
    on.addEventListener('change', () => patch({ off: !on.checked }));
    name.addEventListener('input', () => patch({ name: name.value }));
    const head = document.createElement('div');
    head.className = 'rail-stop';
    head.append(on, name);
    li.append(head, more);
    return li;
  }
  function syncStations(rail) {
    const list = $('rail-stations');
    while (list.children.length > rail.stations.length) list.lastChild.remove();
    while (list.children.length < rail.stations.length) list.append(stationRow(list.children.length));
    rail.stations.forEach((s, i) => {
      const li = list.children[i], [on, name] = li.querySelectorAll('input');
      on.checked = !s.off;
      on.setAttribute('aria-label', `Show ${s.name || `point ${i + 1}`} on the poster`);
      name.setAttribute('aria-label', `Name of station ${i + 1}`);
      if (document.activeElement !== name) name.value = s.name;
      li.querySelector('span').textContent = [s.today && s.today !== s.name ? `today ${s.today}` : '', s.pass ? 'passed, no stop' : '', s.note || '',
        s.km === null ? '' : `${s.km.toFixed(s.km < 100 ? 1 : 0)} km`, [s.a && `arr ${s.a}`, s.d && `dep ${s.d}`].filter(Boolean).join(', ')].filter(Boolean).join(' · ');
    });
  }
  $('rail-fit').addEventListener('click', () => app.fit());
  $('rail-remove').addEventListener('click', () => { app.remove(); tell('Railway journey removed.'); });

  function sync() {
    const rail = app.rail();
    $('rail-editor').hidden = !rail;
    if (!rail) return;
    for (const key of ['number', 'operator', 'date', 'caption', 'silhouette']) if (document.activeElement !== $(`rail-${key}`)) $(`rail-${key}`).value = rail[key];
    for (const key of ['stations', 'times', 'profile']) $(`rail-show-${key}`).checked = rail.show[key];
    const stock = Boolean(rail.stock);
    $('rail-show-map-field').hidden = !stock;
    if (stock) $('rail-show-map').checked = rail.show.map !== false;
    for (const id of ['rail-show-times-field', 'rail-show-profile-field', 'rail-fit']) $(id).hidden = stock;
    $('rail-show-stations').nextElementSibling.textContent = stock ? 'Station names on the map' : 'Stations';
    $('rail-art-field').hidden = !rail.art;
    if (rail.art && document.activeElement !== $('rail-art')) $('rail-art').value = rail.art.variant;
    $('rail-silhouette-field').hidden = Boolean(rail.art);
    syncStations(rail);
    $('rail-show-profile').disabled = !rail.profile;
    const summary = stock ? [rail.stock.route, rail.stock.formation].join(' ') : [statsText(rail), heightText(rail) || 'No heights in this journey, so no profile', rail.geometry === 'track' ? '' : 'No track geometry: no line is drawn'].filter(Boolean).join('. ');
    if ($('rail-info').textContent !== summary) $('rail-info').textContent = summary;
    $('rail-variant').textContent = rail.variant;
    const key = JSON.stringify(rail.sources);
    if (key === listKey) return;
    listKey = key;
    $('rail-sources').replaceChildren(...rail.sources.map((s) => {
      const li = document.createElement('li');
      li.textContent = [s.name, s.licence].filter(Boolean).join(', ');
      if (s.url) li.append(' ', Object.assign(document.createElement('a'), { href: s.url, target: '_blank', rel: 'noopener noreferrer', textContent: 'source' }));
      return li;
    }));
  }
  return { sync };
}

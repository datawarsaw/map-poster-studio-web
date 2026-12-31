// SPDX-License-Identifier: MIT
// P17.1 Transit Poster Studio: city → transport → line → direction and variant → from and to, and the
// words and looks of the poster. The library is read from this site; what you choose and write stays in
// this browser.
import {
  MODES, VIEWS, DEDICATION_MAX, validateLine, buildLine, variantLabels, stopLabels, calendarText, dateText, lineSummary,
} from './line.js';
import { SERIES, asSeries } from './line-atlas.js';

const $ = (id) => document.getElementById(id);
const ROOT = new URL('../transit/', import.meta.url);
const fold = (s) => String(s).normalize('NFD').replace(/\p{M}/gu, '').replace(/[łŁ]/g, 'l').toLowerCase();

/* ---------- the library ---------- */

const memo = new Map();
/** A file of the library. The index is asked for afresh; a versioned file never changes. */
function get(path, fresh = false) {
  if (fresh || !memo.has(path)) {
    const job = fetch(new URL(path, ROOT), fresh ? { cache: 'no-cache' } : {}).then((r) => {
      if (!r.ok) throw new Error(`${path}: HTTP ${r.status}`);
      return r.json();
    });
    job.catch(() => memo.delete(path));
    memo.set(path, job);
  }
  return memo.get(path);
}

export const library = {
  async index() {
    const index = await get('index.json', true);
    if (index?.format !== 'cartographication-transit' || index.schema !== 1) throw new Error('not a transit library');
    return index;
  },
  city: (entry) => get(`${entry.path}city.json`),
  line: (entry, route) => get(`${entry.path}${route.file}`),
  net: (entry, city, mode) => (city.modes[mode] ? get(`${entry.path}${city.modes[mode]}`) : Promise.resolve([])),
};

/** "valid from – to", and whether that has passed. */
export function validity(source, today = new Date().toISOString().slice(0, 10)) {
  const span = `Timetable data of ${dateText(source.produced)}, for ${dateText(source.validFrom)} to ${dateText(source.validTo)}.`;
  if (today > source.validTo) return `${span} This snapshot has run out, so lines may have changed since.`;
  const left = Math.round((Date.parse(source.validTo) - Date.parse(today)) / 864e5);
  return left <= 7 ? `${span} It runs out ${left === 0 ? 'today' : left === 1 ? 'tomorrow' : `in ${left} days`}.` : span;
}

/** Who made the data, under what terms, when, and what was changed. */
function sourceList(node, source) {
  const item = (...parts) => { const li = document.createElement('li'); li.append(...parts); return li; };
  const a = (text, url) => (url ? Object.assign(document.createElement('a'), { href: url, target: '_blank', rel: 'noopener noreferrer', textContent: text }) : text);
  const key = `${source.operator} ${source.produced}`;
  if (node.dataset.key === key) return;
  node.dataset.key = key;
  node.replaceChildren(
    item(`Operator: ${source.operator}`),
    ...source.credits.map((c) => item(a(c.text, c.url))),
    ...source.licences.map((l) => item(a(l.name, l.url), l.covers ? `: ${l.covers}` : '')),
    item(`Data produced ${dateText(source.produced)}, retrieved ${dateText(source.retrieved)} from `, a('the source feed', source.url), `. Valid ${dateText(source.validFrom)} to ${dateText(source.validTo)}.`),
    item(source.modified),
    item('Line badges and vehicle drawings are this studio’s own. No operator’s logo or diagram is used.'),
  );
}

/* ---------- the panel and the dialog ---------- */

/** app: { line(), began(), adopt(line, { landscape }) , update(line), remove(), landscape(), setLandscape(v), preview(), myStudio(), say(text) } */
export function setupLine(app) {
  const dialog = $('liner'), yes = $('liner-yes'), note = $('liner-note');
  if (!dialog) return null;
  const citySelect = $('liner-city'), modes = $('liner-modes'), find = $('liner-find'), lineSelect = $('liner-line');
  const dirSelect = $('liner-dir'), variantSelect = $('liner-variant'), fromSelect = $('liner-from'), toSelect = $('liner-to');
  let index = null, city = null, entry = null, file = null, route = null, mode = '', turn = 0, touched = false;

  const say = (text, warn = false) => { note.textContent = text; note.classList.toggle('warn', warn); };
  const fill = (select, options, value) => {
    select.replaceChildren(...options.map(([v, label]) => new Option(label, v)));
    select.disabled = !options.length;
    if (value !== undefined && options.some(([v]) => v === String(value))) select.value = String(value);
  };
  const ready = () => { yes.disabled = !(file && fromSelect.value !== '' && toSelect.value !== ''); };

  const variant = () => file?.variants.find((v) => v.key === variantSelect.value);
  function pickTo(value) {
    const v = variant();
    if (!v) return fill(toSelect, []);
    const names = stopLabels(v.stops.map((id) => file.stops[id])), from = Number(fromSelect.value);
    fill(toSelect, names.map((n, i) => [String(i), n]).slice(from + 1), value ?? v.stops.length - 1);
  }
  function pickStops(from = 0, to) {
    const v = variant();
    if (!v) { fill(fromSelect, []); fill(toSelect, []); $('liner-calendar').textContent = ''; return ready(); }
    const names = stopLabels(v.stops.map((id) => file.stops[id]));
    fill(fromSelect, names.slice(0, -1).map((n, i) => [String(i), n]), from);
    pickTo(to);
    $('liner-calendar').textContent = `${calendarText(v)}${v.path ? '' : ' No route geometry in the data: the poster will be marked schematic.'}`;
    ready();
  }
  function pickVariant(value, from, to) {
    const list = file ? file.variants.filter((v) => v.dir === dirSelect.value) : [];
    const labels = variantLabels(list, file?.stops);
    fill(variantSelect, list.map((v, i) => [v.key, labels[i]]), value);
    pickStops(from, to);
  }
  function pickDir(dir, key, from, to) {
    const dirs = [...new Set(file?.variants.map((v) => v.dir) || [])].sort();
    fill(dirSelect, dirs.map((d) => {
      const main = file.variants.find((v) => v.dir === d);
      return [d, `To ${main.headsign || file.stops[main.stops.at(-1)][0]}`];
    }), dir);
    pickVariant(key, from, to);
  }

  async function pickLine(want = {}) {
    const mine = ++turn, chosen = city?.lines.find((l) => l.id === lineSelect.value);
    file = null; route = chosen || null;
    pickDir();
    if (!chosen) return;
    say('Reading this line…');
    try {
      const read = await library.line(entry, chosen);
      if (mine !== turn) return;
      file = read;
      pickDir(want.dir, want.variant, want.from, want.to);
      say('');
    } catch (err) {
      console.warn('Line not read:', err);
      if (mine === turn) say('This line could not be loaded. Check your connection and choose it again.', true);
    }
  }

  function listLines(value) {
    const words = fold(find.value.trim());
    const hits = (city?.lines || []).filter((l) => l.mode === mode && (!words || fold(`${l.short} ${l.long}`).includes(words)));
    fill(lineSelect, [['', hits.length ? `Choose a line (${hits.length})` : 'No line matches'], ...hits.map((l) => [l.id, `${l.short}${l.long ? ` · ${l.long}` : ''}`])], value);
  }

  function pickMode(next, want) {
    mode = next;
    for (const input of modes.querySelectorAll('input')) input.checked = input.value === next;
    find.value = '';
    listLines(want?.route);
    pickLine(want);
  }

  async function pickCity(want = {}) {
    const mine = ++turn, key = citySelect.value;
    city = null; file = null; entry = index?.cities[key];
    modes.replaceChildren(); listLines(); pickDir();
    $('liner-valid').textContent = '';
    if (!entry) return;
    say('Reading the lines of this city…');
    try {
      const read = await library.city(entry);
      if (mine !== turn) return;
      city = read;
      const found = Object.keys(MODES).filter((m) => city.lines.some((l) => l.mode === m));
      modes.replaceChildren(...found.map((m) => {
        const label = document.createElement('label'), input = Object.assign(document.createElement('input'), { type: 'radio', name: 'liner-mode', value: m });
        label.append(input, Object.assign(document.createElement('span'), { textContent: MODES[m] }));
        return label;
      }));
      $('liner-valid').textContent = validity(city.source);
      sourceList($('liner-sources'), city.source);
      say('');
      pickMode(found.includes(want.mode) ? want.mode : found.includes('tram') ? 'tram' : found[0], want);
    } catch (err) {
      console.warn('City not read:', err);
      if (mine === turn) say('The lines of this city could not be loaded. Check your connection and try again.', true);
    }
  }

  async function open(opener) {
    const line = app.line();
    if (!line) app.began?.();
    $('liner-orient').value = app.landscape() ? 'landscape' : 'portrait';
    yes.textContent = line ? 'Update poster' : 'Create poster';
    dialog.returnTo = opener;
    if (!dialog.open) dialog.showModal();
    if (!index) say('Opening the transit library…');
    touched = false;
    const had = Boolean(index); // before the first index there is nothing to choose from
    try {
      const next = await library.index();
      const changed = !index || JSON.stringify(Object.values(next.cities).map((c) => c.version)) !== JSON.stringify(Object.values(index.cities).map((c) => c.version));
      index = next;
      const same = line && line.city === citySelect.value && line.variant === variantSelect.value && String(line.from) === fromSelect.value && String(line.to) === toSelect.value;
      // a choice made while the index was on its way is not to be undone
      if (!(touched && had) && (changed || (line && !same))) {
        fill(citySelect, Object.entries(index.cities).map(([key, c]) => [key, c.name]), line?.city);
        await pickCity(line ? { mode: line.mode, route: line.route, dir: line.dir, variant: line.variant, from: line.from, to: line.to } : {});
      } else say('');
    } catch (err) {
      console.warn('Transit library:', err);
      say('The transit library could not be loaded. Check your connection. Your own GTFS ZIP still works, under Transit art below.', true);
    }
  }

  async function create() {
    const v = variant();
    if (!v || !route || !city) return;
    const mine = ++turn, from = Number(fromSelect.value), to = Number(toSelect.value);
    yes.disabled = true;
    say('Drawing your line…');
    try {
      const net = await library.net(entry, city, route.mode);
      if (mine !== turn) return;
      let line = buildLine({ key: citySelect.value, city, route, file, variant: v, from, to, net, keep: app.line() });
      // a collection poster stays one for another line of the same kind of transport
      if (app.line()?.series === line.mode) line = await asSeries(library, line, line.mode);
      if (mine !== turn) return;
      app.adopt(line, { landscape: $('liner-orient').value === 'landscape' });
      say('');
      dialog.returnTo = $('line-change');
      dialog.close();
    } catch (err) {
      console.warn('Line poster not made:', err);
      say('The poster could not be made. Check your connection and try again.', true);
      yes.disabled = false;
    }
  }

  for (const type of ['input', 'change']) dialog.addEventListener(type, (e) => { if (e.target.id !== 'liner-orient') touched = true; }, true);
  citySelect.addEventListener('change', () => pickCity());
  modes.addEventListener('change', (e) => pickMode(e.target.value));
  find.addEventListener('input', () => { listLines(lineSelect.value); if (lineSelect.value !== (route?.id || '')) pickLine(); });
  find.addEventListener('keydown', (e) => { // Enter takes the line typed, or the first that matches
    if (e.key !== 'Enter') return;
    e.preventDefault();
    const hits = (city?.lines || []).filter((l) => l.mode === mode && fold(`${l.short} ${l.long}`).includes(fold(find.value.trim())));
    const hit = hits.find((l) => fold(l.short) === fold(find.value.trim())) || hits[0];
    if (hit) { lineSelect.value = hit.id; pickLine(); }
  });
  lineSelect.addEventListener('change', () => pickLine());
  dirSelect.addEventListener('change', () => pickVariant());
  variantSelect.addEventListener('change', () => pickStops());
  fromSelect.addEventListener('change', () => { const to = Number(toSelect.value); pickTo(to > Number(fromSelect.value) ? to : undefined); ready(); });
  toSelect.addEventListener('change', ready);
  yes.addEventListener('click', create);
  $('liner-no').addEventListener('click', () => dialog.close());
  dialog.addEventListener('close', () => { turn++; (dialog.returnTo?.offsetParent ? dialog.returnTo : $('line-change').offsetParent ? $('line-change') : $('line-open'))?.focus(); });
  for (const id of ['line-open', 'line-open-top', 'line-change']) $(id).addEventListener('click', (e) => open(e.currentTarget));

  /* ---------- words and looks ---------- */

  const change = (patch) => { const line = app.line(); if (line) app.update(validateLine({ ...line, ...patch })); };
  for (const [key, label] of Object.entries(VIEWS)) {
    const wrap = document.createElement('label'), input = Object.assign(document.createElement('input'), { type: 'radio', name: 'line-view', value: key });
    wrap.append(input, Object.assign(document.createElement('span'), { textContent: label }));
    $('line-views').append(wrap);
    input.addEventListener('change', () => change({ view: key }));
  }
  $('line-title').addEventListener('input', (e) => app.words({ title: e.target.value }));
  $('line-subtitle').addEventListener('input', (e) => app.words({ subtitle: e.target.value }));
  $('line-date').addEventListener('input', (e) => change({ date: e.target.value }));
  $('line-dedication').maxLength = DEDICATION_MAX;
  $('line-dedication').addEventListener('input', (e) => change({ dedication: e.target.value }));
  $('line-art').addEventListener('change', (e) => change({ art: e.target.checked }));
  let drawing = 0;
  $('line-series').addEventListener('change', async (e) => {
    const line = app.line(), mine = ++drawing, series = e.target.value;
    if (!line) return;
    $('line-series-note').textContent = series ? 'Reading the network of this city…' : '';
    try {
      const next = await asSeries(library, line, series);
      const now = app.line();
      if (mine !== drawing || !next || !now) return;
      if (now.city !== line.city || now.variant !== line.variant || now.from !== line.from || now.to !== line.to) return; // another line meanwhile
      app.update(validateLine({ ...now, series: next.series, atlas: next.atlas }));
      $('line-series-note').textContent = '';
    } catch (err) {
      console.warn('Collection drawing not made:', err);
      if (mine !== drawing) return;
      $('line-series-note').textContent = 'The network could not be loaded. Check your connection and choose it again.';
      e.target.value = app.line()?.series || '';
    }
  });
  $('line-names').addEventListener('change', (e) => change({ names: e.target.checked }));
  $('line-ink').addEventListener('input', (e) => change({ ink: e.target.value }));
  $('line-ink-theme').addEventListener('click', () => change({ ink: null }));
  $('line-orient').addEventListener('change', (e) => app.setLandscape(e.target.value === 'landscape'));
  $('line-preview').addEventListener('click', () => app.preview());
  $('line-save').addEventListener('click', () => app.myStudio());
  $('line-remove').addEventListener('click', () => { app.remove(); $('line-open').focus(); });

  function sync(accent, title, subtitle) {
    const line = app.line();
    $('line-editor').hidden = !line;
    $('line-empty').hidden = Boolean(line);
    if (!line) return;
    const summary = `${lineSummary(line)}.`;
    if ($('line-info').textContent !== summary) $('line-info').textContent = summary;
    const valid = validity(line.source);
    if ($('line-valid').textContent !== valid) $('line-valid').textContent = valid;
    for (const input of $('line-views').querySelectorAll('input')) input.checked = input.value === line.view;
    for (const [id, value] of [['line-title', title], ['line-subtitle', subtitle], ['line-date', line.date], ['line-dedication', line.dedication]]) {
      if (document.activeElement !== $(id) && $(id).value !== value) $(id).value = value;
    }
    const series = $('line-series'), kind = SERIES[line.mode] ? line.mode : '';
    $('line-series-field').hidden = !kind;
    const options = [['', 'My Line'], ...(kind ? [[kind, SERIES[kind]]] : [])];
    if ([...series.options].map((o) => o.value).join() !== options.map((o) => o[0]).join()) fill(series, options);
    series.disabled = false;
    if (document.activeElement !== series) series.value = line.series || '';
    $('line-art').checked = line.art;
    $('line-art').disabled = line.view !== 'segment' && !line.series;
    $('line-art-note').hidden = line.view === 'segment' || Boolean(line.series);
    $('line-names').checked = line.names;
    $('line-names').disabled = line.view === 'network' && !line.series;
    $('line-ink').value = (line.ink || accent).toLowerCase();
    $('line-ink-theme').disabled = !line.ink;
    $('line-orient').value = app.landscape() ? 'landscape' : 'portrait';
    sourceList($('line-sources'), line.source);
  }

  return { sync, open };
}

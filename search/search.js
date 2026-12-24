// SPDX-License-Identifier: MIT
// Offline place lookup and coordinate parsing. See CONTRACT.md.
// Place data in data/ comes from GeoNames (CC BY 4.0), built by build.mjs.

const DATA = new URL('./data/', import.meta.url);
const FORMAT = 1;
export const MAX_KEY = 60; // characters of a normalised name kept in the index
const MAX_QUERY = 300;
const MAX_FILES = 24; // cached data files, each about 64 KB
const TIMEOUT = 20000;

/* ---------- text ---------- */

const FOLD = {
  ł: 'l', ø: 'o', đ: 'd', ð: 'd', ħ: 'h', ı: 'i', ŋ: 'n', ß: 'ss', æ: 'ae', œ: 'oe', þ: 'th', ə: 'a', ŧ: 't',
};

/** Search key: lower case, no Latin, Greek, Cyrillic or Arabic accents, words split by one space. */
export function normalise(text) {
  return text.normalize('NFKD').toLowerCase()
    .replace(/[\u0300-\u036f\u0640\u064b-\u065f\u0670]/g, '')
    .replace(/[łøđðħıŋßæœþəŧ]/g, (c) => FOLD[c])
    .replace(/['’‘ʻʼʹ`´ʿʾ\u200b-\u200f]/g, '')
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ')
    .trim();
}

/* ---------- coordinates ---------- */

const NUM = String.raw`(?:\d+(?:\.\d*)?|\.\d+)`;
const PART = new RegExp(String.raw`^([NSEW])?\s*([+-])?\s*(${NUM})(?:\s*°\s*|\s+|(?=[NSEW]|$))(?:(${NUM})(?:\s*'\s*|\s+|(?=[NSEW]|$))(?:(${NUM})\s*"?\s*)?)?([NSEW])?$`, 'i');
const PAIR = new RegExp(String.raw`^([+-]?${NUM}),([+-]?${NUM})(?:[,&?/;].*)?$`);

/** One latitude or longitude: { value, axis } with axis 'lat', 'lon' or null. */
function angle(text) {
  const m = PART.exec(text.trim());
  if (!m || (m[1] && m[6])) return null;
  const [, before, sign, d, min, sec, after] = m, hemi = (before || after || '').toUpperCase();
  if (hemi && sign) return null;
  if (min !== undefined && (d.includes('.') || +min >= 60)) return null;
  if (sec !== undefined && (min.includes('.') || +sec >= 60)) return null;
  const size = +d + (+min || 0) / 60 + (+sec || 0) / 3600;
  const negative = sign === '-' || hemi === 'S' || hemi === 'W';
  return { value: negative && size ? -size : size, axis: !hemi ? null : 'NS'.includes(hemi) ? 'lat' : 'lon' };
}

function pair(a, b) {
  const p = angle(a), q = angle(b);
  if (!p || !q || (p.axis && p.axis === q.axis)) return null;
  const swap = p.axis === 'lon' || q.axis === 'lat';
  const lat = (swap ? q : p).value, lon = (swap ? p : q).value;
  return Math.abs(lat) <= 90 && Math.abs(lon) <= 180 ? { lat, lon } : null;
}

/** Coordinates inside a pasted Google Maps, OpenStreetMap or geo: address. Nothing is fetched. */
function fromAddress(text) {
  let s = text;
  try { s = decodeURIComponent(text); } catch { /* keep the raw text */ }
  const found = /^geo:([^,]+,[^,;?]+)/i.exec(s)
    || /!3d(-?[\d.]+)!4d(-?[\d.]+)/.exec(s)
    || /[?&]mlat=(-?[\d.]+)&mlon=(-?[\d.]+)/.exec(s)
    || /[?&](?:q|query|ll|center|destination)=(?:loc:)?(-?[\d.]+,[\s+]*-?[\d.]+)/.exec(s)
    || /\/@(-?[\d.]+,-?[\d.]+)/.exec(s)
    || /#map=[\d.]+\/(-?[\d.]+)\/(-?[\d.]+)/.exec(s);
  if (!found) return null;
  const m = PAIR.exec((found[2] === undefined ? found[1] : `${found[1]},${found[2]}`).replace(/[\s+]/g, ''));
  return m && pair(m[1], m[2]);
}

/** Parse decimal degrees, degrees-minutes-seconds or a map address into { lat, lon }, else null. */
export function parseCoordinates(input) {
  if (typeof input !== 'string' || input.length > 2000) return null;
  const raw = input.trim();
  if (/^(?:geo:|https?:\/\/)/i.test(raw)) return fromAddress(raw);
  if (raw.length > 120) return null;
  let s = raw
    .replace(/[٠-٩۰-۹]/g, (c) => c.charCodeAt(0) & 15).replace(/٫/g, '.').replace(/،/g, ',')
    .replace(/[ºᵒ˚]/g, '°').replace(/[″“”„]|''|′′|’’/g, '"').replace(/[′’‘ʹ´`]/g, "'")
    .normalize('NFKC').replace(/[−‐‑–—]/g, '-').replace(/^[([{]+|[)\]}]+$/g, '')
    .replace(/\b(?:latitude|lat|longitude|lon|lng|long)\b\s*[:=]?/gi, (w, at, all) => (at && !/[,;]\s*$/.test(all.slice(0, at)) ? ';' : ''))
    .replace(/\s+/g, ' ').trim();
  if (!/\d/.test(s) || /[^\d\s.,;+\-°'"NSEW]/i.test(s)) return null;

  // Decimal commas: "52,23 21,01", "52,23; 21,01" or "52,23, 21,01".
  const comma = /^([^,;\s]*\d,\d+[^,;\s]*)(?:\s*;\s*|,\s+|\s+)([^,;\s]*\d,\d+[^,;\s]*)$/.exec(s);
  if (comma) return pair(comma[1].replace(',', '.'), comma[2].replace(',', '.'));

  const parts = s.split(/\s*[,;]\s*/).filter(Boolean);
  if (parts.length === 2) return pair(parts[0], parts[1]);
  if (parts.length !== 1) return null;

  // No separator: cut after or before a hemisphere letter, else in the middle.
  s = parts[0];
  const cut = /^([^NSEW]+[NSEW])\s*([^NSEW]+[NSEW]?)$/i.exec(s) || /^([NSEW][^NSEW]+)([NSEW][^NSEW]+)$/i.exec(s);
  if (cut) return pair(cut[1], cut[2]);
  if (/[NSEW]/i.test(s)) return null;
  const words = s.replace(/([°'"])\s*/g, '$1 ').trim().split(' ');
  if (words.length % 2 || words.length > 6) return null;
  return pair(words.slice(0, words.length / 2).join(' '), words.slice(words.length / 2).join(' '));
}

const degrees = (v, plus, minus) => `${+Math.abs(v).toFixed(6)}° ${v < 0 ? minus : plus}`;

/* ---------- data files ---------- */

let indexPromise = null;
const files = new Map(); // versioned name -> promise, least recently used first

async function get(name, init) {
  const res = await fetch(new URL(name, DATA), { ...init, signal: AbortSignal.timeout(TIMEOUT) });
  if (!res.ok) throw new Error(`Place index: ${name} returned ${res.status}`);
  return res;
}

function loadIndex() {
  indexPromise ??= get('index.json', { cache: 'no-cache' }).then((r) => r.json()).then((x) => {
    if (x?.format !== FORMAT) throw new Error('Place index: unknown format');
    x.tops = new Map(x.tops);
    x.areas = x.areas.map(([cc, name, code]) => ({ cc, name, key: normalise(name), code }));
    return x;
  }).catch((e) => { indexPromise = null; throw e; });
  return indexPromise;
}

function loadFile(index, block) {
  const name = `${block}.txt?v=${index.version}`; // a new index never meets old rows
  let p = files.get(name);
  files.delete(name);
  p ??= get(name).then((r) => r.text()).then((text) => {
    const lines = text.split(/\r?\n/);
    if (lines[0] !== `#${index.version}`) { // half-updated site or an HTML fallback page
      indexPromise = null;
      throw new Error(`Place index: ${name} does not match the index`);
    }
    return lines;
  }).catch((e) => { files.delete(name); throw e; });
  files.set(name, p);
  if (files.size > MAX_FILES) files.delete(files.keys().next().value);
  return p;
}

/** Blocks [from, to] that can hold keys starting with q. `firsts` holds each block's first key. */
export function blockRange(firsts, q, end = `${q}\uffff`) {
  const below = (limit, inclusive) => {
    let lo = 0, hi = firsts.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (firsts[mid] < limit || (inclusive && firsts[mid] === limit)) lo = mid + 1; else hi = mid;
    }
    return lo - 1;
  };
  return [Math.max(0, below(q, false)), below(end, true)];
}

export const WIDE = 2; // a prefix spanning more blocks than this is answered from its "top" list

/** Rows whose key starts with q (or equals it when `exact`). */
async function rows(index, q, exact) {
  const out = [];
  const take = (lines, i, stop, all) => {
    let key = '';
    for (; i < lines.length; i++) {
      const line = lines[i];
      if (!line) continue;
      if (line[0] === '>') { if (stop) break; continue; }
      const f = line.split('\t');
      key = f[0] || key;
      if (all || (exact ? key === q : key.startsWith(q))) {
        out.push({
          exact: key === q, kind: +f[1], name: f[2], area: index.areas[+f[3]], lat: +f[4], lon: +f[5], score: +f[6], note: f[7] || '',
        });
      }
    }
  };
  const range = blockRange(index.firsts, q), from = range[0];
  let to = range[1];
  const wide = to - from >= WIDE;
  if (exact || wide) to = blockRange(index.firsts, q, q)[1];
  const names = [];
  for (let i = from; i <= to; i++) names.push(`b${i}`);
  const top = !exact && wide ? index.tops.get(q) : undefined;
  const [topLines, ...blocks] = await Promise.all([
    top === undefined ? null : loadFile(index, `t${top}`), ...names.map((n) => loadFile(index, n)),
  ]);
  if (topLines) take(topLines, topLines.indexOf(`>${q}`) + 1, true, false);
  for (const lines of blocks) take(lines, 1, false, false);
  return out;
}

/* ---------- matching ---------- */

const ALIASES = { // everyday country names and codes that GeoNames lists differently
  AE: 'uae', BA: 'bosnia', CD: 'drc|dr congo', CI: 'cote divoire', CV: 'cape verde', CZ: 'czech republic', GB: 'uk|great britain|britain',
  KR: 'korea', MK: 'macedonia', MM: 'burma', NL: 'holland', SZ: 'swaziland', TL: 'east timor', TR: 'turkey|turkiye',
  US: 'united states of america|america',
};
const countryKeys = new Map();

/** Names and codes a country answers to: English, its own languages and the browser's language. */
function countryNames(index, cc) {
  let entry = countryKeys.get(cc);
  if (entry) return entry;
  const [name, iso3, langs] = index.countries[cc];
  const names = new Set([normalise(name), ...(ALIASES[cc]?.split('|') ?? [])]);
  for (const lang of [...langs, ...(globalThis.navigator?.languages ?? [])]) {
    try { names.add(normalise(new Intl.DisplayNames([lang], { type: 'region' }).of(cc))); } catch { /* unknown language */ }
  }
  entry = { codes: [cc.toLowerCase(), iso3.toLowerCase()], names: [...names] };
  countryKeys.set(cc, entry);
  return entry;
}

const wordStart = (text, part) => ` ${text}`.includes(` ${part}`);

/** How well one comma-separated part such as "Texas", "TX" or "USA" describes where a row is: 0 no, 1 partly, 2 exactly. */
function fit(index, row, part) {
  const { cc, key, code } = row.area, c = countryNames(index, cc);
  if (key === part || c.names.includes(part) || c.codes.includes(part) || code === part) return 2;
  return wordStart(key, part) || c.names.some((n) => wordStart(n, part)) || (row.note && wordStart(normalise(row.note), part)) ? 1 : 0;
}

// Scores are 100 × log10(population), so 200 lets an exact name beat a place 100 times larger.
// kind: 0 the place's name, 1 another name for it, 2 a later word of its name.
// With a region given the name is meant literally, so an exact name counts for more.
const rank = (r) => r.score + (r.exact ? [r.fit ? 500 : 200, r.fit ? 250 : 150, 60][r.kind] : [0, -30, -100][r.kind]) + r.fit * 60;

/** The same for a run of words: "texas usa" fits when it does as a whole or word by word. */
function fits(index, row, part) {
  const whole = fit(index, row, part);
  if (whole || !part.includes(' ')) return whole;
  return Math.min(...part.split(' ').map((w) => fit(index, row, w)));
}

const SHORT = { st: 'saint', ste: 'sainte', mt: 'mount', ft: 'fort' };

async function find(index, query, limit) {
  const [head, ...tail] = query.split(/[,;،、，]/).map(normalise).filter(Boolean);
  if (!head) return [];
  const found = new Map(); // one entry per place
  const add = (list, parts, tier) => {
    for (const r of list) {
      r.fit = 0;
      if (parts.length) {
        const all = parts.map((p) => fits(index, r, p));
        if (all.includes(0)) continue;
        r.fit = all.reduce((a, b) => a + b, 0) / all.length;
      }
      const id = `${r.name}|${r.lat}|${r.lon}`, value = rank(r) - tier * 1e4, old = found.get(id);
      if (!old || old.value < value) found.set(id, { r, value });
    }
  };
  const q = head.slice(0, MAX_KEY).trimEnd();
  add(await rows(index, q, false), tail, 0);
  if (found.size < limit) {
    const long = q.replace(/\b(?:ste?|mt|ft)\b/g, (w) => SHORT[w]).slice(0, MAX_KEY).trimEnd();
    if (long !== q) add(await rows(index, long, false), tail, 0);
  }
  if (!tail.length && (head.length > 3 || /[^a-z ]/.test(head))) { // "Iceland": offer the capital
    for (const cc in index.countries) {
      const capital = index.countries[cc][3];
      if (!capital || !countryNames(index, cc).names.includes(head)) continue;
      const [name, area, lat, lon, score, note = ''] = capital;
      add([{ exact: true, kind: 1, name, area: index.areas[area], lat, lon, score, note }], [], 0);
    }
  }
  if (found.size < limit) { // "paris texas": the last words may name the region or country
    const words = head.split(' '), cuts = [];
    for (let n = 1; n <= 3 && n < words.length; n++) cuts.push([words.slice(0, -n).join(' '), words.slice(-n).join(' ')]);
    const lists = await Promise.all(cuts.map(([h]) => (h.length > MAX_KEY ? [] : rows(index, h, true))));
    lists.forEach((list, i) => add(list, [cuts[i][1], ...tail], 1));
  }
  return [...found.values()].sort((a, b) => b.value - a.value || b.r.lat - a.r.lat || a.r.lon - b.r.lon)
    .slice(0, limit).map(({ r }) => ({
      lat: r.lat, lon: r.lon, label: placeLabel(r.name, r.note, r.area.name, index.countries[r.area.cc][0]), country: index.countries[r.area.cc][0],
    }));
}

/** "Name, county or position, region, country", without a region that repeats the name or country. */
export const placeLabel = (name, note, region, country) => [name, note, region === name || region === country ? '' : region, country].filter(Boolean).join(', ');

/* ---------- public ---------- */

/** Settle with `promise`, or reject as soon as `signal` aborts. Shared downloads carry on for the cache. */
function abortable(promise, signal) {
  if (!signal) return promise;
  return new Promise((resolve, reject) => {
    const stop = () => reject(signal.reason);
    signal.addEventListener('abort', stop, { once: true });
    promise.then(resolve, reject).finally(() => signal.removeEventListener('abort', stop));
  });
}

/**
 * Look up a place name or coordinates.
 * @param {string} query
 * @param {{ signal?: AbortSignal, limit?: number }} [options]
 * @returns {Promise<Array<{ lat: number, lon: number, label: string, country: string }>>}
 */
export async function searchPlaces(query, { signal, limit = 8 } = {}) {
  signal?.throwIfAborted();
  const text = String(query ?? '').trim();
  const at = parseCoordinates(text);
  if (at) return [{ ...at, label: `${degrees(at.lat, 'N', 'S')}, ${degrees(at.lon, 'E', 'W')}`, country: '' }];
  // No letters, or a web address: nothing the name index could answer.
  if (text.length > MAX_QUERY || !/\p{L}/u.test(text) || /^(?:geo:|https?:\/\/)/i.test(text)) return [];
  // Numbers with degree signs or hemispheres that did not parse are bad coordinates, not a name.
  if (/\d/.test(text) && !/\p{L}{2}/u.test(text) && !/[^\d\s.,;+\-−°º'"′″’”NSEW]/i.test(text)) return [];
  const count = Math.min(20, Math.max(1, Math.trunc(limit) || 8));
  return abortable(loadIndex().then((index) => find(index, text, count)), signal);
}

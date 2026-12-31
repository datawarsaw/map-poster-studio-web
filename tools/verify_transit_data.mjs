// SPDX-License-Identifier: MIT
// Checks the published transit sets against the raw feeds they were made from, with a reader of its own
// (the studio's GTFS ZIP reader, not the builder's Python): every variant's stop order, trip count, service
// days, first and last departure, night trips and geometry.
//   node tools/verify_transit_data.mjs [cache-dir] [city,city]   (only the cities whose feed is at hand)
import { openAsBlob, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { indexGtfsZip, openEntryStream, streamCsvRows } from '../js/transit.js';
import { decode } from '../js/line.js';

const root = fileURLToPath(new URL('..', import.meta.url));
const cache = process.argv[2] || join(root, 'tools', '.cache');
const only = process.argv[3]?.split(',').filter(Boolean);
const read = (p) => JSON.parse(readFileSync(join(root, 'transit', p), 'utf8'));
const M = 111195.08;
const toXY = (lat0) => ([lat, lon]) => [lon * M * Math.cos((lat0 * Math.PI) / 180), lat * M];
const segDist = (p, a, b) => {
  const dx = b[0] - a[0], dy = b[1] - a[1], l = dx * dx + dy * dy, t = l ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l)) : 0;
  return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy);
};
const seconds = (t) => t.split(':').reduce((n, v) => n * 60 + Number(v), 0);
let failures = 0;
const fail = (why) => { if (failures++ < 25) console.log('FAIL', why); };

const index = read('index.json');
for (const [key, entry] of Object.entries(index.cities)) {
  if (only?.length && !only.includes(key)) continue;
  const file = join(cache, `${key}.zip`);
  const blob = await openAsBlob(file);
  const zip = await indexGtfsZip(blob);
  if (createHash('sha256').update(readFileSync(file)).digest('hex') !== entry.source.sha256) { fail(`${key}: the cached feed is not the one the set was made from`); continue; }
  const rows = async (name, cols, on) => { const e = zip.entries.get(name); if (e) await streamCsvRows(await openEntryStream(zip, e, 2e9), cols, on, { yieldEvery: 0 }); };

  const services = new Map(), dates = (id) => { if (!services.has(id)) services.set(id, new Set()); return services.get(id); };
  const iso = (s) => Date.UTC(+s.slice(0, 4), +s.slice(4, 6) - 1, +s.slice(6, 8));
  const dayNames = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
  await rows('calendar.txt', ['service_id', 'start_date', 'end_date', ...dayNames], (r) => {
    for (let t = iso(r.start_date); t <= iso(r.end_date); t += 864e5) if (r[dayNames[new Date(t).getUTCDay()]] === '1') dates(r.service_id).add(t);
  });
  await rows('calendar_dates.txt', ['service_id', 'date', 'exception_type'], (r) => {
    if (r.exception_type === '1') dates(r.service_id).add(iso(r.date)); else dates(r.service_id).delete(iso(r.date));
  });
  // a city kept to some kinds of transport (entry.only) is compared with those trips of the feed alone
  const kept = new Set();
  if (entry.only) {
    const kind = (n) => (n === 0 || (n >= 900 && n < 1000) ? 'tram' : n === 1 || (n >= 400 && n < 500) ? 'metro' : n === 2 || (n >= 100 && n < 200) || (n >= 300 && n < 400) ? 'rail' : n === 4 || (n >= 1000 && n < 1100) ? 'ferry' : 'bus');
    await rows('routes.txt', ['route_id', 'route_type'], (r) => { if (entry.only.includes(kind(Number(r.route_type || 3)))) kept.add(r.route_id); });
  }
  const trips = new Map();
  await rows('trips.txt', ['trip_id', 'route_id', 'direction_id', 'service_id', 'shape_id'], (r) => { if (!entry.only || kept.has(r.route_id)) trips.set(r.trip_id, r); });
  const stops = new Map();
  await rows('stops.txt', ['stop_id', 'stop_name', 'stop_lat', 'stop_lon'], (r) => stops.set(r.stop_id, r));

  const frequencies = new Map();
  await rows('frequencies.txt', ['trip_id', 'start_time', 'end_time', 'headway_secs'], (r) => {
    if (!frequencies.has(r.trip_id)) frequencies.set(r.trip_id, []);
    frequencies.get(r.trip_id).push([seconds(r.start_time), seconds(r.end_time), Number(r.headway_secs)]);
  });

  // the variants as the raw feed has them
  const truth = new Map();
  let current = null, calls = [];
  const take = () => {
    const t = trips.get(current);
    if (!t || !services.get(t.service_id)?.size || calls.length < 2) return;
    calls.sort((a, b) => a[0] - b[0]);
    const ids = calls.map((c) => c[1]), id = [t.route_id, t.direction_id || '0', ...ids].join('\u0000');
    let v = truth.get(id);
    if (!v) truth.set(id, v = { trips: 0, days: new Set(), first: Infinity, last: -Infinity, night: 0, shapes: new Set(), headways: [] });
    for (const d of services.get(t.service_id)) v.days.add(d);
    const start = seconds(calls[0][2]), ride = seconds(calls.at(-1)[3]) - start, windows = frequencies.get(current);
    const departures = windows ? [] : [start];
    for (const [a, b, h] of windows || []) { v.headways.push(h); for (let d = a; d < b; d += h) departures.push(d); }
    for (const d of departures) {
      v.trips++; v.first = Math.min(v.first, d); v.last = Math.max(v.last, d);
      if (d + ride >= 86400) v.night++;
    }
    v.shapes.add(t.shape_id);
  };
  await rows('stop_times.txt', ['trip_id', 'stop_sequence', 'stop_id', 'departure_time', 'arrival_time'], (r) => {
    if (r.trip_id !== current) { take(); current = r.trip_id; calls = []; }
    calls.push([Number(r.stop_sequence), r.stop_id, r.departure_time, r.arrival_time]);
  });
  take();

  const city = read(`${entry.path}city.json`);
  const wantedShapes = new Set([...truth.values()].flatMap((v) => [...v.shapes]));
  const shapes = new Map();
  await rows('shapes.txt', ['shape_id', 'shape_pt_sequence', 'shape_pt_lat', 'shape_pt_lon'], (r) => {
    if (!wantedShapes.has(r.shape_id)) return;
    if (!shapes.has(r.shape_id)) shapes.set(r.shape_id, []);
    shapes.get(r.shape_id).push([Number(r.shape_pt_sequence), Number(r.shape_pt_lat), Number(r.shape_pt_lon)]);
  });
  for (const [id, pts] of shapes) shapes.set(id, pts.sort((a, b) => a[0] - b[0]).map((p) => [p[1], p[2]]));

  const seen = new Set();
  const stats = { variants: 0, schematic: 0, loops: 0, repeatedNames: 0, night: 0, maxOffShape: 0, maxStopGap: 0, far: 0, checkedVertices: 0, branches: 0, byFrequency: 0 };
  if (entry.only && city.lines.some((l) => !entry.only.includes(l.mode))) fail(`${key}: the set holds other transport than ${entry.only}`);
  if (entry.only && city.lines.length !== kept.size) fail(`${key}: ${city.lines.length} lines in the set, ${kept.size} of these kinds in the feed`);
  for (const route of city.lines) {
    const data = read(`${entry.path}${route.file}`);
    const perDir = new Map();
    for (const v of data.variants) {
      stats.variants++;
      perDir.set(v.dir, (perDir.get(v.dir) || 0) + 1);
      const id = [route.id, v.dir, ...v.stops].join('\u0000'), t = truth.get(id), label = `${key} ${route.short} ${v.key}`;
      if (!t) { fail(`${label}: no trip in the feed has this stop order`); continue; }
      seen.add(id);
      if (t.trips !== v.trips) fail(`${label}: trips ${v.trips}, feed ${t.trips}`);
      const day = (x) => new Date(x).toISOString().slice(0, 10), sorted = [...t.days].sort((a, b) => a - b);
      const dow = [1, 2, 3, 4, 5, 6, 0].map((d) => (sorted.some((x) => new Date(x).getUTCDay() === d) ? '1' : '0')).join('');
      if (v.days.from !== day(sorted[0]) || v.days.to !== day(sorted.at(-1)) || v.days.n !== sorted.length || v.days.dow !== dow) fail(`${label}: service days differ`);
      if (seconds(v.first) !== t.first || seconds(v.last) !== t.last) fail(`${label}: departures ${v.first}–${v.last}, feed ${t.first}–${t.last}`);
      if (v.night !== t.night) fail(`${label}: night trips ${v.night}, feed ${t.night}`);
      const every = t.headways.length ? [Math.min(...t.headways), Math.max(...t.headways)].map((s) => Math.round(s / 60)) : undefined;
      if (String(v.every) !== String(every)) fail(`${label}: frequency ${v.every}, feed ${every}`);
      if (every) stats.byFrequency++;
      if (v.night) stats.night++;
      if (v.stops[0] === v.stops.at(-1)) stats.loops++;
      const names = v.stops.map((s) => data.stops[s][0]);
      if (new Set(names).size < names.length) stats.repeatedNames++;
      for (const s of v.stops) {
        const raw = stops.get(s);
        if (data.stops[s][0] !== raw.stop_name.trim() || Math.abs(data.stops[s][1] - Number(raw.stop_lat)) > 6e-6 || Math.abs(data.stops[s][2] - Number(raw.stop_lon)) > 6e-6) fail(`${label}: stop ${s} differs`);
      }
      if (v.path === null) { stats.schematic++; continue; }
      const path = decode(v.path);
      if (v.at.length !== v.stops.length || v.at.some((x, i) => i && x < v.at[i - 1]) || v.at.at(-1) !== path.length - 1) fail(`${label}: stop positions on the path are not in order`);
      // every point of the path lies on a shape of a trip with this stop order, and goes along it forwards
      const lat0 = path[0][0], xy = toXY(lat0), pts = path.map(xy);
      let best = Infinity;
      for (const sid of t.shapes) {
        const shape = shapes.get(sid)?.map(xy);
        if (!shape) continue;
        let from = 0, worst = 0;
        for (const p of pts) {
          // the first place at or after the last one where the shape passes this point: taking the earliest
          // is always right for the order, so a miss really is a stray point or a step backwards
          let d = Infinity, at = from;
          for (let i = from; i < shape.length - 1; i++) {
            const e = segDist(p, shape[i], shape[i + 1]);
            if (e < d) { d = e; at = i; }
            if (e < 3) break;
          }
          worst = Math.max(worst, d); from = at;
          if (worst > 60) break;
        }
        best = Math.min(best, worst);
        if (best < 6) break;
      }
      stats.checkedVertices += path.length;
      stats.maxOffShape = Math.max(stats.maxOffShape, best);
      if (!(best < 12)) fail(`${label}: path strays ${best.toFixed(0)} m from the feed's shape, or runs backwards`);
      v.stops.forEach((s, i) => {
        const gap = Math.hypot(...xy(path[v.at[i]]).map((c, k) => c - xy([data.stops[s][1], data.stops[s][2]])[k]));
        stats.maxStopGap = Math.max(stats.maxStopGap, gap);
        if (gap > 100) stats.far++;
        if (gap > 400) fail(`${label}: stop ${i} is ${gap.toFixed(0)} m from its place on the path`);
      });
    }
    if ([...perDir.values()].some((n) => n > 1)) stats.branches++;
  }
  if (seen.size !== truth.size) fail(`${key}: the feed has ${truth.size} variants, the set ${seen.size}`);
  stats.maxOffShape = Math.round(stats.maxOffShape * 10) / 10; stats.maxStopGap = Math.round(stats.maxStopGap);
  console.log(key, entry.version, `lines ${city.lines.length}, trips ${trips.size},`, JSON.stringify(stats));
}
console.log(failures ? `${failures} failures` : 'every variant agrees with its feed');
process.exitCode = failures ? 1 : 0;

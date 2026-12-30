// P17.3: the study of two offers. The browser's logic (js/pilot.js) is driven against the real counting
// side (server/pilot.js) over SQLite with the schema that D1 gets, so counters are checked against the data.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { createPilot, assign, OFFERS, KEY, VISIT_MS, COMPLETE_MS } from '../js/pilot.js';
import { handlePilot, DAY_CAP, KEEP_DAYS, EVENTS } from '../server/pilot.js';
import { query, summarise, report } from '../tools/pilot_report.mjs';

const ORIGIN = 'https://posters.wds.quest';
const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

/** The part of D1 the handler uses, over node:sqlite. */
function database() {
  const sql = new DatabaseSync(':memory:');
  sql.exec(read('server/schema.sql'));
  const statement = (text, args = []) => {
    const named = Object.fromEntries(args.map((a, i) => [`?${i + 1}`, a]));
    const call = (how) => (args.length ? sql.prepare(text)[how](named) : sql.prepare(text)[how]());
    return {
      bind: (...next) => statement(text, next),
      first: async () => call('get') ?? null,
      run: async () => ({ meta: { changes: Number(call('run').changes) } }),
    };
  };
  return { sql, prepare: (text) => statement(text), rows: (where = '1') => sql.prepare(`SELECT * FROM events WHERE ${where} ORDER BY sid, event`).all().map((r) => ({ ...r })) };
}

const call = (db, path, { method = 'POST', body, origin = ORIGIN, now } = {}) => handlePilot(
  new Request(`${ORIGIN}/pilot/${path}`, { method, headers: origin ? { Origin: origin, 'Content-Type': 'application/json' } : {}, body: typeof body === 'string' || body === undefined ? body : JSON.stringify(body) }),
  { PILOT_DB: db }, now,
);

/** One visitor's browser. `net.down` cuts the line; `net.lose` delivers but loses the answer. */
function browser(db, { store = new Map(), clock = { t: Date.UTC(2026, 11, 30, 12) }, random = 7, ...env } = {}) {
  const net = { down: false, lose: false, sent: [] };
  let n = random;
  const storage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => void store.set(k, v), removeItem: (k) => void store.delete(k) };
  const make = () => createPilot({
    storage, now: () => clock.t,
    random: (len) => Uint8Array.from({ length: len }, (_, i) => (i === 0 ? env.byte ?? (n * 97) % 256 : (n++ * 131 + i * 17) % 256)),
    post: async (path, body) => {
      if (net.down) throw new TypeError('offline');
      net.sent.push({ path, body: structuredClone(body) });
      const { status } = await call(db, path, { body, now: new Date(clock.t) });
      if (net.lose) throw new TypeError('answer lost');
      return status;
    },
    ...env,
  });
  return { pilot: make(), reload: make, net, store, clock, kept: () => JSON.parse(store.get(KEY) ?? 'null') };
}
const open = async (pilot, count, surface) => {
  const visit = pilot.open(count, surface);
  return { ...visit, stored: await visit.sent };
};
const events = (db) => db.rows().map((r) => r.event).sort();

test('the two groups are two halves of a random byte, and the offers carry the two prices', () => {
  const counts = { A: 0, B: 0 };
  for (let b = 0; b < 256; b++) counts[assign(b)]++;
  assert.deepEqual(counts, { A: 128, B: 128 });
  assert.equal(OFFERS.A.price, '€4.90');
  assert.equal(OFFERS.B.price, '€9.90');
});

test('nothing is kept or sent before the visitor asks to see the idea', async () => {
  const db = database(), b = browser(db);
  assert.deepEqual(b.pilot.state(), { private: false, consent: null, variant: null, qa: false, interested: false });
  await b.pilot.started('studio'); await b.pilot.saved('studio'); await b.pilot.exposed('gallery');
  assert.equal(await b.pilot.interested('gallery'), 'uncounted');
  await b.pilot.flush();
  assert.equal(b.store.size, 0);
  assert.equal(b.net.sent.length, 0);
});

test('seeing it without being counted sends nothing and keeps the group', async () => {
  const db = database(), b = browser(db, { byte: 200 });
  const visit = await open(b.pilot, false, 'gallery');
  assert.equal(visit.variant, 'B'); assert.equal(visit.counted, false);
  await b.pilot.exposed('gallery'); await b.pilot.started('gallery'); await b.pilot.saved('studio');
  assert.equal(await b.pilot.interested('gallery'), 'uncounted');
  assert.equal(b.net.sent.length, 0);
  assert.equal(db.rows().length, 0);
  assert.equal(b.reload().state().variant, 'B');
});

test('a whole counted visit: one of each, in order, whatever is repeated or reloaded', async () => {
  const db = database(), b = browser(db, { byte: 3 });
  assert.equal((await open(b.pilot, true, 'gallery')).variant, 'A');
  await b.pilot.exposed('gallery'); await b.pilot.exposed('gallery');
  const again = b.reload();
  assert.equal((await open(again, true, 'studio')).variant, 'A', 'a refresh keeps the group');
  await again.exposed('studio');
  await again.started('gallery'); await again.started('studio');
  b.clock.t += 90e3;
  await again.saved('studio'); await again.saved('studio');
  assert.equal(await again.interested('studio'), 'counted');
  assert.equal(await again.interested('studio'), 'counted');
  assert.equal(again.state().interested, true);
  assert.deepEqual(b.net.sent.map((s) => s.body.e), ['visit', 'exposure', 'start', 'done3', 'interest']);
  assert.deepEqual(events(db), ['done3', 'exposure', 'interest', 'start', 'visit']);
  assert.deepEqual(new Set(db.rows().map((r) => `${r.variant} ${r.qa} ${r.day}`)), new Set(['A 0 2026-12-30']));
});

test('interest clicked before the second of looking still counts the offer as seen', async () => {
  const db = database(), b = browser(db);
  await open(b.pilot, true, 'gallery');
  assert.equal(await b.pilot.interested('gallery'), 'counted');
  assert.deepEqual(events(db), ['exposure', 'interest', 'visit']);
});

test('completion is within three minutes of the start, and only of a start that was counted', async () => {
  const db = database(), late = browser(db, { random: 11 }), none = browser(db, { random: 40 }), edge = browser(db, { random: 80 });
  await open(late.pilot, true, 'studio'); await late.pilot.started('studio');
  late.clock.t += COMPLETE_MS + 1; await late.pilot.saved('studio');
  await none.pilot.started('studio'); await open(none.pilot, true, 'studio'); await none.pilot.saved('studio');
  await open(edge.pilot, true, 'studio'); await edge.pilot.started('studio');
  edge.clock.t += COMPLETE_MS; await edge.pilot.saved('studio');
  assert.equal(db.rows("event = 'done3'").length, 1);
  assert.equal(db.rows("event = 'start'").length, 2);
});

test('a visit ends after thirty quiet minutes; the next one is new and asks again', async () => {
  const db = database(), b = browser(db);
  await open(b.pilot, true, 'gallery');
  const first = b.kept().sid;
  b.clock.t += VISIT_MS - 1; await b.pilot.exposed('gallery');
  assert.equal(b.kept().sid, first, 'activity keeps a visit open');
  b.clock.t += VISIT_MS;
  assert.equal(b.pilot.state().consent, null);
  await b.pilot.exposed('gallery');
  assert.equal(events(db).length, 2, 'nothing from a visit that ended');
  await open(b.pilot, true, 'gallery');
  assert.notEqual(b.kept().sid, first);
});

test('when counting fails the page goes on, and the entries arrive once, later', async () => {
  const db = database(), b = browser(db);
  b.net.down = true;
  const visit = await open(b.pilot, true, 'gallery');
  assert.equal(visit.stored, false);
  await b.pilot.exposed('gallery');
  assert.equal(await b.pilot.interested('gallery'), 'waiting');
  assert.equal(db.rows().length, 0);
  assert.equal(b.kept().queue.length, 3);
  b.net.down = false; b.net.lose = true; // it arrives, the answer does not
  assert.equal(await b.reload().flush(), false);
  b.net.lose = false;
  assert.equal(await b.reload().flush(), true);
  assert.deepEqual(events(db), ['exposure', 'interest', 'visit']);
  assert.equal(b.kept().queue.length, 0);
});

test('an entry the server refuses for good is dropped; one it cannot take now is kept', async () => {
  for (const [status, left] of [[400, 0], [403, 0], [409, 0], [410, 0], [429, 1], [500, 1], [503, 1]]) {
    const b = browser(database(), { post: async () => status });
    await open(b.pilot, true, 'gallery');
    assert.equal(b.kept().queue.length, left, `HTTP ${status}`);
  }
});

test('a browser that asks not to be tracked is never counted', async () => {
  const db = database(), b = browser(db, { private: true });
  const visit = await open(b.pilot, true, 'gallery');
  assert.equal(visit.counted, false);
  await b.pilot.exposed('gallery'); await b.pilot.started('gallery'); await b.pilot.saved('studio');
  assert.equal(await b.pilot.interested('gallery'), 'uncounted');
  assert.equal(b.net.sent.length, 0);
});

test('tests are marked, can choose their group, and never share a visit with real use', async () => {
  const db = database(), store = new Map(), clock = { t: Date.UTC(2026, 11, 30) };
  const real = browser(db, { store, clock, byte: 3 });
  await open(real.pilot, true, 'gallery');
  const qa = browser(db, { store, clock, byte: 3, qa: 'B', random: 33 });
  assert.equal((await open(qa.pilot, true, 'gallery')).variant, 'B');
  assert.notEqual(qa.kept().sid, db.rows('qa = 0')[0].sid);
  const bot = browser(db, { automated: true, random: 55 });
  await open(bot.pilot, true, 'studio');
  assert.deepEqual(db.rows().map((r) => r.qa).sort(), [0, 1, 1]);
});

test('a test stays a test on the next page, even before anything was pressed', async () => {
  const db = database(), store = new Map(), clock = { t: Date.UTC(2026, 11, 30) };
  browser(db, { store, clock, qa: 'A' }); // the page opened with ?pilot_qa=A, nothing pressed
  const next = browser(db, { store, clock, byte: 200, random: 9 });
  assert.deepEqual([next.pilot.state().variant, next.pilot.state().qa], ['A', true]);
  await open(next.pilot, true, 'studio');
  assert.deepEqual(db.rows().map((r) => [r.variant, r.qa]), [['A', 1]]);
});

test('turning a counted visit into a test counts nothing that was not agreed to', async () => {
  const db = database(), store = new Map(), clock = { t: Date.UTC(2026, 11, 30) };
  const real = browser(db, { store, clock, byte: 3 });
  await open(real.pilot, true, 'gallery');
  const qa = browser(db, { store, clock, qa: 'B', random: 61 });
  // the page that was already open goes on: its visit is gone, the new one has agreed to nothing
  await real.pilot.exposed('gallery'); await real.pilot.started('studio');
  assert.equal(await real.pilot.interested('gallery'), 'uncounted');
  await qa.pilot.exposed('gallery');
  assert.deepEqual(events(db), ['visit']);
});

test('an ended visit is removed from the browser', () => {
  const store = new Map(), clock = { t: 0 };
  browser(database(), { store, clock }).pilot.open(false, 'gallery');
  assert.equal(store.size, 1);
  clock.t = VISIT_MS;
  browser(database(), { store, clock });
  assert.equal(store.size, 0);
});

test('when the server refuses the interest, the page does not claim it counted', async () => {
  const b = browser(database(), { post: async (path, body) => (body.e === 'interest' ? 410 : 204) });
  await open(b.pilot, true, 'gallery');
  assert.equal(await b.pilot.interested('gallery'), 'refused');
});

test('withdrawing deletes the visit, also when it can only be sent later', async () => {
  const db = database(), b = browser(db);
  await open(b.pilot, true, 'gallery'); await b.pilot.interested('gallery');
  b.net.down = true;
  assert.equal(await b.pilot.withdraw(), false);
  assert.equal(b.pilot.state().consent, false);
  await b.pilot.exposed('gallery');
  b.net.down = false;
  await b.reload().flush();
  assert.equal(db.rows().length, 0);
  assert.equal(b.kept().forget.length, 0);
});

test('a browser that keeps nothing still works for the page it is on', async () => {
  const db = database();
  const throwing = { getItem: () => { throw new Error('blocked'); }, setItem: () => { throw new Error('blocked'); } };
  const b = browser(db, { storage: throwing });
  const first = await open(b.pilot, true, 'gallery');
  await b.pilot.exposed('gallery');
  assert.equal(await b.pilot.interested('gallery'), 'counted');
  assert.equal(b.pilot.state().variant, first.variant);
  assert.equal(db.rows().length, 3);
});

test('what is sent is five fields and nothing else; what is stored is six columns', async () => {
  const db = database(), b = browser(db);
  await open(b.pilot, true, 'gallery'); await b.pilot.exposed('gallery'); await b.pilot.started('gallery'); await b.pilot.saved('studio'); await b.pilot.interested('gallery');
  for (const { body } of b.net.sent) {
    assert.deepEqual(Object.keys(body).sort(), ['e', 'q', 's', 'v', 'w']);
    assert.match(body.s, /^[0-9a-f]{32}$/);
    assert.ok(EVENTS.includes(body.e) && ['gallery', 'studio'].includes(body.w));
  }
  assert.deepEqual(Object.keys(db.rows()[0]), ['sid', 'event', 'variant', 'surface', 'qa', 'day']);
  assert.match(db.rows()[0].day, /^\d{4}-\d{2}-\d{2}$/);
});

test('the server takes only well-formed entries from its own pages', async () => {
  const db = database(), ok = { s: 'a'.repeat(32), v: 'A', e: 'visit', w: 'gallery', q: 0 };
  const status = async (body, extra) => (await call(db, 'e', { body, ...extra })).status;
  assert.equal(await status(ok, { origin: 'https://example.com' }), 403);
  assert.equal(await status(ok, { origin: null }), 403);
  for (const bad of [{ ...ok, line: '180' }, { ...ok, s: 'me@example.com' }, { ...ok, v: 'C' }, { ...ok, e: 'order' }, { ...ok, w: 'x' }, { ...ok, q: true }, { s: ok.s }, 'not json', `{"s":"${'a'.repeat(400)}"}`]) {
    assert.equal(await status(bad), 400, JSON.stringify(bad).slice(0, 60));
  }
  assert.equal(await status(ok, { method: 'PUT' }), 405);
  assert.equal((await call(db, 'results', { method: 'GET' })).status, 404, 'there is no way to read results over the web');
  assert.equal((await call(db, 'e', { method: 'GET' })).status, 405);
  assert.equal(db.rows().length, 0);
  assert.equal(await status(ok), 204);
  assert.equal(await status(ok), 204, 'the same again is one entry');
  assert.equal(await status({ ...ok, v: 'B' }), 409, 'one visit, one group');
  assert.equal(await status({ ...ok, v: 'B', e: 'exposure' }), 409);
  assert.equal(await status({ ...ok, q: 1, e: 'exposure' }), 409);
  assert.equal(await status({ ...ok, e: 'interest' }), 409, 'interest needs the offer seen');
  assert.equal(await status({ ...ok, e: 'done3' }), 409, 'completion needs a start');
  assert.equal(await status({ ...ok, s: 'b'.repeat(32), e: 'exposure' }), 409, 'nothing without a visit');
  assert.equal(db.rows().length, 1);
});

test('the switch: off refuses entries, hides the study and still deletes; no database means off', async () => {
  const db = database(), ok = { s: 'a'.repeat(32), v: 'A', e: 'visit', w: 'gallery', q: 0 };
  const on = async (d) => (await (await call(d, 'status', { method: 'GET', origin: null })).json()).on;
  assert.equal(await on(db), true);
  await call(db, 'e', { body: ok });
  db.sql.exec("UPDATE settings SET value = 'off' WHERE key = 'enabled'");
  assert.equal(await on(db), false);
  assert.equal((await call(db, 'e', { body: { ...ok, e: 'exposure' } })).status, 410);
  assert.equal((await call(db, 'forget', { body: { s: ok.s } })).status, 204);
  assert.equal(db.rows().length, 0);
  assert.equal(await on(undefined), false);
  assert.equal((await call(undefined, 'e', { body: ok })).status, 503);
  assert.equal(await on({ prepare: () => { throw new Error('down'); } }), false);
});

test('a day has a ceiling and old entries are let go', async () => {
  const db = database(), add = db.sql.prepare('INSERT INTO events VALUES (?, ?, ?, ?, 0, ?)');
  const now = new Date('2026-12-30T10:00:00Z');
  for (let i = 0; i < DAY_CAP; i++) add.run(`x${i}`, 'visit', 'A', 'gallery', '2026-12-30');
  const ok = { s: 'c'.repeat(32), v: 'A', e: 'visit', w: 'gallery', q: 0 };
  assert.equal((await call(db, 'e', { body: ok, now })).status, 429);
  const old = new Date(now - (KEEP_DAYS + 1) * 864e5).toISOString().slice(0, 10);
  add.run('old', 'visit', 'A', 'gallery', old);
  assert.equal((await call(db, 'e', { body: ok, now: new Date('2026-12-31T10:00:00Z') })).status, 204);
  assert.equal(db.rows("sid = 'old'").length, 0);
});

test('the report counts exactly the data that was put in, per group, without tests', async () => {
  const db = database();
  // made-up visitors: [group byte, visits, of which see it, of which interested, of which start, of which finish]
  let seed = 100;
  for (const [byte, visits, seen, keen, starts, done, qa] of [[0, 40, 36, 9, 20, 15], [255, 38, 30, 4, 10, 9], [0, 5, 5, 5, 5, 5, 'A']]) {
    for (let i = 0; i < visits; i++) {
      const b = browser(db, { byte, random: (seed += 9), qa: qa || null });
      await open(b.pilot, true, i % 2 ? 'studio' : 'gallery');
      if (i < seen) await b.pilot.exposed('gallery');
      if (i < keen) await b.pilot.interested('gallery');
      if (i < starts) await b.pilot.started('gallery');
      if (i < done) await b.pilot.saved('studio');
    }
  }
  const rows = db.sql.prepare(query(false)).all(), sum = summarise(rows);
  const plain = ({ surfaces, ...counts }) => counts;
  assert.deepEqual(plain(sum.A), { visit: 40, exposure: 36, interest: 9, start: 20, done3: 15 });
  assert.deepEqual(plain(sum.B), { visit: 38, exposure: 30, interest: 4, start: 10, done3: 9 });
  assert.equal(sum.A.surfaces.gallery.visit + sum.A.surfaces.studio.visit, 40);
  const text = report(rows);
  assert.match(text, /interest \/ offer seen +9\/36 \(25\.0%\)/);
  assert.match(text, /interest \/ offer seen +4\/30 \(13\.3%\)/);
  assert.match(text, /saved within 3 min \/ started +15\/20 \(75\.0%\)/);
  assert.match(text, /Review point: 78 of 500 qualified visits\./);
  assert.equal(summarise(db.sql.prepare(query(true)).all()).A.visit, 5);
  assert.match(report([]), /0\/0|0\/0 \(no basis yet\)|no basis yet/);
});

test('the pages, the offline copy and the policy of the study hang together', () => {
  const sw = read('sw.js'), ui = read('js/pilot-ui.js');
  for (const file of ['js/pilot.js', 'js/pilot-card.js', 'js/pilot-ui.js', 'pilot.css']) assert.ok(sw.includes(`'${file}',`), `${file} is cached`);
  assert.match(sw, /startsWith\(`\$\{self\.registration\.scope\}pilot\/`\)\) return;/);
  for (const page of ['index.html', 'gallery.html']) {
    const html = read(page);
    assert.match(html, /href="pilot\.css"/);
    assert.match(html, /data-pilot-slot="(gallery|studio)"><\/div>\s*<script src="js\/pilot-card\.js"><\/script>/);
    assert.match(html, /connect-src 'self'/);
  }
  assert.match(read('js/pilot-card.js'), /\['posters\.wds\.quest', 'localhost', '127\.0\.0\.1'\]\.includes\(location\.hostname\)/);
  assert.match(read('js/pilot-card.js'), /nothing is for sale/i);
  assert.doesNotMatch(ui, /type: 'email'|<input|stripe|paypal|mailto:/i, 'no contact or payment fields');
});

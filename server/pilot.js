// SPDX-License-Identifier: MIT
// P17.3 Commercial validation, the counting side. Runs in the Worker of posters.wds.quest with a D1
// database bound as PILOT_DB (schema: server/schema.sql). It keeps one row per visit and event:
// a random number, the group, the event, where it happened, a QA mark and the day. No address, no browser
// details, no time of day. There is no route that reads results: the owner does that with wrangler
// (tools/pilot_report.mjs). See docs/pilot.md.

export const EVENTS = ['visit', 'exposure', 'interest', 'start', 'done3'];
/** What must be there before an event counts, so that the counters cannot contradict each other. */
const NEEDS = { exposure: 'visit', interest: 'exposure', start: 'visit', done3: 'start' };
export const DAY_CAP = 2000; // new visits a day; more is not this site's traffic
export const KEEP_DAYS = 180;

const reply = (status, body) => new Response(body ? JSON.stringify(body) : null, {
  status,
  headers: { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', ...(body ? { 'Content-Type': 'application/json; charset=utf-8' } : {}) },
});

export async function enabled(db) {
  try {
    const row = await db.prepare("SELECT value FROM settings WHERE key = 'enabled'").first();
    return row?.value === 'on';
  } catch {
    return false; // no database, no study
  }
}

/** The body of a request, if it is exactly the fields expected and nothing more. */
async function body(request, shape) {
  const text = await request.text();
  if (text.length > 200) return null;
  let data;
  try { data = JSON.parse(text); } catch { return null; }
  if (!data || typeof data !== 'object' || Object.keys(data).length !== Object.keys(shape).length) return null;
  return Object.entries(shape).every(([k, ok]) => Object.hasOwn(data, k) && ok(data[k])) ? data : null;
}

const SID = (v) => typeof v === 'string' && /^[0-9a-f]{32}$/.test(v);
const EVENT_SHAPE = {
  s: SID,
  v: (v) => v === 'A' || v === 'B',
  e: (v) => EVENTS.includes(v),
  w: (v) => v === 'gallery' || v === 'studio',
  q: (v) => v === 0 || v === 1,
};

async function record(db, { s, v, e, w, q }, now) {
  const day = now.toISOString().slice(0, 10);
  if (e === 'visit') {
    const { n } = await db.prepare("SELECT COUNT(*) AS n FROM events WHERE day = ?1 AND event = 'visit'").bind(day).first();
    if (n >= DAY_CAP) return 429;
    const old = new Date(now.getTime() - KEEP_DAYS * 864e5).toISOString().slice(0, 10);
    await db.prepare('DELETE FROM events WHERE day < ?1').bind(old).run();
  }
  // one statement, so that two requests at once cannot count a thing twice or in two groups
  await db.prepare(`INSERT OR IGNORE INTO events (sid, event, variant, surface, qa, day)
    SELECT ?1, ?2, ?3, ?4, ?5, ?6
    WHERE NOT EXISTS (SELECT 1 FROM events WHERE sid = ?1 AND (variant <> ?3 OR qa <> ?5))
      AND (?7 = '' OR EXISTS (SELECT 1 FROM events WHERE sid = ?1 AND event = ?7))`)
    .bind(s, e, v, w, q, day, NEEDS[e] || '').run();
  const row = await db.prepare('SELECT variant, qa FROM events WHERE sid = ?1 AND event = ?2').bind(s, e).first();
  return row && row.variant === v && row.qa === q ? 204 : 409;
}

export async function handlePilot(request, env, now = new Date()) {
  const url = new URL(request.url), path = url.pathname, db = env.PILOT_DB;
  if (path === '/pilot/status' && (request.method === 'GET' || request.method === 'HEAD')) return reply(200, { on: Boolean(db) && await enabled(db) });
  if (path !== '/pilot/e' && path !== '/pilot/forget') return reply(404);
  if (request.method !== 'POST') return reply(405);
  if (request.headers.get('Origin') !== url.origin) return reply(403);
  const data = await body(request, path === '/pilot/e' ? EVENT_SHAPE : { s: SID });
  if (!data) return reply(400);
  if (!db) return reply(503);
  try {
    if (path === '/pilot/forget') { // also when the study is off
      await db.prepare('DELETE FROM events WHERE sid = ?1').bind(data.s).run();
      return reply(204);
    }
    if (!await enabled(db)) return reply(410);
    return reply(await record(db, data, now));
  } catch {
    return reply(503);
  }
}

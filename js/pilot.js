// SPDX-License-Identifier: MIT
// P17.3 Commercial validation: a study of two offers for an optional paid set. Nothing is sold.
// The logic without the page: group, visit, consent and the few things that are counted. Everything it
// touches is handed in, so tests can drive it. Definitions and how to read the results: docs/pilot.md.

export const KEY = 'cartographication:pilot:v1';
export const VISIT_MS = 30 * 60 * 1000; // a visit ends after half an hour without doing anything here
export const COMPLETE_MS = 3 * 60 * 1000;

/** The two offers. A and B differ in what is made and in price together: this compares offers, not a price. */
export const OFFERS = {
  A: { id: 'A', price: '€4.90', name: 'Ready-made digital set' },
  B: { id: 'B', price: '€9.90', name: 'Personalised digital set' },
};

/** Half of the 256 values of a random byte each. */
export const assign = (byte) => (byte < 128 ? 'A' : 'B');

const hex = (bytes) => [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');

/**
 * env: { storage (localStorage or null), now(), random(n) → Uint8Array, post(path, body) → Promise<status>,
 *        private (the browser asks not to be tracked), automated (navigator.webdriver), qa ('A', 'B', '1' or null) }
 */
export function createPilot(env) {
  let memory = null; // used when the browser keeps nothing
  let busy = null;
  const refused = new Set(); // events the server would not take

  const read = () => {
    try {
      const kept = JSON.parse(env.storage.getItem(KEY));
      if (kept && (kept.variant === 'A' || kept.variant === 'B') && /^[0-9a-f]{32}$/.test(kept.sid)) return kept;
    } catch { /* nothing kept, or not readable */ }
    return memory;
  };
  const write = (s) => {
    memory = s;
    try { env.storage.setItem(KEY, JSON.stringify(s)); } catch { /* private mode: memory serves */ }
    return s;
  };

  const forced = env.qa === 'A' || env.qa === 'B' ? env.qa : null;
  const isQa = Boolean(env.automated || env.qa);

  /** The visit under way, or a new one. Kept only once the visitor has asked to see the offer (`keep`). */
  function visit(keep = false) {
    const now = env.now(), old = read();
    const same = old && now - old.seen < VISIT_MS && !(forced && old.variant !== forced) && !(isQa && !old.qa);
    if (same) return keep ? write({ ...old, seen: now }) : old;
    const bytes = env.random(17);
    const next = {
      sid: hex(bytes.slice(1)), variant: forced || assign(bytes[0]), qa: isQa,
      consent: null, seen: now, sent: {}, queue: [], forget: old?.forget || [],
    };
    return keep ? write(next) : next;
  }

  /** The visit under way if it is one that agreed to be counted. */
  function counted() {
    const s = read();
    // visit() answers with another visit when this one is over or does not fit a test: nothing agreed there
    if (env.private || !s || s.consent !== true || visit().sid !== s.sid) return null;
    return write({ ...s, seen: env.now() });
  }

  async function drain() {
    for (;;) {
      const s = read();
      if (!s) return true;
      const gone = s.forget[0];
      const next = gone ? { path: 'forget', body: { s: gone } } : s.consent === true && s.queue.length ? { path: 'e', body: s.queue[0] } : null;
      if (!next) return true;
      let status = 0;
      try { status = await env.post(next.path, next.body); } catch { status = 0; }
      // no answer, a full day or a broken server: keep it for later. Refused for good: let it go.
      if (!status || status === 429 || status >= 500) return false;
      const now = read();
      if (!now) return true;
      if (status >= 300 && !gone) refused.add(next.body.e);
      if (gone) now.forget = now.forget.filter((x) => x !== gone);
      else now.queue = now.queue.filter((q) => !(q.s === next.body.s && q.e === next.body.e));
      write(now);
    }
  }

  /** Send what waits, one at a time and in order. Resolves to false when something had to stay. */
  const flush = () => (busy ??= drain().finally(() => { busy = null; }));

  /** Put an event of this visit in line, once. */
  function note(s, event, surface) {
    if (!s.sent[event]) {
      s.sent[event] = true;
      s.queue.push({ s: s.sid, v: s.variant, e: event, w: surface, q: s.qa ? 1 : 0 });
      write(s);
    }
    return flush();
  }

  // A visit that is over is not left lying in the browser. A test is marked as soon as it is asked for, so
  // that it stays one on the next page too.
  const left = read();
  if (left && env.now() - left.seen >= VISIT_MS && !left.forget.length) {
    memory = null;
    try { env.storage.removeItem(KEY); } catch { /* nothing kept */ }
  }
  if (env.qa) visit(true);

  return {
    /** What the page may show without keeping or sending anything. */
    state() {
      const s = read(), live = s && env.now() - s.seen < VISIT_MS && !(forced && s.variant !== forced);
      return { private: Boolean(env.private), consent: env.private ? false : live ? s.consent : null, variant: live ? s.variant : forced, qa: live ? s.qa : isQa, interested: Boolean(live && s.sent.interest) };
    },
    /**
     * The visitor asked to see the offer, to be counted or not. Answers at once with the group of the visit,
     * so that the page need not wait for the network; `sent` resolves to false when the entry had to stay.
     */
    open(count, surface) {
      const s = visit(true);
      if (env.private || !count) {
        if (s.consent !== true) { s.consent = false; write(s); }
        return { variant: s.variant, counted: s.consent === true && !env.private, sent: Promise.resolve(true) };
      }
      s.consent = true;
      write(s);
      return { variant: s.variant, counted: true, sent: note(s, 'visit', surface) };
    },
    /** The offer was on screen long enough to be read. */
    async exposed(surface) {
      const s = counted();
      return s ? note(s, 'exposure', surface) : true;
    },
    /** Resolves to 'counted', 'waiting' (could not be sent yet), 'refused' or 'uncounted'. */
    async interested(surface) {
      const s = counted();
      if (!s) return 'uncounted';
      note(s, 'exposure', surface);
      await note(read(), 'interest', surface);
      await flush(); // a drain that was already under way may have ended before the last entry
      if (read().queue.some((q) => q.e === 'interest')) return 'waiting';
      return refused.has('interest') ? 'refused' : 'counted';
    },
    /** A new My Line poster was begun. */
    async started(surface) {
      const s = counted();
      if (!s || s.sent.start) return;
      s.startedAt = env.now();
      await note(s, 'start', surface);
    },
    /** A file of a My Line poster was saved. */
    async saved(surface) {
      const s = counted();
      if (!s || !s.startedAt || env.now() - s.startedAt > COMPLETE_MS) return;
      await note(s, 'done3', surface);
    },
    /** Stop counting and ask for this visit's entries to be deleted. */
    async withdraw() {
      const s = read();
      if (!s) return true;
      if (s.sent.visit) s.forget = [...new Set([...s.forget, s.sid])];
      Object.assign(s, { consent: false, queue: [], sent: {}, startedAt: undefined, sid: hex(env.random(16)) });
      write(s);
      await flush();
      return read().forget.length === 0;
    },
    flush,
  };
}

// SPDX-License-Identifier: MIT
// P17.3 Commercial validation on the page: an invitation in the gallery and under My Line, the offer of the
// visit's group, and a confirmation that nothing was ordered. Nothing is sold, asked for or charged.
// The logic is in js/pilot.js; definitions in docs/pilot.md.
import { createPilot, OFFERS } from './pilot.js';
import { LINE_PRESETS, presetLine } from '../gallery/lines.js';
import { library } from './line-ui.js';
import { draw, layout, canvasPen } from './scene.js';
import { lineSummary } from './line.js';

// The invitation exists only where answers can be counted (js/pilot-card.js); without it nothing here runs.
const here = Boolean(document.querySelector('[data-pilot-slot] > .premium-card'));
const ROOT = new URL('../pilot/', import.meta.url);

const el = (tag, props = {}, ...children) => {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children.filter((c) => c !== null && c !== undefined));
  return node;
};
const button = (textContent, className, onClick) => {
  const b = el('button', { type: 'button', textContent, className });
  b.addEventListener('click', onClick);
  return b;
};

let store = null;
try { store = window.localStorage; } catch { /* storage blocked */ }

const pilot = createPilot({
  storage: store,
  now: () => Date.now(),
  random: (n) => crypto.getRandomValues(new Uint8Array(n)),
  post: (path, body) => fetch(new URL(path, ROOT), {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
    keepalive: true, cache: 'no-store', credentials: 'omit', signal: AbortSignal.timeout(8000),
  }).then((r) => r.status),
  private: navigator.globalPrivacyControl === true || navigator.doNotTrack === '1',
  automated: navigator.webdriver === true,
  qa: /^(A|B|1)$/.exec(new URLSearchParams(location.search).get('pilot_qa') || '')?.[1] || null,
});

/** What the editor reports about a new My Line poster and a saved file. Nothing about their content. */
export const study = {
  started: (surface) => { if (here) pilot.started(surface).catch(() => {}); },
  saved: () => { if (here) pilot.saved('studio').catch(() => {}); },
};

/* ---------- the offers ---------- */

const CONTENT = {
  A: {
    lead: 'Two finished My Line designs, one of Warszawa and one of Helsinki, the same for everyone. Ready to print or put on a screen.',
    items: [
      'Warszawa M2 and Helsinki tram 4, in the gallery’s designs',
      'Each as print PDF in A4, A3 and 50 × 70 cm, portrait and landscape',
      'Phone and desktop wallpapers of both',
      'A one-page guide to ordering at a print shop',
      'One ZIP download',
    ],
    examples: [
      { preset: 'warsaw-m2', caption: 'Warszawa M2, poster' },
      { preset: 'helsinki-4', caption: 'Helsinki tram 4, poster' },
      { preset: 'warsaw-m2', caption: 'Phone wallpaper', phone: true },
    ],
    rows: [
      ['Editor, all exports (PNG, PDF, SVG, print PDF)', 'Yes', 'Not needed'],
      ['These two designs', 'Yes, open in the gallery and save one file at a time', 'Already saved in every size'],
      ['Phone and desktop wallpapers', 'No ready screen sizes (a custom paper size comes close)', 'Included'],
      ['Print-shop guide', 'Printing tips on the About page', 'One page to hand over'],
      ['Your own line and words', 'Yes', 'No: ready-made'],
    ],
  },
  B: {
    lead: 'Your line, your stops and your words, made into a finished set for you. For a commute, a first flat or a gift.',
    items: [
      'Your stretch of a Warszawa or Helsinki line, with your title, date and dedication',
      'Print PDF in A4, A3 and 50 × 70 cm, portrait and landscape',
      'A second poster for the way back',
      'Phone and desktop wallpapers of your line',
      'A printable gift card with your words',
      'One ZIP download',
    ],
    examples: [
      { preset: 'warsaw-180', caption: 'Your stops and dedication', words: ['Our first flat', '2026-12-30'] },
      { preset: 'helsinki-4', caption: 'Helsinki, with your words', words: ['Every morning, to you', '2026-12-30'] },
      { preset: 'warsaw-180', caption: 'Phone wallpaper', words: ['Our first flat', '2026-12-30'], phone: true },
      { card: true, caption: 'Gift card' },
    ],
    rows: [
      ['Editor, all exports (PNG, PDF, SVG, print PDF)', 'Yes', 'Not needed'],
      ['Your own line, stops, date and dedication', 'Yes, save one file at a time', 'Made into every size at once'],
      ['The way back as a second poster', 'Yes, choose it and save it yourself', 'Included'],
      ['Phone and desktop wallpapers', 'No ready screen sizes (a custom paper size comes close)', 'Included'],
      ['Gift card with your words', 'No', 'Included'],
    ],
  },
};

/* ---------- examples, drawn by the studio’s own code ---------- */

const made = new Map();
function lineOf(id) {
  if (!made.has(id)) {
    // loaded when first needed: the gallery's own module builds its page as it is read
    const job = import('./gallery-lines.js').then(async (g) => [...await Promise.all([presetLine(LINE_PRESETS.find((p) => p.id === id), library), g.typeFace()]), g.posterOf]);
    job.catch(() => made.delete(id));
    made.set(id, job);
  }
  return made.get(id);
}

async function drawExample(canvas, example) {
  const preset = LINE_PRESETS.find((p) => p.id === example.preset);
  const [{ line }, face, posterOf] = await lineOf(preset.id);
  const own = example.words ? { ...line, dedication: example.words[0], date: example.words[1] } : line;
  const { state, data } = posterOf(preset, own, face, false);
  if (example.phone) Object.assign(state, { size: 'custom', custom: { w: 300, h: 640 }, border: false });
  const { w, h } = layout(state), scale = (240 * Math.min(2, window.devicePixelRatio || 1)) / w;
  canvas.width = Math.round(w * scale); canvas.height = Math.round(h * scale);
  draw({ ...canvasPen(canvas.getContext('2d', { alpha: false }), scale), px: 1 / scale }, state, data);
  canvas.setAttribute('aria-label', `Example: ${example.caption}. ${lineSummary(own)}.`);
}

function figure(example) {
  if (example.card) {
    return el('figure', { className: 'premium-example' },
      el('div', { className: 'premium-gift', role: 'img', ariaLabel: 'Example gift card: For you. Every morning, the number 180.' },
        el('span', { textContent: 'For you' }), el('strong', { textContent: '180' }), el('span', { textContent: 'Our first flat · 30.12.2026' })),
      el('figcaption', { textContent: example.caption }));
  }
  const canvas = el('canvas', { width: 240, height: example.phone ? 512 : 340 });
  canvas.setAttribute('role', 'img');
  canvas.setAttribute('aria-label', `Example: ${example.caption}`);
  const caption = el('figcaption', { textContent: example.caption });
  drawExample(canvas, example).catch((err) => {
    console.warn('Example not drawn:', err);
    caption.textContent = `${example.caption}: the preview could not be loaded.`;
  });
  return el('figure', { className: `premium-example${example.phone ? ' phone' : ''}` }, canvas, caption);
}

/* ---------- the dialog ---------- */

let dialog = null, opener = null, surface = 'gallery', shown = 0;
const cards = [];

function build() {
  dialog = el('dialog', { id: 'premium', className: 'premium' });
  dialog.setAttribute('aria-labelledby', 'premium-title');
  dialog.addEventListener('close', () => {
    shown++;
    refresh();
    // the card's buttons are built anew, so go back to the one that serves as the opener now
    (opener?.isConnected ? opener : cards.find((c) => c.surface === surface)?.node.querySelector('button'))?.focus();
  });
  document.body.append(dialog);
}

function top(title) {
  return [
    el('div', { className: 'premium-top' },
      el('p', { className: 'premium-eyebrow', textContent: 'Research study · nothing is for sale' }),
      button('Close', 'premium-close', () => dialog.close())),
    el('h2', { id: 'premium-title', tabIndex: -1, textContent: title }),
  ];
}

/** Exposure: the price on screen, in a visible tab, for a second. */
function watchExposure(price, turn) {
  setTimeout(() => {
    if (turn !== shown || !dialog.open) return;
    const box = price.getBoundingClientRect();
    if (document.visibilityState === 'visible' && box.top < innerHeight && box.bottom > 0) pilot.exposed(surface).catch(() => {});
    else watchExposure(price, turn);
  }, 1000);
}

function offerView(variant, counted, note = '') {
  const turn = ++shown, offer = OFFERS[variant], content = CONTENT[variant];
  const price = el('p', { className: 'premium-price' },
    'Proposed price ', el('strong', { textContent: offer.price }), ' once. ', el('em', { textContent: 'Not on sale: we only ask whether you would want it.' }));
  const already = pilot.state().interested;
  const yes = button(already ? 'Your interest is noted' : `I’d be interested at ${offer.price}`, 'primary premium-yes', async () => {
    yes.disabled = true;
    yes.textContent = 'Noting…';
    const result = await pilot.interested(surface).catch(() => 'waiting');
    if (turn === shown && dialog.open) confirmView(result);
  });
  yes.disabled = Boolean(already);
  const table = el('table', { className: 'premium-table' },
    el('caption', { className: 'premium-caption', textContent: 'Compared with what is free today' }),
    el('thead', {}, el('tr', {}, ...['', 'Free today', 'This set'].map((h) => el(h ? 'th' : 'td', h ? { scope: 'col', textContent: h } : {})))),
    el('tbody', {}, ...content.rows.map(([what, free, set]) => el('tr', {},
      el('th', { scope: 'row', textContent: what }), el('td', { textContent: free }), el('td', { textContent: set })))));

  dialog.replaceChildren(
    ...top(offer.name), price,
    el('p', { textContent: content.lead }),
    el('ul', { className: 'premium-list' }, ...content.items.map((i) => el('li', { textContent: i }))),
    el('div', { className: 'premium-examples' }, ...content.examples.map(figure)),
    el('p', { className: 'note', textContent: 'Example previews drawn from current timetable data. They are not the files of a finished product.' }),
    el('div', { className: 'premium-scroll' }, table),
    el('p', { className: 'note', textContent: 'Everything that is free today stays free: the editor, every export, your saved posters and projects, and the daily timetable updates.' }),
    el('div', { className: 'premium-actions' }, yes, button('Not for me', '', () => dialog.close())),
    el('p', { className: 'note', textContent: 'Saying you are interested orders nothing. No payment, no email, no account.' }),
    countingLine(counted, note),
  );
  dialog.scrollTop = 0;
  dialog.querySelector('h2').focus();
  if (counted) watchExposure(price, turn);
}

function confirmView(result) {
  shown++;
  const said = {
    counted: 'We added one anonymous “interested” to the total for this offer.',
    waiting: 'It could not be sent just now, perhaps for lack of a connection. It will be tried again while this visit lasts.',
    refused: 'The study is not taking answers just now, so nothing was recorded.',
    uncounted: 'You chose not to be counted, so nothing was recorded.',
  }[result];
  dialog.replaceChildren(
    ...top('Thank you — no obligation'),
    el('p', { role: 'status', textContent: said }),
    el('p', { textContent: 'This was a study. Nothing was ordered, nothing will be charged, and we did not ask who you are. The set does not exist yet; everything you can do today stays free.' }),
    el('div', { className: 'premium-actions' }, button('Back to the posters', 'primary', () => dialog.close())),
    countingLine(result === 'counted' || result === 'waiting'),
  );
  dialog.querySelector('h2').focus();
}

function countingLine(counted, note = '') {
  if (!counted) return el('p', { className: 'note premium-counting', textContent: note || 'This visit is not counted.' });
  return el('p', { className: 'note premium-counting' }, `${note || 'This visit is counted anonymously.'} `,
    button('Stop counting and delete my answers', 'premium-link', stop));
}

async function stop() {
  const sent = await pilot.withdraw().catch(() => false);
  const text = sent ? 'Counting stopped, and the answers of this visit were deleted.' : 'Counting stopped. The deletion will be sent when the connection is back.';
  refresh(text);
  if (dialog?.open) offerView(pilot.state().variant, false, text);
}

function show(count, from, opened) {
  surface = from;
  opener = opened;
  if (!dialog) build();
  const visit = pilot.open(count, from);
  dialog.showModal();
  offerView(visit.variant, visit.counted);
  const turn = shown;
  visit.sent.then((ok) => {
    const line = dialog.querySelector('.premium-counting');
    if (!ok && turn === shown && line) line.firstChild.textContent = 'Counting could not reach the server; it will be tried again. ';
  });
}

/* ---------- the invitation (laid out by js/pilot-card.js) ---------- */

function fill(card, message = '') {
  const s = pilot.state();
  const actions = card.node.querySelector('.premium-actions'), counted = card.node.querySelector('.premium-counting');
  actions.replaceChildren();
  const act = (label, className, count) => {
    const b = button(label, className, () => show(count, card.surface, b));
    actions.append(b);
  };
  if (s.private) act('Show me the idea', 'primary', false);
  else if (s.consent === true) act('Show the idea again', 'primary', true);
  else {
    act('Show me, and count my answer', 'primary', true);
    act('Show me without counting', '', false);
  }
  // Withdrawal stays accessible even when the invitation is collapsed.
  const statusHost = s.consent === true || message ? card.node : card.node.querySelector('.premium-body');
  if (counted.parentElement !== statusHost) statusHost.append(counted);
  counted.replaceChildren();
  if (s.qa) counted.append('Test visit, left out of the results. ');
  if (s.private) counted.textContent = 'Your browser asks not to be tracked, so nothing is counted.';
  else if (s.consent === true) counted.append(`${message || 'Counting is on for this visit.'} `, button('Stop counting and delete my answers', 'premium-link', stop));
  else counted.append(message);
}

function refresh(message = '') { for (const card of cards) fill(card, message); }

for (const node of document.querySelectorAll('[data-pilot-slot] > .premium-card')) {
  const card = { surface: node.parentElement.dataset.pilotSlot, node };
  cards.push(card);
  fill(card);
}

if (cards.length) {
  const remove = () => { for (const card of cards.splice(0)) card.node.remove(); };
  // the study is on only when its server says so: this is also how it is switched off.
  // Without a connection nothing can be counted, so nothing is asked.
  if (navigator.onLine === false) remove();
  else fetch(new URL('status', ROOT), { cache: 'no-store', credentials: 'omit', signal: AbortSignal.timeout(8000) })
    .then((r) => (r.ok ? r.json() : null))
    .then((s) => {
      if (!s?.on) return remove();
      for (const card of cards) card.node.classList.remove('pending');
      pilot.flush().catch(() => {});
    })
    .catch(remove);
}

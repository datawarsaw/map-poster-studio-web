// SPDX-License-Identifier: MIT
// P1 inspiration gallery: renders 12 preset cards with real map thumbnails.
// "Customize this poster" stores the preset in sessionStorage and opens the editor.
// The editor shows a confirmation banner before applying — never overwrites silently.
import { PRESETS } from '../gallery/presets.js';
import { THEMES, LETTERING, LAYOUTS } from './scene.js';

const $ = (id) => document.getElementById(id);
const STORE_PRESET = 'map-poster-studio:preset';

// Draw a real exported WebP thumbnail into the card canvas.
// Falls back to a themed placeholder if the image is missing or fails to load.
function drawThumb(canvas, preset) {
  const W = 400, H = Math.round(W * 420 / 297); // A3 portrait ratio
  canvas.width = W; canvas.height = H;
  const ctx = canvas.getContext('2d', { alpha: false });
  const img = new Image();
  img.onload = () => { ctx.drawImage(img, 0, 0, W, H); };
  img.onerror = () => {
    const T = THEMES[preset.theme];
    ctx.fillStyle = T.bg; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = T.text;
    ctx.font = `600 ${Math.round(W / 8)}px Archivo, sans-serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(preset.city.charAt(0), W / 2, H / 2);
  };
  img.src = new URL(`../gallery/thumbs/${preset.id}.webp`, import.meta.url).href;
}

function themeSwatch(themeId) {
  const t = THEMES[themeId];
  const s = document.createElement('span');
  s.className = 'gallery-card-swatch';
  s.style.background = t.bg;
  s.title = t.name;
  return s;
}

function buildCard(preset) {
  const card = document.createElement('article');
  card.className = 'gallery-card';
  card.setAttribute('role', 'listitem');
  card.dataset.preset = preset.id;

  const canvas = document.createElement('canvas');
  canvas.setAttribute('aria-hidden', 'true');
  drawThumb(canvas, preset);

  const body = document.createElement('div');
  body.className = 'gallery-card-body';
  const h3 = document.createElement('h3');
  h3.className = 'gallery-card-city';
  h3.textContent = preset.city;
  const meta = document.createElement('div');
  meta.className = 'gallery-card-meta';
  const country = document.createElement('span');
  country.textContent = preset.country;
  const themeSpan = document.createElement('span');
  themeSpan.append(themeSwatch(preset.theme), THEMES[preset.theme].name);
  const layoutSpan = document.createElement('span');
  layoutSpan.textContent = LAYOUTS[preset.layout].name;
  const letterSpan = document.createElement('span');
  letterSpan.textContent = LETTERING[preset.lettering].name;
  meta.append(country, themeSpan, layoutSpan, letterSpan);
  body.append(h3, meta);

  const actions = document.createElement('div');
  actions.className = 'gallery-card-actions';
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.textContent = 'Customize this poster';
  btn.addEventListener('click', () => customize(preset));
  actions.append(btn);

  card.append(canvas, body, actions);
  return card;
}

// Safe handoff: store the full preset in sessionStorage, then navigate.
// The editor reads it on load and asks before applying — existing work is never overwritten.
function customize(preset) {
  const payload = { ...preset, from: 'gallery', ts: Date.now() };
  try { sessionStorage.setItem(STORE_PRESET, JSON.stringify(payload)); }
  catch { /* private mode: fall through, editor just won't see the preset */ }
  location.href = new URL('./', location.href).href;
}

function start() {
  const grid = $('gallery-grid');
  for (const preset of PRESETS) grid.append(buildCard(preset));
}

try {
  start();
} catch (err) {
  console.error('Gallery failed to start:', err);
  const grid = $('gallery-grid');
  if (grid) grid.innerHTML = '<p class="note warn">The gallery could not be loaded. Please refresh.</p>';
}

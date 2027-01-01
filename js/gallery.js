// SPDX-License-Identifier: MIT
import { local } from './navigation.js';
// Supplementary journey and destination collections.
import { JOURNEY_PRESETS } from '../gallery/journey.js';
import { VINTAGE_PRESETS } from './vintage.js';
import { THEMES } from './scene.js';

const $ = (id) => document.getElementById(id);
function themeSwatch(themeId) {
  const t = THEMES[themeId];
  const s = document.createElement('span');
  s.className = 'gallery-card-swatch';
  s.style.background = t.bg;
  s.title = t.name;
  return s;
}

function start() {
  const journeyGrid = $('journey-gallery-grid');
  if (journeyGrid) for (const preset of JOURNEY_PRESETS) journeyGrid.append(buildJourneyCard(preset));
  const vintageGrid = $('vintage-gallery-grid');
  if (vintageGrid) for (const preset of VINTAGE_PRESETS) vintageGrid.append(buildVintageCard(preset));
  const jc = $('journey-credits');
  if (jc) jc.textContent = 'Data: Fintraffic / Valtakunnallisen liikenteen koontipalvelu, CC BY 4.0 · Route geometry © OpenStreetMap contributors, ODbL · Operator: OnniBus.';
  const vc = $('vintage-credits');
  if (vc) vc.textContent = 'City coordinates: Natural Earth / OpenStreetMap (ODbL) · Design principles: mid-century Scandinavian screen prints (style reference only, no designs copied).';
}

/** P20-B: build a journey preset card. */
function buildJourneyCard(preset) {
  const card = document.createElement('div');
  card.className = 'gallery-card';
  card.setAttribute('role', 'listitem');
  card.dataset.preset = preset.id;

  const canvas = document.createElement('canvas');
  canvas.setAttribute('aria-hidden', 'true');
  drawJourneyThumb(canvas, preset);

  const body = document.createElement('div');
  body.className = 'gallery-card-body';
  const h3 = document.createElement('h3');
  h3.className = 'gallery-card-city';
  h3.textContent = preset.title;
  const meta = document.createElement('div');
  meta.className = 'gallery-card-meta';
  const distSpan = document.createElement('span');
  distSpan.textContent = `${preset.distance} · ${preset.duration}`;
  const stopsSpan = document.createElement('span');
  stopsSpan.textContent = `${preset.stops} stops`;
  const themeSpan = document.createElement('span');
  themeSpan.append(themeSwatch(preset.theme), THEMES[preset.theme].name);
  meta.append(distSpan, stopsSpan, themeSpan);
  body.append(h3, meta);

  const actions = document.createElement('div');
  actions.className = 'gallery-card-actions';
  const link = document.createElement('a');
  link.className = 'gallery-open-link';
  link.href = local(`./?journey=${encodeURIComponent(preset.id)}`);
  link.textContent = 'Open journey poster';
  actions.append(link);

  card.append(canvas, body, actions);
  return card;
}

/** Draw a simple journey thumbnail: route line on paper background. */
function drawJourneyThumb(canvas, preset) {
  const W = 400, H = Math.round(W * 420 / 297);
  canvas.width = W; canvas.height = H;
  const ctx = canvas.getContext('2d', { alpha: false });
  const T = THEMES[preset.theme];
  ctx.fillStyle = T.bg; ctx.fillRect(0, 0, W, H);
  // Simple route line placeholder (real thumbnails generated at build time)
  ctx.strokeStyle = T.accent;
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(W * 0.2, H * 0.8);
  ctx.bezierCurveTo(W * 0.4, H * 0.6, W * 0.6, H * 0.4, W * 0.8, H * 0.2);
  ctx.stroke();
  // Endpoint dots
  ctx.fillStyle = T.accent;
  ctx.beginPath(); ctx.arc(W * 0.2, H * 0.8, 6, 0, 2 * Math.PI); ctx.fill();
  ctx.beginPath(); ctx.arc(W * 0.8, H * 0.2, 6, 0, 2 * Math.PI); ctx.fill();
  // Title
  ctx.fillStyle = T.text;
  ctx.font = `600 ${Math.round(W / 12)}px Archivo, sans-serif`;
  ctx.textAlign = 'center';
  ctx.fillText(preset.title, W / 2, H * 0.92);
}

/** P20-A: build a vintage preset card. */
function buildVintageCard(preset) {
  const card = document.createElement('div');
  card.className = 'gallery-card';
  card.setAttribute('role', 'listitem');
  card.dataset.preset = preset.id;

  const canvas = document.createElement('canvas');
  canvas.setAttribute('aria-hidden', 'true');
  drawVintageThumb(canvas, preset);

  const body = document.createElement('div');
  body.className = 'gallery-card-body';
  const h3 = document.createElement('h3');
  h3.className = 'gallery-card-city';
  h3.textContent = preset.title;
  const meta = document.createElement('div');
  meta.className = 'gallery-card-meta';
  const countrySpan = document.createElement('span');
  countrySpan.textContent = preset.country;
  const subSpan = document.createElement('span');
  subSpan.textContent = preset.subtitle;
  meta.append(countrySpan, subSpan);
  body.append(h3, meta);

  const actions = document.createElement('div');
  actions.className = 'gallery-card-actions';
  const link = document.createElement('a');
  link.className = 'gallery-open-link';
  link.href = local(`./?vintage=${encodeURIComponent(preset.id)}`);
  link.textContent = 'Open vintage poster';
  actions.append(link);

  card.append(canvas, body, actions);
  return card;
}

/** Draw a simple vintage thumbnail with palette colors. */
function drawVintageThumb(canvas, preset) {
  const W = 400, H = preset.landscape ? Math.round(W * 297 / 420) : Math.round(W * 420 / 297);
  canvas.width = W; canvas.height = H;
  const ctx = canvas.getContext('2d', { alpha: false });
  // Use vintage palette
  const palettes = {
    helsinki: { paper: '#F3EAD3', sky: '#7FA8C9', water: '#4A7BA6', accent: '#A83E36', ink: '#2B2118', sun: '#E8B67C' },
    rovaniemi: { paper: '#F3EAD3', sky: '#1E3A5F', water: '#2A4A6B', accent: '#A83E36', ink: '#2B2118', sun: '#E8B67C' },
    tampere: { paper: '#F3EAD3', sky: '#E8B67C', water: '#4A7BA6', accent: '#A83E36', ink: '#2B2118', sun: '#A83E36' },
    turku: { paper: '#F3EAD3', sky: '#7FA8C9', water: '#4A7BA6', accent: '#A83E36', ink: '#2B2118', sun: '#E8B67C' },
    oulu: { paper: '#F3EAD3', sky: '#1E3A5F', water: '#2A4A6B', accent: '#A83E36', ink: '#2B2118', sun: '#E8B67C' },
  };
  const pal = palettes[preset.palette] || palettes.helsinki;
  ctx.fillStyle = pal.paper; ctx.fillRect(0, 0, W, H);
  // Sky
  ctx.fillStyle = pal.sky; ctx.fillRect(0, 0, W, H * 0.55);
  // Sun
  ctx.fillStyle = pal.sun;
  ctx.beginPath(); ctx.arc(W * 0.7, H * 0.15, W * 0.08, 0, 2 * Math.PI); ctx.fill();
  // Water/land
  ctx.fillStyle = pal.water; ctx.fillRect(0, H * 0.55, W, H * 0.25);
  // Title
  ctx.fillStyle = pal.ink;
  ctx.font = `bold ${Math.round(W / 10)}px Georgia, serif`;
  ctx.textAlign = 'left';
  ctx.fillText(preset.title.toUpperCase(), W * 0.08, H * 0.92);
  ctx.font = `${Math.round(W / 25)}px Helvetica, sans-serif`;
  ctx.fillStyle = pal.accent;
  ctx.fillText(preset.subtitle.toUpperCase(), W * 0.08, H * 0.97);
}

try {
  start();
} catch (err) {
  console.error('Gallery failed to start:', err);
  const grid = $('gallery-grid');
  if (grid) grid.innerHTML = '<p class="note warn">The gallery could not be loaded. Please refresh.</p>';
}

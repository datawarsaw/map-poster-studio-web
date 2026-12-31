// SPDX-License-Identifier: MIT
// P20-B: editor panel for Intercity Journey posters.
// Opens any of the 5 verified Finnish coach routes and lets visitors edit
// caption, orientation, and toggle stations/times/profile display.
import { JOURNEY_PRESETS } from '../gallery/journey.js';
import { validateJourney, JourneyError, statsText, heightText, headText, journeyCredits } from './journey.js';
import { validateRoute, RouteError } from './route.js';

const $ = (id) => document.getElementById(id);
const known = (err) => [JourneyError, RouteError].some((T) => err instanceof T);

/** app: { journey(), adopt(journey), update(journey), remove(), say(text) } */
export function setupJourney(app) {
  if (!$('journey-section')) return null;
  const note = $('journey-note');
  const tell = (text, warn = false) => { note.textContent = text; note.classList.toggle('warn', warn); };
  let turn = 0, listKey = '';

  async function openPreset(preset, mine) {
    tell(`Opening ${preset.title}…`);
    try {
      const r = await fetch(new URL(`../${preset.file}`, import.meta.url));
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const d = await r.json();
      if (mine !== turn) return;
      const journey = validateJourney(d, { strict: true });
      if (!journey) throw new JourneyError('Damaged journey data.');
      const route = d.route ? validateRoute(d.route, { strict: true }) : null;
      await app.adopt({
        journey,
        route,
        title: d.title || preset.title,
        subtitle: d.subtitle || preset.subtitle,
        theme: preset.theme,
        lettering: preset.lettering,
        landscape: Boolean(preset.landscape),
      });
      if (mine === turn) tell('');
    } catch (err) {
      console.warn('Journey preset failed:', err);
      if (mine === turn) tell(`Could not open ${preset.title}. ${known(err) ? err.message : 'Your poster is unchanged.'}`, true);
    }
  }

  for (const preset of JOURNEY_PRESETS) {
    const btn = $(`journey-open-${preset.id}`);
    if (btn) btn.addEventListener('click', () => openPreset(preset, ++turn));
  }

  const patch = (p) => { const j = app.journey(); if (j) app.update({ ...j, ...p }); };
  const patchShow = (key, val) => { const j = app.journey(); if (j) patch({ show: { ...j.show, [key]: val } }); };

  $('journey-caption')?.addEventListener('input', (e) => patch({ caption: e.target.value }));
  $('journey-show-stations')?.addEventListener('change', (e) => patchShow('stations', e.target.checked));
  $('journey-show-times')?.addEventListener('change', (e) => patchShow('times', e.target.checked));
  $('journey-show-profile')?.addEventListener('change', (e) => patchShow('profile', e.target.checked));
  $('journey-remove')?.addEventListener('click', () => { app.remove(); tell('Intercity journey removed.'); });

  function sync() {
    const j = app.journey();
    const editor = $('journey-editor');
    if (!editor) return;
    editor.hidden = !j;
    if (!j) return;

    const summary = [statsText(j), heightText(j) || 'No heights in this journey, so no profile'].filter(Boolean).join('. ');
    if ($('journey-info').textContent !== summary) $('journey-info').textContent = summary;
    if ($('journey-variant').textContent !== j.variant) $('journey-variant').textContent = j.variant;

    if (document.activeElement !== $('journey-caption')) $('journey-caption').value = j.caption || '';
    $('journey-show-stations').checked = j.show?.stations !== false;
    $('journey-show-times').checked = j.show?.times !== false;
    $('journey-show-profile').checked = j.show?.profile !== false;
    $('journey-show-profile').disabled = !j.profile;

    const key = JSON.stringify(j.sources);
    if (key === listKey) return;
    listKey = key;
    $('journey-sources').replaceChildren(...(j.sources || []).map((s) => {
      const li = document.createElement('li');
      li.textContent = [s.name, s.licence].filter(Boolean).join(', ');
      if (s.url) li.append(' ', Object.assign(document.createElement('a'), { href: s.url, target: '_blank', rel: 'noopener noreferrer', textContent: 'source' }));
      return li;
    }));
  }

  return { sync };
}

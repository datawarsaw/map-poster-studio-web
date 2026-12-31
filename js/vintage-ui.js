// SPDX-License-Identifier: MIT
// P20-A: editor panel for Nordic Destination vintage posters.
// Opens any of the 5 vintage city posters and lets visitors edit
// orientation. No data editing — these are fixed artistic compositions.
import { VINTAGE_PRESETS } from './vintage.js';

const $ = (id) => document.getElementById(id);

/** app: { vintage(), adopt(vintage), remove(), say(text) } */
export function setupVintage(app) {
  if (!$('vintage-section')) return null;
  const note = $('vintage-note');
  const tell = (text, warn = false) => { note.textContent = text; note.classList.toggle('warn', warn); };
  let turn = 0;

  function openPreset(preset, mine) {
    tell(`Opening ${preset.title}…`);
    try {
      app.adopt({
        vintage: preset,
        title: preset.title,
        subtitle: preset.subtitle,
        theme: preset.theme,
        lettering: preset.lettering,
        landscape: Boolean(preset.landscape),
      });
      if (mine === turn) tell('');
    } catch (err) {
      console.warn('Vintage preset failed:', err);
      if (mine === turn) tell(`Could not open ${preset.title}. Your poster is unchanged.`, true);
    }
  }

  for (const preset of VINTAGE_PRESETS) {
    const btn = $(`vintage-open-${preset.id}`);
    if (btn) btn.addEventListener('click', () => openPreset(preset, ++turn));
  }

  $('vintage-remove')?.addEventListener('click', () => { app.remove(); tell('Vintage poster removed.'); });

  function sync() {
    const v = app.vintage();
    const editor = $('vintage-editor');
    if (!editor) return;
    editor.hidden = !v;
    if (!v) return;

    const info = `${v.title} · ${v.subtitle} · ${v.tagline}`;
    if ($('vintage-info').textContent !== info) $('vintage-info').textContent = info;

    const sources = (v.sources || []).map((s) => `${s.name}, ${s.licence}`).join(' · ');
    if ($('vintage-sources').textContent !== sources) $('vintage-sources').textContent = sources;
  }

  return { sync };
}

// SPDX-License-Identifier: MIT
// P19: editor panel for Legendary Railways & Historical Networks.
// Opens any of the 8 verified historical posters and lets visitors edit Historical Network posters
// (labels, legend, notice, water, line highlight, caption, orientation, colours via studio controls).
import { P19_PRESETS } from '../gallery/p19.js';
import { validateHistNet, histNetSummary, HistNetError } from './history-network.js';
import { validateRail, RailError } from './rail.js';
import { validateRoute, RouteError } from './route.js';

const $ = (id) => document.getElementById(id);
const known = (err) => [HistNetError, RailError, RouteError].some((T) => err instanceof T);

/** app: { histNet(), updateNet(net), adoptNet(payload), adoptRail(journey), removeNet(), say(text), landscape(), setLandscape(v), preview(), myStudio() } */
export function setupP19(app) {
  if (!$('p19-section')) return null;
  const note = $('p19-note');
  const tell = (text, warn = false) => { note.textContent = text; note.classList.toggle('warn', warn); };
  let turn = 0, listKey = '', highlightKey = '';

  async function openPreset(preset, mine) {
    tell(`Opening ${preset.title}…`);
    try {
      const r = await fetch(new URL(`../${preset.file}`, import.meta.url));
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const d = await r.json();
      if (mine !== turn) return;
      if (d.histNet) {
        await app.adoptNet({
          histNet: validateHistNet(d.histNet, { strict: true }),
          title: d.title,
          subtitle: d.subtitle,
          theme: preset.theme,
          lettering: preset.lettering,
          landscape: Boolean(d.landscape),
        });
      } else {
        await app.adoptRail({
          rail: validateRail(d.rail, { strict: true }),
          route: validateRoute(d.route, { strict: true }),
          title: d.title,
          subtitle: d.subtitle,
          theme: preset.theme,
          lettering: preset.lettering,
          landscape: Boolean(d.landscape),
        });
      }
      if (mine === turn) tell('');
    } catch (err) {
      console.warn('P19 preset failed:', err);
      if (mine === turn) tell(`Could not open ${preset.title}. ${known(err) ? err.message : 'Your poster is unchanged.'}`, true);
    }
  }

  for (const preset of P19_PRESETS) {
    const btn = $(`p19-open-${preset.id}`);
    if (btn) btn.addEventListener('click', () => openPreset(preset, ++turn));
  }

  const patchNet = (patch) => { const n = app.histNet(); if (n) app.updateNet({ ...n, ...patch }); };
  const patchShow = (key, val) => { const n = app.histNet(); if (n) patchNet({ show: { ...n.show, [key]: val } }); };

  $('p19-caption')?.addEventListener('input', (e) => patchNet({ caption: e.target.value }));
  $('p19-show-labels')?.addEventListener('change', (e) => patchShow('labels', e.target.checked));
  $('p19-show-legend')?.addEventListener('change', (e) => patchShow('legend', e.target.checked));
  $('p19-show-notice')?.addEventListener('change', (e) => patchShow('notice', e.target.checked));
  $('p19-show-water')?.addEventListener('change', (e) => patchShow('water', e.target.checked));
  $('p19-highlight')?.addEventListener('change', (e) => patchShow('highlight', e.target.value));
  $('p19-orient')?.addEventListener('change', (e) => app.setLandscape(e.target.value === 'landscape'));
  $('p19-preview')?.addEventListener('click', () => app.preview());
  $('p19-save')?.addEventListener('click', () => app.myStudio());
  $('p19-remove')?.addEventListener('click', () => { app.removeNet(); tell('Historical network removed.'); });

  function sync() {
    const net = app.histNet();
    const editor = $('p19-editor');
    if (!editor) return;
    editor.hidden = !net;
    if (!net) return;
    const summary = histNetSummary(net);
    if ($('p19-info').textContent !== summary) $('p19-info').textContent = summary;
    const ver = net.verified ? `Historical snapshot verified ${net.verified}. Independent from live GTFS updates.` : 'Historical snapshot independent from live GTFS updates.';
    if ($('p19-verified').textContent !== ver) $('p19-verified').textContent = ver;
    if (document.activeElement !== $('p19-caption')) $('p19-caption').value = net.caption || '';
    $('p19-show-labels').checked = net.show.labels !== false;
    $('p19-show-legend').checked = net.show.legend !== false;
    $('p19-show-notice').checked = net.show.notice !== false;
    $('p19-show-water').checked = net.show.water !== false;
    $('p19-orient').value = app.landscape() ? 'landscape' : 'portrait';

    const hKey = `${net.id}:${net.lines.map((l) => l.id).join(',')}`;
    if (hKey !== highlightKey) {
      highlightKey = hKey;
      $('p19-highlight').replaceChildren(
        new Option('All lines equally', ''),
        ...net.lines.map((l) => new Option([l.badge, l.name].filter(Boolean).join(' · '), l.id)),
      );
    }
    if (document.activeElement !== $('p19-highlight')) $('p19-highlight').value = net.show.highlight || '';

    const sKey = JSON.stringify(net.sources);
    if (sKey !== listKey) {
      listKey = sKey;
      $('p19-sources').replaceChildren(...net.sources.map((s) => {
        const li = document.createElement('li');
        li.textContent = [s.name, s.licence, s.verified && `verified ${s.verified}`].filter(Boolean).join(', ');
        if (s.url) li.append(' ', Object.assign(document.createElement('a'), { href: s.url, target: '_blank', rel: 'noopener noreferrer', textContent: 'source' }));
        return li;
      }));
    }
  }

  return { sync };
}

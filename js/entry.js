// SPDX-License-Identifier: MIT
import { linkQA } from './navigation.js';
const query = new URLSearchParams(location.search);
let preset = false;
try {
  preset = Boolean(sessionStorage.getItem('map-poster-studio:preset') ||
    sessionStorage.getItem('mps:tab-snapshot:v1:' + sessionStorage.getItem('mps:tab-id:v1')));
} catch { /* The gallery also works without storage. */ }
const edit = preset || ['edit', 'studio', 'city', 'transit', 'line', 'p19', 'journey', 'vintage', 'coach-atlas', 'collection'].some(k => query.has(k));
if (edit) {
  // Fetch the packaged map in parallel with the renderer on editor entries only.
  for (const href of ['data/type.json', 'data/warsaw.json', 'data/warsaw.bin']) {
    const preload = Object.assign(document.createElement('link'), {
      rel: 'preload', as: 'fetch', href, crossOrigin: 'anonymous',
    });
    document.head.append(preload);
  }
  document.getElementById('studio').hidden = false;
  linkQA();
  await import('./app.js');
} else {
  await import('./catalogue.js');
}

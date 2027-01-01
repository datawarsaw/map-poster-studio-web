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
  document.getElementById('studio').hidden = false;
  linkQA();
  await import('./app.js');
} else {
  await import('./catalogue.js');
}

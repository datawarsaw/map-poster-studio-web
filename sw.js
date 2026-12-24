// SPDX-License-Identifier: MIT
// VERSION and FILES are written by tools/stamp.py. Each release is cached whole and
// replaced whole, so an open page never mixes files from two versions.
const VERSION = '5908ec16c26d';
const FILES = [
  './',
  'about.html',
  'data/type.json',
  'data/warsaw.bin',
  'data/warsaw.json',
  'fonts/archivo-latin-ext-wdth-normal.woff2',
  'fonts/archivo-latin-wdth-normal.woff2',
  'fonts/bodoni-moda-latin-opsz-normal.woff2',
  'icon.svg',
  'index.html',
  'js/app.js',
  'js/export.js',
  'js/scene.js',
  'LICENSE',
  'licenses/DATA-LICENSE.txt',
  'licenses/MIT-maposter.txt',
  'licenses/OFL-Archivo.txt',
  'licenses/OFL-BodoniModa.txt',
  'manifest.webmanifest',
  'NOTICE.md',
  'styles.css'
];
const PREFIX = 'map-poster-studio-web-'; // github.io project sites share one origin

self.addEventListener('install', (e) => e.waitUntil(
  caches.open(PREFIX + VERSION).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))),
));
self.addEventListener('activate', (e) => e.waitUntil(
  caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith(PREFIX) && k !== PREFIX + VERSION).map((k) => caches.delete(k)))),
));
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || !e.request.url.startsWith(self.registration.scope)) return;
  e.respondWith(caches.open(PREFIX + VERSION)
    .then((c) => c.match(e.request, { ignoreSearch: true }))
    .then((hit) => hit || fetch(e.request)));
});

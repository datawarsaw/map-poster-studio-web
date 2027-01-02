// SPDX-License-Identifier: MIT
// VERSION and FILES are written by tools/stamp.py. Each release is cached whole and
// replaced whole, so an open page never mixes files from two versions.
const VERSION = '1f722b184da8';
const FILES = [
  './',
  'about.html',
  'collections.css',
  'data/type.json',
  'data/warsaw.bin',
  'data/warsaw.json',
  'fonts/archivo-latin-ext-wdth-normal.woff2',
  'fonts/archivo-latin-wdth-normal.woff2',
  'fonts/bodoni-moda-latin-opsz-normal.woff2',
  'fonts/carto-display-latin-ext-normal.woff2',
  'fonts/carto-display-latin-normal.woff2',
  'fonts/carto-mono-latin-ext-normal.woff2',
  'fonts/carto-mono-latin-normal.woff2',
  'fonts/dm-sans-latin-ext-normal.woff2',
  'fonts/dm-sans-latin-normal.woff2',
  'gallery.css',
  'gallery.html',
  'gallery/presets.js',
  'gallery/lines.js',
  'gallery/metro-tram.js',
  'gallery/p19.js',
  'gallery/thumbs/buenosaires.webp',
  'gallery/thumbs/capetown.webp',
  'gallery/thumbs/copenhagen.webp',
  'gallery/thumbs/helsinki.webp',
  'gallery/thumbs/krakow.webp',
  'gallery/thumbs/london.webp',
  'gallery/thumbs/newyork.webp',
  'gallery/thumbs/paris.webp',
  'gallery/thumbs/sanfrancisco.webp',
  'gallery/thumbs/sydney.webp',
  'gallery/thumbs/tokyo.webp',
  'gallery/thumbs/transit-berlin.webp',
  'gallery/thumbs/transit-gdansk.webp',
  'gallery/thumbs/transit-helsinki-metro.webp',
  'gallery/thumbs/transit-helsinki-trams.webp',
  'gallery/thumbs/transit-krakow.webp',
  'gallery/thumbs/transit-stockholm.webp',
  'gallery/thumbs/transit-tampere.webp',
  'gallery/thumbs/transit-turku.webp',
  'gallery/thumbs/transit-warsaw.webp',
  'gallery/thumbs/warsaw.webp',
  'gallery/transit-presets.js',
  'gallery/transit/berlin-ubahn.json',
  'gallery/transit/gdansk-trams.json',
  'gallery/transit/helsinki-metro.json',
  'gallery/transit/helsinki-trams.json',
  'gallery/transit/krakow-trams.json',
  'gallery/transit/stockholm-rail.json',
  'gallery/transit/tampere-trams.json',
  'gallery/transit/turku-transit.json',
  'gallery/transit/warsaw-transit.json',
  'icon.svg',
  'index.html',
  'js/app.js',
  'city/helsinki.json',
  'city/warsaw.json',
  'js/callouts.js',
  'js/city-data.js',
  'js/city-model.js',
  'js/city-terrain.js',
  'js/rail.js',
  'js/rail-art.js',
  'js/rail-base.js',
  'js/rail-gtfs.js',
  'js/rail-maps.js',
  'js/rail-poster.js',
  'js/rail-stock.js',
  'js/rail-ui.js',
  'js/history-art.js',
  'js/history-maps.js',
  'js/history-network.js',
  'js/p19-ui.js',
  'js/gallery-p19.js',
  'js/journey.js',
  'js/journey-ui.js',
  'js/journey-poster.js',
  'js/vintage.js',
  'js/vintage-ui.js',
  'gallery/journey.js',
  'gallery/vintage.js',
  'js/coach-atlas.js',
  'journey/index.json',
  'journey/helsinki-tampere/20261231-942c0908/journey.json',
  'journey/helsinki-turku/20261231-ac0c3f0a/journey.json',
  'journey/helsinki-rovaniemi/20261231-f765f299/journey.json',
  'journey/helsinki-oulu/20261231-c42968c1/journey.json',
  'journey/helsinki-kuopio/20261231-1bda8e15/journey.json',
  'journey/warszawa-krakow/20261230-950ac8dd/journey.json',
  'journey/warszawa-wroclaw/20261230-950ac8dd/journey.json',
  'journey/krakow-gdynia/20261230-950ac8dd/journey.json',
  'journey/warszawa-szczecin/20261230-950ac8dd/journey.json',
  'journey/gdynia-zakopane/20261230-950ac8dd/journey.json',
  'journey/wien-salzburg/20261217-d103c069/journey.json',
  'journey/wien-innsbruck/20261217-d103c069/journey.json',
  'journey/wien-graz/20261217-d103c069/journey.json',
  'journey/salzburg-innsbruck/20261217-d103c069/journey.json',
  'journey/wien-bregenz/20261217-d103c069/journey.json',
  'coach-atlas/index.json',
  'history/p19/index.json',
  'history/p19/legendary/warsaw-vienna-1848.json',
  'history/p19/legendary/riihimaki-petersburg-1870.json',
  'history/p19/legendary/train-bleu-1929.json',
  'history/p19/legendary/california-zephyr-1949.json',
  'history/p19/networks/warsaw-trams-1908.json',
  'history/p19/networks/helsinki-trams-1913.json',
  'history/p19/networks/london-underground-1908.json',
  'history/p19/networks/paris-metro-1910.json',
  'js/line.js',
  'js/line-poster.js',
  'js/line-ui.js',
  'js/line-atlas.js',
  'js/line-series.js',
  'js/series-art.js',
  'maps/basemap.json',
  'rail/santa-claus.json',
  'rail/pendolino.json',
  'rail/glacier.json',
  'rail/history/orient-express-1883.json',
  'rail/history/flying-scotsman-1928.json',
  'rail/history/luxtorpeda-1936.json',
  'rail/history/tee-gottardo-1961.json',
  'rail/stock/transsiberian.json',
  'rail/stock/golden-arrow.json',
  'rail/stock/century.json',
  'rail/stock/shinkansen-0.json',
  'rail/stock/tgv-sud-est.json',
  'rail/stock/eu07.json',
  'rail/stock/et22.json',
  'rail/stock/en57.json',
  'js/city-scene.js',
  'js/city-ui.js',
  'js/collections.js',
  'js/export.js',
  'js/gallery.js',
  'js/gallery-lines.js',
  'js/memory-templates.js',
  'js/mockup.js',
  'js/mountains.js',
  'js/outdoor.js',
  'js/pilot.js',
  'js/pilot-card.js',
  'js/pilot-ui.js',
  'js/places.js',
  'js/project.js',
  'js/route.js',
  'js/scene.js',
  'js/story.js',
  'js/studio-db.js',
  'js/studio-ui.js',
  'js/style.js',
  'js/topo.js',
  'js/transit.js',
  'js/travel-story.js',
  'js/typography.js',
  'js/updates.js',
  'js/vendor/opentype.module.min.js',
  'js/world.js',
  'js/zip.js',
  'LICENSE',
  'licenses/DATA-LICENSE.txt',
  'licenses/MIT-maposter.txt',
  'licenses/MIT-opentype.txt',
  'licenses/OFL-Archivo.txt',
  'licenses/OFL-BodoniModa.txt',
  'licenses/OFL-DMSans.txt',
  'licenses/OFL-IBMPlexMono.txt',
  'licenses/OFL-PlayfairDisplay.txt',
  'manifest.webmanifest',
  'maps/maps.js',
  'maps/mvt.js',
  'maps/vendor/clipper2-LICENSE.txt',
  'maps/vendor/clipper2.js',
  'mockups/room-clay.webp',
  'mockups/room-museum.webp',
  'mockups/room-plaster.webp',
  'mockups/SOURCES.md',
  'NOTICE.md',
  'pilot.css',
  'search/NOTICE.md',
  'search/search.js',
  'stories.css',
  'studio.css',
  'js/navigation.js',
  'js/entry.js',
  'js/catalogue.js',
  'js/workspace.js',
  'styles.css',
  'ui/picker.css',
  'ui/picker.js'
];
const PREFIX = 'map-poster-studio-world-'; // github.io project sites share one origin
// The transit library: kept as it is used, in a cache of its own that releases do not throw away.
const DATA = 'map-poster-transit-data';

function isOwnObsoleteCache(key, prefix = PREFIX, version = VERSION) {
  return typeof key === 'string' && key.startsWith(prefix) && key !== prefix + version;
}

self.addEventListener('install', (e) => e.waitUntil(
  caches.open(PREFIX + VERSION).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))),
));

self.addEventListener('activate', (e) => e.waitUntil(
  caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => isOwnObsoleteCache(k)).map((k) => caches.delete(k))))
    .then(() => self.clients.claim())
    .then(() => self.clients.matchAll({ type: 'window', includeUncontrolled: false }))
    .then((clients) => {
      for (const client of clients) client.postMessage({ type: 'ACTIVATED', version: VERSION });
    }),
));

self.addEventListener('message', (e) => {
  const data = e.data;
  if (!data || typeof data !== 'object') return;
  if (data.type === 'GET_VERSION') {
    const reply = { type: 'VERSION', version: VERSION };
    if (e.ports && e.ports[0]) e.ports[0].postMessage(reply);
    else if (e.source && e.source.postMessage) e.source.postMessage(reply);
  } else if (data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

/** A versioned file never changes: from the cache once read. The index is asked for first, so that new
 *  data arrives; without a connection the last one serves. Versions it no longer names are let go. */
async function transitFile(request) {
  const c = await caches.open(DATA);
  const path = new URL(request.url).pathname;
  if (path.endsWith('/transit/index.json')) {
    try {
      const answer = await fetch(request);
      if (answer.status === 200) {
        await c.put(request.url, answer.clone()).catch(() => {});
        const index = await answer.clone().json();
        const live = Object.values(index.cities).flatMap((city) => [city.version, ...(city.older || [])]);
        for (const key of await c.keys()) {
          const version = /\/transit\/[a-z]+\/([0-9a-f-]+)\//.exec(key.url)?.[1];
          if (version && !live.includes(version)) await c.delete(key);
        }
      }
      return answer;
    } catch (err) {
      const kept = await c.match(request.url);
      if (kept) return kept;
      throw err;
    }
  }
  const hit = await c.match(request.url);
  if (hit) return hit;
  const answer = await fetch(request);
  if (answer.status === 200) await c.put(request.url, answer.clone()).catch(() => {});
  return answer;
}

self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || !e.request.url.startsWith(self.registration.scope)) return;
  if (e.request.url.startsWith(`${self.registration.scope}pilot/`)) return; // the study's switch: always asked afresh
  if (e.request.url.startsWith(`${self.registration.scope}transit/`)) { e.respondWith(transitFile(e.request)); return; }
  e.respondWith(caches.open(PREFIX + VERSION)
    .then(async (c) => {
      // The place index is large, so its files are kept only once they have been used.
      const index = new URL(e.request.url).pathname.includes('/search/data/');
      const hit = await c.match(e.request, { ignoreSearch: !index });
      if (hit) return hit;
      const answer = await fetch(e.request);
      if (index && answer.status === 200) await c.put(e.request, answer.clone()).catch(() => {}); // a full disk is no reason to fail
      return answer;
    }));
});

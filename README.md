# Cartographication

Turn places into art. · by [Warsaw Digital Studio](https://wds.quest/cartographication/) · [Make a poster](https://posters.wds.quest/)

Formerly Map Poster Studio. File formats, storage keys and the cache prefix keep their
`map-poster-…` names on purpose, so saved posters, project files and sets still open.

Make a street-map poster of any place on Earth. Search for it or give its
coordinates, choose the framing, words, colours and paper size, then download a
PNG, a vector PDF or an SVG. The poster is made in the browser: no account, no API key,
no tracking, no build step. (posters.wds.quest also asks about an optional paid set and counts answers
only from visitors who agree: [docs/pilot.md](docs/pilot.md).)

- **Warsaw** is packaged and works offline after the first visit.
- **Everywhere else** is loaded live from OpenFreeMap's public vector tiles, so
  it needs a connection. If a map cannot be loaded, the studio says so and shows
  no map. It never falls back to another place.

- **Railway posters**: three checked journeys (Santa Claus Express, Pendolino, Glacier Express) or your own
  GPX, KML, GeoJSON or GTFS ZIP, on any paper size from A5 to A1, 2:3, square, panorama or custom.
- **Historic journeys**: Orient Express 1883, Flying Scotsman 1928, Luxtorpeda 1936 and TEE Gottardo 1961,
  with stations under their names of the time, changes of vehicle, rolling stock and sources. Original vector
  illustrations of each train as a side profile, a retro poster or a technical drawing, or none.
- **Railway Art Collection**: Trans-Siberian Express, Golden Arrow, 20th Century Limited, Shinkansen 0 Series,
  TGV Sud-Est, EU07, ET22 and EN57: a large original drawing in three styles, sourced figures and a small map
  that can be hidden. The drawings are reconstructions; for a series the route is an example of its use.

- **Transit Poster Studio · My Line**: a line of Warsaw or Helsinki, or a tram of Kraków or Tampere, from
  your stop to your stop on one trip, with no file to fetch. The full network, your line on it, or only your
  stretch with a vehicle drawing.
- **Metro and Tram Collections**: twelve editable posters in the gallery, and the same two drawings for any
  metro or tram line of the library.
- **Legendary Railways & Historical Networks (P19)**: eight editable historical posters in two collections —
  4 Legendary Railways (`Warsaw–Vienna 1848`, `Riihimäki–St. Petersburg 1870`, `Le Train Bleu 1929`,
  `California Zephyr 1949`) and 4 Historical Networks (`Warsaw Electric Trams 1908`,
  `Helsinki Electric Trams 1913`, `London Underground 1908`, `Paris Métro 1910`). Historical datasets live in
  `history/p19/` and `gallery/p19.js`, completely separate from `transit/` automatic GTFS refreshes. Every
  poster and export prints its year, verified sources (verified `2026-12-31`), and schematic/reconstruction markers.

## Transit library

`transit/` holds processed, versioned sets made from the full GTFS feeds: Warsaw and Helsinki whole, and the
trams of Kraków and Tampere (`only` in `transit/index.json`). Refresh them with
`python tools/build_transit_data.py` (downloads only what changed, keeps the set before for open pages),
check them against the raw feeds with `node --max-old-space-size=8000 tools/verify_transit_data.mjs`, then
run `node --test tests/*.test.mjs` and `python tools/stamp.py .`. `python tools/build_transit_data.py --check`
says whether a published set is about to run out. Sources, terms and credits: `NOTICE.md`.

### Refreshed every day

The workflow **transit data** (`.github/workflows/refresh-transit.yml`, daily at 04:17 UTC and by hand) runs
`tools/refresh_transit.py`. A new set replaces the published one only when it is sound (dates, licences,
credits, no large loss of lines, variants or stops) and worth publishing: the network changed, the set is
about to run out, or it is a week old. It is then tested, sent through the tests workflow on its commit, moved
to `main`, and checked byte for byte on GitHub Pages and posters.wds.quest (which reads `/transit/` from
Pages, with its own copy as a fallback). Otherwise there is no commit and no deployment. A failed or
suspicious feed keeps the last good set and opens the issue *Transit data refresh needs attention*, which also
warns when a set is within a week of running out.

- Rehearsals that never publish: run it with `scenario` = `unchanged`, `change`, `corrupt` or `shrunk`
  (the last two are meant to fail).
- Roll back: run it with `rollback`. It reverts the last data commit and writes `transit/HOLD`; delete that
  file to resume publishing.
- GitHub switches scheduled workflows off after 60 days without any activity in a repository.
- Saved posters and projects carry their own copy of the line, so no refresh changes them.

## Transit gallery

`gallery/lines.js` lists the ready-made My Line posters of `gallery.html`, and `gallery/metro-tram.js` those of
the two collections. A preset names a line, a ride and looks, not a data version; miniatures are drawn in the
browser by the studio's own code.
`node tools/audit_posters.mjs` draws every variant of every city and fails on anything that would spoil a print;
`node tools/audit_series.mjs` does the same for every collection poster on every kind of paper.

A collection poster is a My Line poster with `series` and `atlas` (`js/line-atlas.js`): the regular lines of its
mode, their stations and stretches, and for the metro the trams and trains that stop within 200 m. It is taken
from the library when the poster is made and kept in it.

## Use it

1. Choose **City Maps** or **Transit Gallery**, select a print and choose **Personalise**.
   **More collections** includes Metro, Tram, My Line, Railway, Memory Maps and the other tools.
   **Resume editing** returns to the current draft. The direct editor address is `./?edit=1`.
2. **Location** lets you search for a place or paste coordinates such as `-33.9249, 18.4241`.
   Drag, scroll or pinch to frame the map. Focus it and use the arrow keys (Shift for
   larger steps), plus or minus. On a small screen **Move** offers buttons as well.
   With **Network**, select the routes you want to draw. Reopen the original network
   to recover unselected routes after closing a project.
3. Choose a style, title, caption, paper and layout. **Advanced settings** includes
   layers, project files and additional tools. On a phone use the section menu and
   **Hide tools** to see a larger print.
4. **Save to My Studio** keeps an editable project in this browser. Use **My Studio**
   for projects, history, collections and backups. You can also save a JSON project
   and open it on another device.
5. **Continue to export** offers PDF, PNG, SVG and browser printing. **Preview on a wall**
   includes room and frame options, a separate image download and print preparation.
   Use **Return to editing** to keep changing the poster.

Choosing a new place sets the title, the line beneath and the map width afresh.
Layout, colours, lettering and paper stay. A personal story or a route that would be off
the new sheet stays with the previous poster, which Undo brings back. The last poster is remembered in this browser.

## Layouts

| Layout | Composition |
| --- | --- |
| **Classic** | Map above, title at the lower left. |
| **Gallery** (default) | Wide margins; spaced capitals, the line beneath and the coordinates centred below the map. |
| **Editorial** | A masthead above the map: fine rule, small facts, then a large title. |

Each works with every paper size, orientation, theme, lettering and border
setting. Changing the layout keeps the place and the map width. Long titles break
into two lines in Gallery and Editorial where that keeps them larger. The files
of those two carry the layout in their name. Posters saved in this browser before
layouts existed open as Classic.

## Map style

Eight themes. Six draw the streets as plain lines on the paper. Two also change the manner:
**Atlas** gives the land its own ground and outlines every street, as a printed city map
does; **Linocut** cuts pale streets out of a dark block.

**Your own colours** replaces any of eight colours of the theme: paper, land, lettering,
water, parks, main streets, side streets, and route and markers. Connecting streets take
shades between the main and the side ones. Pick a colour or type it as `#C9321A`; what is
not a colour is refused and the last one stays. One button returns to the theme, and so
does choosing another theme; both can be undone.

**Map layers** hides water, parks, main, connecting or side streets. The map credit cannot
be hidden, and where the lettering would be hard to read on the paper (contrast under
4.5 to 1) the credit is printed in black or white instead.

Colours and layers belong to one poster. They go along to every file, project and print
of a set. In Collections, choosing a shared palette replaces own colours; Undo brings
them back.

## Personal story

One marker per poster: a heart, home, star or pin at a spot you pick, with an optional
date (24 characters) and dedication (40). The words appear in a small plaque on the map
in every preview and file. The studio sends none of it anywhere.

## Travel route

One GPX file per poster. Its tracks (`trk`, every `trkseg` by itself) and routes (`rte`)
are drawn over the streets in the theme's accent colour, in every preview and file.
Gaps stay gaps: separate parts are never joined. Points of one part are joined by
straight lines, so a planned route with few points looks angular; nothing is routed
along streets.

The file is read in the browser and never uploaded. Only the line is kept, to within
about a metre; times, heights, sensor data, names and waypoints are not. A route
with more than 10,000 points left is thinned further. The studio asks before it adds
a route, moves the map to show all of it, and offers Undo. If the packaged Warsaw map
cannot show it, the streets around it are loaded from OpenFreeMap, which can then see
roughly where it is. A file that is refused, or a map that does not come, changes
nothing.

Limits: 15 MB, 100,000 points, 500 parts, and an area that fits the poster, about
24 km wide. Files with a document type declaration, or with a point whose position is
missing or impossible, are refused whole.

## Project files

`<title>-project.json` is plain JSON: `format`, `version` (now 1), `poster` (words,
layout, lettering, theme, paper, border, dot, PNG resolution), `view` (centre and
half the map width in metres), `place` (name and country, `null` for Warsaw) and, only
if the poster has them, `story` (`shape`, `lat`, `lon`, `date`, `dedication`) and `route`
(`lines`: one text per part, in the encoded polyline format with five decimals), and
`style` (`palette`: replaced colours as `#RRGGBB` under `paper`, `land`, `text`, `water`,
`parks`, `main`, `side`, `accent`; `hidden`: any of `water`, `parks`, `main`, `middle`, `side`).
It holds no map data, searches or device details, and is never uploaded.
The centre and the place name do say where the poster is, a story gives its exact
spot, date and words, and a route shows exactly where it runs, so share a file as you would the poster.

A file is checked whole and confirmed before anything changes. A live map is
loaded first and swapped in only when complete, so a bad file, a lost connection
or Cancel leaves the current poster as it was. A Warsaw project opens offline;
others need a connection and show the streets as mapped on the day they are
opened. A version 1 file without `poster.layout` opens as Classic, and one without
`story`, `route` or `style` has none, whatever was on screen before. A damaged one is refused. Files from a
newer version are refused, not guessed at. The format is in `js/project.js`.

## Collections

**Collections** in the Project section edits two to four posters side by side. The
wall changes palette, layout, lettering and paper for all of them. Choosing a print
opens the focus editor: its own words, zoom and crop, with the studio's gestures and
keys. **Add current poster** puts a copy of the studio's poster in the set, with its
personal story, route and loaded map; later changes to either do not touch the other. A story
or route belongs to its own print and is never shared with the rest. To change it, use **Save as
project** in the focus editor and open that file in the studio. The set is kept in this browser apart from the studio's poster, so closing,
reloading or losing the connection costs no edits.

**Save set** writes `city-series.json`: `format` (`map-poster-collection`), `version`
(now 1) and `items`, each of which is a project file as described above. **Open set**
checks the whole file, asks, and can be undone. **Export set** makes a ZIP with one
SVG per print and the set file. It waits until every map is complete. Both include the
personal stories and routes in the set, and the studio says so.

## Host it

A static site with relative URLs; it runs from a subfolder. The host page must be
allowed to connect to `https://tiles.openfreemap.org` (see the policy in
`index.html`) and must let browsers send a Referer, which OpenFreeMap uses to
identify web apps. OpenFreeMap is free, also for commercial use, but promises no
availability. To use another OpenMapTiles-schema server, change `tileJson` and
`name` in `maps/maps.js` and the policy in `index.html`.

To try it locally, use any static web server. If you change any file, `VERSION`
and `FILES` in `sw.js` must change too, or returning visitors keep the old copy.

## What it covers

- Drivable streets, water, and parks and grass; pedestrian streets outside
  Warsaw. No footpaths, railways, buildings or forests.
- Warsaw: a 40 × 40 km square, OpenStreetMap of 17 October 2026.
- Elsewhere: up to 25 km across, between 85° south and 85° north.
- Sizes: A4, A3, A2, 50 × 70 cm and a 30 cm square, portrait or landscape.
- PDF and SVG colours are RGB. There is no bleed and there are no crop marks.
- Poster lettering is Latin only.

## Licences

Source code: MIT (`LICENSE`). Map data: Open Database License, © OpenStreetMap
contributors. Place names: GeoNames, CC BY 4.0. Typefaces: SIL Open Font License.
Details in `NOTICE.md` and `licenses/`.

The interface uses DM Sans, Carto Display and Carto Mono; the last two are subsets of
Playfair Display and IBM Plex Mono, renamed because those names are reserved. Posters
are lettered in Bodoni Moda and Archivo. All are served from `fonts/`.

Posters may be shared and sold. The map credit at the foot of each poster has to
stay readable.

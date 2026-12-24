# Map Poster Studio, browser edition

Make a street-map poster of any place on Earth. Search for it or give its
coordinates, choose the framing, words, colours and paper size, then download a
PNG or a vector PDF. The poster is made in the browser: no account, no API key,
no tracking, no build step.

- **Warsaw** is packaged and works offline after the first visit.
- **Everywhere else** is loaded live from OpenFreeMap's public vector tiles, so
  it needs a connection. If a map cannot be loaded, the studio says so and shows
  no map. It never falls back to another place.

## Use it

1. Search for a town, or paste coordinates such as `-33.9249, 18.4241`.
2. Drag, scroll or pinch to frame it. Keyboard: focus the poster, then arrow
   keys (Shift for bigger steps), `+`, `-`. The map grows as you move.
3. Pick a layout, then set the title and the line beneath, the lettering, the
   colours and the paper.
4. **Save PDF** for a print shop, **Save PNG** for screens and photo labs, or
   **Print…** for your own printer.

Choosing a new place sets the title, the line beneath and the map width afresh.
Layout, colours, lettering and paper stay. The last poster is remembered in this browser.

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
- PDF colours are RGB. There is no bleed and there are no crop marks.
- Poster lettering is Latin only.

## Licences

Source code: MIT (`LICENSE`). Map data: Open Database License, © OpenStreetMap
contributors. Place names: GeoNames, CC BY 4.0. Typefaces: SIL Open Font License.
Details in `NOTICE.md` and `licenses/`.

Posters may be shared and sold. The map credit at the foot of each poster has to
stay readable.

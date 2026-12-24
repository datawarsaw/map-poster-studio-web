# Map Poster Studio, browser edition

Make a street-map poster of any part of Warsaw. Choose the framing, words,
colours and paper size, then download a PNG or a vector PDF. Everything runs in
the browser: no server, no account, no tracking, no build step. After the first
visit it also works offline.

## Use it

1. Find a street or pick a district, then drag, scroll or pinch to frame it.
   Keyboard: focus the poster, then arrow keys (Shift for bigger steps), `+`, `-`.
2. Set the title and the line beneath, the lettering, the colours and the paper.
3. **Save PDF** for a print shop, **Save PNG** for screens and photo
   labs, or **Print…** for your own printer.

Your last poster is remembered in this browser only.

## Host it

The folder is a complete static site with relative URLs, so it runs from a
subfolder such as `https://<account>.github.io/map-poster-studio-web/`.

GitHub Pages: put these files at the root of the repository, then choose
*Settings → Pages → Deploy from a branch → main / (root)*. Keep `.nojekyll`.

To try it locally, use any static web server. Opening `index.html` as a file
does not work, because browsers block the map data there.

If you change any file, `VERSION` and `FILES` in `sw.js` must change as well, or
returning visitors keep the old copy.

## What it covers

- A 40 × 40 km square around Warsaw, from an OpenStreetMap snapshot of
  17 October 2026. It does not update by itself.
- Drivable streets, water, and parks and grass. Footpaths, railways, buildings
  and forests are not in the data.
- Sizes: A4, A3, A2, 50 × 70 cm and a 30 cm square, portrait or landscape.
- PDF colours are RGB. There is no bleed and there are no crop marks.

Needs a current browser: Chrome or Edge 111, Firefox 121, Safari 16.4, or later.

## Licences

Source code: MIT (`LICENSE`). Map data: Open Database License, © OpenStreetMap
contributors. Typefaces: SIL Open Font License. Details in `NOTICE.md` and
`licenses/`.

Posters may be shared and sold. The OpenStreetMap credit at the foot of each
poster has to stay readable.

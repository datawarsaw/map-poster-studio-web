# Third-party notices

| Part | Files | Licence | Credit |
| --- | --- | --- | --- |
| Map data | `data/warsaw.bin`, `data/warsaw.json` | [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/), see `licenses/DATA-LICENSE.txt` | © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright) |
| City art extracts | `city/warsaw.json`, `city/helsinki.json` (made with the query kept inside each file) | [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/) | © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright) |
| City art, other places | asked from `overpass-api.de` or `overpass.kumi.systems` when a user builds one | ODbL 1.0 | © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright) |
| Live maps | loaded while the site is used, not part of these files | ODbL 1.0 (data), OpenMapTiles schema | [OpenFreeMap](https://openfreemap.org) [© OpenMapTiles](https://www.openmaptiles.org/) Data from [OpenStreetMap](https://www.openstreetmap.org/copyright) |
| Place names | `search/data/` | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/); turned into a search index | © [GeoNames](https://www.geonames.org/) |
| Clipper2 | `maps/vendor/clipper2.js` | Boost Software License 1.0, see `maps/vendor/clipper2-LICENSE.txt` | © Angus Johnson |
| opentype.js | `js/vendor/opentype.module.min.js` | MIT, see `licenses/MIT-opentype.txt` | © 2020 Frederik De Bleser and opentype.js contributors |
| Terrain DEM tiles | loaded on demand from `s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png` when Topographic Art is enabled | Public AWS Open Data Registry (`registry.opendata.aws/terrain-tiles/`) | Mapzen / AWS Open Data (SRTM, GMTED, ETOPO1, regional open sources) |
| Carto Display, a renamed subset of Playfair Display | `fonts/carto-display-*.woff2` | SIL OFL 1.1, see `licenses/OFL-PlayfairDisplay.txt` | © 2017 The Playfair Display Project Authors |
| DM Sans | `fonts/dm-sans-*.woff2` | SIL OFL 1.1, see `licenses/OFL-DMSans.txt` | © 2014 The DM Sans Project Authors |
| Carto Mono, a renamed subset of IBM Plex Mono | `fonts/carto-mono-*.woff2` | SIL OFL 1.1, see `licenses/OFL-IBMPlexMono.txt` | © 2017 IBM Corp. |
| Bodoni Moda | `fonts/bodoni-moda-*.woff2`, outlines in `data/type.json` | SIL OFL 1.1, see `licenses/OFL-BodoniModa.txt` | © 2020 The Bodoni Moda Project Authors |
| Archivo | `fonts/archivo-*.woff2`, outlines in `data/type.json` | SIL OFL 1.1, see `licenses/OFL-Archivo.txt` | © 2020 The Archivo Project Authors |
| maposter | road classes and poster anatomy were adapted from it; no code file is copied | MIT, see `licenses/MIT-maposter.txt` | © 2026 Ankur Gupta (mossepoch/maposter), itself based on [originalankur/maptoposter](https://github.com/originalankur/maptoposter) |

The site loads no code from other servers. It contacts other servers only for
data: `tiles.openfreemap.org` when a place outside the packaged Warsaw map is
chosen, `s3.amazonaws.com` for terrain when Topographic Art is on, and
`overpass-api.de` (or `overpass.kumi.systems`) when City art is built for a
place of your own.

Everything else, including the Markdown files, is under the MIT licence in
`LICENSE`.

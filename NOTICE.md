# Third-party notices

| Part | Files | Licence | Credit |
| --- | --- | --- | --- |
| Map data | `data/warsaw.bin`, `data/warsaw.json` | [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/), see `licenses/DATA-LICENSE.txt` | © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright) |
| City art extracts | `city/warsaw.json`, `city/helsinki.json` (made with the query kept inside each file) | [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/) | © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright) |
| City art, Helsinki 3D buildings and ground | inside `city/helsinki.json` (`model`, `terrain`), from the [3D city model](https://hri.fi/data/en_GB/dataset/helsingin-3d-kaupunkimalli) (LoD2) and the 1 m elevation model (Korkeusmalli 2021, N2000); simplified and matched to OSM footprints | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) | © City of Helsinki |
| City art, Warsaw ground and some roofs | inside `city/warsaw.json` (`model`, `terrain`), from GUGiK elevation model (NMT, KRON86-NH) and 3D building models (LoD2 2012, LoD1 2023) | open public data, free for any use (Polish Geodetic and Cartographic Law, art. 40a) | Główny Urząd Geodezji i Kartografii |
| City art, ground of other places | loaded when a user builds one | as for Outdoor terrain (AWS Terrain Tiles) | Mapzen terrain tiles and their sources |
| Transit Poster Studio, Warsaw | `transit/warsaw/`, processed from the GTFS feed `mkuran.pl/gtfs/warsaw.zip` (dates and checksum in `transit/index.json`) | [ZTM Warszawa terms](https://www.ztm.waw.pl/pliki-do-pobrania/dane-rozkladowe/) and [public sector re-use terms](https://ztm.bip.warszawa.pl/ponowne-wykorzystanie-informacji); route shapes [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/) | Zarząd Transportu Miejskiego w Warszawie (not responsible for the processing); GTFS by [Mikołaj Kuranowski](https://mkuran.pl/gtfs/); shapes © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright) |
| Transit Poster Studio, Helsinki | `transit/helsinki/`, processed from HSL's GTFS package (dates and checksum in `transit/index.json`) | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) | © [HSL](https://www.hsl.fi/en/opendata), with the year and day of delivery |
| Transit Poster Studio, Kraków (trams) | `transit/krakow/`, processed from `gtfs.ztp.krakow.pl/GTFS_KRK_T.zip` (dates and checksum in `transit/index.json`) | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), as stated on [gtfs.ztp.krakow.pl](https://gtfs.ztp.krakow.pl/) | Źródło: ZTP w Krakowie - [www.ztp.krakow.pl](https://www.ztp.krakow.pl/) |
| Transit Poster Studio, Tampere (trams) | `transit/tampere/`, the tram lines of the regional GTFS feed `data.itsfactory.fi/journeys/files/gtfs/latest/gtfs_tampere.zip` (dates and checksum in `transit/index.json`) | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), as stated for the [dataset on data.tampere.fi](https://data.tampere.fi/data/fi/dataset/tampereen-joukkoliikenteen-aikataulut-ja-reitit-gtfs) | Tampereen joukkoliikenteen aikataulut ja reitit (GTFS), Nysse / City of Tampere |
| Transit Poster Studio: vehicle drawings and line badges | `js/line-poster.js`, drawn for this studio; no operator's logo or diagram | MIT | this project |
| Metro and Tram Collections: compositions and vehicle drawings | `js/line-series.js`, `js/series-art.js`, drawn for this studio; the vehicles are invented, no operator's stock, livery, logo or diagram is copied. Station names, lines and changes come from the transit sets above; in Tampere the platform letter is left off a station's name | MIT | this project |
| Railway examples: track | `rail/*.json` (`route`), from OpenStreetMap route relations 9022117, 19817251 and 14616807 | [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/) | © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright) |
| Railway examples: Santa Claus Express times | `rail/santa-claus.json`, running times of train PYO 273 of 28.12.2026, processed | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) | [Fintraffic / digitraffic.fi](https://www.digitraffic.fi/en/terms-of-service/) |
| Railway examples: Pendolino timetable | `rail/pendolino.json`, EIP 5300/1 from the GTFS feed made 29.12.2026, got 30.12.2026, processed | [PKP PLK re-use terms](https://bip.plk-sa.pl/ponowne-wykorzystywanie) | PKP Polskie Linie Kolejowe S.A.; GTFS by [Mikołaj Kuranowski](https://mkuran.pl/gtfs/) |
| Railway examples: Glacier Express timetable | `rail/glacier.json`, GEX 904 from the national GTFS feed of 19.12.2026, processed | [terms of use](https://opentransportdata.swiss/en/terms-of-use/) | [opentransportdata.swiss](https://opentransportdata.swiss) |
| Railway examples: heights | `rail/*.json` (`profile`), estimated from AWS Terrain Tiles; tunnels and bridges interpolated | as for Outdoor terrain | Mapzen terrain tiles and their sources |
| Historic journeys: line | `rail/history/*.json` (`route`), routed on today's OpenStreetMap track with [OpenRailRouting](https://routing.openrailrouting.org); parts marked `link`, `ferry` and `sea` are straight lines between named places | [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/) | © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright) |
| Historic journeys: facts | `rail/history/*.json`: stops, times and rolling stock, restated in our own words; each file lists its sources with links (E. About and H. de Blowitz 1884; Keel, Rail & Spoke, CC BY 4.0; National Railway Museum; Railway Wonders of the World; Wikipedia, CC BY-SA 4.0; jernhesten.dk; Rynek Kolejowy and others) | facts; see each source | as listed in each file |
| Historic journeys: train illustrations | `js/rail-art.js`, drawn for this studio; no third-party artwork | MIT | this project |
| Coasts, lakes, rivers and borders under wide railway posters | `maps/basemap.json` | public domain | made with [Natural Earth](https://www.naturalearthdata.com/) |
| Railway Art Collection: line | `rail/stock/*.json` (`route`), routed on today's OpenStreetMap track with [OpenRailRouting](https://routing.openrailrouting.org) (the Tokaido Shinkansen from its own ways via Overpass); the sea crossing of the Golden Arrow is a straight line, and the unrecorded part of the ET22 example is marked as a reconstruction | [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/) | © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright) |
| Railway Art Collection: facts | `rail/stock/*.json`: figures restated in our own words; each file lists its sources with links (Wikipedia in several languages, CC BY-SA 4.0; The Railway Magazine 1951 and Southern E-Group; NMRA; Dieselloc; Ilostan; P. Niemiec) | facts; see each source | as listed in each file |
| Railway Art Collection: vehicle drawings | `js/rail-stock.js`, original reconstructions drawn for this studio; no third-party artwork or photograph | MIT | this project |
| Railway Art Collection: small maps | `js/rail-maps.js` | public domain | made with [Natural Earth](https://www.naturalearthdata.com/) |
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

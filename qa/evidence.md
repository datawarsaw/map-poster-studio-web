# P20 QA Evidence — 2026-12-31

## Data Integrity Check

Index format: cartographication-journey
Index schema: 1
Source publisher: Fintraffic
Source license: CC BY 4.0
Routes in index: 5

## Route Files

| Route | File | Size | Stops | Distance | Duration | Shape | Digest OK |
|---|---|---|---|---|---|---|---|
| helsinki-tampere | journey.json | 8263 B | 9 | 176.9 km | 135 min | 2723 chars | OK |
| helsinki-turku | journey.json | 7851 B | 2 | 165.0 km | 119 min | 3030 chars | OK |
| helsinki-rovaniemi | journey.json | 31723 B | 22 | 861.9 km | 690 min | 13420 chars | OK |
| helsinki-oulu | journey.json | 23623 B | 18 | 619.6 km | 495 min | 9716 chars | OK |
| helsinki-kuopio | journey.json | 16460 B | 13 | 404.0 km | 330 min | 6506 chars | OK |

Overall: ALL OK

## Data Structure Validation

- helsinki-tampere: OK
- helsinki-turku: OK
- helsinki-rovaniemi: OK
- helsinki-oulu: OK
- helsinki-kuopio: OK

## Station Data Spot Check (Helsinki-Tampere)

Route: Helsinki–Tampere (OB3)
Operator: OnniBus (Onnibus.com Oy)
Distance: 176.9 km
Duration: 135 min
Stations: 9

| # | Name | km | Arrival | Departure |
|---|---|---|---|---|
| 1 | Tampere, linja-autoasema | 0.0 | 10:45 | 10:45 |
| 2 | Kuokkamaantie | 1.2 | 10:48 | 10:48 |
| 3 | Sääksjärvi liittymä E | 8.5 | 10:55 | 10:55 |
| 4 | Eureninkatu E | 68.7 | 11:40 | 11:40 |
| 5 | Keimola | 147.2 | 12:35 | 12:35 |
| 6 | Pirkkolantie | 157.3 | 12:45 | 12:45 |
| 7 | Ruskeasuon varikko | 159.7 | 12:48 | 12:48 |
| 8 | Töölöntulli | 161.5 | 12:53 | 12:53 |
| 9 | Kamppi kaukoliikenneterminaali | 164.2 | 13:00 | 13:00 |

## Sources / Attribution

- Fintraffic / Valtakunnallisen liikenteen koontipalvelu (national GTFS feed): CC BY 4.0
- Route geometry © OpenStreetMap contributors: ODbL 1.0
- Heights estimated from AWS Terrain Tiles; tunnels and bridges interpolated: open data, see source

## Demo Page Render

- URL: http://localhost:8899/p20-demo.html
- Browser: Chrome (isolated context)
- P20-B: 5 journey cards rendered with maps, station ladders, stats
- P20-A: 5 vintage poster cards rendered with stylized scenes
- Console: 1x 404 (favicon.ico, harmless)
---

## Integration QA — 2026-12-31 (round 2)

### Browser tests (Chrome, isolated context)

| Test | URL | Result |
|---|---|---|
| Main page loads | `index.html` | OK — no console errors (favicon 404 only) |
| Journey preset | `index.html?journey=helsinki-tampere` | OK — route line, station ladder (9 stops), km markers, times, stats bar all render |
| Vintage preset | `index.html?vintage=vintage-helsinki` | OK — harbor scene, title block, no console errors |
| Gallery page | `gallery.html` | OK — loads without errors |

### Screenshot evidence
- Journey poster (Helsinki-Tampere): route line on map, 9-stop station ladder with km/times, stats "177 km · 2h 15min · 10:45–13:00", sources at bottom, title block below
- Vintage poster (Helsinki): harbor scene with sun/water/cathedral dome/ferry, "NORDIC SERIES" marker, title block with city name/subtitle/tagline

### Fixes applied during integration
1. `drawVintageCard` import missing from scene.js — added
2. `pen.arc()` not supported by pen object — replaced with `discPath`/`domePath` (quadratic beziers, matching rail.js `disc()` pattern)
3. Duplicate title block for vintage — suppressed standard `classicText` for vintage cards
4. Text overlap in vintage title block — adjusted spacing, reduced scene to 55%

### Syntax validation
- `node --check` passes for: journey.js, journey-ui.js, journey-poster.js, vintage.js, vintage-ui.js, gallery.js, scene.js, app.js

### Commits
- `d5197af` — initial implementation (data pipeline, renderer modules, vintage posters)
- `85a1e5d` — QA evidence (data integrity)
- `a579ae8` — integration (scene.js, app.js, index.html, gallery)
- `6226901` — fix drawVintageCard import
- `fb34f71` — fix pen.arc → discPath/domePath
- `977a1cd` — fix title block suppression + text overlap

---

## Production QA — 2026-12-31 (round 3, post-deploy)

### Production deployment verified
- CF version: `7e3c3de5-a222-4bfd-8eed-7a8506a15ca4` (project.js fix)
- Main commit: `d20067a` (stamp `3ca119f1078e`)
- URL: https://posters.wds.quest/

### All 5 journey JSON endpoints (production)

| Route | Version dir | Stations | Profile pts | Distance | Status |
|---|---|---|---|---|---|
| Helsinki–Tampere | `20261231-942c0908` | 9 | 443 | 176.9 km | HTTP 200 OK |
| Helsinki–Turku | `20261231-ac0c3f0a` | 2 | 413 | 165.0 km | HTTP 200 OK |
| Helsinki–Rovaniemi | `20261231-f765f299` | 22 | 2155 | 861.9 km | HTTP 200 OK |
| Helsinki–Oulu | `20261231-c42968c1` | 18 | 1549 | 619.6 km | HTTP 200 OK |
| Helsinki–Kuopio | `20261231-1bda8e15` | 13 | 1010 | 404.0 km | HTTP 200 OK |

### My Studio save/load — journey (fresh isolated context `p20-mystudio-v3-fresh`)

| Step | Result |
|---|---|
| Load `?journey=helsinki-tampere` | OK — "Intercity journey ready" alert, regional view active |
| Open My Studio | OK — library empty (fresh context) |
| Click "Save as new" | OK — Saved "Helsinki–Tampere — Intercity coach · Finland (copy)" (rev 1) |
| Close dialog, reload page | OK |
| Open My Studio | OK — project visible with WebP thumbnail |
| Click "Open" | **OK — NO ERROR** — "Preset Helsinki–Tampere loaded" alert |
| Console errors | **0** |
| Poster render | OK — route line, 9-stop station ladder, elevation profile (443 pts), title block, attributions all visible (screenshot-verified) |

**Root cause of prior "map position out of range" error:** stale IndexedDB data saved BEFORE the `project.js` fix (commit `d20067a`) was deployed. The fix adds `poster.journey \|\| poster.vintage` to the `isRegional` check at line 173, allowing journey/vintage projects to use `REGIONAL_MAX_HALF` instead of `LIVE_MAX_HALF`. Old saved projects lacked `regional: true` in their place object.

### My Studio save/load — vintage (fresh isolated context `p20-vintage-test`)

| Step | Result |
|---|---|
| Load `?vintage=vintage-helsinki` | OK — "Vintage poster ready" alert |
| Open My Studio, "Save as new" | OK — Saved "Helsinki — Gateway to the Baltic (copy)" (rev 1) |
| Close, reload, Open My Studio, "Open" | **OK — NO ERROR** — "Helsinki loaded" alert |
| Console errors | **0** |

### Export buttons (all verified on production)
- Save PNG / Save PDF / Save SVG: clicked successfully for both journey and vintage, no console errors
- Mockup & Print…: dialog opens with framed room mockup canvas, frame options (Frameless, etc.), Save Print PDF button — OK
- Print…: triggers native `window.print()` — OK, no console errors
- Console (export test context): 1 minor a11y hint (form field missing id/name), 0 errors

### project.js fix verification
- Served file check: `curl -s "https://posters.wds.quest/js/project.js" \| grep -n "isRegional"` confirms fix at line 173
- Fix content: `const isRegional = where.regional === true && Boolean(poster.transit \|\| poster.city \|\| poster.rail \|\| poster.line \|\| poster.histNet \|\| poster.journey \|\| poster.vintage);`

---

## P20-C Coach Atlas — 2026-12-31

### Data pipeline
- Source: Fintraffic national GTFS feed (438 MB, CC BY 4.0)
- Extracted: 2,868 bus routes with geometry (from 3,725 total bus routes)
- Scope classification: 443 intercity (50+ km), 1,668 regional (10-50 km), 757 urban (<10 km)
- Operator groups: 13 (OnniBus, Koiviston Auto, Savonlinja, FÖLI, Nysse, Länsilinjat, Waltti, Vekka, Ventoniemi, OSL, Pohjolan Liikenne, LS-Liikennelinjat, Other)
- Geometry: 1.61M raw points → 177K simplified (11% retention, 50m Douglas-Peucker)
- Output: 1.42 MB JSON at `coach-atlas/20261231-7208fe69/atlas.json`

### Architecture: reference pattern for large data
- Atlas data (1.42 MB) too large for project files (MAX_BYTES 2 MB)
- `serializeCoachAtlas()` stores only `{ format: 'cartographication-coach-atlas-ref', version: '...' }` in project files
- On load, `applyPreset()` and `start()` detect `_ref: true` and async-load full data from server
- Verified: save → reload → open → "Coach atlas loaded: 2868 routes" (async resolution works)

### Production deployment
- CF version: `c1c725fb-b61f-4e67-96aa-cac60fc14c2d`
- Main commits: `545916f` (initial), `b8f6cb5` (visual fixes)
- Worker: COACH_ATLAS regex added, `/coach-atlas/*` in run_worker_first
- Endpoints verified: index.json (HTTP 200, X-Transit-Source: pages), atlas.json (HTTP 200)

### Browser tests (production, isolated context `p20c-prod-test`)
| Test | Result |
|---|---|
| URL `?coach-atlas=coach-atlas-finland` | OK — loads, renders, zero console errors |
| Map render | OK — Finland with 2,868 routes color-coded by operator |
| Legend | OK — all 13 operator groups visible, scope weights shown |
| Stats header | OK — "2868 routes · 168 operators · 443 intercity · 1668 regional · 757 urban" |
| Save PNG / PDF / SVG | OK — all clicked, no errors |
| My Studio save | OK — reference stored (small project file) |
| My Studio load | OK — async reference resolution, "Coach atlas loaded: 2868 routes" |
| Console errors | 0 |

### Known visual characteristics
- "Other operators" (1,598 routes, 56%) shown in grey — accurate but visually dominant
- Routes concentrated in southern Finland (geographically accurate)
- Map fills height but not width (Finland is tall/narrow, A3 portrait)

---

## P21 Poland by Rail — 2026-12-31

### Data source decision
- **FlixBus GTFS (mdb-853)**: Rejected — commercial company data, unclear license for commercial poster use
- **PKP PLK Open Data via mkuran.pl**: Selected — state infrastructure manager, Polish PSI Act explicitly allows commercial re-use with attribution, CC BY 4.0 for GTFS conversion
- **Feed**: https://gtfs.kasznia.net/static/polish-trains.zip (206 MB, feed version 2026-12-30)

### Routes extracted (all PKP Intercity, agency_id=IC)

| Route | Type | Stops | Distance | Duration | Profile pts | Elevation |
|---|---|---|---|---|---|---|
| Warszawa–Kraków | IC | 13 | 323.2 km | 225 min | 808 | 74–398 m |
| Warszawa–Wrocław | EIC | 8 | 469.8 km | 240 min | 1175 | 52–189 m |
| Kraków–Gdynia | IC | 35 | 698.9 km | 492 min | 1748 | -2–337 m |
| Warszawa–Szczecin | EIC | 8 | 518.0 km | 269 min | 1295 | -4–128 m |
| Gdynia–Zakopane | TLK | 42 | 834.8 km | 723 min | 2087 | -2–838 m |

### Trip selection logic
- Prefer configured direction (from_city → to_city)
- Prefer main stations (Centralna, Główny, Wschodnia)
- Prefer more stops (capped at 15) for visual interest
- Route type preference as tiebreaker

### Production deployment
- CF version: 28181797-cae6-4dfb-8c90-027eef8636b3
- Commit: eefe14c
- Backup: posters-backup-p21-20261231-180510
- 10 total journey routes (5 Finnish + 5 Polish)

### Browser tests (production, isolated context p21-prod-test)
| Test | Result |
|---|---|
| URL ?journey=warszawa-krakow | OK — route line, 13-stop ladder, elevation profile, title |
| URL ?journey=gdynia-zakopane | OK — landscape, 42-stop ladder, mountain elevation profile |
| Journey index.json | OK — 10 routes, all Polish routes present |
| Individual journey.json | OK — HTTP 200, X-Transit-Source: pages |
| Console errors | 0 |

### Known characteristics
- Gdynia-Zakopane has 42 stops — station ladder text is small in landscape mode
- Negative elevations (-2 to -4m) are correct for coastal areas below sea level
- Distance from shape geometry is longer than station-to-station cumulative (rails curve)

---

## P22 Austria by Rail — 2026-12-31

### Data source
- **ÖBB Open Data** (data.oebb.at), CC BY 4.0
- Feed publisher: Mobilitätsverbünde Österreich OG
- Feed: GTFS_Fahrplan_2027.zip (162 MB, valid 2026-12-13 to 2027-12-11)
- Agency: ÖBB Personenverkehr AG (agency_id=01)

### Switzerland assessment: NOT SUITABLE
- Swiss GTFS feed (opentransportdata.swiss) **lacks shapes.txt** — no route geometry
- Mountain routes (Gotthard, etc.) would render as straight lines between stops
- 2.5 GB stop_times.txt, hundreds of agencies (including cable cars, boats)
- Decision: skip Switzerland for journey posters

### Routes extracted (all ÖBB, agency_id=01)

| Route | Stops | Distance | Duration | Via constraint |
|---|---|---|---|---|
| Wien–Salzburg | 5 | 310.3 km | 145 min | Linz (Westbahn) |
| Wien–Innsbruck | 9 | 505.0 km | 260 min | Salzburg (Arlberg) |
| Wien–Graz | 8 | 210.6 km | 163 min | Bruck/Mur (Semmering) |
| Salzburg–Innsbruck | 6 | 250.2 km | 190 min | — |
| Wien–Bregenz | 15 | 695.0 km | 410 min | Innsbruck |

### Key technical addition: via_city constraints
- Route selection now supports `via_city` to ensure correct path
- Without it, Wien–Salzburg picked a 556km detour via Graz instead of 310km Westbahn via Linz
- Stop count preference: 5-12 stops ideal for posters (penalizes too few/too many)

### Production deployment
- CF version: 2bc40322-8f8a-41a8-830e-f4aa9662bf9b
- Commit: 9b467e4
- Backup: posters-backup-p22-20261231-182127
- 15 total journey routes (5 FI + 5 PL + 5 AT)

### Browser tests (production, isolated context p22-verify)
| Test | Result |
|---|---|
| URL ?journey=wien-salzburg | OK — route line, 5-stop ladder, times, stats, attributions |
| Journey index.json | OK — 15 routes, all AT routes present |
| Individual journey.json | OK — HTTP 200 |
| Console errors | 0 |

### Known limitations
- **Elevation profiles pending** for AT routes — AWS Terrain Tile fetching stalled (no new tiles for 1+ hour, network issue)
- Posters render correctly without profiles (profile strip is optional)
- Can add elevation incrementally when network improves

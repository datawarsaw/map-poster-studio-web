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

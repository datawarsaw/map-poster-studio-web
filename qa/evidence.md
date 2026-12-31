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
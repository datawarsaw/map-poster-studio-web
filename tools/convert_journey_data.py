#!/usr/bin/env python3
# SPDX-License-Identifier: MIT
"""P20-B: Convert complete GTFS route data into journey/ JSON files.
Reads from p20-discovery/gtfs-compare/all_5_routes_complete.json and produces
versioned journey data files following the rail JSON pattern."""

import json, hashlib, math, sys
from pathlib import Path

M = 111195.08

ROUTES = {
    "helsinki-tampere": {
        "name": "Helsinki–Tampere", "subtitle": "Intercity coach · Finland",
        "country": "Finland", "operator": "OnniBus (Onnibus.com Oy)",
        "theme": "vistula", "lettering": "didone", "landscape": False, "short_name": "OB3",
        "ext_key": "Helsinki-Tampere",
    },
    "helsinki-turku": {
        "name": "Helsinki–Turku", "subtitle": "Intercity coach · Finland",
        "country": "Finland", "operator": "OnniBus (Onnibus.com Oy)",
        "theme": "ivory", "lettering": "didone", "landscape": True, "short_name": "OB1",
        "ext_key": "Helsinki-Turku",
    },
    "helsinki-rovaniemi": {
        "name": "Helsinki–Rovaniemi", "subtitle": "Arctic coach · Finland",
        "country": "Finland", "operator": "OnniBus (Onnibus.com Oy)",
        "theme": "atlas", "lettering": "didone", "landscape": False, "short_name": "OB4",
        "ext_key": "Helsinki-Rovaniemi",
    },
    "helsinki-oulu": {
        "name": "Helsinki–Oulu", "subtitle": "Intercity coach · Finland",
        "country": "Finland", "operator": "OnniBus (Onnibus.com Oy)",
        "theme": "ivory", "lettering": "grotesk", "landscape": False, "short_name": "OB4",
        "ext_key": "Helsinki-Oulu",
    },
    "helsinki-kuopio": {
        "name": "Helsinki–Kuopio", "subtitle": "Intercity coach · Finland",
        "country": "Finland", "operator": "OnniBus (Onnibus.com Oy)",
        "theme": "vistula", "lettering": "didone", "landscape": True, "short_name": "OB5",
        "ext_key": "Helsinki-Kuopio",
    },
}

SOURCES = [
    {"name": "Fintraffic / Valtakunnallisen liikenteen koontipalvelu (national GTFS feed)",
     "url": "https://mobility.mobility-database.fintraffic.fi/en", "licence": "CC BY 4.0"},
    {"name": "Route geometry © OpenStreetMap contributors",
     "url": "https://www.openstreetmap.org/copyright", "licence": "ODbL 1.0"},
    {"name": "Heights estimated from AWS Terrain Tiles; tunnels and bridges interpolated",
     "url": "https://registry.opendata.aws/terrain-tiles/", "licence": "open data, see source"},
]


def haversine_m(lat1, lon1, lat2, lon2):
    R = 6371008.8
    to_rad = math.pi / 180
    dlat = (lat2 - lat1) * to_rad
    dlon = (lon2 - lon1) * to_rad
    a = math.sin(dlat / 2) ** 2 + math.cos(lat1 * to_rad) * math.cos(lat2 * to_rad) * math.sin(dlon / 2) ** 2
    return 2 * R * math.asin(min(1, math.sqrt(a)))


def simplify(line, tol):
    if len(line) < 3:
        return line
    k = M * math.cos(math.radians(line[0][0]))
    pts = [(p[1] * k, p[0] * M) for p in line]
    keep = [False] * len(line)
    keep[0] = keep[-1] = True
    todo = [(0, len(line) - 1)]
    while todo:
        i, j = todo.pop()
        (ax, ay), (bx, by) = pts[i], pts[j]
        dx, dy = bx - ax, by - ay
        length = dx * dx + dy * dy
        worst, pick = tol * tol, None
        for n in range(i + 1, j):
            px, py = pts[n][0] - ax, pts[n][1] - ay
            t = max(0.0, min(1.0, (px * dx + py * dy) / length)) if length else 0.0
            d = (px - t * dx) ** 2 + (py - t * dy) ** 2
            if d > worst:
                worst, pick = d, n
        if pick is not None:
            keep[pick] = True
            todo += [(i, pick), (pick, j)]
    return [p for p, k_ in zip(line, keep) if k_]


def rounded(line):
    out = []
    for lat, lon in line:
        p = (round(lat * 1e5), round(lon * 1e5))
        if not out or p != out[-1]:
            out.append(p)
    return out


def encode(points):
    out, was = [], (0, 0)
    for p in points:
        for i in (0, 1):
            d = p[i] - was[i]
            n = ~(d << 1) if d < 0 else d << 1
            while n >= 32:
                out.append(chr((32 | (n & 31)) + 63))
                n >>= 5
            out.append(chr(n + 63))
        was = p
    return "".join(out)


def main():
    src = Path("C:/AI/Map Poster Studio/next-v1/p20-discovery/gtfs-compare/all_5_routes_complete.json")
    with open(src, "r", encoding="utf-8") as f:
        extracted = json.load(f)
    
    out_root = Path(__file__).parent.parent / "journey"
    out_root.mkdir(parents=True, exist_ok=True)
    
    version = f"20261231-{hashlib.sha256(src.read_bytes()).hexdigest()[:8]}"
    
    index = {
        "format": "cartographication-journey",
        "schema": 1,
        "source": {
            "publisher": "Fintraffic",
            "url": "https://mobility.mobility-database.fintraffic.fi/static/finland_gtfs.zip",
            "produced": "2026-12-31",
            "retrieved": "2026-12-31",
            "licence": "CC BY 4.0",
            "licenceUrl": "https://creativecommons.org/licenses/by/4.0/",
        },
        "routes": {},
    }
    
    for route_key, cfg in ROUTES.items():
        ext_key = cfg["ext_key"]
        if ext_key not in extracted:
            print(f"  {ext_key}: NOT in extracted data")
            continue
        
        data = extracted[ext_key]
        print(f"\n  {cfg['name']}...")
        
        # Build stations with cumulative km
        stations = []
        cumulative = 0.0
        for i, s in enumerate(data["stops"]):
            if i > 0:
                prev = data["stops"][i - 1]
                cumulative += haversine_m(prev["lat"], prev["lon"], s["lat"], s["lon"]) / 1000.0
            stations.append({
                "name": s["name"],
                "lat": round(s["lat"], 6),
                "lon": round(s["lon"], 6),
                "km": round(cumulative, 2),
                "a": s["arr"][:5] if s["arr"] else "",
                "d": s["dep"][:5] if s["dep"] else "",
            })
        
        # Process shape: simplify and encode
        raw_shape = [(p["lat"], p["lon"]) for p in data["shape_points"]]
        simplified = simplify(raw_shape, 3.0)
        encoded = encode(rounded(simplified))
        
        print(f"    Shape: {len(raw_shape)} -> {len(simplified)} pts, {len(encoded)} chars")
        print(f"    Stops: {len(stations)}, Distance: {data['distance_km']} km, Duration: {data['duration_min']} min")
        
        journey_data = {
            "title": cfg["name"],
            "subtitle": cfg["subtitle"],
            "rail": {
                "name": cfg["name"],
                "number": cfg["short_name"],
                "operator": cfg["operator"],
                "date": "2026-12-31",
                "caption": "",
                "silhouette": "none",
                "variant": f"{cfg['short_name']} by timetable ({data['route_long_name']}), {data['trip_count']} trips in feed.",
                "stations": stations,
                "distanceM": data["distance_m"],
                "durationMin": data["duration_min"],
                "clock": "timetable",
                "profile": None,
                "profileBreaks": [],
                "heights": "estimated",
                "geometry": encoded,
                "sources": SOURCES,
                "show": {"stations": True, "times": True, "profile": True},
            },
            "route": {"lines": [encoded] if encoded else []},
            "journey": {
                "mode": "bus",
                "country": cfg["country"],
                "theme": cfg["theme"],
                "lettering": cfg["lettering"],
                "landscape": cfg["landscape"],
                "tripCount": data["trip_count"],
                "feedRouteId": data["route_id"],
                "feedRouteName": data["route_long_name"],
                "agencyName": data["agency"],
            },
        }
        
        route_dir = out_root / route_key / version
        route_dir.mkdir(parents=True, exist_ok=True)
        out_file = route_dir / "journey.json"
        out_file.write_text(json.dumps(journey_data, ensure_ascii=False, indent=1), encoding="utf-8")
        
        index["routes"][route_key] = {
            "name": cfg["name"],
            "subtitle": cfg["subtitle"],
            "country": cfg["country"],
            "operator": cfg["operator"],
            "version": version,
            "path": f"{route_key}/{version}/",
            "file": "journey.json",
            "theme": cfg["theme"],
            "lettering": cfg["lettering"],
            "landscape": cfg["landscape"],
            "stations": len(stations),
            "distanceM": data["distance_m"],
            "durationMin": data["duration_min"],
            "tripCount": data["trip_count"],
            "digest": hashlib.sha256(out_file.read_bytes()).hexdigest(),
        }
        
        print(f"    Written: {out_file.stat().st_size} bytes")
    
    index_path = out_root / "index.json"
    index_path.write_text(json.dumps(index, ensure_ascii=False, indent=1), encoding="utf-8")
    print(f"\n  Index: {index_path}")
    print(f"  Routes: {len(index['routes'])}")


if __name__ == "__main__":
    main()

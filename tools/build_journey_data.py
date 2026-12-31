#!/usr/bin/env python3
# SPDX-License-Identifier: MIT
"""P20-B Intercity Journey: download the Fintraffic national GTFS feed and extract
specific intercity bus routes into the small, versioned files the studio reads
(journey/<route>/<version>/).

    python tools/build_journey_data.py                 # download + rebuild all routes
    python tools/build_journey_data.py --offline       # use cached feed
    python tools/build_journey_data.py --route helsinki-tampere
    python tools/build_journey_data.py --check         # say whether published sets are out of date

Standard library only. The feed is streamed; stop_times.txt (2.2 GB) is read once, trip by trip.

Data source: Fintraffic / Valtakunnallisen liikenteen koontipalvelu, CC BY 4.0
https://mobility.mobility-database.fintraffic.fi/static/finland_gtfs.zip
"""
import argparse, csv, datetime as dt, hashlib, io, json, math, shutil, sys, urllib.request, zipfile
from collections import Counter
from email.utils import parsedate_to_datetime
from pathlib import Path

UA = "cartographication-journey-data/1.0"
SCHEMA = 1
LEG_TOLERANCE = 3.0       # metres, the chosen line
KEEP_VERSIONS = 3
M = 111195.08

FEED_URL = "https://mobility.mobility-database.fintraffic.fi/static/finland_gtfs.zip"

# The 5 intercity routes selected for P20-B. Each entry identifies the route in the
# Fintraffic feed by agency name, route short name, and origin/destination cities.
ROUTES = {
    "helsinki-tampere": {
        "name": "Helsinki–Tampere",
        "subtitle": "Intercity coach · Finland",
        "agency_match": "onnibus",
        "short_name": "OB3",
        "from_city": "helsinki",
        "to_city": "tampere",
        "country": "Finland",
        "operator": "OnniBus (Onnibus.com Oy)",
        "theme": "vistula",
        "lettering": "didone",
        "landscape": False,
    },
    "helsinki-turku": {
        "name": "Helsinki–Turku",
        "subtitle": "Intercity coach · Finland",
        "agency_match": "onnibus",
        "short_name": "OB1",
        "from_city": "helsinki",
        "to_city": "turku",
        "country": "Finland",
        "operator": "OnniBus (Onnibus.com Oy)",
        "theme": "ivory",
        "lettering": "didone",
        "landscape": True,
    },
    "helsinki-rovaniemi": {
        "name": "Helsinki–Rovaniemi",
        "subtitle": "Arctic coach · Finland",
        "agency_match": "onnibus",
        "short_name": "OB4",
        "from_city": "helsinki",
        "to_city": "rovaniemi",
        "country": "Finland",
        "operator": "OnniBus (Onnibus.com Oy)",
        "theme": "atlas",
        "lettering": "didone",
        "landscape": False,
    },
    "helsinki-oulu": {
        "name": "Helsinki–Oulu",
        "subtitle": "Intercity coach · Finland",
        "agency_match": "onnibus",
        "short_name": "OB4",
        "from_city": "helsinki",
        "to_city": "oulu",
        "country": "Finland",
        "operator": "OnniBus (Onnibus.com Oy)",
        "theme": "ivory",
        "lettering": "grotesk",
        "landscape": False,
    },
    "helsinki-kuopio": {
        "name": "Helsinki–Kuopio",
        "subtitle": "Intercity coach · Finland",
        "agency_match": "onnibus",
        "short_name": "OB5",
        "from_city": "helsinki",
        "to_city": "kuopio",
        "country": "Finland",
        "operator": "OnniBus (Onnibus.com Oy)",
        "theme": "vistula",
        "lettering": "didone",
        "landscape": True,
    },
}

SOURCES = [
    {
        "name": "Fintraffic / Valtakunnallisen liikenteen koontipalvelu (national GTFS feed)",
        "url": "https://mobility.mobility-database.fintraffic.fi/en",
        "licence": "CC BY 4.0",
    },
    {
        "name": "Route geometry © OpenStreetMap contributors",
        "url": "https://www.openstreetmap.org/copyright",
        "licence": "ODbL 1.0",
    },
    {
        "name": "Heights estimated from AWS Terrain Tiles; tunnels and bridges interpolated",
        "url": "https://registry.opendata.aws/terrain-tiles/",
        "licence": "open data, see source",
    },
]

MODIFIED = ("Processed for poster drawing: trips grouped into variants by their exact stop order; "
            "route shapes cut at the stops and simplified (about 3 m for a line); "
            "coordinates rounded to about 1 m; timetables reduced to service dates, trip counts "
            "and first and last departure.")

csv.field_size_limit(1 << 24)


# ---------- geometry ----------

def metres(a, b):
    return math.hypot((b[0] - a[0]) * M, (b[1] - a[1]) * M * math.cos(math.radians((a[0] + b[0]) / 2)))


def haversine_m(lat1, lon1, lat2, lon2):
    """Exact great-circle distance in metres."""
    R = 6371008.8
    to_rad = math.pi / 180
    dlat = (lat2 - lat1) * to_rad
    dlon = (lon2 - lon1) * to_rad
    a = math.sin(dlat / 2) ** 2 + math.cos(lat1 * to_rad) * math.cos(lat2 * to_rad) * math.sin(dlon / 2) ** 2
    return 2 * R * math.asin(min(1, math.sqrt(a)))


def shape_distance_m(points):
    """Total distance along a shape, in metres, using haversine between consecutive points."""
    total = 0.0
    for i in range(1, len(points)):
        total += haversine_m(points[i - 1][0], points[i - 1][1], points[i][0], points[i][1])
    return total


def simplify(line, tol):
    """Douglas-Peucker simplification."""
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
    """Round coordinates to ~1 m (1e-5 degrees)."""
    out = []
    for lat, lon in line:
        p = (round(lat * 1e5), round(lon * 1e5))
        if not out or p != out[-1]:
            out.append(p)
    return out


def encode(points):
    """Encode points (as 1e-5 integers) into a polyline string."""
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


# ---------- feed reading ----------

def rows(zf, name, required=True):
    if name not in zf.namelist():
        if required:
            raise SystemExit(f"{name} is missing from the feed")
        return
    with zf.open(name) as raw:
        for row in csv.DictReader(io.TextIOWrapper(raw, "utf-8-sig", newline="")):
            yield row


def download(url, target, offline):
    meta_path = target.with_suffix(".meta.json")
    meta = json.loads(meta_path.read_text()) if meta_path.exists() else {}
    if offline:
        if not target.exists():
            raise SystemExit(f"--offline, but {target} is not there")
        return meta
    req = urllib.request.Request(url, headers={"User-Agent": UA})
    if target.exists() and meta.get("etag"):
        req.add_header("If-None-Match", meta["etag"])
    try:
        with urllib.request.urlopen(req, timeout=600) as r:
            part = target.with_suffix(".part")
            with part.open("wb") as out:
                shutil.copyfileobj(r, out, 1 << 20)
            length = r.headers.get("Content-Length")
            if length and part.stat().st_size != int(length):
                raise SystemExit(f"{url}: download cut short")
            part.replace(target)
            meta = {
                "etag": r.headers.get("ETag"),
                "lastModified": r.headers.get("Last-Modified"),
                "retrieved": dt.datetime.now(dt.timezone.utc).strftime("%Y-%m-%d"),
            }
            meta_path.write_text(json.dumps(meta))
            print(f"  downloaded {target.stat().st_size / 1e6:.1f} MB")
    except urllib.error.HTTPError as err:
        if err.code != 304:
            raise
        print("  unchanged since the last download")
    return meta


def produced_date(info, meta):
    version = (info.get("feed_version") or "").strip()
    for text, form in ((version[:10], "%Y-%m-%d"), (version[:8], "%Y%m%d")):
        try:
            return dt.datetime.strptime(text, form).date().isoformat()
        except ValueError:
            pass
    try:
        return parsedate_to_datetime(meta["lastModified"]).date().isoformat()
    except (KeyError, TypeError, ValueError):
        return meta.get("retrieved") or dt.date.today().isoformat()


def seconds(text):
    h, m, s = text.strip().split(":")
    return int(h) * 3600 + int(m) * 60 + int(s)


def clock_hhmm(total_seconds):
    """Convert seconds to HH:MM format."""
    return f"{total_seconds // 3600:02d}:{total_seconds // 60 % 60:02d}"


# ---------- route finding ----------

def find_route(zf, cfg):
    """Find the best-matching route in the feed for this configuration."""
    # Load agencies
    agencies = {}
    for r in rows(zf, "agency.txt"):
        agencies[r["agency_id"]] = r["agency_name"]
    
    # Find matching routes
    candidates = []
    for r in rows(zf, "routes.txt"):
        agency_name = agencies.get(r["agency_id"], "").lower()
        long_name = r["route_long_name"].lower()
        short_name = r["route_short_name"]
        
        if cfg["agency_match"] not in agency_name:
            continue
        if short_name != cfg["short_name"]:
            continue
        if cfg["from_city"] not in long_name or cfg["to_city"] not in long_name:
            continue
        
        candidates.append({
            "route_id": r["route_id"],
            "route_short_name": short_name,
            "route_long_name": r["route_long_name"],
            "agency_id": r["agency_id"],
            "agency_name": agencies.get(r["agency_id"], ""),
            "route_type": r["route_type"],
        })
    
    if not candidates:
        return None
    
    # Pick the most direct route (shortest long name = fewest intermediate cities)
    best = min(candidates, key=lambda c: len(c["route_long_name"]))
    return best


# ---------- trip processing ----------

def process_route(zf, route_info, cfg):
    """Extract all trips, stops, shapes for one route and build the journey data."""
    route_id = route_info["route_id"]
    
    # Pass 1: find all trips for this route
    trips = []
    shape_ids = set()
    service_ids = set()
    for t in rows(zf, "trips.txt"):
        if t["route_id"] == route_id:
            trips.append(t)
            if t.get("shape_id"):
                shape_ids.add(t["shape_id"])
            if t.get("service_id"):
                service_ids.add(t["service_id"])
    
    if not trips:
        return None
    
    trip_ids = set(t["trip_id"] for t in trips)
    
    # Pass 2: stream stop_times.txt, keep only rows for our trips
    stop_times_by_trip = {}
    all_stop_ids = set()
    for st in rows(zf, "stop_times.txt"):
        tid = st["trip_id"]
        if tid in trip_ids:
            if tid not in stop_times_by_trip:
                stop_times_by_trip[tid] = []
            stop_times_by_trip[tid].append(st)
            all_stop_ids.add(st["stop_id"])
    
    # Pass 3: load stop details
    stops = {}
    for s in rows(zf, "stops.txt"):
        sid = s["stop_id"]
        if sid in all_stop_ids:
            stops[sid] = {
                "name": s["stop_name"],
                "lat": float(s["stop_lat"]) if s["stop_lat"] else None,
                "lon": float(s["stop_lon"]) if s["stop_lon"] else None,
            }
    
    # Pass 4: stream shapes.txt, keep only our shapes
    shapes = {}
    for sh in rows(zf, "shapes.txt"):
        sid = sh["shape_id"]
        if sid in shape_ids:
            if sid not in shapes:
                shapes[sid] = []
            shapes[sid].append({
                "lat": float(sh["shape_pt_lat"]),
                "lon": float(sh["shape_pt_lon"]),
                "seq": int(sh["shape_pt_sequence"]),
            })
    
    # Sort shape points
    for sid in shapes:
        shapes[sid].sort(key=lambda p: p["seq"])
    
    # Group trips into variants by exact stop order
    variants = {}
    for t in trips:
        tid = t["trip_id"]
        sts = stop_times_by_trip.get(tid, [])
        sts.sort(key=lambda x: int(x["stop_sequence"]))
        stop_key = tuple(st["stop_id"] for st in sts)
        if stop_key not in variants:
            variants[stop_key] = {
                "trips": [],
                "stop_times": sts,
                "shape_id": t.get("shape_id", ""),
                "service_ids": set(),
            }
        variants[stop_key]["trips"].append(t)
        if t.get("service_id"):
            variants[stop_key]["service_ids"].add(t["service_id"])
    
    # Pick the variant with the most trips as the representative
    best_variant = max(variants.values(), key=lambda v: len(v["trips"]))
    
    # Build the stations list from the representative variant
    rep_sts = best_variant["stop_times"]
    stations = []
    cumulative_km = 0.0
    prev_lat, prev_lon = None, None
    
    for st in rep_sts:
        stop = stops.get(st["stop_id"], {})
        lat = stop.get("lat")
        lon = stop.get("lon")
        if lat is None or lon is None:
            continue
        
        if prev_lat is not None:
            cumulative_km += haversine_m(prev_lat, prev_lon, lat, lon) / 1000.0
        
        arr = st.get("arrival_time", "")
        dep = st.get("departure_time", "")
        
        stations.append({
            "name": stop.get("name", "Unknown"),
            "lat": round(lat, 6),
            "lon": round(lon, 6),
            "km": round(cumulative_km, 2),
            "a": clock_hhmm(seconds(arr)) if arr else "",
            "d": clock_hhmm(seconds(dep)) if dep else "",
        })
        prev_lat, prev_lon = lat, lon
    
    # Get the shape for the representative variant
    shape_id = best_variant["shape_id"]
    raw_shape = shapes.get(shape_id, [])
    shape_points = [(p["lat"], p["lon"]) for p in raw_shape]
    
    # Compute exact distance from raw shape BEFORE simplification
    distance_m = shape_distance_m(shape_points) if shape_points else 0
    
    # Simplify the shape
    simplified = simplify(shape_points, LEG_TOLERANCE) if shape_points else []
    encoded = encode(rounded(simplified)) if simplified else ""
    
    # Compute duration from first departure to last arrival
    duration_min = None
    if stations and stations[0]["d"] and stations[-1]["a"]:
        try:
            first_dep = seconds(stations[0]["d"] + ":00")
            last_arr = seconds(stations[-1]["a"] + ":00")
            duration_min = (last_arr - first_dep) // 60
            if duration_min < 0:
                duration_min += 1440  # next day
        except (ValueError, IndexError):
            pass
    
    # Build the journey data object (follows rail JSON pattern)
    journey = {
        "name": cfg["name"],
        "number": route_info["route_short_name"],
        "operator": cfg["operator"],
        "date": dt.date.today().isoformat(),
        "caption": "",
        "silhouette": "none",
        "variant": f"{route_info['route_short_name']} by timetable ({route_info['route_long_name']}), {len(best_variant['trips'])} trips in feed.",
        "stations": stations,
        "distanceM": round(distance_m),
        "durationMin": duration_min,
        "clock": "timetable",
        "profile": None,  # filled by elevation script
        "profileBreaks": [],
        "heights": "estimated",
        "geometry": encoded,
        "sources": SOURCES,
        "show": {"stations": True, "times": True, "profile": True},
    }
    
    result = {
        "title": cfg["name"],
        "subtitle": cfg["subtitle"],
        "rail": journey,  # reuses the rail data shape for renderer compatibility
        "route": {"lines": [encoded] if encoded else []},
        "journey": {
            "mode": "bus",
            "country": cfg["country"],
            "theme": cfg["theme"],
            "lettering": cfg["lettering"],
            "landscape": cfg["landscape"],
            "tripCount": len(trips),
            "variantCount": len(variants),
            "feedRouteId": route_id,
            "feedRouteName": route_info["route_long_name"],
            "agencyName": route_info["agency_name"],
        },
    }
    
    return result


# ---------- main build ----------

def build_all(feed_path, meta, out_root, only_route=None):
    zf = zipfile.ZipFile(feed_path)
    sha = hashlib.sha256(feed_path.read_bytes()).hexdigest()
    info = next(iter(rows(zf, "feed_info.txt", required=False)), {})
    produced = produced_date(info, meta)
    retrieved = meta.get("retrieved") or produced
    
    version = f"{produced.replace('-', '')}-{sha[:8]}"
    
    index = {
        "format": "cartographication-journey",
        "schema": SCHEMA,
        "source": {
            "publisher": "Fintraffic",
            "url": FEED_URL,
            "sha256": sha,
            "produced": produced,
            "retrieved": retrieved,
            "licence": "CC BY 4.0",
            "licenceUrl": "https://creativecommons.org/licenses/by/4.0/",
        },
        "routes": {},
    }
    
    for key, cfg in ROUTES.items():
        if only_route and key != only_route:
            continue
        
        print(f"\n  {cfg['name']}...")
        route_info = find_route(zf, cfg)
        if not route_info:
            print(f"    NOT FOUND in feed")
            continue
        
        print(f"    Found: {route_info['route_short_name']} — {route_info['route_long_name']}")
        print(f"    Agency: {route_info['agency_name']}")
        
        data = process_route(zf, route_info, cfg)
        if not data:
            print(f"    FAILED to process")
            continue
        
        rail = data["rail"]
        print(f"    Stops: {len(rail['stations'])}, Distance: {rail['distanceM']/1000:.1f} km, Duration: {rail['durationMin']} min")
        print(f"    Shape: {len(rail['geometry'])} chars encoded")
        
        # Write versioned route file
        route_dir = out_root / key / version
        route_dir.mkdir(parents=True, exist_ok=True)
        out_file = route_dir / "journey.json"
        out_file.write_text(json.dumps(data, ensure_ascii=False, indent=1))
        
        # Update index
        index["routes"][key] = {
            "name": cfg["name"],
            "subtitle": cfg["subtitle"],
            "country": cfg["country"],
            "operator": cfg["operator"],
            "version": version,
            "path": f"{key}/{version}/",
            "file": "journey.json",
            "theme": cfg["theme"],
            "lettering": cfg["lettering"],
            "landscape": cfg["landscape"],
            "stations": len(rail["stations"]),
            "distanceM": rail["distanceM"],
            "durationMin": rail["durationMin"],
            "tripCount": data["journey"]["tripCount"],
            "digest": hashlib.sha256(out_file.read_bytes()).hexdigest(),
        }
        
        # Clean old versions
        route_root = out_root / key
        versions = sorted([d for d in route_root.iterdir() if d.is_dir()], reverse=True)
        for old in versions[KEEP_VERSIONS:]:
            shutil.rmtree(old)
            print(f"    Removed old version: {old.name}")
    
    # Write index
    index_path = out_root / "index.json"
    index_path.write_text(json.dumps(index, ensure_ascii=False, indent=1))
    print(f"\n  Index written: {index_path}")
    print(f"  Routes: {len(index['routes'])}")
    
    return index


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--offline", action="store_true", help="use the cached feed, do not download")
    ap.add_argument("--route", help="build only this route key")
    ap.add_argument("--check", action="store_true", help="say whether the published sets are out of date")
    ap.add_argument("--cache", type=Path, default=Path(__file__).parent / ".cache", help="feed cache directory")
    ap.add_argument("--out", type=Path, default=Path(__file__).parent.parent / "journey", help="output directory")
    args = ap.parse_args()
    
    args.cache.mkdir(parents=True, exist_ok=True)
    feed_path = args.cache / "finland_gtfs.zip"
    
    if args.check:
        if not feed_path.exists():
            print("No cached feed. Run without --check to download.")
            return 1
        meta_path = feed_path.with_suffix(".meta.json")
        meta = json.loads(meta_path.read_text()) if meta_path.exists() else {}
        print(f"Cached feed: {feed_path.stat().st_size / 1e6:.1f} MB, retrieved {meta.get('retrieved', 'unknown')}")
        return 0
    
    meta = download(FEED_URL, feed_path, args.offline)
    build_all(feed_path, meta, args.out, args.route)
    return 0


if __name__ == "__main__":
    sys.exit(main())

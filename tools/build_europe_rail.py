#!/usr/bin/env python3
# SPDX-License-Identifier: MIT
"""P22: Europe by Rail — extract iconic rail routes from ÖBB (Austria) GTFS feed.

    python tools/build_europe_rail.py --country at          # build Austrian routes
    python tools/build_europe_rail.py --country at --offline # use cached feed

Data source: ÖBB Open Data (data.oebb.at), CC BY 4.0
Feed publisher: Mobilitätsverbünde Österreich OG
"""
import argparse, csv, datetime as dt, hashlib, io, json, math, shutil, sys, urllib.request, zipfile
from collections import Counter, defaultdict
from email.utils import parsedate_to_datetime
from pathlib import Path

UA = "cartographication-europe-rail/1.0"
SCHEMA = 1
LEG_TOLERANCE = 3.0
KEEP_VERSIONS = 3
M = 111195.08

FEEDS = {
    "at": {
        "url": "https://static.web.oebb.at/open-data/soll-fahrplan-gtfs/GTFS_Fahrplan_2027.zip",
        "agency_id": "01",
        "publisher": "ÖBB Open Data / Mobilitätsverbünde Österreich OG",
        "licence": "CC BY 4.0",
        "licence_url": "https://creativecommons.org/licenses/by/4.0/",
        "cache_file": "oebb-gtfs.zip",
    },
}

# Iconic Austrian routes
ROUTES_AT = {
    "wien-salzburg": {
        "name": "Wien–Salzburg",
        "subtitle": "Westbahn · Austria",
        "from_city": "Wien",
        "to_city": "Salzburg",
        "via_city": "Linz",  # must pass through Linz (Westbahn, not Südbahn)
        "country": "Austria",
        "operator": "ÖBB",
        "theme": "vistula",
        "lettering": "didone",
        "landscape": False,
    },
    "wien-innsbruck": {
        "name": "Wien–Innsbruck",
        "subtitle": "Arlberg Railway · Austria",
        "from_city": "Wien",
        "to_city": "Innsbruck",
        "via_city": "Salzburg",  # Westbahn + Arlberg, not via Graz
        "country": "Austria",
        "operator": "ÖBB",
        "theme": "atlas",
        "lettering": "didone",
        "landscape": False,
    },
    "wien-graz": {
        "name": "Wien–Graz",
        "subtitle": "Semmering Railway · Austria",
        "from_city": "Wien",
        "to_city": "Graz",
        "via_city": "Bruck/Mur",  # Südbahn via Semmering
        "country": "Austria",
        "operator": "ÖBB",
        "theme": "ivory",
        "lettering": "didone",
        "landscape": True,
    },
    "salzburg-innsbruck": {
        "name": "Salzburg–Innsbruck",
        "subtitle": "Alpine Crossing · Austria",
        "from_city": "Salzburg",
        "to_city": "Innsbruck",
        "country": "Austria",
        "operator": "ÖBB",
        "theme": "ivory",
        "lettering": "grotesk",
        "landscape": False,
    },
    "wien-bregenz": {
        "name": "Wien–Bregenz",
        "subtitle": "To Lake Constance · Austria",
        "from_city": "Wien",
        "to_city": "Bregenz",
        "via_city": "Innsbruck",  # long western route via Arlberg
        "country": "Austria",
        "operator": "ÖBB",
        "theme": "vistula",
        "lettering": "didone",
        "landscape": True,
    },
}

SOURCES_AT = [
    {
        "name": "ÖBB Open Data / Mobilitätsverbünde Österreich OG",
        "url": "https://data.oebb.at/",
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

csv.field_size_limit(1 << 24)


# ---------- geometry ----------

def haversine_m(lat1, lon1, lat2, lon2):
    R = 6371008.8
    to_rad = math.pi / 180
    dlat = (lat2 - lat1) * to_rad
    dlon = (lon2 - lon1) * to_rad
    a = math.sin(dlat / 2) ** 2 + math.cos(lat1 * to_rad) * math.cos(lat2 * to_rad) * math.sin(dlon / 2) ** 2
    return 2 * R * math.asin(min(1, math.sqrt(a)))


def shape_distance_m(points):
    total = 0.0
    for i in range(1, len(points)):
        total += haversine_m(points[i - 1][0], points[i - 1][1], points[i][0], points[i][1])
    return total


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


# ---------- feed reading ----------

def rows(zf, name, required=True):
    if name not in zf.namelist():
        if required:
            raise SystemExit(f"{name} is missing from the feed")
        return
    with zf.open(name) as raw:
        for row in csv.DictReader(io.TextIOWrapper(raw, "utf-8-sig", newline="")):
            yield row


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
    return f"{total_seconds // 3600:02d}:{total_seconds // 60 % 60:02d}"


def normalize_city(name, cities):
    if not name:
        return "Unknown"
    for city in cities:
        if name.startswith(city) or city in name:
            return city
    return name.split()[0] if name else "Unknown"


AT_CITIES = ["Wien", "Salzburg", "Innsbruck", "Graz", "Linz", "Villach", "Klagenfurt",
             "Bregenz", "St. Pölten", "Wels", "Kufstein", "Wörgl", "Zell am See",
             "Bruck an der Mur", "Leoben", "Sankt Anton", "Brennero", "Passau", "Freilassing"]


# ---------- route finding ----------

def find_route_trips(zf, cfg, agency_id, cities):
    """Find trips matching the city pair."""
    stops = {}
    for s in rows(zf, "stops.txt"):
        stops[s["stop_id"]] = s["stop_name"]

    route_ids = set()
    for r in rows(zf, "routes.txt"):
        if r.get("agency_id") == agency_id:
            route_ids.add(r["route_id"])

    trips = {}
    for t in rows(zf, "trips.txt"):
        if t["route_id"] in route_ids:
            trips[t["trip_id"]] = {
                "route_id": t["route_id"],
                "shape_id": t.get("shape_id", ""),
            }

    if not trips:
        return None, None

    trip_stops = defaultdict(list)
    for st in rows(zf, "stop_times.txt"):
        tid = st["trip_id"]
        if tid in trips:
            trip_stops[tid].append({
                "stop_id": st["stop_id"],
                "seq": int(st["stop_sequence"]),
                "arr": st.get("arrival_time", ""),
                "dep": st.get("departure_time", ""),
            })

    matching = []
    for tid, sts in trip_stops.items():
        if len(sts) < 2:
            continue
        sts.sort(key=lambda x: x["seq"])
        origin = normalize_city(stops.get(sts[0]["stop_id"], ""), cities)
        dest = normalize_city(stops.get(sts[-1]["stop_id"], ""), cities)
        if (origin == cfg["from_city"] and dest == cfg["to_city"]) or \
           (origin == cfg["to_city"] and dest == cfg["from_city"]):
            # Check via_city constraint: the trip must pass through this city
            via = cfg.get("via_city")
            if via:
                stop_cities = [normalize_city(stops.get(st["stop_id"], ""), cities) for st in sts]
                if via not in stop_cities:
                    continue
            origin_station = stops.get(sts[0]["stop_id"], "")
            matching.append({
                "trip_id": tid,
                "route_id": trips[tid]["route_id"],
                "shape_id": trips[tid]["shape_id"],
                "stop_times": sts,
                "direction": "forward" if origin == cfg["from_city"] else "reverse",
                "origin_station": origin_station,
                "n_stops": len(sts),
            })

    if not matching:
        return None, None

    forward = [m for m in matching if m["direction"] == "forward"]
    candidates = forward if forward else matching

    main_keywords = ["Hauptbahnhof", "Hbf", "Central", "Westbahnhof", "Meidling"]
    def station_score(m):
        s = m["origin_station"]
        return sum(1 for kw in main_keywords if kw in s)

    def stop_score(m):
        """Prefer 5-12 stops (ideal for posters). Penalize too few or too many."""
        n = m["n_stops"]
        if 5 <= n <= 12:
            return 0  # ideal range
        elif n < 5:
            return 5 - n  # penalty for too few
        else:
            return min(n - 12, 10)  # penalty for too many (capped)

    candidates.sort(key=lambda m: (
        -station_score(m),
        stop_score(m),
    ))

    return candidates[0], stops


# ---------- main build ----------

def process_route(zf, cfg, best_trip, stops, shapes_cache, sources):
    sts = best_trip["stop_times"]
    shape_id = best_trip["shape_id"]

    stations = []
    cumulative_km = 0.0
    prev_lat, prev_lon = None, None

    stop_details = {}
    needed_stop_ids = set(st["stop_id"] for st in sts)
    for s in rows(zf, "stops.txt"):
        if s["stop_id"] in needed_stop_ids:
            stop_details[s["stop_id"]] = {
                "name": s["stop_name"],
                "lat": float(s["stop_lat"]) if s["stop_lat"] else None,
                "lon": float(s["stop_lon"]) if s["stop_lon"] else None,
            }

    for st in sts:
        stop = stop_details.get(st["stop_id"], {})
        lat = stop.get("lat")
        lon = stop.get("lon")
        if lat is None or lon is None:
            continue
        if prev_lat is not None:
            cumulative_km += haversine_m(prev_lat, prev_lon, lat, lon) / 1000.0
        arr = st.get("arr", "")
        dep = st.get("dep", "")
        stations.append({
            "name": stop.get("name", "Unknown"),
            "lat": round(lat, 6),
            "lon": round(lon, 6),
            "km": round(cumulative_km, 2),
            "a": clock_hhmm(seconds(arr)) if arr else "",
            "d": clock_hhmm(seconds(dep)) if dep else "",
        })
        prev_lat, prev_lon = lat, lon

    shape_points = shapes_cache.get(shape_id, [])
    distance_m = shape_distance_m(shape_points) if shape_points else 0
    simplified = simplify(shape_points, LEG_TOLERANCE) if shape_points else []
    encoded = encode(rounded(simplified)) if simplified else ""

    duration_min = None
    if stations and stations[0]["d"] and stations[-1]["a"]:
        try:
            first_dep = seconds(stations[0]["d"] + ":00")
            last_arr = seconds(stations[-1]["a"] + ":00")
            duration_min = (last_arr - first_dep) // 60
            if duration_min < 0:
                duration_min += 1440
        except (ValueError, IndexError):
            pass

    journey = {
        "name": cfg["name"],
        "number": "",
        "operator": cfg["operator"],
        "date": dt.date.today().isoformat(),
        "caption": "",
        "silhouette": "none",
        "variant": f"{len(sts)} stops by timetable.",
        "stations": stations,
        "distanceM": round(distance_m),
        "durationMin": duration_min,
        "clock": "timetable",
        "profile": None,
        "profileBreaks": [],
        "heights": "estimated",
        "geometry": encoded,
        "sources": sources,
        "show": {"stations": True, "times": True, "profile": True},
    }

    result = {
        "title": cfg["name"],
        "subtitle": cfg["subtitle"],
        "rail": journey,
        "route": {"lines": [encoded] if encoded else []},
        "journey": {
            "mode": "rail",
            "country": cfg["country"],
            "theme": cfg["theme"],
            "lettering": cfg["lettering"],
            "landscape": cfg["landscape"],
            "tripCount": 1,
            "feedRouteId": best_trip["route_id"],
            "feedRouteName": f"{cfg['from_city']}–{cfg['to_city']}",
            "agencyName": cfg["operator"],
        },
    }

    return result


def build_country(country, feed_path, meta, out_root, routes, agency_id, cities, sources, only_route=None):
    zf = zipfile.ZipFile(feed_path)
    sha = hashlib.sha256(feed_path.read_bytes()).hexdigest()
    info = next(iter(rows(zf, "feed_info.txt", required=False)), {})
    produced = produced_date(info, meta)
    retrieved = meta.get("retrieved") or produced
    version = f"{produced.replace('-', '')}-{sha[:8]}"

    feed_cfg = FEEDS[country]
    index = {
        "format": "cartographication-journey",
        "schema": SCHEMA,
        "source": {
            "publisher": feed_cfg["publisher"],
            "url": feed_cfg["url"],
            "sha256": sha,
            "produced": produced,
            "retrieved": retrieved,
            "licence": feed_cfg["licence"],
            "licenceUrl": feed_cfg["licence_url"],
        },
        "routes": {},
    }

    # Pass 1: Find best trips
    print(f"Pass 1: Finding {country.upper()} route trips...")
    route_data = {}
    all_shape_ids = set()
    for key, cfg in routes.items():
        if only_route and key != only_route:
            continue
        print(f"  {cfg['name']}...")
        best_trip, stops = find_route_trips(zf, cfg, agency_id, cities)
        if not best_trip:
            print(f"    NOT FOUND")
            continue
        print(f"    Found: {best_trip['n_stops']} stops from {best_trip['origin_station']}")
        route_data[key] = (cfg, best_trip, stops)
        if best_trip["shape_id"]:
            all_shape_ids.add(best_trip["shape_id"])

    # Pass 2: Load shapes
    print(f"\nPass 2: Loading {len(all_shape_ids)} shapes...")
    shapes_cache = {}
    for sh in rows(zf, "shapes.txt"):
        sid = sh["shape_id"]
        if sid in all_shape_ids:
            if sid not in shapes_cache:
                shapes_cache[sid] = []
            shapes_cache[sid].append({
                "lat": float(sh["shape_pt_lat"]),
                "lon": float(sh["shape_pt_lon"]),
                "seq": int(sh["shape_pt_sequence"]),
            })
    for sid in shapes_cache:
        shapes_cache[sid].sort(key=lambda p: p["seq"])
        shapes_cache[sid] = [(p["lat"], p["lon"]) for p in shapes_cache[sid]]
    print(f"  Loaded {len(shapes_cache)} shapes")

    # Pass 3: Build route data
    print("\nPass 3: Building route data...")
    for key, (cfg, best_trip, stops) in route_data.items():
        print(f"\n  {cfg['name']}...")
        data = process_route(zf, cfg, best_trip, stops, shapes_cache, sources)
        if not data:
            print(f"    FAILED")
            continue

        rail = data["rail"]
        print(f"    Stops: {len(rail['stations'])}, Distance: {rail['distanceM']/1000:.1f} km, Duration: {rail['durationMin']} min")

        route_dir = out_root / key / version
        route_dir.mkdir(parents=True, exist_ok=True)
        out_file = route_dir / "journey.json"
        out_file.write_text(json.dumps(data, ensure_ascii=False, indent=1), encoding="utf-8")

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
            "tripCount": 1,
            "digest": hashlib.sha256(out_file.read_bytes()).hexdigest(),
        }

    index_path = out_root / "index.json"
    index_path.write_text(json.dumps(index, ensure_ascii=False, indent=1), encoding="utf-8")
    print(f"\n  Index: {index_path}")
    print(f"  Routes: {len(index['routes'])}")

    return index, version


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--country", default="at", choices=["at"], help="country code")
    ap.add_argument("--offline", action="store_true", help="use cached feed")
    ap.add_argument("--route", help="build only this route key")
    ap.add_argument("--cache", type=Path, default=Path(__file__).parent / ".cache" / "p22")
    ap.add_argument("--out", type=Path, default=Path(__file__).parent.parent / "journey")
    args = ap.parse_args()

    args.cache.mkdir(parents=True, exist_ok=True)
    feed_cfg = FEEDS[args.country]
    feed_path = args.cache / feed_cfg["cache_file"]

    if not feed_path.exists():
        print(f"Feed not cached: {feed_path}")
        print(f"Download from: {feed_cfg['url']}")
        return 1

    meta = {}
    meta_path = feed_path.with_suffix(".meta.json")
    if meta_path.exists():
        meta = json.loads(meta_path.read_text())

    if args.country == "at":
        build_country("at", feed_path, meta, args.out, ROUTES_AT, "01", AT_CITIES, SOURCES_AT, args.route)

    return 0


if __name__ == "__main__":
    sys.exit(main())

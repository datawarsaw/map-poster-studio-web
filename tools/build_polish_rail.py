#!/usr/bin/env python3
# SPDX-License-Identifier: MIT
"""P21: Poland by Rail — extract PKP Intercity routes from the Polish Trains GTFS feed
(mkuran.pl / kasznia.net, CC BY 4.0 + PKP PLK public sector data terms).

    python tools/build_polish_rail.py                 # download + rebuild all routes
    python tools/build_polish_rail.py --offline       # use cached feed
    python tools/build_polish_rail.py --route warszawa-krakow

Data source: PKP PLK Open Data via mkuran.pl PolishTrainsGTFS conversion.
License: CC BY 4.0 (feed) + PKP PLK public sector information re-use terms.
Attribution: Data: PKP Polskie Linie Kolejowe S.A. | GTFS: Mikołaj Kuranowski (mkuran.pl)
"""
import argparse, csv, datetime as dt, hashlib, io, json, math, shutil, sys, urllib.request, zipfile
from collections import Counter, defaultdict
from email.utils import parsedate_to_datetime
from pathlib import Path

UA = "cartographication-polish-rail/1.0"
SCHEMA = 1
LEG_TOLERANCE = 3.0
KEEP_VERSIONS = 3
M = 111195.08

FEED_URL = "https://gtfs.kasznia.net/static/polish-trains.zip"

# The 5 PKP Intercity routes selected for P21. Each entry identifies trips by
# origin/destination city pair and preferred route category.
ROUTES = {
    "warszawa-krakow": {
        "name": "Warszawa–Kraków",
        "subtitle": "InterCity · Poland",
        "from_city": "Warszawa",
        "to_city": "Kraków",
        "route_types": ["IC_IC", "IC_EIP", "IC_EIC"],  # prefer IC (more stops, Centralna)
        "country": "Poland",
        "operator": "PKP Intercity",
        "theme": "vistula",
        "lettering": "didone",
        "landscape": False,
    },
    "warszawa-wroclaw": {
        "name": "Warszawa–Wrocław",
        "subtitle": "Express InterCity · Poland",
        "from_city": "Warszawa",
        "to_city": "Wrocław",
        "route_types": ["IC_EIC", "IC_IC"],
        "country": "Poland",
        "operator": "PKP Intercity",
        "theme": "ivory",
        "lettering": "didone",
        "landscape": True,
    },
    "krakow-gdynia": {
        "name": "Kraków–Gdynia",
        "subtitle": "InterCity · Poland",
        "from_city": "Kraków",
        "to_city": "Gdynia",
        "route_types": ["IC_IC", "IC_TLK", "IC_EIP"],
        "country": "Poland",
        "operator": "PKP Intercity",
        "theme": "atlas",
        "lettering": "didone",
        "landscape": False,
    },
    "warszawa-szczecin": {
        "name": "Warszawa–Szczecin",
        "subtitle": "Express InterCity · Poland",
        "from_city": "Warszawa",
        "to_city": "Szczecin",
        "route_types": ["IC_EIC", "IC_EIP", "IC_IC"],
        "country": "Poland",
        "operator": "PKP Intercity",
        "theme": "ivory",
        "lettering": "grotesk",
        "landscape": False,
    },
    "gdynia-zakopane": {
        "name": "Gdynia–Zakopane",
        "subtitle": "Coast to Tatras · Poland",
        "from_city": "Gdynia",
        "to_city": "Zakopane",
        "route_types": ["IC_TLK", "IC_IC"],
        "country": "Poland",
        "operator": "PKP Intercity",
        "theme": "vistula",
        "lettering": "didone",
        "landscape": True,
    },
}

SOURCES = [
    {
        "name": "Data: PKP Polskie Linie Kolejowe S.A. (Open Railway Data)",
        "url": "https://www.plk-sa.pl/klienci-i-kontrahenci/api-otwarte-dane",
        "licence": "Public sector information re-use terms",
    },
    {
        "name": "GTFS conversion: Mikołaj Kuranowski (mkuran.pl)",
        "url": "https://mkuran.pl/gtfs/",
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


# ---------- geometry (same as build_journey_data.py) ----------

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
    return f"{total_seconds // 3600:02d}:{total_seconds // 60 % 60:02d}"


def normalize_city(name):
    """Extract city name from a Polish station name."""
    if not name:
        return "Unknown"
    for city in ["Warszawa", "Kraków", "Gdańsk", "Gdynia", "Wrocław", "Poznań", "Łódź",
                  "Katowice", "Lublin", "Białystok", "Szczecin", "Bydgoszcz", "Toruń",
                  "Rzeszów", "Kielce", "Olsztyn", "Zakopane", "Sopot", "Kołobrzeg",
                  "Bielsko-Biała", "Przemyśl", "Terespol", "Krynica-Zdrój"]:
        if name.startswith(city):
            return city
    return name.split()[0] if name else "Unknown"


# ---------- route finding ----------

def find_route_trips(zf, cfg):
    """Find trips matching the city pair and preferred route types."""
    # Load stops
    stops = {}
    for s in rows(zf, "stops.txt"):
        stops[s["stop_id"]] = s["stop_name"]

    # Load IC trips
    ic_trips = {}
    for t in rows(zf, "trips.txt"):
        if t["route_id"] in cfg["route_types"]:
            ic_trips[t["trip_id"]] = {
                "route_id": t["route_id"],
                "shape_id": t.get("shape_id", ""),
                "service_id": t.get("service_id", ""),
            }

    if not ic_trips:
        return None, None, None

    # Stream stop_times to find matching trips
    trip_stops = defaultdict(list)
    for st in rows(zf, "stop_times.txt"):
        tid = st["trip_id"]
        if tid in ic_trips:
            trip_stops[tid].append({
                "stop_id": st["stop_id"],
                "seq": int(st["stop_sequence"]),
                "arr": st.get("arrival_time", ""),
                "dep": st.get("departure_time", ""),
            })

    # Find trips matching the city pair (in either direction)
    matching = []
    for tid, sts in trip_stops.items():
        if len(sts) < 2:
            continue
        sts.sort(key=lambda x: x["seq"])
        origin = normalize_city(stops.get(sts[0]["stop_id"], ""))
        dest = normalize_city(stops.get(sts[-1]["stop_id"], ""))
        # Match in either direction
        if (origin == cfg["from_city"] and dest == cfg["to_city"]) or \
           (origin == cfg["to_city"] and dest == cfg["from_city"]):
            origin_station = stops.get(sts[0]["stop_id"], "")
            matching.append({
                "trip_id": tid,
                "route_id": ic_trips[tid]["route_id"],
                "shape_id": ic_trips[tid]["shape_id"],
                "stop_times": sts,
                "direction": "forward" if origin == cfg["from_city"] else "reverse",
                "origin_station": origin_station,
                "n_stops": len(sts),
            })

    if not matching:
        return None, None, None

    # Prefer trips in the configured direction
    forward = [m for m in matching if m["direction"] == "forward"]
    candidates = forward if forward else matching

    # Prefer main stations (Centralna, Główny, Wschodnia, Główna)
    main_station_keywords = ["Centralna", "Główny", "Główna", "Wschodnia", "Główny"]
    def station_score(m):
        s = m["origin_station"]
        return sum(1 for kw in main_station_keywords if kw in s)

    # Sort by: route type preference, then main station, then stop count (more=better for posters)
    type_order = {rt: i for i, rt in enumerate(cfg["route_types"])}
    candidates.sort(key=lambda m: (
        type_order.get(m["route_id"], 99),       # route type preference first
        -station_score(m),                         # then main station
        -min(m["n_stops"], 15),                    # then more stops (capped at 15)
    ))

    best = candidates[0]
    return best, stops, ic_trips


# ---------- main build ----------

def process_route(zf, cfg, best_trip, stops, shapes_cache):
    """Build journey data from the best matching trip."""
    sts = best_trip["stop_times"]
    shape_id = best_trip["shape_id"]

    # Build stations list
    stations = []
    cumulative_km = 0.0
    prev_lat, prev_lon = None, None

    # Load stop details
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

    # Load shape geometry from cache
    shape_points = shapes_cache.get(shape_id, [])

    distance_m = shape_distance_m(shape_points) if shape_points else 0
    simplified = simplify(shape_points, LEG_TOLERANCE) if shape_points else []
    encoded = encode(rounded(simplified)) if simplified else ""

    # Compute duration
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

    # Map route_id to display name
    route_names = {
        "IC_EIP": "EIP",
        "IC_EIC": "EIC",
        "IC_IC": "IC",
        "IC_TLK": "TLK",
        "IC_MP": "MP",
    }
    number = route_names.get(best_trip["route_id"], best_trip["route_id"])

    journey = {
        "name": cfg["name"],
        "number": number,
        "operator": cfg["operator"],
        "date": dt.date.today().isoformat(),
        "caption": "",
        "silhouette": "none",
        "variant": f"{number} by timetable, {len(sts)} stops.",
        "stations": stations,
        "distanceM": round(distance_m),
        "durationMin": duration_min,
        "clock": "timetable",
        "profile": None,
        "profileBreaks": [],
        "heights": "estimated",
        "geometry": encoded,
        "sources": SOURCES,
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
            "publisher": "PKP PLK / mkuran.pl",
            "url": FEED_URL,
            "sha256": sha,
            "produced": produced,
            "retrieved": retrieved,
            "licence": "CC BY 4.0 + PKP PLK public sector terms",
            "licenceUrl": "https://creativecommons.org/licenses/by/4.0/",
        },
        "routes": {},
    }

    # Pass 1: Find best trips for all routes and collect shape IDs
    print("Pass 1: Finding route trips...")
    route_data = {}
    all_shape_ids = set()
    for key, cfg in ROUTES.items():
        if only_route and key != only_route:
            continue
        print(f"  {cfg['name']}...")
        best_trip, stops, _ = find_route_trips(zf, cfg)
        if not best_trip:
            print(f"    NOT FOUND in feed")
            continue
        print(f"    Found: {best_trip['route_id']} — {len(best_trip['stop_times'])} stops")
        route_data[key] = (cfg, best_trip, stops)
        if best_trip["shape_id"]:
            all_shape_ids.add(best_trip["shape_id"])

    # Pass 2: Load all needed shapes in one pass
    print(f"\nPass 2: Loading {len(all_shape_ids)} shapes from shapes.txt (666 MB)...")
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
    # Sort and convert to point lists
    for sid in shapes_cache:
        shapes_cache[sid].sort(key=lambda p: p["seq"])
        shapes_cache[sid] = [(p["lat"], p["lon"]) for p in shapes_cache[sid]]
    print(f"  Loaded {len(shapes_cache)} shapes")

    # Pass 3: Build route data
    print("\nPass 3: Building route data...")
    for key, (cfg, best_trip, stops) in route_data.items():
        print(f"\n  {cfg['name']}...")
        data = process_route(zf, cfg, best_trip, stops, shapes_cache)
        if not data:
            print(f"    FAILED to process")
            continue

        rail = data["rail"]
        print(f"    Stops: {len(rail['stations'])}, Distance: {rail['distanceM']/1000:.1f} km, Duration: {rail['durationMin']} min")
        print(f"    Shape: {len(rail['geometry'])} chars encoded")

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

        route_root = out_root / key
        versions = sorted([d for d in route_root.iterdir() if d.is_dir()], reverse=True)
        for old in versions[KEEP_VERSIONS:]:
            shutil.rmtree(old)
            print(f"    Removed old version: {old.name}")

    index_path = out_root / "index.json"
    index_path.write_text(json.dumps(index, ensure_ascii=False, indent=1), encoding="utf-8")
    print(f"\n  Index written: {index_path}")
    print(f"  Routes: {len(index['routes'])}")

    return index


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--offline", action="store_true", help="use the cached feed")
    ap.add_argument("--route", help="build only this route key")
    ap.add_argument("--cache", type=Path, default=Path(__file__).parent / ".cache" / "p21", help="feed cache directory")
    ap.add_argument("--out", type=Path, default=Path(__file__).parent.parent / "journey-pl", help="output directory")
    args = ap.parse_args()

    args.cache.mkdir(parents=True, exist_ok=True)
    feed_path = args.cache / "polish-trains.zip"

    meta = download(FEED_URL, feed_path, args.offline)
    build_all(feed_path, meta, args.out, args.route)
    return 0


if __name__ == "__main__":
    sys.exit(main())

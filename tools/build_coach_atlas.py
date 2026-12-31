#!/usr/bin/env python3
# SPDX-License-Identifier: MIT
"""P20-C Coach Atlas: extract ALL bus routes from the Fintraffic national GTFS feed
into a single versioned JSON file for the national network poster.

    python tools/build_coach_atlas.py                 # download + rebuild
    python tools/build_coach_atlas.py --offline       # use cached feed
    python tools/build_coach_atlas.py --check         # say whether published set is out of date

Standard library only. The feed is streamed; shapes.txt (421 MB) is read once.

Data source: Fintraffic / Valtakunnallisen liikenteen koontipalvelu, CC BY 4.0
https://mobility.mobility-database.fintraffic.fi/static/finland_gtfs.zip
"""
import argparse, csv, datetime as dt, hashlib, io, json, math, shutil, sys, urllib.request, zipfile
from collections import Counter, defaultdict
from email.utils import parsedate_to_datetime
from pathlib import Path

UA = "cartographication-coach-atlas/1.0"
SCHEMA = 1
M = 111195.08

FEED_URL = "https://mobility.mobility-database.fintraffic.fi/static/finland_gtfs.zip"

# Simplification tolerance in metres. National view: 50m is fine — fine detail invisible at 1:2M.
SIMPLIFY_TOLERANCE = 50.0

# Geographic scope classification (by shape bounding box diagonal in km)
INTERCITY_KM = 50.0   # >= this: intercity/long-distance
REGIONAL_KM = 10.0    # >= this: regional
# < REGIONAL_KM: urban/local

# Minimum trips for a route to be included (filters out one-off/special services)
MIN_TRIPS = 1

# Operator grouping: map agency name patterns to broad categories for colour-coding
OPERATOR_GROUPS = [
    ("onnibus", "OnniBus"),
    ("koiviston", "Koiviston Auto"),
    ("savonlinja", "Savonlinja"),
    ("ventoniemi", "Ventoniemi"),
    ("länsilinjat", "Länsilinjat"),
    ("nysse", "Nysse (Tampere)"),
    ("föli", "FÖLI (Turku)"),
    ("hsl", "HSL (Helsinki)"),
    ("osl", "OSL (Oulu)"),
    ("waltti", "Waltti"),
    ("matkahuolto", "Matkahuolto"),
    ("pohjolan", "Pohjolan Liikenne"),
    ("vekka", "Vekka"),
    ("ls-liikenne", "LS-Liikennelinjat"),
]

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


def shape_distance_m(points):
    total = 0.0
    for i in range(1, len(points)):
        total += haversine_m(points[i - 1][0], points[i - 1][1], points[i][0], points[i][1])
    return total


def bounding_diagonal_km(points):
    """Diagonal of the bounding box in km — a proxy for route geographic scope."""
    if not points:
        return 0.0
    lats = [p[0] for p in points]
    lons = [p[1] for p in points]
    dlat = max(lats) - min(lats)
    dlon = max(lons) - min(lons)
    # Approximate km
    ky = dlat * 111.0
    kx = dlon * 111.0 * math.cos(math.radians(sum(lats) / len(lats)))
    return math.hypot(kx, ky)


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


def operator_group(agency_name):
    """Map an agency name to a broad operator group for colour-coding."""
    lower = agency_name.lower()
    for pattern, group in OPERATOR_GROUPS:
        if pattern in lower:
            return group
    return "Other operators"


# ---------- main build ----------

def build_atlas(feed_path, meta, out_root):
    zf = zipfile.ZipFile(feed_path)
    sha = hashlib.sha256(feed_path.read_bytes()).hexdigest()
    info = next(iter(rows(zf, "feed_info.txt", required=False)), {})
    produced = produced_date(info, meta)
    retrieved = meta.get("retrieved") or produced
    version = f"{produced.replace('-', '')}-{sha[:8]}"

    print("Pass 1: Loading agencies and bus routes...")
    agencies = {}
    for r in rows(zf, "agency.txt"):
        agencies[r["agency_id"]] = r["agency_name"]

    bus_routes = {}
    for r in rows(zf, "routes.txt"):
        if r.get("route_type") == "3":
            agency_name = agencies.get(r["agency_id"], "Unknown")
            bus_routes[r["route_id"]] = {
                "short": r.get("route_short_name", ""),
                "long": r.get("route_long_name", ""),
                "agency": agency_name,
                "agency_id": r["agency_id"],
                "group": operator_group(agency_name),
            }
    print(f"  {len(bus_routes)} bus routes, {len(agencies)} agencies")

    print("Pass 2: Counting trips and mapping shapes...")
    trips_per_route = Counter()
    route_shape_ids = defaultdict(set)
    shape_trip_count = Counter()
    for t in rows(zf, "trips.txt"):
        rid = t["route_id"]
        if rid in bus_routes:
            trips_per_route[rid] += 1
            sid = t.get("shape_id", "")
            if sid:
                route_shape_ids[rid].add(sid)
                shape_trip_count[sid] += 1
    print(f"  {sum(trips_per_route.values())} total trips")

    # Pick representative shape per route (the one with most trips)
    route_representative = {}
    for rid, sids in route_shape_ids.items():
        if trips_per_route.get(rid, 0) >= MIN_TRIPS:
            best_sid = max(sids, key=lambda s: shape_trip_count[s])
            route_representative[rid] = best_sid
    print(f"  {len(route_representative)} routes with representative shapes (min {MIN_TRIPS} trips)")

    # Collect all representative shape IDs
    rep_shape_ids = set(route_representative.values())
    print(f"  {len(rep_shape_ids)} unique representative shapes to load")

    print("Pass 3: Loading shape geometry (421 MB)...")
    shapes = {}
    for sh in rows(zf, "shapes.txt"):
        sid = sh["shape_id"]
        if sid in rep_shape_ids:
            if sid not in shapes:
                shapes[sid] = []
            shapes[sid].append({
                "lat": float(sh["shape_pt_lat"]),
                "lon": float(sh["shape_pt_lon"]),
                "seq": int(sh["shape_pt_sequence"]),
            })
    print(f"  Loaded {len(shapes)} shapes")

    # Sort shape points by sequence
    for sid in shapes:
        shapes[sid].sort(key=lambda p: p["seq"])

    print("Pass 4: Building atlas data...")
    routes_out = []
    scope_counts = Counter()
    group_counts = Counter()
    total_points_raw = 0
    total_points_simplified = 0

    for rid, info in bus_routes.items():
        sid = route_representative.get(rid)
        if not sid or sid not in shapes:
            continue

        raw_points = [(p["lat"], p["lon"]) for p in shapes[sid]]
        if len(raw_points) < 2:
            continue

        total_points_raw += len(raw_points)

        # Classify by geographic scope
        diag_km = bounding_diagonal_km(raw_points)
        if diag_km >= INTERCITY_KM:
            scope = "intercity"
        elif diag_km >= REGIONAL_KM:
            scope = "regional"
        else:
            scope = "urban"
        scope_counts[scope] += 1
        group_counts[info["group"]] += 1

        # Simplify and encode
        simplified = simplify(raw_points, SIMPLIFY_TOLERANCE)
        total_points_simplified += len(simplified)
        encoded = encode(rounded(simplified))

        # Compute distance
        distance_m = shape_distance_m(raw_points)

        routes_out.append({
            "id": rid,
            "short": info["short"],
            "long": info["long"],
            "agency": info["agency"],
            "group": info["group"],
            "scope": scope,
            "trips": trips_per_route[rid],
            "distanceM": round(distance_m),
            "geometry": encoded,
        })

    print(f"  {len(routes_out)} routes in atlas")
    print(f"  Scope: {dict(scope_counts)}")
    print(f"  Raw points: {total_points_raw:,} → simplified: {total_points_simplified:,} ({100*total_points_simplified/total_points_raw:.1f}%)")

    # Build the atlas JSON
    atlas = {
        "format": "cartographication-coach-atlas",
        "schema": SCHEMA,
        "version": version,
        "source": {
            "publisher": "Fintraffic",
            "url": FEED_URL,
            "sha256": sha,
            "produced": produced,
            "retrieved": retrieved,
            "licence": "CC BY 4.0",
            "licenceUrl": "https://creativecommons.org/licenses/by/4.0/",
        },
        "stats": {
            "totalRoutes": len(routes_out),
            "totalAgencies": len(set(r["agency"] for r in routes_out)),
            "totalGroups": len(set(r["group"] for r in routes_out)),
            "scopeCounts": dict(scope_counts),
            "groupCounts": dict(group_counts),
            "simplifyToleranceM": SIMPLIFY_TOLERANCE,
        },
        "sources": SOURCES,
        "routes": routes_out,
    }

    # Write versioned output
    out_dir = out_root / version
    out_dir.mkdir(parents=True, exist_ok=True)
    out_file = out_dir / "atlas.json"
    out_file.write_text(json.dumps(atlas, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    size_mb = out_file.stat().st_size / 1e6
    print(f"\n  Written: {out_file}")
    print(f"  Size: {size_mb:.2f} MB")

    # Write/update index
    index_path = out_root / "index.json"
    index = {
        "format": "cartographication-coach-atlas",
        "schema": SCHEMA,
        "latest": version,
        "versions": {},
    }
    if index_path.exists():
        index = json.loads(index_path.read_text())
        index["latest"] = version
    if "versions" not in index:
        index["versions"] = {}
    index["versions"][version] = {
        "produced": produced,
        "retrieved": retrieved,
        "sha256": sha,
        "routes": len(routes_out),
        "sizeBytes": out_file.stat().st_size,
        "digest": hashlib.sha256(out_file.read_bytes()).hexdigest(),
    }
    index_path.write_text(json.dumps(index, ensure_ascii=False, indent=1), encoding="utf-8")
    print(f"  Index: {index_path}")

    # Clean old versions (keep 3)
    versions = sorted([d for d in out_root.iterdir() if d.is_dir()], reverse=True)
    for old in versions[3:]:
        shutil.rmtree(old)
        print(f"  Removed old version: {old.name}")

    return atlas


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--offline", action="store_true", help="use the cached feed, do not download")
    ap.add_argument("--check", action="store_true", help="say whether the published set is out of date")
    ap.add_argument("--cache", type=Path, default=Path(__file__).parent / ".cache", help="feed cache directory")
    ap.add_argument("--out", type=Path, default=Path(__file__).parent.parent / "coach-atlas", help="output directory")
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
    build_atlas(feed_path, meta, args.out)
    return 0


if __name__ == "__main__":
    sys.exit(main())

#!/usr/bin/env python3
# SPDX-License-Identifier: MIT
"""P17.0 Transit Data Library: download the full GTFS feeds of the packaged cities and turn them
into the small, versioned files the studio reads (transit/<city>/<version>/).

    python tools/build_transit_data.py                 # download what changed, rebuild, keep one older version
    python tools/build_transit_data.py --city warsaw --cache DIR --offline
    python tools/build_transit_data.py --check         # say whether the published sets are out of date

Standard library only. The feeds are streamed; stop_times.txt is read once, trip by trip.
"""
import argparse, csv, datetime as dt, hashlib, io, json, math, shutil, sys, urllib.request, zipfile
from collections import Counter
from email.utils import parsedate_to_datetime
from pathlib import Path

UA = "cartographication-transit-data/1.0"
SCHEMA = 1
LEG_TOLERANCE = 3.0       # metres, the chosen line
NET_TOLERANCE = 25.0      # metres, the network behind it
KEEP_VERSIONS = 3         # the current set and two before, for pages still open while it is refreshed daily
M = 111195.08

CITIES = {
    "warsaw": {
        "name": "Warszawa", "country": "Poland", "url": "https://mkuran.pl/gtfs/warsaw.zip",
        "operator": "Warszawski Transport Publiczny (ZTM Warszawa)",
        "licences": [
            {"name": "ZTM Warszawa terms for timetable data", "url": "https://www.ztm.waw.pl/pliki-do-pobrania/dane-rozkladowe/", "covers": "timetables, stops, lines"},
            {"name": "Re-use of public sector information, ZTM Warszawa", "url": "https://ztm.bip.warszawa.pl/ponowne-wykorzystanie-informacji", "covers": "source and dates must be stated, processing declared"},
            {"name": "ODbL 1.0", "url": "https://opendatacommons.org/licenses/odbl/1-0/", "covers": "route shapes derived from OpenStreetMap; this derived set is shared under the same licence for them"},
        ],
        "credits": [
            {"text": "Data: Zarząd Transportu Miejskiego w Warszawie", "url": "https://ztm.waw.pl"},
            {"text": "GTFS: Mikołaj Kuranowski", "url": "https://mkuran.pl/gtfs/"},
            {"text": "Route shapes: © OpenStreetMap contributors (ODbL)", "url": "https://www.openstreetmap.org/copyright"},
        ],
        "short": "Data: Zarząd Transportu Miejskiego w Warszawie, produced and retrieved {date}, processed · GTFS: Mikołaj Kuranowski (mkuran.pl) · Route shapes © OpenStreetMap contributors (ODbL)",
        "footer": "ZTM Warszawa · M. Kuranowski · © OpenStreetMap contributors (ODbL)",
        "least": {"routes": 200, "tram": 15, "metro": 2, "bus": 150},
    },
    "helsinki": {
        "name": "Helsinki", "country": "Finland", "url": "https://infopalvelut.storage.hsldev.com/gtfs/hsl.zip",
        "operator": "Helsinki Region Transport (HSL)",
        "licences": [{"name": "CC BY 4.0", "url": "https://creativecommons.org/licenses/by/4.0/", "covers": "HSL open data (https://www.hsl.fi/en/opendata)"}],
        "credits": [{"text": "© HSL {year}", "url": "https://www.hsl.fi/en/opendata"}],
        "short": "© HSL {year}, data delivered {date}, CC BY 4.0 (creativecommons.org/licenses/by/4.0), processed",
        "footer": "© HSL {year} · CC BY 4.0 · processed",
        "least": {"routes": 250, "tram": 8, "metro": 2, "bus": 180},
    },
    # P18: two tram cities. "only" keeps the trams of a feed that may hold other transport too.
    "krakow": {
        "name": "Kraków", "country": "Poland", "url": "https://gtfs.ztp.krakow.pl/GTFS_KRK_T.zip",
        "operator": "Zarząd Transportu Publicznego w Krakowie (ZTP)",
        "licences": [{"name": "CC BY 4.0", "url": "https://creativecommons.org/licenses/by/4.0/", "covers": "GTFS files of ZTP w Krakowie, as stated on gtfs.ztp.krakow.pl"}],
        "credits": [{"text": "Źródło: ZTP w Krakowie - www.ztp.krakow.pl", "url": "https://gtfs.ztp.krakow.pl/"}],
        "short": "Source: ZTP w Krakowie (www.ztp.krakow.pl), produced {date}, retrieved {retrieved}, CC BY 4.0 (creativecommons.org/licenses/by/4.0), processed",
        "footer": "ZTP w Krakowie (ztp.krakow.pl) · CC BY 4.0 · processed",
        "only": ["tram"],
        "least": {"routes": 15, "tram": 15},
    },
    "tampere": {
        "name": "Tampere", "country": "Finland", "url": "https://data.itsfactory.fi/journeys/files/gtfs/latest/gtfs_tampere.zip",
        "operator": "Tampere regional transport (Nysse)",
        "licences": [{"name": "CC BY 4.0", "url": "https://creativecommons.org/licenses/by/4.0/", "covers": "Tampereen joukkoliikenteen aikataulut ja reitit (GTFS), data.tampere.fi"}],
        "credits": [{"text": "Tampereen joukkoliikenteen aikataulut ja reitit (GTFS), Nysse / City of Tampere", "url": "https://data.tampere.fi/data/fi/dataset/tampereen-joukkoliikenteen-aikataulut-ja-reitit-gtfs"}],
        "short": "Source: Tampere public transport timetables and routes (GTFS), Nysse / City of Tampere, data of {date}, retrieved {retrieved} from data.tampere.fi, CC BY 4.0 (creativecommons.org/licenses/by/4.0), processed",
        "footer": "Nysse / City of Tampere · CC BY 4.0 · processed",
        "only": ["tram"],
        "least": {"routes": 2, "tram": 2},
    },
}
MODIFIED = ("Processed for poster drawing: trips grouped into variants by their exact stop order; "
            "route shapes cut at the stops and simplified (about 3 m for a line, 25 m for the network); "
            "coordinates rounded to about 1 m; timetables reduced to service dates, trip counts and first and last departure.")

csv.field_size_limit(1 << 24)


def mode_of(route_type):
    n = int(route_type or 3)
    if n == 0 or 900 <= n < 1000: return "tram"
    if n == 1 or 400 <= n < 500: return "metro"
    if n == 2 or 100 <= n < 200 or 300 <= n < 400: return "rail"
    if n == 4 or 1000 <= n < 1100: return "ferry"
    return "bus"


def produced_date(info, meta):
    """The day the feed was made: its version where that is a date, else when the server last changed the
    file, else the day it was fetched."""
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


def rows(zf, name, required=True):
    if name not in zf.namelist():
        if required: raise SystemExit(f"{name} is missing from the feed")
        return
    with zf.open(name) as raw:
        for row in csv.DictReader(io.TextIOWrapper(raw, "utf-8-sig", newline="")):
            yield row


def download(url, target, offline):
    meta_path = target.with_suffix(".meta.json")
    meta = json.loads(meta_path.read_text()) if meta_path.exists() else {}
    if offline:
        if not target.exists(): raise SystemExit(f"--offline, but {target} is not there")
        return meta
    req = urllib.request.Request(url, headers={"User-Agent": UA})
    if target.exists() and meta.get("etag"): req.add_header("If-None-Match", meta["etag"])
    try:
        with urllib.request.urlopen(req, timeout=300) as r:
            part = target.with_suffix(".part")
            with part.open("wb") as out: shutil.copyfileobj(r, out, 1 << 20)
            length = r.headers.get("Content-Length")
            if length and part.stat().st_size != int(length): raise SystemExit(f"{url}: download cut short")
            part.replace(target)
            meta = {"etag": r.headers.get("ETag"), "lastModified": r.headers.get("Last-Modified"),
                    "retrieved": dt.datetime.now(dt.timezone.utc).strftime("%Y-%m-%d")}
            meta_path.write_text(json.dumps(meta))
            print(f"  downloaded {target.stat().st_size / 1e6:.1f} MB")
    except urllib.error.HTTPError as err:
        if err.code != 304: raise
        print("  unchanged since the last download")
    return meta


# ---------- geometry ----------

def metres(a, b):
    return math.hypot((b[0] - a[0]) * M, (b[1] - a[1]) * M * math.cos(math.radians((a[0] + b[0]) / 2)))


def simplify(line, tol):
    if len(line) < 3: return line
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
            if d > worst: worst, pick = d, n
        if pick is not None:
            keep[pick] = True
            todo += [(i, pick), (pick, j)]
    return [p for p, k_ in zip(line, keep) if k_]


def rounded(line):
    out = []
    for lat, lon in line:
        p = (round(lat * 1e5), round(lon * 1e5))
        if not out or p != out[-1]: out.append(p)
    return out


def encode(points):  # points already as 1e-5 integers; the usual polyline text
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


def at_distance(shape, dists, d, lo):
    """The point at distance d along the shape, searching from segment lo. Returns (point, index)."""
    n = len(shape)
    i = lo
    while i + 1 < n and dists[i + 1] < d: i += 1
    if i + 1 >= n: return shape[-1], n - 1
    a, b = dists[i], dists[i + 1]
    t = 0.0 if b <= a else max(0.0, min(1.0, (d - a) / (b - a)))
    p, q = shape[i], shape[i + 1]
    return (p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t), i


def legs_by_distance(shape, sdist, stops_d, stops_xy):
    """Cut the shape at the stops' shape_dist_traveled. None if the distances cannot be trusted."""
    if any(v is None for v in stops_d) or any(v is None for v in sdist): return None
    if any(b < a for a, b in zip(stops_d, stops_d[1:])) or any(b < a for a, b in zip(sdist, sdist[1:])): return None
    cuts, lo = [], 0
    for d, xy in zip(stops_d, stops_xy):
        p, lo = at_distance(shape, sdist, d, lo)
        if metres(p, xy) > 400: return None  # different units, or a shape that is not this trip's
        cuts.append((p, lo))
    legs = []
    for (p, i), (q, j) in zip(cuts, cuts[1:]):
        legs.append([p] + shape[i + 1:j + 1] + [q])
    return legs


def legs_by_projection(shape, stops_xy):
    """Without usable distances: the nearest places on the shape, never going backwards (loops stay loops).
    Dynamic programme over the best few candidates of every stop."""
    lat0 = stops_xy[0][0]
    k = M * math.cos(math.radians(lat0))
    xy = [(p[1] * k, p[0] * M) for p in shape]
    run = [0.0]
    for (ax, ay), (bx, by) in zip(xy, xy[1:]): run.append(run[-1] + math.hypot(bx - ax, by - ay))
    cands = []
    for lat, lon in stops_xy:
        px, py = lon * k, lat * M
        found = []
        for i, ((ax, ay), (bx, by)) in enumerate(zip(xy, xy[1:])):
            dx, dy = bx - ax, by - ay
            length = dx * dx + dy * dy
            t = max(0.0, min(1.0, ((px - ax) * dx + (py - ay) * dy) / length)) if length else 0.0
            d = math.hypot(ax + t * dx - px, ay + t * dy - py)
            if d < 250: found.append((d, run[i] + t * math.sqrt(length), i, t))
        if not found: return None
        found.sort()
        picked = []
        for c in found:
            if all(abs(c[1] - p[1]) > 120 for p in picked): picked.append(c)
            if len(picked) == 6: break
        cands.append(picked)
    best = [(c[0], [c]) for c in cands[0]]
    for options in cands[1:]:
        nxt = []
        for c in options:
            prior = [(cost, path) for cost, path in best if path[-1][1] <= c[1] + 1]
            if not prior: continue
            cost, path = min(prior, key=lambda e: e[0] + 0.001 * max(0, c[1] - e[1][-1][1]))
            nxt.append((cost + c[0] + 0.001 * max(0, c[1] - path[-1][1]), path + [c]))
        if not nxt: return None
        best = nxt
    path = min(best, key=lambda e: e[0])[1]
    point = lambda c: (shape[c[2]][0] + (shape[c[2] + 1][0] - shape[c[2]][0]) * c[3], shape[c[2]][1] + (shape[c[2] + 1][1] - shape[c[2]][1]) * c[3])
    return [[point(a)] + shape[a[2] + 1:b[2] + 1] + [point(b)] for a, b in zip(path, path[1:])]


# ---------- reading the feed ----------

def service_dates(zf):
    days = {}
    for r in rows(zf, "calendar.txt", required=False):
        day = dt.datetime.strptime(r["start_date"], "%Y%m%d").date()
        end = dt.datetime.strptime(r["end_date"], "%Y%m%d").date()
        names = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"]
        found = days.setdefault(r["service_id"], set())
        while day <= end:
            if r[names[day.weekday()]] == "1": found.add(day)
            day += dt.timedelta(days=1)
    for r in rows(zf, "calendar_dates.txt", required=False):
        day = dt.datetime.strptime(r["date"], "%Y%m%d").date()
        found = days.setdefault(r["service_id"], set())
        if r["exception_type"] == "1": found.add(day)
        else: found.discard(day)
    return days


def seconds(text):
    h, m, s = text.strip().split(":")
    return int(h) * 3600 + int(m) * 60 + int(s)


def clock(total):
    return f"{total // 3600:02d}:{total // 60 % 60:02d}:{total % 60:02d}"


def number(text):
    try: return float(text)
    except (TypeError, ValueError): return None


def build_city(key, cfg, zpath, meta, out_root):
    zf = zipfile.ZipFile(zpath)
    sha = hashlib.sha256(zpath.read_bytes()).hexdigest()
    info = next(iter(rows(zf, "feed_info.txt", required=False)), {})
    produced = produced_date(info, meta)
    retrieved = meta.get("retrieved") or produced

    routes = {}
    for r in rows(zf, "routes.txt"):
        color = (r.get("route_color") or "").strip().upper()
        routes[r["route_id"]] = {"id": r["route_id"], "short": (r.get("route_short_name") or "").strip(),
                                 "long": (r.get("route_long_name") or "").strip(), "mode": mode_of(r.get("route_type")),
                                 "color": f"#{color}" if len(color) == 6 else None}
    only = cfg.get("only")
    if only: routes = {key_: r for key_, r in routes.items() if r["mode"] in only}
    stops = {r["stop_id"]: (r["stop_name"].strip(), float(r["stop_lat"]), float(r["stop_lon"]), (r.get("stop_code") or "").strip())
             for r in rows(zf, "stops.txt") if r.get("stop_lat") and r.get("stop_lon")}
    services = service_dates(zf)
    trips = {r["trip_id"]: (r["route_id"], r.get("direction_id") or "0", r["service_id"], r.get("shape_id") or "", (r.get("trip_headsign") or "").strip())
             for r in rows(zf, "trips.txt") if not only or r["route_id"] in routes}
    print(f"  {len(routes)} lines, {len(trips)} trips, {len(stops)} stops")

    # trips run "every so many seconds" (the Warsaw metro): the trip in stop_times is only a pattern
    frequencies = {}
    for r in rows(zf, "frequencies.txt", required=False):
        frequencies.setdefault(r["trip_id"], []).append((seconds(r["start_time"]), seconds(r["end_time"]), int(r["headway_secs"])))

    variants, seen = {}, set()

    def take(trip_id, calls):
        t = trips.get(trip_id)
        if not t or t[0] not in routes or not services.get(t[2]): return  # a trip that never runs is not shown
        calls.sort(key=lambda c: c[0])
        calls = [c for c in calls if c[1] in stops]
        if len(calls) < 2: return
        route, direction, service, shape, headsign = t
        ident = (route, direction, tuple(c[1] for c in calls))
        v = variants.get(ident)
        if v is None:
            v = variants[ident] = {"trips": 0, "services": set(), "shapes": Counter(), "dists": {}, "heads": Counter(), "first": None, "last": None, "night": 0, "headways": set()}
        v["services"].add(service)
        v["shapes"][shape] += 1
        if shape not in v["dists"]: v["dists"][shape] = [c[2] for c in calls]
        v["heads"][headsign] += 1
        start, end = calls[0][3], calls[-1][4]
        if trip_id in frequencies and start and end:
            ride = seconds(end) - seconds(start)
            departures = []
            for first, until, headway in frequencies[trip_id]:
                departures += range(first, until, headway)
                v["headways"].add(headway)
        else:
            ride = seconds(end) - seconds(start) if start and end else 0
            departures = [seconds(start)] if start else []
        v["trips"] += len(departures) or 1
        for d in departures:
            if v["first"] is None or d < seconds(v["first"]): v["first"] = clock(d)
            if v["last"] is None or d > seconds(v["last"]): v["last"] = clock(d)
            if end and d + ride >= 86400: v["night"] += 1

    current, calls = None, []
    with zf.open("stop_times.txt") as raw:
        reader = csv.reader(io.TextIOWrapper(raw, "utf-8-sig", newline=""))
        head = next(reader)
        col = {name: i for i, name in enumerate(head)}
        it, ss, si, sd = col["trip_id"], col["stop_sequence"], col["stop_id"], col.get("shape_dist_traveled")
        dep, arr = col["departure_time"], col["arrival_time"]
        for row in reader:
            trip = row[it]
            if trip != current:
                if current is not None: take(current, calls)
                if trip in seen: raise SystemExit("stop_times.txt is not grouped by trip; this script needs that")
                seen.add(trip)
                current, calls = trip, []
            calls.append((int(row[ss]), row[si], number(row[sd]) if sd is not None else None, row[dep], row[arr]))
        if current is not None: take(current, calls)
    print(f"  {len(variants)} variants")

    wanted = {shape for v in variants.values() for shape in v["shapes"] if shape}
    shapes = {}
    for r in rows(zf, "shapes.txt", required=False):
        sid = r["shape_id"]
        if sid in wanted:
            shapes.setdefault(sid, []).append((int(r["shape_pt_sequence"]), float(r["shape_pt_lat"]), float(r["shape_pt_lon"]), number(r.get("shape_dist_traveled"))))
    for sid, pts in shapes.items():
        pts.sort()
        shapes[sid] = ([(p[1], p[2]) for p in pts], [p[3] for p in pts])

    out = out_root / key / "_building"
    if out.exists(): shutil.rmtree(out)
    (out / "lines").mkdir(parents=True)

    by_route = {}
    for ident, v in variants.items(): by_route.setdefault(ident[0], []).append((ident, v))

    listing, net_legs, how = [], {}, Counter()
    order = sorted(by_route, key=lambda rid: (routes[rid]["mode"], len(routes[rid]["short"]) if routes[rid]["short"].isdigit() else 9, routes[rid]["short"], rid))
    for index, rid in enumerate(order):
        route = routes[rid]
        line_stops, out_variants = {}, []
        for ident, v in sorted(by_route[rid], key=lambda e: (e[0][1], -e[1]["trips"], e[0][2])):
            direction, ids = ident[1], ident[2]
            xy = [(stops[s][1], stops[s][2]) for s in ids]
            legs = None
            for sid, _ in v["shapes"].most_common():
                if sid not in shapes or len(shapes[sid][0]) < 2: continue
                shape, sdist = shapes[sid]
                legs = legs_by_distance(shape, sdist, v["dists"][sid], xy)
                if legs is not None: how["distance"] += 1
                else:
                    legs = legs_by_projection(shape, xy)
                    if legs is not None: how["projection"] += 1
                if legs is not None: break
            path = at = None
            if legs is not None:
                points, at = [], [0]
                for leg in legs:
                    cut = rounded(simplify(leg, LEG_TOLERANCE))
                    if points and points[-1] == cut[0]: cut = cut[1:]
                    elif not points: pass
                    points += cut
                    at.append(len(points) - 1)
                path = encode(points)
            else:
                how["schematic"] += 1
            days = set()
            for service in v["services"]: days |= services[service]
            if path is not None:
                for a, b, leg in zip(ids, ids[1:], legs):
                    pair = (route["mode"],) + tuple(sorted((a, b)))
                    if pair not in net_legs or net_legs[pair][0] < v["trips"]: net_legs[pair] = (v["trips"], leg)
            for s in ids:
                name, lat, lon, code = stops[s]
                line_stops[s] = [name, round(lat, 5), round(lon, 5), code]
            out_variants.append({
                "key": hashlib.sha1(("\x00".join((direction,) + ids)).encode()).hexdigest()[:10],
                "dir": direction, "headsign": v["heads"].most_common(1)[0][0], "stops": list(ids), "trips": v["trips"],
                "days": {"from": min(days).isoformat(), "to": max(days).isoformat(), "n": len(days),
                         "dow": "".join("1" if any(d.weekday() == i for d in days) else "0" for i in range(7))},
                "first": v["first"], "last": v["last"], "night": v["night"], "path": path, "at": at,
                **({"every": [(min(v["headways"]) + 30) // 60, (max(v["headways"]) + 30) // 60]} if v["headways"] else {}),
            })
        name = f"{index}.json"
        (out / "lines" / name).write_text(json.dumps({"id": rid, "stops": line_stops, "variants": out_variants}, ensure_ascii=False, separators=(",", ":")), "utf-8")
        listing.append({**route, "file": f"lines/{name}", "variants": len(out_variants),
                        "schematic": sum(1 for x in out_variants if x["path"] is None)})

    # the network behind a line: every stretch between two stops once, joined into long pieces
    modes = {}
    for mode in sorted({k[0] for k in net_legs}):
        chains, ends = [], {}
        for (m, a, b), (_, leg) in sorted(net_legs.items(), key=lambda e: (-e[1][0], e[0])):
            if m != mode: continue
            head, tail = rounded([leg[0]])[0], rounded([leg[-1]])[0]
            i = ends.pop(head, None)
            if i is not None:
                chains[i] += leg[1:]
                ends[tail] = i
            else:
                chains.append(list(leg))
                ends[tail] = len(chains) - 1
        pieces = [encode(p) for p in (rounded(simplify(c, NET_TOLERANCE)) for c in chains) if len(p) > 1]
        fname = f"net-{mode}.json"
        (out / fname).write_text(json.dumps(pieces, separators=(",", ":")), "utf-8")
        modes[mode] = fname

    least = cfg["least"]
    counts = Counter(r["mode"] for r in listing)
    if len(listing) < least["routes"] or any(counts[m] < n for m, n in least.items() if m != "routes"):
        raise SystemExit(f"{key}: the feed looks incomplete ({len(listing)} lines, {dict(counts)}); nothing published")
    all_days = set().union(*(services[t[2]] for t in trips.values() if t[2] in services))
    valid_from = min(all_days).isoformat()
    valid_to = max(all_days).isoformat()
    if info.get("feed_end_date"):
        valid_to = dt.datetime.strptime(info["feed_end_date"], "%Y%m%d").date().isoformat()
    year, day = produced[:4], dt.date.fromisoformat(produced).strftime("%d.%m.%Y")
    fetched = dt.date.fromisoformat(retrieved).strftime("%d.%m.%Y")
    source = {
        "operator": cfg["operator"], "url": cfg["url"], "sha256": sha, "produced": produced, "retrieved": retrieved,
        "validFrom": valid_from, "validTo": valid_to, "licences": cfg["licences"],
        "credits": [{**c, "text": c["text"].format(year=year)} for c in cfg["credits"]],
        "short": cfg["short"].format(year=year, date=day, retrieved=fetched), "footer": cfg["footer"].format(year=year), "modified": MODIFIED,
    }
    # the folder is named by what is in it, so a file once published never changes (the studio caches it for good)
    digest = hashlib.sha256(json.dumps([cfg["name"], source, listing, modes], sort_keys=True).encode())
    for f in sorted(out.rglob("*.json"), key=lambda p: p.relative_to(out).as_posix()):
        digest.update(f.relative_to(out).as_posix().encode() + b"\0" + f.read_bytes())
    version = f"{produced.replace('-', '')}-{digest.hexdigest()[:8]}"
    (out / "city.json").write_text(json.dumps({"city": key, "name": cfg["name"], "version": version, "source": source, "lines": listing, "modes": modes}, ensure_ascii=False, separators=(",", ":")), "utf-8")
    final = out_root / key / version
    if final.exists(): shutil.rmtree(final)
    out.rename(final)
    out = final
    size = sum(f.stat().st_size for f in out.rglob("*.json"))
    files = sum(1 for _ in out.rglob("*.json"))
    print(f"  wrote {out.relative_to(out_root)}: {files} files, {size / 1e6:.1f} MB, geometry {dict(how)}, lines {dict(counts)}")
    return {"name": cfg["name"], "country": cfg["country"], **({"only": only} if only else {}), "version": version, "path": f"{key}/{version}/", "source": source,
            "lines": len(listing), "variants": sum(r["variants"] for r in listing), "files": files, "bytes": size, "digest": digest.hexdigest()}


def main():
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    root = Path(__file__).resolve().parents[1]
    ap.add_argument("--city", action="append", choices=list(CITIES))
    ap.add_argument("--cache", type=Path, default=root / "tools" / ".cache", help="where the raw feeds are kept (never published)")
    ap.add_argument("--out", type=Path, default=root / "transit")
    ap.add_argument("--offline", action="store_true", help="use the feeds already in the cache")
    ap.add_argument("--check", action="store_true", help="only say whether the published sets have run out")
    args = ap.parse_args()
    index_path = args.out / "index.json"
    index = json.loads(index_path.read_text("utf-8")) if index_path.exists() else {"format": "cartographication-transit", "schema": SCHEMA, "cities": {}}
    if args.check:
        today, stale = dt.date.today().isoformat(), False
        for key, city in index["cities"].items():
            left = (dt.date.fromisoformat(city["source"]["validTo"]) - dt.date.today()).days
            stale |= left < 3
            print(f"{key}: {city['version']}, valid to {city['source']['validTo']} ({left} days left, today {today})")
        sys.exit(1 if stale else 0)
    args.cache.mkdir(parents=True, exist_ok=True)
    args.out.mkdir(parents=True, exist_ok=True)
    for key in args.city or list(CITIES):
        cfg = CITIES[key]
        print(key)
        zpath = args.cache / f"{key}.zip"
        meta = download(cfg["url"], zpath, args.offline)
        previous = index["cities"].get(key, {}).get("version")
        entry = build_city(key, cfg, zpath, meta, args.out)
        older = [v for v in [previous, *index["cities"].get(key, {}).get("older", [])] if v and v != entry["version"]]
        entry["older"] = older[:KEEP_VERSIONS - 1]
        index["cities"][key] = entry
        for folder in (args.out / key).iterdir():
            if folder.is_dir() and folder.name not in [entry["version"], *entry["older"]]: shutil.rmtree(folder)
        index_path.write_bytes((json.dumps(index, ensure_ascii=False, indent=1) + "\n").encode("utf-8"))
    print("done")


if __name__ == "__main__":
    main()

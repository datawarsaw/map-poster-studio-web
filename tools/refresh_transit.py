#!/usr/bin/env python3
# SPDX-License-Identifier: MIT
"""P17.2: the daily refresh of the transit library. Downloads each city's feed, builds it beside the
published one with tools/build_transit_data.py, and replaces a published set only when the new one is
sound and worth publishing. A city that fails keeps its last good set.

    python tools/refresh_transit.py                      # what the scheduled workflow runs
    python tools/refresh_transit.py --scenario corrupt   # rehearsals: unchanged, change, corrupt, shrunk

Exit codes: 0 all well (published or nothing to publish), 1 something needs a person.
The rehearsals never leave the repository's transit/ changed unless --keep is given.
"""
import argparse, csv, datetime as dt, hashlib, io, json, os, shutil, sys, tempfile, time, zipfile
from pathlib import Path

import build_transit_data as build

ROOT = Path(__file__).resolve().parents[1]
EXPIRY_WARN, EXPIRY_ERROR = 14, 7   # days left of the published set
STALE_DAYS = 7                      # an unchanged network is still published this often, for its calendar
SCENARIOS = ["live", "unchanged", "change", "corrupt", "shrunk"]


def read(path):
    return json.loads(path.read_text("utf-8"))


def facts(root, entry):
    """What two sets are compared by: the shape of the network, not its calendar."""
    folder = root / entry["path"]
    city = read(folder / "city.json")
    lines, stops, variants, schematic, main = {}, set(), 0, 0, []
    for line in city["lines"]:
        data = read(folder / line["file"])
        lines[line["id"]] = line["mode"]
        total = sum(v["trips"] for v in data["variants"]) or 1
        for v in data["variants"]:
            variants += 1
            schematic += v["path"] is None
            stops.update(v["stops"])
            # depot runs and one-off detours come and go daily; alone they are no reason to publish
            if v["trips"] >= 0.05 * total:
                main.append((line["id"], line["short"], line["long"], line["color"] or "", v["dir"],
                             tuple((data["stops"][s][0], round(data["stops"][s][1], 4), round(data["stops"][s][2], 4)) for s in v["stops"]),
                             v["path"] or ""))
    modes = {}
    for mode in lines.values():
        modes[mode] = modes.get(mode, 0) + 1
    return {"lines": len(lines), "modes": modes, "variants": variants, "stops": len(stops),
            "schematic": schematic / max(1, variants), "shape": sorted(main)}


def suspicious(old, new, before, after, today):
    """Reasons not to trust a new set. old/new are index entries, before/after their facts."""
    out = []
    s, o = new["source"], old["source"]
    day = dt.date.fromisoformat
    if day(s["validTo"]) < today + dt.timedelta(days=3):
        out.append(f"the new timetable runs out on {s['validTo']}")
    if day(s["validFrom"]) > today + dt.timedelta(days=1):
        out.append(f"the new timetable does not start before {s['validFrom']}")
    if day(s["validTo"]) < day(o["validTo"]) - dt.timedelta(days=14):
        out.append(f"the new timetable ends {s['validTo']}, well before the published {o['validTo']}")
    if s["produced"] < o["produced"]:
        out.append(f"the feed is older ({s['produced']}) than the published one ({o['produced']})")
    for key in ("licences", "operator", "url"):
        if s[key] != o[key]:
            out.append(f"the {key} changed; a person has to check the terms of use")
    if not s["licences"] or not s["credits"]:
        out.append("licences or credits are missing")
    if after["lines"] < 0.85 * before["lines"]:
        out.append(f"lines fell from {before['lines']} to {after['lines']}")
    for mode, n in before["modes"].items():
        if after["modes"].get(mode, 0) < max(1, 0.8 * n if n >= 5 else n):
            out.append(f"{mode} lines fell from {n} to {after['modes'].get(mode, 0)}")
    if after["variants"] < 0.6 * before["variants"]:
        out.append(f"variants fell from {before['variants']} to {after['variants']}")
    if after["stops"] < 0.85 * before["stops"]:
        out.append(f"stops in use fell from {before['stops']} to {after['stops']}")
    if after["schematic"] > before["schematic"] + 0.05:
        out.append(f"trips without route geometry rose to {after['schematic']:.0%}")
    return out


def worth(old, new, before, after, today):
    """Why a sound new set should replace the published one, or None."""
    left = (dt.date.fromisoformat(old["source"]["validTo"]) - today).days
    if before["shape"] != after["shape"]:
        return "the network changed (lines, stops, route geometry or main trips)"
    if left <= EXPIRY_WARN and new["source"]["validTo"] > old["source"]["validTo"]:
        return f"the published set runs out in {left} days and the new one lasts longer"
    if (dt.date.fromisoformat(new["source"]["produced"]) - dt.date.fromisoformat(old["source"]["produced"])).days >= STALE_DAYS:
        return f"the published set is {STALE_DAYS} or more days old"
    return None


def rewrite(path, table, change):
    """Rehearsal: a copy of a feed with one of its tables changed, row by row."""
    part = path.with_suffix(".rewritten")
    with zipfile.ZipFile(path) as src, zipfile.ZipFile(part, "w", zipfile.ZIP_DEFLATED, compresslevel=1) as out:
        for name in src.namelist():
            with src.open(name) as a, out.open(name, "w", force_zip64=True) as b:
                if name != table:
                    shutil.copyfileobj(a, b, 1 << 20)
                    continue
                reader = csv.DictReader(io.TextIOWrapper(a, "utf-8-sig", newline=""))
                text = io.TextIOWrapper(b, "utf-8", newline="")
                writer = csv.DictWriter(text, reader.fieldnames)
                writer.writeheader()
                writer.writerows(filter(None, (change(n, r) for n, r in enumerate(reader))))
                text.flush()
                text.detach()
    part.replace(path)


def renamed(used):
    """Every hundredth stop and one that the city's trips call at get a new name: a real, small change of
    the network, in a city of any size."""
    return lambda n, row: {**row, "stop_name": row["stop_name"] + " *"} if n % 100 == 0 or row["stop_id"] == used else row


def a_used_stop(zpath, only):
    """A stop of the first trip of the kinds a city publishes."""
    with zipfile.ZipFile(zpath) as zf:
        kept = {r["route_id"] for r in build.rows(zf, "routes.txt") if not only or build.mode_of(r.get("route_type")) in only}
        trips = {r["trip_id"] for r in build.rows(zf, "trips.txt") if r["route_id"] in kept}
        return next(r["stop_id"] for r in build.rows(zf, "stop_times.txt") if r["trip_id"] in trips)


def a_quarter_of_lines(zpath, only):
    """Every fourth line of the kinds a city publishes, at least one: what the shrunk rehearsal loses."""
    with zipfile.ZipFile(zpath) as zf:
        ids = sorted(r["route_id"] for r in build.rows(zf, "routes.txt") if not only or build.mode_of(r.get("route_type")) in only)
    return set(ids[::4])


def fetch(url, target, offline, tries=4):
    """A server's passing trouble is no reason to lose a day: try again, later each time."""
    for attempt in range(1, tries + 1):
        try:
            return build.download(url, target, offline)
        except (OSError, SystemExit) as err:  # HTTP and connection errors, a download cut short
            if attempt == tries:
                raise
            note("warning", f"download of {url} failed ({err}); attempt {attempt + 1} follows")
            time.sleep(30 * attempt)


def candidate(key, cfg, cache, work, scenario, published):
    """Download and build one city into work/. None when the feed is the one already published."""
    zpath = cache / f"{key}.zip"
    meta = fetch(cfg["url"], zpath, scenario == "unchanged" and zpath.exists())
    if scenario in ("corrupt", "shrunk", "change"):  # spoil a copy, never the cache
        spoilt = work / f"{key}.zip"
        shutil.copyfile(zpath, spoilt)
        zpath = spoilt
        if scenario == "corrupt":
            with zpath.open("r+b") as f:
                f.truncate(zpath.stat().st_size // 2)
        elif scenario == "change":
            rewrite(zpath, "stops.txt", renamed(a_used_stop(zpath, cfg.get("only"))))
        else:  # a readable feed that has lost a quarter of its lines
            lost = a_quarter_of_lines(zpath, cfg.get("only"))
            rewrite(zpath, "trips.txt", lambda n, r: None if r["route_id"] in lost else r)
    elif scenario == "live" and hashlib.sha256(zpath.read_bytes()).hexdigest() == published["source"]["sha256"]:
        return None
    return build.build_city(key, cfg, zpath, meta, work)


def note(kind, text):
    print(f"::{kind}::{text}" if os.environ.get("GITHUB_ACTIONS") else f"{kind.upper()}: {text}")


def refresh(root=ROOT, cache=None, scenario="live", keep=True, today=None, make=candidate):
    """Returns a report; changes root/transit only for cities that are to be published."""
    today = today or dt.date.today()
    cache = cache or root / "tools" / ".cache"
    cache.mkdir(parents=True, exist_ok=True)
    target = root / "transit"
    index = read(target / "index.json")
    held = (target / "HOLD").exists()
    report = {"date": today.isoformat(), "scenario": scenario, "held": held, "publish": [], "errors": [], "warnings": [], "cities": {}}
    with tempfile.TemporaryDirectory() as tmp:
        work = Path(tmp)
        for key, cfg in build.CITIES.items():
            print(key, flush=True)
            old = index["cities"][key]
            row = report["cities"][key] = {"published": old["version"], "validTo": old["source"]["validTo"]}
            try:
                if scenario == "unchanged":
                    new = None
                    fetch(cfg["url"], cache / f"{key}.zip", (cache / f"{key}.zip").exists())
                else:
                    new = make(key, cfg, cache, work, scenario, old)
                if new is None:
                    row["result"] = "no change: the feed is the one already published"
                    continue
                before, after = facts(target, old), facts(work, new)
                why = suspicious(old, new, before, after, today)
                if why:
                    row["result"] = "kept the last good set: " + "; ".join(why)
                    report["errors"].append(f"{cfg['name']}: {row['result']}")
                    continue
                reason = worth(old, new, before, after, today)
                if not reason or new["version"] == old["version"]:
                    row["result"] = "no change worth publishing: same network, the published calendar still serves"
                    continue
                if held:
                    row["result"] = f"held back (transit/HOLD): {reason}"
                    report["warnings"].append(f"{cfg['name']}: {row['result']}")
                    continue
                row.update(result=f"publish {new['version']}: {reason}", new=new["version"], validTo=new["source"]["validTo"])
                report["publish"].append(key)
                if keep:
                    shutil.copytree(work / new["path"], target / new["path"], dirs_exist_ok=True)
                    older = [v for v in [old["version"], *old.get("older", [])] if v != new["version"]]
                    new["older"] = older[:build.KEEP_VERSIONS - 1]
                    index["cities"][key] = new
                    for folder in (target / key).iterdir():
                        if folder.is_dir() and folder.name not in [new["version"], *new["older"]]:
                            shutil.rmtree(folder)
                    (target / "index.json").write_bytes((json.dumps(index, ensure_ascii=False, indent=1) + "\n").encode("utf-8"))
            except (Exception, SystemExit) as err:  # the other city still gets its turn
                row["result"] = f"kept the last good set: {type(err).__name__}: {err}"
                report["errors"].append(f"{cfg['name']}: {row['result']}")
    for key, row in report["cities"].items():
        left = (dt.date.fromisoformat(row["validTo"]) - today).days
        row["daysLeft"] = left
        if left < EXPIRY_ERROR:
            report["errors"].append(f"{key}: the set in use runs out in {left} days ({row['validTo']})")
        elif left < EXPIRY_WARN:
            report["warnings"].append(f"{key}: the set in use runs out in {left} days ({row['validTo']})")
    return report


def main():
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("--scenario", choices=SCENARIOS, default="live")
    ap.add_argument("--cache", type=Path)
    ap.add_argument("--report", type=Path)
    ap.add_argument("--keep", action="store_true", help="let a rehearsal write its candidate to transit/")
    args = ap.parse_args()
    report = refresh(cache=args.cache, scenario=args.scenario, keep=args.keep or args.scenario == "live")
    for text in report["warnings"]:
        note("warning", text)
    for text in report["errors"]:
        note("error", text)
    print(json.dumps(report, ensure_ascii=False, indent=1))
    if args.report:
        args.report.write_text(json.dumps(report, ensure_ascii=False, indent=1) + "\n", "utf-8")
    if os.environ.get("GITHUB_OUTPUT"):
        with open(os.environ["GITHUB_OUTPUT"], "a", encoding="utf-8") as f:
            f.write(f"publish={','.join(report['publish'])}\nfailed={'true' if report['errors'] else 'false'}\n")
    sys.exit(1 if report["errors"] else 0)


if __name__ == "__main__":
    main()

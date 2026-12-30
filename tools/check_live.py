#!/usr/bin/env python3
# SPDX-License-Identifier: MIT
"""Whether a site serves the transit library of this checkout, byte for byte: the index, each city's
list, every network file and a spread of line files. Waits for a deployment to arrive.

    python tools/check_live.py https://posters.wds.quest/ --wait 900
"""
import argparse, hashlib, json, sys, time, urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1] / "transit"


def wanted():
    index = json.loads((ROOT / "index.json").read_text("utf-8"))
    yield "index.json"
    for city in index["cities"].values():
        yield city["path"] + "city.json"
        listing = json.loads((ROOT / city["path"] / "city.json").read_text("utf-8"))
        for name in listing["modes"].values():
            yield city["path"] + name
        for line in listing["lines"][::25]:
            yield city["path"] + line["file"]


def differences(base):
    out = []
    for path in wanted():
        local = (ROOT / path).read_bytes().replace(b"\r\n", b"\n")
        try:
            request = urllib.request.Request(f"{base.rstrip('/')}/transit/{path}", headers={"User-Agent": "cartographication-check/1.0", "Cache-Control": "no-cache"})
            with urllib.request.urlopen(request, timeout=60) as answer:
                served = answer.read().replace(b"\r\n", b"\n")
        except Exception as err:
            out.append(f"{path}: {err}")
            continue
        if hashlib.sha256(served).digest() != hashlib.sha256(local).digest():
            out.append(f"{path}: differs")
    return out


def main():
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("base")
    ap.add_argument("--wait", type=int, default=0, help="seconds to keep trying")
    args = ap.parse_args()
    until = time.time() + args.wait
    while True:
        bad = differences(args.base)
        if not bad:
            print(f"{args.base} serves {len(list(wanted()))} checked files as committed")
            return
        if time.time() >= until:
            print("\n".join(bad[:20]))
            sys.exit(f"{args.base}: {len(bad)} files are not as committed")
        time.sleep(30)


if __name__ == "__main__":
    main()

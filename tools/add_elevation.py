#!/usr/bin/env python3
# SPDX-License-Identifier: MIT
"""P20-B: Fetch elevation profiles from AWS Terrain Tiles (Terrarium format)
for the 5 intercity journey routes and add them to journey.json files.

    python tools/add_elevation.py                   # process all routes
    python tools/add_elevation.py --route helsinki-tampere

AWS Terrain Tiles: https://registry.opendata.aws/terrain-tiles/
Terrarium format: elevation = (R * 256 + G + B / 256) - 32768
Tiles: https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png

Standard library only. Tiles are cached in tools/.cache/elevation/.
"""
import argparse, hashlib, io, json, math, struct, sys, urllib.request, zlib
from pathlib import Path

UA = "cartographication-journey-elevation/1.0"
TILE_URL = "https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png"
CACHE_DIR = Path(__file__).parent / ".cache" / "elevation"
ZOOM = 12  # ~38m per pixel at equator, ~19m at Helsinki latitude
SAMPLE_INTERVAL_M = 400  # sample every 400m along the route
MAX_PROFILE_POINTS = 2400


def lonlat_to_tile(lon, lat, z):
    """Convert lon/lat to tile x/y at zoom z."""
    n = 2 ** z
    x = int((lon + 180.0) / 360.0 * n)
    lat_rad = math.radians(lat)
    y = int((1.0 - math.asinh(math.tan(lat_rad)) / math.pi) / 2.0 * n)
    return x, y


def lonlat_to_pixel(lon, lat, z):
    """Convert lon/lat to global pixel coordinates at zoom z."""
    n = 2 ** z
    px = (lon + 180.0) / 360.0 * n * 256
    lat_rad = math.radians(lat)
    py = (1.0 - math.asinh(math.tan(lat_rad)) / math.pi) / 2.0 * n * 256
    return px, py


def fetch_tile(z, x, y):
    """Fetch and decode a Terrarium tile. Returns 256x256 elevation array."""
    CACHE_DIR.mkdir(parents=True, exist_ok=True)
    cache_file = CACHE_DIR / f"{z}_{x}_{y}.png"
    
    if cache_file.exists():
        data = cache_file.read_bytes()
    else:
        url = TILE_URL.format(z=z, x=x, y=y)
        req = urllib.request.Request(url, headers={"User-Agent": UA})
        try:
            with urllib.request.urlopen(req, timeout=30) as r:
                data = r.read()
            cache_file.write_bytes(data)
        except Exception as e:
            print(f"  Tile {z}/{x}/{y} failed: {e}")
            return None
    
    # Decode PNG (simple decoder for RGB/RGBA 8-bit)
    try:
        return decode_png_elevation(data)
    except Exception as e:
        print(f"  Tile {z}/{x}/{y} decode failed: {e}")
        return None


def decode_png_elevation(data):
    """Decode a PNG image to a 256x256 array of elevations (Terrarium format)."""
    # Parse PNG chunks
    pos = 8  # skip signature
    width = height = None
    bit_depth = color_type = None
    idat = b""
    
    while pos < len(data):
        length = struct.unpack(">I", data[pos:pos+4])[0]
        ctype = data[pos+4:pos+8]
        chunk = data[pos+8:pos+8+length]
        if ctype == b"IHDR":
            width, height, bit_depth, color_type = struct.unpack(">IIBB", chunk[:10])
        elif ctype == b"IDAT":
            idat += chunk
        elif ctype == b"IEND":
            break
        pos += 12 + length
    
    if width is None or not idat:
        return None
    
    raw = zlib.decompress(idat)
    channels = {0: 1, 2: 3, 3: 1, 4: 2, 6: 4}.get(color_type, 3)
    stride = width * channels + 1  # +1 for filter byte
    
    elevations = []
    prev_row = bytearray(width * channels)
    
    for y in range(height):
        row_start = y * stride
        filter_type = raw[row_start]
        row = bytearray(raw[row_start + 1:row_start + stride])
        
        # Undo PNG filters
        for i in range(len(row)):
            a = row[i - channels] if i >= channels else 0
            b = prev_row[i]
            c = prev_row[i - channels] if i >= channels else 0
            if filter_type == 1:
                row[i] = (row[i] + a) & 0xFF
            elif filter_type == 2:
                row[i] = (row[i] + b) & 0xFF
            elif filter_type == 3:
                row[i] = (row[i] + (a + b) // 2) & 0xFF
            elif filter_type == 4:
                p = a + b - c
                pa, pb, pc = abs(p - a), abs(p - b), abs(p - c)
                pred = a if pa <= pb and pa <= pc else (b if pb <= pc else c)
                row[i] = (row[i] + pred) & 0xFF
        
        prev_row = row
        
        row_elev = []
        for x in range(width):
            offset = x * channels
            r = row[offset]
            g = row[offset + 1] if channels >= 3 else 0
            b = row[offset + 2] if channels >= 3 else 0
            elev = (r * 256 + g + b / 256.0) - 32768
            row_elev.append(elev)
        elevations.append(row_elev)
    
    return elevations


def get_elevation(lon, lat, tile_cache):
    """Get elevation at a lon/lat point, using cached tiles."""
    z = ZOOM
    tx, ty = lonlat_to_tile(lon, lat, z)
    key = (z, tx, ty)
    
    if key not in tile_cache:
        tile_cache[key] = fetch_tile(z, tx, ty)
    
    tile = tile_cache[key]
    if tile is None:
        return None
    
    # Pixel position within tile
    px, py = lonlat_to_pixel(lon, lat, z)
    local_x = int(px) % 256
    local_y = int(py) % 256
    
    if 0 <= local_y < len(tile) and 0 <= local_x < len(tile[local_y]):
        return tile[local_y][local_x]
    return None


def decode_polyline(encoded):
    """Decode a Google-encoded polyline string."""
    points = []
    index = 0
    lat = lon = 0
    while index < len(encoded):
        result = shift = 0
        while True:
            b = ord(encoded[index]) - 63
            index += 1
            result |= (b & 0x1F) << shift
            shift += 5
            if b < 0x20:
                break
        lat += ~(result >> 1) if result & 1 else (result >> 1)
        
        result = shift = 0
        while True:
            b = ord(encoded[index]) - 63
            index += 1
            result |= (b & 0x1F) << shift
            shift += 5
            if b < 0x20:
                break
        lon += ~(result >> 1) if result & 1 else (result >> 1)
        
        points.append((lat / 1e5, lon / 1e5))
    return points


def haversine_m(lat1, lon1, lat2, lon2):
    R = 6371008.8
    to_rad = math.pi / 180
    dlat = (lat2 - lat1) * to_rad
    dlon = (lon2 - lon1) * to_rad
    a = math.sin(dlat/2)**2 + math.cos(lat1*to_rad)*math.cos(lat2*to_rad)*math.sin(dlon/2)**2
    return 2 * R * math.asin(min(1, math.sqrt(a)))


def build_profile(shape_points, interval_m=SAMPLE_INTERVAL_M):
    """Sample elevation at regular distance intervals along the shape."""
    if len(shape_points) < 2:
        return None
    
    # Compute cumulative distances
    distances = [0.0]
    for i in range(1, len(shape_points)):
        d = haversine_m(shape_points[i-1][0], shape_points[i-1][1],
                         shape_points[i][0], shape_points[i][1])
        distances.append(distances[-1] + d)
    
    total_dist = distances[-1]
    if total_dist <= 0:
        return None
    
    # Sample at regular intervals
    num_samples = min(MAX_PROFILE_POINTS, int(total_dist / interval_m) + 1)
    actual_interval = total_dist / max(1, num_samples - 1)
    
    tile_cache = {}
    profile = []
    
    for i in range(num_samples):
        target_dist = i * actual_interval
        
        # Find the segment containing this distance
        seg_idx = 0
        for j in range(1, len(distances)):
            if distances[j] >= target_dist:
                seg_idx = j - 1
                break
        else:
            seg_idx = len(shape_points) - 2
        
        # Interpolate position within segment
        seg_start = distances[seg_idx]
        seg_end = distances[seg_idx + 1]
        seg_len = seg_end - seg_start
        t = (target_dist - seg_start) / seg_len if seg_len > 0 else 0
        
        lat = shape_points[seg_idx][0] + (shape_points[seg_idx + 1][0] - shape_points[seg_idx][0]) * t
        lon = shape_points[seg_idx][1] + (shape_points[seg_idx + 1][1] - shape_points[seg_idx][1]) * t
        
        elev = get_elevation(lon, lat, tile_cache)
        if elev is not None:
            profile.append([round(target_dist), round(elev, 1)])
    
    return profile if len(profile) >= 2 else None


def process_route(route_key, journey_dir):
    """Add elevation profile to a single journey.json file."""
    # Find the journey.json file
    route_dir = journey_dir / route_key
    if not route_dir.exists():
        print(f"  {route_key}: directory not found")
        return False
    
    versions = sorted([d for d in route_dir.iterdir() if d.is_dir()], reverse=True)
    if not versions:
        print(f"  {route_key}: no versions found")
        return False
    
    journey_file = versions[0] / "journey.json"
    if not journey_file.exists():
        print(f"  {route_key}: journey.json not found")
        return False
    
    with open(journey_file, "r", encoding="utf-8") as f:
        data = json.load(f)
    
    rail = data.get("rail", {})
    encoded = rail.get("geometry", "")
    if not encoded:
        print(f"  {route_key}: no geometry")
        return False
    
    print(f"  {route_key}: decoding shape...")
    shape_points = decode_polyline(encoded)
    print(f"    {len(shape_points)} points")
    
    print(f"    fetching elevation (this may take a minute)...")
    profile = build_profile(shape_points)
    
    if profile:
        rail["profile"] = profile
        rail["profileBreaks"] = []
        rail["heights"] = "estimated"
        
        with open(journey_file, "w", encoding="utf-8") as f:
            json.dump(data, f, ensure_ascii=False, indent=1)
        
        elevations = [p[1] for p in profile]
        print(f"    Profile: {len(profile)} points, {min(elevations):.0f}-{max(elevations):.0f} m")
        return True
    else:
        print(f"    Failed to build profile")
        return False


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--route", help="process only this route")
    ap.add_argument("--dir", default="journey", help="journey data directory (default: journey)")
    args = ap.parse_args()

    journey_dir = Path(__file__).parent.parent / args.dir
    
    with open(journey_dir / "index.json", "r", encoding="utf-8") as f:
        index = json.load(f)
    
    routes = [args.route] if args.route else list(index["routes"].keys())
    
    for route_key in routes:
        process_route(route_key, journey_dir)
    
    print("Done")


if __name__ == "__main__":
    main()

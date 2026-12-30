"""sw.js VERSION = sha256 over (name, LF bytes) of every cached file, as earlier releases did."""
import hashlib, re, sys
from pathlib import Path
root = Path(sys.argv[1]); sw = root / "sw.js"; t = sw.read_bytes().decode("utf-8")
files = [s.strip().rstrip(",").strip("'") for s in re.search(r"const FILES = \[(.*?)\];", t, re.S).group(1).split("\n") if s.strip()]
h = hashlib.sha256()
for f in files:
    if f == "./": continue
    b = (root / f).read_bytes()
    if f.endswith((".js", ".css", ".html", ".json", ".svg", ".webmanifest")) and f != "data/warsaw.bin": b = b.replace(b"\r\n", b"\n")
    h.update(f.encode()); h.update(b)
ver = h.hexdigest()[:12]
sw.write_bytes(re.sub(r"const VERSION = '[^']+';", f"const VERSION = '{ver}';", t).encode("utf-8"))
print("STAMPED", ver, len(files))

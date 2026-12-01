#!/usr/bin/env python3
"""Shared vectors for LynkOmni's own picture scanner (owner request 2026-12-01): core/picture_scan.py is the reference and
ts/src/picturescan.ts must give exactly the same answer, and the size rules (core/branding.py picture_problems) agree too.
Pictures are made by tools/picture_samples.py (needs Pillow) and kept as squeezed RGBA pixels.
  python3 tools/picture_scan_vectors.py          writes contract/vectors/picture-scan.v1.json
  python3 tools/picture_scan_vectors.py --check  fails when it is out of date (tests/test_picture_scan.py)"""
import base64, json, os, sys, zlib

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
sys.path.insert(0, os.path.join(ROOT, "tools"))
from core import branding as BR, picture_scan as P  # noqa: E402
from picture_samples import samples  # noqa: E402

OUT = os.path.join(ROOT, "contract", "vectors", "picture-scan.v1.json")
SIZES = [("avatar", 1024, 1024, 500000), ("avatar", 200, 300, 900), ("avatar", 7000, 6999, 9000000), ("avatar", 1100, 1000, 1000),
         ("avatar", 1020, 1000, 1000), ("logo", 100, 500, 1000), ("logo", 400, 100, 1000), ("logo", 512, 512, 300000), ("logo", 50, 50, 10),
         ("cover", 2400, 800, 2000000), ("cover", 1300, 600, 9000000), ("cover", 300, 1000, 1000), ("cover", 6300, 2100, 100),
         ("product_photo", 1000, 800, 500000), ("product_photo", 2048, 2048, 8388608), ("product_photo", 500, 500, 8388609), ("nothing", 1, 1, 1)]


def build():
    pics = []
    for name, kind, im, expect in samples():
        raw = im.tobytes()
        got = P.scan(kind, im.width, im.height, raw)
        if [p["reason"] for p in got["problems"]] != expect:
            raise SystemExit(f"sample {name}: the scanner says {[p['reason'] for p in got['problems']]}, expected {expect}")
        pics.append({"name": name, "kind": kind, "w": im.width, "h": im.height, "rgba_z": base64.b64encode(zlib.compress(raw, 9)).decode(), "expect": got})
    return {"version": 1, "description": "LynkOmni's own picture scanner and the size rules. core/picture_scan.py and core/branding.py are the reference.",
            "pictures": pics, **build_rules()}


def build_rules():
    return {"distance": [{"a": [a, b], "expect": P.distance(a, b)} for a, b in (("0000000000000000", "ffffffffffffffff"), ("f63d3fced6f4c262", "f63d3fced6f4c263"), ("8000000000000001", "0000000000000000"))],
            "picture_problems": [{"a": [k, w, h, s], "expect": BR.picture_problems(k, w, h, s)} for k, w, h, s in SIZES],
            "size_rules": {k: BR.size_rules(k) for k in BR.KINDS}}


def check():
    """The kept pictures are the test cases: their answers and every other case must still be what the reference says. The
    pictures are not drawn again here (font drawing and squeezing differ a little between machines)."""
    with open(OUT, encoding="utf-8") as f:
        v = json.load(f)
    bad = []
    for p in v["pictures"]:
        raw = zlib.decompress(base64.b64decode(p["rgba_z"]))
        if P.scan(p["kind"], p["w"], p["h"], raw) != p["expect"]:
            bad.append(p["name"])
    fresh = build_rules()
    for key in ("distance", "picture_problems", "size_rules"):
        if v[key] != fresh[key]:
            bad.append(key)
    if bad:
        sys.exit("out of date: contract/vectors/picture-scan.v1.json " + ", ".join(bad) + " (run python3 tools/picture_scan_vectors.py)")


def main():
    if "--check" in sys.argv:
        check()
        return
    v = json.dumps(build(), indent=1, ensure_ascii=False, sort_keys=True) + "\n"
    with open(OUT, "w", encoding="utf-8") as f:
        f.write(v)
    print("wrote", os.path.relpath(OUT, ROOT))


if __name__ == "__main__":
    main()

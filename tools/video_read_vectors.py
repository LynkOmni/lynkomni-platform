#!/usr/bin/env python3
"""Shared cases for the video reader: core/video_read.py is the reference and ts/src/videoread.ts must give the same answer. The small
sample videos were drawn once (a moving test picture and a tone) and are kept in the case file itself; this tool only works out the answers.
  python3 tools/video_read_vectors.py [--check]          python3 tools/video_read_vectors.py --take FOLDER   (new samples)"""
import base64, json, os, random, sys, zlib

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
from core import video_read as V  # noqa: E402

OUT = os.path.join(ROOT, "contract", "vectors", "video-read.v1.json")


def build(kept):
    out = {"version": 1, "videos": [{"name": k["name"], "z": k["z"], "out": V.read(zlib.decompress(base64.b64decode(k["z"])))} for k in kept], "broken": []}
    r = random.Random(3)
    for k in kept:                                                        # the same files, cut short or with a few bytes changed: never a crash, always the same answer
        b = zlib.decompress(base64.b64decode(k["z"]))
        for _ in range(12):
            cut, at = r.choice([len(b), r.randrange(len(b))]), [[r.randrange(1200), r.randrange(256)] for _ in range(3)]
            c = bytearray(b[:cut])
            for i, v in at:
                if i < len(c): c[i] = v
            out["broken"].append({"of": k["name"], "cut": cut, "set": at, "out": V.read(c)})
    for b in (b"", b"MZ123", b"hello, this is text", b"\x89PNG\r\n\x1a\n0000"): out["broken"].append({"raw": base64.b64encode(b).decode(), "out": V.read(b)})
    return json.dumps(out, separators=(",", ":")) + "\n"


if __name__ == "__main__":
    if "--take" in sys.argv:
        d = sys.argv[sys.argv.index("--take") + 1]
        kept = [{"name": n, "z": base64.b64encode(zlib.compress(open(os.path.join(d, n), "rb").read(), 9)).decode()} for n in sorted(os.listdir(d))]
    else: kept = json.load(open(OUT, encoding="utf-8"))["videos"]
    text = build(kept)
    if "--check" in sys.argv:
        if open(OUT, encoding="utf-8").read() != text: print("contract/vectors/video-read.v1.json is out of date: run python3 tools/video_read_vectors.py"); sys.exit(1)
    else: open(OUT, "w", encoding="utf-8").write(text)

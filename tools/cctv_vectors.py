#!/usr/bin/env python3
"""LynkCCTV's register and shared cases (CCTV UPDATE, master blueprint section 89): checks catalog/cctv.v1.json, writes it into
ts/src/cctv.generated.ts, and writes the cases core/cctv.py and ts/src/cctv.ts must agree on.
  python3 tools/cctv_vectors.py          writes contract/vectors/cctv.v1.json and ts/src/cctv.generated.ts
  python3 tools/cctv_vectors.py --check  fails when a file is stale or the register is broken (tests/test_cctv.py)"""
import json
import os
import random
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
from core import cctv as C
from core import eyes as E  # noqa: E402
from core import keeper as K  # noqa: E402
from services import billing  # noqa: E402

OUT = os.path.join(ROOT, "contract", "vectors", "cctv.v1.json")
TS = os.path.join(ROOT, "ts", "src", "cctv.generated.ts")
WORDS = os.path.join(ROOT, "ts", "src", "camwords.generated.ts")


def words():
    """The search words without their rule text; every interface language but the written forms made from another one has its own."""
    with open(os.path.join(ROOT, "catalog", "camera-words.v1.json"), encoding="utf-8") as f:
        w = json.load(f)
    with open(os.path.join(ROOT, "design", "fonts", "scripts.v1.json"), encoding="utf-8") as f:
        langs = [x for x in re.findall(r'"code": "([^"]+)"', f.read())]
    lost = [x for x in langs if x not in w["words"] and x != "sr-Latn"]
    if lost or any(sorted(v) != sorted(w["words"]["en"]) or not all(v.values()) for v in w["words"].values()):
        raise SystemExit(f"camera-words.v1.json: words missing for {lost or 'a thing'}")
    return {k: v for k, v in w.items() if k not in ("version", "rule")}


SQUARE, BENT = [[1000, 1000], [5000, 1000], [5000, 5000], [1000, 5000]], [[0, 0], [9000, 0], [9000, 9000], [6000, 9000], [6000, 3000], [3000, 3000], [3000, 9000], [0, 9000]]


def problems(r):
    out = []

    def floats(x):
        return isinstance(x, float) or (isinstance(x, dict) and any(map(floats, x.values()))) or (isinstance(x, list) and any(map(floats, x)))
    if floats(r):
        out.append("no decimals in the register")
    for w in ("never watches, sells or shares", "never an accusation", "LynkAssist never decides about a person", "works with no connection", "toilet or a changing room", "works on its own"):
        if w not in r["rule"]:
            out.append(f"the rule says: {w}")
    F = [billing.FEATURES["lynkcctv"][0]]
    for x in billing.FEATURES["lynkcctv"][1:]:
        F.append({**F[-1], **x})
    for k in ("cameras", "sites", "clip_days"):
        if [f[k] for f in F] != r["limits"][k]:
            out.append(f"{k} agrees with billing.FEATURES")
    if any(t not in r["tiers"] for t in r["needs"].values()):
        out.append("every part starts at a tier")
    lv = [k for v in r["levels"].values() for k in v]
    if sorted(lv) != sorted(r["alarm_kinds"]) or set(r["alarm"]["answer_s"]) != set(r["levels"]):
        out.append("every kind of alarm has one level, and every level a time to answer")
    if set(r["roles"]["decide"]) - {"owner", "manager"} or "installer" in r["roles"]["operate"] + r["roles"]["check"]:
        out.append("an installer sets cameras up and never looks at what they recorded")
    return out


def T(rank, full=4000, small=400):
    return dict(full=full, small=small, rank=rank)


def build():
    rnd = random.Random(89)
    shapes = [SQUARE, BENT, [[0, 0], [1, 1]], [[0, 0], [5, 5], [9, 9]], [[0, 0], [10001, 0], [5, 5]]]
    pts = [[1000, 1000], [5000, 3000], [5001, 3000], [3000, 3000], [4500, 5000], [4500, 2999], [0, 9000], [10000, 10000]] + [[rnd.randrange(10001), rnd.randrange(10001)] for _ in range(40)]
    line = [[5000, 9000], [5000, 1000]]
    moves = [[[4000, 5000], [6000, 5000]], [[6000, 5000], [4000, 5000]], [[4000, 500], [6000, 500]], [[4000, 5000], [4900, 5000]], [[5000, 5000], [6000, 5000]], [[4000, 5000], [5000, 5000]]] + [[[rnd.randrange(10001) for _ in "xy"], [rnd.randrange(10001) for _ in "xy"]] for _ in range(40)]
    pieces, before = [], ""
    for i in range(4):
        p = dict(camera="c1", start=i * 60, end=i * 60 + 60, digest=f"{i:064x}")
        before = p["seal"] = C.seal("k", before, p["camera"], p["start"], p["end"], p["digest"])
        pieces.append(p)
    chains = [pieces, pieces[:2] + pieces[3:], [dict(pieces[0], digest="f" * 64)] + pieces[1:], pieces[:1] + [dict(pieces[1], end=121)] + pieces[2:], []]
    rows = [([], 0, 60), ([[0, 60]], 0, 60), ([[0, 20], [22, 60]], 0, 60), ([[0, 20], [23, 60]], 0, 60), ([[30, 40], [0, 35], [50, 90]], 10, 60), ([[70, 90]], 0, 60)]
    probs = [([], 4), ([], 0), (["offline"], 1), (["offline"], 4), (["offline", "weak_password", "old_software"], 7), (["offline"] * 5, 1)]
    return dict(shapes=[dict(points=s, why=C.shape_problem(s)) for s in shapes], inside=[dict(points=s, p=p, inside=C.inside(s, p)) for s in (SQUARE, BENT) for p in pts],
                line=line, crossed=[dict(before=a, after=b, way=C.crossed(line[0], line[1], a, b)) for a, b in moves],
                bytes=[dict(kbps=k, minutes=m, share_bp=s, out=C.bytes_a_day(k, m, s)) for k in (0, 512, 2048, 4001) for m in (0, 601, 1440) for s in (1, 3333, 10000)],
                days=[dict(disk=d, daily=y, days=C.days_on_disk(d, y)) for d in (0, 10**12, 2 * 10**12) for y in (0, 22_118_400_000, 10**12)],
                keep=[dict(site=s, country=c, days=C.keep_days(s, c)) for s in (7, 30, 400) for c in (None, 14, 400)],
                key="k", chains=[dict(pieces=c, at=C.chain_break("k", c)) for c in chains], gaps=[dict(pieces=p, start=a, end=b, out=C.gaps(p, a, b)) for p, a, b in rows], scores=[dict(problems=p, cameras=n, score=C.score(p, n)) for p, n in probs],
                keeper=[dict(f=f, out=K.health(f)) for f in [dict(used_bp=u, disk_ok=d, heat_tenths_c=h, busy_bp=b, late_s=l, lost_bp=o, spare_quiet_s=q, clock_ok=c) for u, d, h, b, l, o, q, c in ((4000, True, None, 3000, 0, 0, 2, True), (9000, True, 910, 8500, 5, 50, None, False), (9900, False, 800, 9700, 30, 500, 300, True), (8999, True, 799, 8499, 4, 49, 29, True))]],
                live=[dict(line=k, tiles=x, out=C.live_plan(k, x)) for k in (0, 20, 1000, 2500, 10_000, 100_000) for x in ([], [T(2), T(1), T(0), T(2)], [T(2)] * 16, [T(0), T(1), T(2, 6000, 6000)])])


def main(argv):
    bad = problems(C.REG)
    files = {OUT: json.dumps(build(), ensure_ascii=False, indent=1) + "\n",
             TS: "// GENERATED by tools/cctv_vectors.py from catalog/cctv.v1.json. Do not edit by hand.\nexport const CCTV_RULES = " + json.dumps(C.REG, ensure_ascii=False, separators=(",", ":")) + " as const;\n/** Somebody lying still (catalog/eyes.v1.json). */\nexport const EYES_LYING = " + json.dumps(E.REG["lying"], ensure_ascii=False, separators=(",", ":")) + " as const;\n",
             WORDS: "// GENERATED by tools/cctv_vectors.py from catalog/camera-words.v1.json. Do not edit by hand.\nexport const CAMERA_WORDS = " + json.dumps(words(), ensure_ascii=False, separators=(",", ":")) + " as const;\n"}
    for p, text in files.items():
        if "--check" in argv:
            now = ""
            if os.path.exists(p):
                with open(p, encoding="utf-8") as f:
                    now = f.read()
            if now != text:
                bad.append(f"{os.path.relpath(p, ROOT)} is stale: run python3 tools/cctv_vectors.py")
        elif not bad:
            with open(p, "w", encoding="utf-8") as f:
                f.write(text)
    print("\n".join(bad) if bad else "cctv: register, TypeScript copy and shared cases agree")
    return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))

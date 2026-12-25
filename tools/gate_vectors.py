#!/usr/bin/env python3
"""LynkGate's register and shared cases (GATE UPDATE, master blueprint section 90): checks catalog/gate.v1.json, writes it into
ts/src/gate.generated.ts, and writes the cases core/gate.py and ts/src/gate.ts must agree on.
  python3 tools/gate_vectors.py          writes contract/vectors/gate.v1.json and ts/src/gate.generated.ts
  python3 tools/gate_vectors.py --check  fails when a file is stale or the register is broken (tests/test_gate.py)"""
import json
import os
import random
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
from core import gate as G  # noqa: E402

OUT = os.path.join(ROOT, "contract", "vectors", "gate.v1.json")
TS = os.path.join(ROOT, "ts", "src", "gate.generated.ts")
H, DAY = 3600, 86400
P1 = dict(free_s=900, steps=[dict(up_to_s=H, price=200), dict(up_to_s=3 * H, price=500)], block_s=H, block=100, day_max=1500)
P2 = dict(free_s=0, steps=[dict(up_to_s=DAY, price=1000)], block_s=DAY, block=1000, day_max=1000)
WEEK, ALL = [0, 1, 2, 3, 4], [0, 1, 2, 3, 4, 5, 6]
T1 = dict(classes=dict(car=100, truck_5=400), per_km=dict(car=7, truck_5=31), weight=[dict(up_to_g=3_500_000, price=0), dict(up_to_g=12_000_000, price=250), dict(up_to_g=None, price=900)],
          times=[dict(days=WEEK, from_min=420, to_min=540, bp=15000), dict(days=ALL, from_min=1320, to_min=300, bp=5000)],
          space=[dict(used_bp=7000, bp=10000), dict(used_bp=9000, bp=12500), dict(used_bp=None, bp=20000)], emission=dict(zero=0, low=8000, standard=10000, high=13000, unknown=13000), max=5000, offset_s=3600, trailer_bp=15000)
T2 = dict(classes=dict(motorbike=50, car=150))
MON = 1794182400                                     # Monday 9 November 2026, 00:00 UTC
KEY = "sample-site-key"


def problems(r):
    out = []

    def floats(x):
        return isinstance(x, float) or (isinstance(x, dict) and any(map(floats, x.values()))) or (isinstance(x, list) and any(map(floats, x)))
    if floats(r):
        out.append("no decimals in the register")
    for w in ("never closes on a vehicle or a person", "never an accusation", "cash is always one of the ways", "only when the provider confirms it", "one-way code", "LynkAssist never opens a gate", "works on its own"):
        if w not in r["rule"]:
            out.append(f"the rule says: {w}")
    if len(r["types"]) != 21 or sum(t["main"] for t in r["types"].values()) != 8:
        out.append("21 gate types, 8 of them main")
    if any(t["tier"] not in r["tiers"] for t in r["types"].values()):
        out.append("every type starts at a tier")
    if "cash" not in r["pay"]["offline"] or set(r["pay"]["offline"]) & set(r["pay"]["confirmed_by_provider"]) or set(r["pay"]["ways"]) != set(r["pay"]["offline"]) | set(r["pay"]["confirmed_by_provider"]):
        out.append("cash works offline, and every other way waits for its provider")
    if not set(r["roles"]["decide"]) <= {"owner", "manager"} or "guard" in r["roles"]["manage"] + r["roles"]["money"]:
        out.append("a guard never manages the site or reads its income")
    if r["reversible"]["steps"] != ["closed", "empty", "confirmed", "lights", "open"]:
        out.append("a lane turns in five steps, in order")
    if "never in both" not in r["reversible"]["rule"].replace("never open in both", "never in both") or "never a price" not in r["emergency"]["rule"]:
        out.append("the lane and emergency rules say what never happens")
    if any(set(a) & set(b) for i, a in enumerate(r["plate"]["confused"]) for b in r["plate"]["confused"][:i]):
        out.append("a letter or digit is confused with one other only")
    return out


def build():
    rnd = random.Random(90)
    park = [dict(plan=n, came=1000, left=1000 + s, given=g, price=G.parking(p, 1000, 1000 + s, g)) for n, p in (("P1", P1), ("P2", P2))
            for s in (0, 1, 900, 901, H, H + 1, 3 * H, 3 * H + 1, 9 * H, 14 * H, DAY - 1, DAY, DAY + 1, 2 * DAY + 5 * H) for g in (0, 2 * H)]
    bad = [dict(plan=dict(P1, **c), why=G.parking_problem(dict(P1, **c))) for c in ({}, dict(steps=[]), dict(block_s=0), dict(day_max=400), dict(steps=[dict(up_to_s=H, price=200), dict(up_to_s=H, price=300)]), dict(steps=[dict(up_to_s=H, price=200), dict(up_to_s=2 * H, price=100)]), dict(free_s=-1))]
    tolls = []
    for n, t in (("T1", T1), ("T2", T2)):
        for _ in range(60):
            x = dict(cls=rnd.choice(list(t["classes"])), t=MON + rnd.randrange(14 * DAY), metres=rnd.randrange(400_000), grams=rnd.randrange(44_000_000), used_bp=rnd.randrange(10001),
                     emission=rnd.choice(G.REG["emissions"]), discount_bp=rnd.choice([0, 0, 1000, 3333, 10000]), exempt=rnd.random() < .05, trailer=rnd.random() < .2)
            tolls.append(dict(plan=n, x=x, out=G.toll(t, x)))
    cams = [None, dict(cls="car", sure=95), dict(cls="car", sure=89), dict(cls="van", sure=90), dict(cls="bus", sure=99), dict(cls="truck_3", sure=97), dict(cls="bicycle", sure=93)]
    sens = [None] + [dict(axles=a, height_mm=h, length_mm=n, trailer_axles=r) for a, h, n, r in ((2, 700, 2100, 0), (2, 800, 4400, 0), (3, 800, 4400, 1), (2, 1299, 5301, 0), (2, 1300, 9000, 0), (3, 1500, 12000, 0), (5, 1600, 16500, 3), (7, 1600, 22000, 3), (1, 800, 4000, 1))]
    sorts = [dict(camera=c, sensor=x, out=G.sort_vehicle(c, x)) for c in cams for x in sens]
    hours = [dict(h=h, t=MON + d * DAY + m * 60, offset=o, inside=G.in_hours(h, MON + d * DAY + m * 60, o)) for h in T1["times"] for d in (0, 5, 6) for m in (0, 299, 300, 419, 420, 539, 540, 1319, 1320, 1439) for o in (0, 3600, -18000)]
    zone_h = [dict(days=WEEK, from_min=420, to_min=1080)]
    zone = [dict(hours=zone_h, seen=s, t=t, offset=3600, due=G.zone_due(zone_h, s, t, 3600)) for t in (MON + 8 * H, MON + 5 * H, MON + 5 * DAY + 9 * H, MON + DAY + 8 * H) for s in ([], [MON + 7 * H])]
    splits = [dict(total=t, bp=b, out=G.split(t, b)) for t in (0, 1, 2, 100, 101, 99_999, 12_345_678) for b in ([10000], [7000, 3000], [3333, 3333, 3334], [1, 9999])]
    plates = ["RAB 123 C", "rab123c", "RAB-123.C", "ＲＡＢ１２３Ｃ", "80O1", "京A·12345", "أ ب ج 123", "กข 1234", "डीएल 01", "", " - "]
    codes = [dict(plate=p, norm=G.plate_norm(p), code=G.plate_code(KEY, p), near=G.plate_near(KEY, p)) for p in plates]
    tok = G.pass_token(KEY, "gp7", MON, MON + DAY)
    reads = [dict(key=k, token=x, out=G.pass_read(k, x)) for k in (KEY, "another-site") for x in (tok, tok.replace("gp7", "gp8"), tok[:-1] + ("0" if tok[-1] != "0" else "1"), "hello", tok + ".x")]
    fast = [dict(metres=m, seconds=s, fast=G.too_fast(m, s)) for m in (0, 1000, 200_000) for s in (-5, 0, 17, 18, 3599, 3600, 3601)]
    return dict(plans=dict(P1=P1, P2=P2), tolls=dict(T1=T1, T2=T2), key=KEY, parking=park, parking_problems=bad, toll=tolls, sorts=sorts, hours=hours, zone=zone, splits=splits, plates=codes, token=dict(id="gp7", start=MON, end=MON + DAY, token=tok, short=G.pass_short(KEY, "gp7", MON, MON + DAY)), reads=reads, fast=fast)


def main(argv):
    bad = problems(G.REG)
    files = {OUT: json.dumps(build(), ensure_ascii=False, indent=1) + "\n",
             TS: "// GENERATED by tools/gate_vectors.py from catalog/gate.v1.json. Do not edit by hand.\nexport const GATE_RULES = " + json.dumps({k: v for k, v in G.REG.items() if k != "cloud"}, ensure_ascii=False, separators=(",", ":")) + " as const;\n"}
    for p, text in files.items():
        if "--check" in argv:
            now = ""
            if os.path.exists(p):
                with open(p, encoding="utf-8") as f:
                    now = f.read()
            if now != text:
                bad.append(f"{os.path.relpath(p, ROOT)} is stale: run python3 tools/gate_vectors.py")
        elif not bad:
            with open(p, "w", encoding="utf-8") as f:
                f.write(text)
    print("\n".join(bad) if bad else "gate: register, TypeScript copy and shared cases agree")
    return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))

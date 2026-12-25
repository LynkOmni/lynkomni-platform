#!/usr/bin/env python3
"""Write ts/src/location.generated.ts (catalog/location.v1.json) and contract/vectors/location.v1.json (core/location.py on the
cases below); ts/test/location.test.ts proves the port agrees.

    python3 tools/location_vectors.py            writes both
    python3 tools/location_vectors.py --check    fails when either is stale or the register is broken"""
import json
import os
import random
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
from core import location as L  # noqa: E402

TS = os.path.join(ROOT, "ts", "src", "location.generated.ts")
VEC = os.path.join(ROOT, "contract", "vectors", "location.v1.json")
NOW = 1_800_000_000


def problems(r):
    out = []

    def floats(x):
        return isinstance(x, float) or (isinstance(x, dict) and any(map(floats, x.values()))) or (isinstance(x, list) and any(map(floats, x)))
    if floats(r):
        out.append("no decimals in the register")
    for w in ("never billed", "never in an event", "never a position", "A child is never tracked"):
        if w not in r["rule"]:
            out.append(f"the rule says: {w}")
    if r["subjects"]["child"]["store"] != "never" or "child" in r["views"]["position"]:
        out.append("a child is never tracked")
    if any("customer" in v for vs in r["views"]["position"].values() for v in vs):
        out.append("a customer never sees a position")
    if any(v["move_mms"] >= v["max_mms"] for k, v in r["kinds"].items() if k != "rule"):
        out.append("a kind moves below its highest speed")
    b = r["battery"]
    if not b["warn_percent"][0] > b["warn_percent"][1] > b["last_message_percent"] > 0:
        out.append("battery levels go down")
    m = r["report"]["moving_s"]
    if not m["free"] >= m["plus"] >= m["pro"] >= m["max"] >= 1:
        out.append("a higher plan never reports less often")
    return out


def drive(seed, kind, n=60):
    """A made-up run of positions with stops, gaps, repeats, late arrivals and stray positions (a fixed seed, so always the same)."""
    g = random.Random(seed)
    lat, lon, t, out = g.randrange(-60_000_000, 60_000_000), g.randrange(-179_000_000, 179_000_000), NOW - 40_000, []
    for i in range(n):
        still = (i // 9) % 3 == 2
        t += g.choice([10, 20, 30, 60, 60, 90]) if g.random() > 0.04 else 900
        if not still:
            lat += g.randrange(-200, 4000)
            lon += g.randrange(-200, 4000)
        x = {"device": g.choice(["a", "a", "b"]), "seq": i, "t": t, "lat": lat, "lon": lon, "acc_m": g.choice([5, 8, 15, 40, 120, 260]), "engine_on": g.random() > 0.3}
        if g.random() > 0.5:
            x["speed_mms"] = 0 if still else g.randrange(2000, 25000)
        if g.random() < 0.05:
            x["lat"] = min(90_000_000, lat + 20_000_000)
        if g.random() < 0.03:
            x["suspect"] = True
        out.append(x)
        if g.random() < 0.08:
            out.append(dict(x))
    g.shuffle(out)
    return {"kind": kind, "fixes": out}


def cases():
    g = random.Random(91)
    pairs = [[[0, 0], [0, 1_000_000]], [[0, 0], [1_000_000, 0]], [[51_507_400, -127_800], [48_856_600, 2_352_200]], [[-17_713_400, 179_990_000], [-17_713_400, -179_990_000]],
             [[90_000_000, 0], [-90_000_000, 0]], [[0, 0], [0, 180_000_000]], [[5, 5], [5, 5]], [[-1, 7], [2, 7]]]
    for _ in range(60):
        a = [g.randrange(-89_000_000, 89_000_000), g.randrange(-180_000_000, 180_000_001)]
        pairs.append([a, [g.randrange(-90_000_000, 90_000_001), g.randrange(-180_000_000, 180_000_001)]])
        pairs.append([a, [a[0] + g.randrange(-900_000, 900_000), max(-180_000_000, min(180_000_000, a[1] + g.randrange(-900_000, 900_000)))]])
    base = [4_050_000, 9_700_000]
    square = [[4_040_000, 9_690_000], [4_060_000, 9_690_000], [4_060_000, 9_710_000], [4_040_000, 9_710_000]]
    notch = [[0, 0], [40_000, 0], [40_000, 40_000], [20_000, 20_000], [0, 40_000]]
    dateline = [[-10_000, 179_990_000], [10_000, 179_990_000], [10_000, -179_990_000], [-10_000, -179_990_000]]
    zones = [{"shape": "circle", "lat": base[0], "lon": base[1], "radius_m": 500}, {"shape": "polygon", "points": square}, {"shape": "polygon", "points": notch},
             {"shape": "polygon", "points": dateline}, {"shape": "corridor", "points": [square[0], base, square[2]], "width_m": 400}]
    spots = [base, square[0], [4_040_000, 9_700_000], [4_030_000, 9_700_000], [30_000, 15_000], [20_000, 30_000], [20_000, 20_000], [0, 180_000_000], [0, -180_000_000], [0, 179_980_000], [0, 0], [4_050_000, -170_300_000], [20_000, -179_990_000]]
    spots += [[base[0] + g.randrange(-15_000, 15_000), base[1] + g.randrange(-15_000, 15_000)] for _ in range(20)]
    bad = [{"shape": "star"}, {"shape": "circle", "lat": 91_000_000, "lon": 0, "radius_m": 5}, {"shape": "polygon", "points": square[:2]},
           {"shape": "corridor", "points": [[0, 0], [0, 2_000_000]], "width_m": 5}, {"shape": "corridor", "points": [[0, 200_000_000], [0, 0]], "width_m": 100}] + zones
    kinds = list(L.KINDS)
    runs = [drive(i, kinds[i % len(kinds)]) for i in range(18)]
    for r in runs:
        j = L.join(r["fixes"], r["kind"], NOW, 86_400)
        mid = r["fixes"][0]
        z = {"shape": "circle", "lat": mid["lat"], "lon": mid["lon"], "radius_m": 1500}
        r.update(states=[[x["device"], x["seq"], x["state"]] for x in j["kept"]], refused=j["refused"], zone=z, moves=L.zone_moves(j["kept"], z, 600),
                 trips=L.trips(j["kept"], r["kind"]), idling=L.idling(j["kept"], r["kind"]))
    ok = {"device": "a", "seq": 1, "t": NOW, "lat": 1, "lon": 1, "acc_m": 5}
    refusals = [ok, dict(ok, lat=1.5), dict(ok, lon=180_000_001), dict(ok, acc_m=-1), dict(ok, t=NOW + 121), dict(ok, t=NOW + 120), dict(ok, t=NOW - 86_401), dict(ok, speed_mms=-1),
                {"device": "a", "seq": 1}]
    flags = [{}, {"owned": True}, {"consent": True}, {"consent": True, "on_shift": True}, {"on_shift": True}, {"share_on": True}]
    viewers = ["owner", "manager", "dispatcher", "assigned_driver", "self", "share_grantee", "customer_served", "customer", "support", "staff"]
    subjects = list(L.REG["subjects"]) + ["stranger"]
    return {
        "note": "GENERATED by tools/location_vectors.py from core/location.py. Do not edit by hand. Every place is made up.", "now": NOW,
        "distances": [{"a": a, "b": b, "mm": L.distance_mm(a, b)} for a, b in pairs],
        "zones": [{"zone": z, "problems": L.zone_problems(z)} for z in bad],
        "inside": [{"p": p, "zone": i, "in": L.in_zone(p, z)} for i, z in enumerate(zones) for p in spots], "zone_list": zones,
        "off_line": [{"p": p, "mm": L.off_line_mm(p, square)} for p in spots[:4] + spots[13:]], "line": square,
        "refusals": [{"fix": x, "why": L.refuse(x, NOW, 86_400)} for x in refusals], "runs": runs,
        "store": [{"subject": s, "f": f, "out": L.may_store(s, **f)} for s in subjects for f in flags],
        "see": [{"viewer": v, "subject": s, "f": f, "out": L.may_see(v, s, **f)} for v in viewers for s in subjects for f in ({}, {"serving": True}, {"share_on": True})],
        "report": [{"tier": t, "moving": m, "battery": b, "sos": s, "out": L.report_every(t, m, b, s)} for t in L.REG["report"]["moving_s"] for m in (True, False) for b in (None, 50, 20, 10, 3) for s in (True, False)],
        "battery": [{"before": a, "now": b, "out": L.battery_says(a, b)} for a in (None, 100, 21, 20, 11, 6, 5, 3) for b in (90, 20, 15, 10, 6, 5, 2)],
        "silence": [{"every": e, "gone": d, "battery": b, "out": L.silence(NOW - d, e, NOW, b)} for e in (1, 60, 300, 900) for d in (0, 899, 900, 2699, 2700) for b in (None, 60, 5)],
    }


def outputs():
    ts = ("// GENERATED by tools/location_vectors.py from catalog/location.v1.json. Do not edit by hand.\n"
          "export const LOCATION = " + json.dumps(L.REG, ensure_ascii=False, separators=(",", ":")) + " as const;\n")
    return {TS: ts, VEC: json.dumps(cases(), ensure_ascii=False, separators=(",", ":")) + "\n"}


def main(argv):
    bad = problems(L.REG)
    for path, text in outputs().items():
        if "--check" in argv:
            now = ""
            if os.path.exists(path):
                with open(path, encoding="utf-8") as f:
                    now = f.read()
            if now != text:
                bad.append(f"{os.path.relpath(path, ROOT)} is stale: run python3 tools/location_vectors.py")
        elif not bad:
            with open(path, "w", encoding="utf-8") as f:
                f.write(text)
    print("\n".join(bad) if bad else "location: register, TypeScript copy and vectors agree")
    return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))

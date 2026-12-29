#!/usr/bin/env python3
"""Write ts/src/mesh.generated.ts (catalog/mesh.v1.json) and contract/vectors/mesh.v1.json (core/mesh.py on the cases below);
ts/test/mesh.test.ts proves the port agrees.

    python3 tools/mesh_vectors.py            writes both
    python3 tools/mesh_vectors.py --check    fails when either is stale or the register is broken"""
import json
import os
import random
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
from core import mesh as M  # noqa: E402

TS = os.path.join(ROOT, "ts", "src", "mesh.generated.ts")
VEC = os.path.join(ROOT, "contract", "vectors", "mesh.v1.json")
NOW = 1_800_000_000


def problems(r):
    out = [f"the rule says: {w}" for w in ("never money", "takes no fee", "sent, awaiting cloud", "until the cloud itself accepts it") if w not in r["rule"]]
    out += [f"{k}: no such area" for k, v in r["records"].items() if v["area"] not in r["areas"]]
    out += [f"{k}: no such way of joining" for k, v in r["records"].items() if v["join"] not in ("add", "sum", "steps", "latest")]
    never = " ".join(r["never"])
    out += [f"never carried in clear: {w}" for w in ("money", "PIN", "private chat", "health", "ballot", "position") if w not in never]
    if r["wire"] not in r["speaks"]:
        out.append("a device speaks its own version")
    return out


def cases():
    rnd, out = random.Random(49), {}
    ways = list(M.WAYS)
    links = []
    for n in (1, 2, 5, 9, 14):
        for _ in range(4):
            dev = {f"d{i:02}": sorted(rnd.sample(ways, rnd.randint(1, 3))) for i in range(n)}
            ids = sorted(dev)
            near = [[a, b, sorted(rnd.sample(ways, rnd.randint(1, 3)))] for i, a in enumerate(ids) for b in ids[i + 1:] if rnd.random() < 0.55]
            got = M.plan_links(dev, near)
            links.append({"devices": dev, "near": near, "links": got, "islands": M.islands(ids, got)})
    out["links"] = links
    base = {"business": "b1", "place": "p1", "key_set": 3, "from": NOW - 10, "until": NOW + 86400, "areas": ["sales"]}
    ps = [{}, {"place": "p2"}, {"business": "b2"}, {"key_set": 2}, {"until": NOW}, {"from": NOW + 5}, {"areas": []}, {"areas": ["money"]}, {"from": NOW - 1, "until": NOW + 15 * 86400}]
    out["passes"] = [{"pass": {**base, **x}, "why": M.pass_ok({**base, **x}, "b1", "p1", 3, NOW)} for x in ps]
    pk = {"id": "x", "kind": "batch", "made": NOW - 60, "hops": 1, "size": 1000, "business": "b2", "wire": 1}
    dv = {"business": "b1", "carry": True, "battery": 60, "charging": False, "used": 0, "held": []}
    tries = [({}, {}), ({"wire": 9}, {}), ({"kind": "money"}, {}), ({}, {"held": ["x"]}), ({"hops": 9}, {}), ({"hops": 8}, {}), ({"made": NOW - 604800}, {}), ({"made": NOW - 604799}, {}), ({}, {"carry": False}),
             ({"business": "b1"}, {"carry": False}), ({}, {"battery": 19}), ({}, {"battery": 19, "charging": True}), ({"kind": "sos"}, {"battery": 3, "carry": False, "used": 20971520}), ({"kind": "sos", "made": NOW - 86400}, {}),
             ({}, {"used": 20970521}), ({}, {"used": 20970520}), ({"business": "b1"}, {"used": 20971520})]
    out["pass_on"] = [{"packet": {**pk, **a}, "device": {**dv, **b}, "why": M.pass_on({**pk, **a}, {**dv, **b}, NOW)} for a, b in tries]
    packets = [{"id": f"k{i}", "kind": rnd.choice(list(M.REG["first"])), "made": NOW - rnd.randint(0, 50), "size": rnd.choice([200, 5000, 16384, 16385, 70000])} for i in range(24)]
    out["fits"] = [{"packets": packets, "way": w, "budget": b, "ids": M.fits(packets, w, b)} for w in ways for b in (0, 6000, 40000, 400000)]
    out["missing"] = [{"have": h, "theirs": t, "ask": M.missing(h, t)} for h, t in (({}, {"a": 3}), ({"a": 3}, {"a": 3}), ({"a": 1, "b": 9}, {"b": 4, "a": 2, "c": 1}))]
    out["records"] = [{"kind": k, "value": v, "why": M.record_ok({"kind": k, "value": v})} for k, v in (("StockMoved", 3), ("StockMoved", 1.5), ("StockMoved", True), ("TicketShared", "ready"), ("TicketShared", "burnt"), ("PaymentOrder", 1), ("TableShared", "open"))]
    views = []
    for _ in range(12):
        rs, clock, num = [], {}, {}
        seen = {d: {} for d in "abc"}
        for _ in range(rnd.randint(3, 16)):
            d = rnd.choice("abc")
            o = rnd.choice("abc")
            for q, n in seen[o].items():                 # d hears what o knows
                seen[d][q] = max(seen[d].get(q, 0), n)
            clock[d] = max(clock.get(d, 0), clock.get(o, 0)) + 1
            num[d] = num.get(d, 0) + 1
            kind = rnd.choice(["StockMoved", "StockCounted", "TicketShared", "TableShared", "SaleShared"])
            v = {"StockMoved": rnd.randint(-5, 9), "StockCounted": rnd.randint(0, 20), "TicketShared": rnd.choice(["new", "cooking", "ready", "served"]), "TableShared": rnd.choice(["open", "asked to pay", "élan"]), "SaleShared": f"s{len(rs)}"}[kind]
            rs.append({"dev": d, "n": num[d], "at": clock[d], "kind": kind, "key": rnd.choice(["k1", "k2"]), "value": v, "seen": dict(seen[d])})
            seen[d][d] = num[d]
        want = M.view(rs)
        for _ in range(5):
            assert M.view(rnd.sample(rs, len(rs)) + rs[:2]) == want       # any order, and twice, is the same
        views.append({"records": rs, "view": want})
    out["views"] = views
    ds = [{"id": f"d{i}", "mains": rnd.random() < 0.4, "ways": sorted(rnd.sample(ways, rnd.randint(0, 3))), "since": NOW - rnd.randint(0, 3), "on": rnd.random() < 0.8} for i in range(8)]
    out["keeper"] = [{"devices": ds[:n], "id": M.keeper(ds[:n])} for n in range(9)]
    out["upload"] = [{"a": a, "ok": M.upload_ok(*a)} for a in (["none", 1, True, 0], ["wifi", 9, False, 9 ** 9], ["mobile", 100, False, 5242780], ["mobile", 101, False, 5242780], ["mobile", 101, True, 9 ** 9])]
    held = [{"id": "o", "own": True, "kind": "batch", "size": 50, "made": 1}, {"id": "h", "own": False, "kind": "sos", "size": 10, "made": 1}, {"id": "f", "own": False, "kind": "file", "size": 20, "made": 9}, {"id": "g", "own": False, "kind": "batch", "size": 15, "made": 2}, {"id": "n", "own": False, "kind": "batch", "size": 5, "made": 7}]
    out["room"] = [{"held": held, "need": n, "limit": 100, "drop": M.make_room(held, n, 100)} for n in (0, 1, 20, 21, 35, 40, 41)]
    out["near"] = [{"ago": a, "word": M.near(NOW - a, NOW)} for a in (0, 29, 30, 299, 300)]
    out["guard"] = [{"a": a, "word": M.guard(*a)} for a in ([0, 0, None, NOW], [240, 0, None, NOW], [239, 4, None, NOW], [1, 5, None, NOW], [0, 5, NOW - 899, NOW], [0, 0, NOW - 900, NOW])]
    out["pieces"] = [{"size": n, "pieces": M.pieces(n)} for n in (0, 1, 65536, 65537, 26214400, 26214401)]
    nb = {"b": [0, 1, 2, 3], "c": [2, 3, 4], "d": [4]}
    out["ask"] = [{"total": 7, "held": h, "neighbours": nb, "ask": M.ask_pieces(7, h, nb)} for h in ([], [0, 4], [0, 1, 2, 3, 4, 5, 6])]
    key, devs = bytes(range(32)), ["till", "kitchen", "phone-7"]
    tag = M.called(key, "kitchen", NOW)
    out["called"] = [{"key": key.hex(), "device": d, "at": t, "tag": M.called(key, d, t).hex()} for d in devs for t in (NOW, NOW + 899, NOW + 900)]
    out["who_called"] = [{"tag": h.hex(), "key": k.hex(), "devices": devs, "at": t, "who": M.who_called(h, k, devs, t)} for h, k, t in
                         ((tag, key, NOW), (tag, key, NOW + 1799), (tag, key, NOW + 1800), (tag, key, NOW - 1), (tag, key, NOW - 901), (tag, bytes(32), NOW), (bytes(8), key, NOW))]
    out["look"] = [{"a": [o, j, b, c, h], "out": M.look(o, j, b, c, h)} for o in (True, False) for j in (True, False) for b, c in ((90, False), (19, False), (19, True), (20, False)) for h in (True, False)]
    out["wait"] = [{"failed": n, "device": d, "s": M.wait_s(n, d)} for d in devs for n in (0, 1, 3, 6, 7, 60)]
    out["steps"] = []
    for c in links[4:16]:
        for me in sorted(c["devices"])[:3]:
            had = [{"to": k["b"] if k["a"] == me else k["a"], "way": k["way"], "planned": NOW - rnd.choice([0, 200])} for k in c["links"] if me in (k["a"], k["b"]) and rnd.random() < 0.5]
            had += [{"to": "old", "way": "bluetooth", "planned": NOW - t} for t in rnd.sample((44, 45), 1)]
            out["steps"].append({"me": me, "open": had, "plan": c["links"], "do": M.steps(me, had, c["links"], NOW)})
    return out


def main():
    bad = problems(M.REG)
    if bad:
        print("\n".join(bad))
        return 1
    files = {TS: "// GENERATED by tools/mesh_vectors.py from catalog/mesh.v1.json. Do not edit by hand.\nexport const MESH = " + json.dumps(M.REG, ensure_ascii=False, separators=(",", ":")) + " as const;\n",
             VEC: json.dumps(cases(), ensure_ascii=False, separators=(",", ":")) + "\n"}
    if "--check" in sys.argv:
        stale = [p for p, t in files.items() if not os.path.exists(p) or open(p, encoding="utf-8").read() != t]
        print("stale: " + ", ".join(stale) if stale else "mesh: register, TypeScript copy and cases agree")
        return 1 if stale else 0
    for p, t in files.items():
        with open(p, "w", encoding="utf-8") as f:
            f.write(t)
    print("mesh: written")
    return 0


if __name__ == "__main__":
    sys.exit(main())

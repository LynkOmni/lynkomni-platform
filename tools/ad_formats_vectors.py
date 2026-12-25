#!/usr/bin/env python3
"""Writes ts/src/adformats.generated.ts from catalog/ad-formats.v1.json, and the shared cases contract/vectors/ad-formats.v1.json
(core/ad_formats.py) and contract/vectors/ad-reach.v1.json (core/ad_reach.py).   python3 tools/ad_formats_vectors.py [--check]"""
import copy, json, os, random, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
from core import ad_formats as F, ad_reach as Q  # noqa: E402

PL = [p for p in F.PLATFORM if p != "lynkomni"]


def brief(r):
    w = lambda n: "é" * n if r.random() < 0.2 else "Fresh bread every morning until six"[:n] if n < 35 else "x" * n  # noqa: E731
    return {"files": [{"w": r.choice([500, 600, 1080, 1920, 2400]), "h": r.choice([314, 600, 750, 1080, 1920]), **({"ms": r.choice([900, 5000, 6000, 6001, 15000, 61000])} if r.random() < 0.4 else {}),
                       **({"crop": {r.choice(list(F.R["ratios"])): [r.choice([0, 50, 100]), 30, r.choice([100, 200, 999])]}} if r.random() < 0.3 else {})} for _ in range(r.choice([0, 1, 1, 1, 2, 4, 11]))],
            "words": {k: [w(r.choice([5, 25, 30, 31, 90, 91, 126])) for _ in range(r.choice([1, 1, 3, 6, 16]))] + ([" "] if r.random() < 0.1 else []) for k in r.sample(["text", "headline", "description", "subject", "choice", "name"], 3)}, "products": r.choice([[], ["p1"]])}


def formats():
    r, out = random.Random(11), {"misses": [], "status": [], "find": [], "spread": []}
    ids = list(F.FORMAT)
    for k in range(342):
        f, b = ids[k % len(ids)], brief(r); out["misses"].append({"f": f, "b": b, "out": F.misses(f, b)})
    for k in range(300):
        live = r.sample(PL, r.randrange(12)); a = [ids[r.randrange(len(ids))], r.choice(F.R["tiers"]), live, r.sample(live, r.randrange(len(live) + 1)), r.choice([[], ["apps"], ["search", "photo"]])]
        out["status"].append({"a": a, "out": F.status(*a)})
    for g in F.R["goals"]:
        for _ in range(8):
            a = [g, r.sample(["words", "photo", "video", "products", "sound"], r.randrange(1, 6)), r.choice(F.R["tiers"]), ["meta", "google", "tiktok"], r.sample(["meta", "google", "tiktok"], r.randrange(4))]
            out["find"].append({"a": a, "out": F.find(*a)})
    for _ in range(1): b = brief(r); out["spread"].append({"b": b, "out": F.spread(b, "max", PL, PL)})
    return out


def reach(seed):
    r = random.Random(seed); ks = r.sample(["meta", "google", "tiktok", "lynkomni", "x"], r.randrange(2, 6)); total = r.choice([1, 999, 100_000, 10_000_000_01])
    w = {k: r.randrange(1, 9) for k in ks}; q, steps = Q.Reach(total, Q.split(total, w)), []
    for n in range(60):
        do, k = r.choice(["ask", "ask", "ask", "answer", "answer", "answer", "spent", "spent", "move", "move", "lose", "back"] + (["stop"] if n > 40 else [])), r.choice(ks); a, res = [], None
        if do == "ask": res = q.ask()
        elif do == "answer": a = [k, r.random() < 0.85, "" if r.random() < 0.5 else "words"]; res = q.answer(*a)
        elif do == "spent": a = [k, min(q.p[k]["has"], q.p[k]["spent"] + r.randrange(max(1, q.p[k]["has"] // 6 + 1)))]; q.spent(*a)
        elif do == "move": a = [{x: r.choice([0, 3, 10, 40]) for x in ks}]; res = q.move(*a)
        elif do == "lose":
            if r.random() < 0.7: continue
            a = [k, "down"]; q.lose(*a)
        elif do == "back": a = [k]; q.back(*a)
        else: q.stop()
        steps.append({"do": do, "a": a, "res": res, "p": copy.deepcopy(q.p)})
    return {"total": total, "weights": w, "steps": steps}


def truths():
    r, out = random.Random(5), []
    for _ in range(20):
        o = [{"id": f"o{r.randrange(40)}", "by": r.choice(["", "meta", "google", "other"]), "state": r.choice(["confirmed"] * 5 + ["returned", "cancelled"])} for _ in range(50)]
        c = {"meta": r.randrange(60), "google": r.randrange(60)}; out.append({"o": o, "c": c, "out": Q.truth(o, c)})
    return out


def files():
    d = lambda x: json.dumps(x, ensure_ascii=False, separators=(",", ":")) + "\n"  # noqa: E731
    keep = {k: v for k, v in F.R.items() if k not in ("agreed", "rule", "offline", "alone", "never")}
    keep["plans"] = {k: v for k, v in keep["plans"].items() if k != "note"}; keep["reach"] = {k: v for k, v in keep["reach"].items() if k != "rule"}
    return {"ts/src/adformats.generated.ts": "/** Made by tools/ad_formats_vectors.py from catalog/ad-formats.v1.json; never edit by hand. */\nexport const AD_FORMATS = " + d(keep)[:-1] + " as const;\n",
            "contract/vectors/ad-formats.v1.json": d(formats()), "contract/vectors/ad-reach.v1.json": d({"runs": [reach(s) for s in range(14)], "truth": truths(), "abroad": [[c, x, Q.abroad(c, x)] for c in (1, 999, 1_000_000_01) for x in ([1, 1], [1451, 100], [92, 100], [7, 3])]})}


if __name__ == "__main__":
    bad = []
    for p, t in files().items():
        q = os.path.join(ROOT, p)
        if "--check" in sys.argv:
            if not os.path.exists(q) or open(q, encoding="utf-8").read() != t: bad.append(p)
        else: open(q, "w", encoding="utf-8").write(t)
    if bad: print("out of date, run python3 tools/ad_formats_vectors.py:", *bad); sys.exit(1)

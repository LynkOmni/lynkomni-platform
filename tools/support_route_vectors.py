#!/usr/bin/env python3
"""Shared examples for LynkSupport's routing (SUPPORT, 2026-12-25): core/support_route.py is the reference, ts/src/supportroute.ts must agree.
  python3 tools/support_route_vectors.py          writes contract/vectors/support-route.v1.json
  python3 tools/support_route_vectors.py --check  fails when it is out of date (tests/test_support_route.py)

The 5,000 tickets of SUP-22 are not written out: both sides make them with the same small generator and compare one fingerprint."""
import hashlib
import json
import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
from core import support_route as S  # noqa: E402

OUT = os.path.join(ROOT, "contract", "vectors", "support-route.v1.json")
LANGS = ["en", "fr", "ar", "sw", "pt", "hi"]
COUNTRIES = ["RW", "KE", "GH", "TD", "FR", "DE", "JO", "AE", "BR", "US", "IN", "JP"]


def dice(seed):
    """The generator both sides use: whole numbers only."""
    x = seed
    while True:
        x = (x * 48271) % 2147483647
        yield x


def world(seed, n):
    d = dice(seed)
    pick = lambda xs: xs[next(d) % len(xs)]  # noqa: E731
    topics, issues = S.REG["topics"], S.R["issues"]
    services = [s for v in S.R["families"].values() for s in v]
    skills = sorted({i["skill"] for i in issues if i["skill"]} | set(S.R["families"]))
    desks = [x["id"] for x in S.REG["desks"]]
    helpers = []
    for k in range(60):
        c = pick(COUNTRIES)
        h = {"id": f"h{k:02d}", "desk": pick(desks), "langs": [pick(LANGS), pick(LANGS)], "load": next(d) % 5, "last": next(d) % 1000, "hard": next(d) % 4,
             "wins_bp": next(d) % 10000, "country": c, "region": S.region(c), "knows": [f"a{next(d) % 300}"]}
        if next(d) % 3:
            h["skills"] = sorted({pick(skills) for _ in range(12)})
        if next(d) % 4 == 0:
            h["rights"] = ["payment_view", "billing_view"]
        if next(d) % 3 == 0:
            h["refreshed"] = sorted({pick(issues)["id"] for _ in range(6)})
        helpers.append(h)
    out = []
    for k in range(n):
        i = pick(issues) if next(d) % 3 else None
        topic = i["topic"] if i else pick(topics)
        service, side, asks, c = pick(services), "external" if next(d) % 5 == 0 else "internal", pick(S.REG["asks"]), pick(COUNTRIES)
        need = S.needs(topic, service, i and i["id"])
        t = {"account": f"a{next(d) % 300}", "desk": S.desk(topic, side, asks, service), "skill": need["skill"], "right": need["right"], "country": c, "region": S.region(c),
             "lang": pick(LANGS), "hard": next(d) % 2 == 0, "before": f"h{next(d) % 60:02d}" if next(d) % 4 == 0 else None, "about": [f"h{next(d) % 60:02d}"] if topic == "complaint" else []}
        if i and next(d) % 6 == 0:
            t["fresh"] = i["id"]
        out.append((dict(topic=topic, service=service, side=side, asks=asks, issue=i and i["id"]), t))
    return helpers, out


def answer(ask, t, helpers):
    h, step = S.choose(t, helpers)
    return f"{t['desk']}|{t['skill']}|{t['right'] or ''}|{h or ''}|{step}"


def build():
    helpers, some = world(7, 300)
    cases = [{"ask": a, "ticket": t, "answer": answer(a, t, helpers)} for a, t in some]
    many_helpers, many = world(20261225, 5000)
    print_ = hashlib.sha256("\n".join(answer(a, t, many_helpers) for a, t in many).encode()).hexdigest()
    d = dice(11)
    lines = []
    for n in range(80):
        asked = next(d) % 500
        lines.append({"fast": next(d) % 9 == 0, "risk": next(d) % 4 == 0, "promise": asked + next(d) % 400, "level": S.REG["levels"][next(d) % 4], "stops": S.R["stops"][next(d) % 4], "asked": asked, "n": n})
    return {"version": 1, "helpers": helpers, "cases": cases, "many": {"seed": 20261225, "n": 5000, "sha256": print_},
            "line": lines, "order": [x["n"] for x in sorted(lines, key=S.order_key)], "regions": {c: S.region(c) for c in COUNTRIES},
            "shop": [{"topic": t, "side": s, "asks": a, "asked": w, "at": 10_000, "answer": list(S.shop_first(t, s, a, w, 10_000))} for t in ("orders", "payments", "fraud") for s in ("internal", "external") for a in ("person", "organisation") for w in (None, 10_000, 5_681, 5_680, 1)]}


def main(argv):
    t = json.dumps(build(), ensure_ascii=False, indent=1) + "\n"
    if "--check" in argv:
        with open(OUT, encoding="utf-8") as f:
            return 0 if f.read() == t else (print("contract/vectors/support-route.v1.json is stale: run python3 tools/support_route_vectors.py") or 1)
    with open(OUT, "w", encoding="utf-8") as f:
        f.write(t)
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))

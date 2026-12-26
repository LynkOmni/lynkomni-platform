#!/usr/bin/env python3
"""Shared cases for LynkBooking's flights (section 8, blueprint 64.12): core/travel.py is the reference and ts/src/flightlive.ts with
ts/src/flightcare.ts must agree on every one (ts/test/travel_vectors.test.ts).

    python3 tools/travel_vectors.py            writes contract/vectors/travel.v1.json
    python3 tools/travel_vectors.py --check    fails when it is out of date"""
import json
import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
from core import travel as K  # noqa: E402

OUT = os.path.join(ROOT, "contract", "vectors", "travel.v1.json")
T0 = 1_796_115_600                                         # 1 December 2026, 09:00 UTC
Z = {"NBO": "Africa/Nairobi", "AKL": "Pacific/Auckland", "HNL": "Pacific/Honolulu", "LHR": "Europe/London"}


def leg(n, a, b, dep, hours): return {"airline": "XA", "number": n, "from": {"code": a, "zone": Z[a], "country": "XX"}, "to": {"code": b, "zone": Z[b], "country": "XX"}, "dep": dep, "arr": dep + hours * 3600}
def fare(a, t): return {"adult": {"base": a, "tax": t}, "child": {"base": a * 3 // 4, "tax": t}, "infant": {"base": a // 10, "tax": t // 8}}


def offer(cut, cur, terms, bags, fall=0, zone=("NBO", "LHR")):
    return {"id": "o", "supplier": "S", "currency": cur, "bags": bags, "bag_price": 2_999, "hold": None, "ends": T0 + 9000, "card": True, "alone_age": None,
            "terms": {"cancel": terms, "cancel_fee": cut, "change": "fee", "change_fee": 4_000, "free_s": 86_400, "moved_min": 180, "refund_days": 7, "back_order": "credit_first" if cut % 2 else "card_first"},
            "slices": [{"legs": [leg("1", *zone, T0 + 60 * 86_400 + 13 * 3600, 9)], "fare": fare(33_333 - fall, 7_777)}, {"legs": [leg("2", *zone[::-1], T0 + 75 * 86_400, 9)], "fare": fare(28_001, 6_543)}]}


PARTIES = [["1990-05-05"], ["1990-05-05", "1988-01-01", "2016-02-29", "2024-02-10"], ["2025-02-01", "1970-12-31"], ["2015-01-30", "1995-07-07", "2025-01-31"]]


def build():
    prices, backs, less = [], [], []
    for cur in ("USD", "JPY"):
        for z in (("NBO", "LHR"), ("AKL", "HNL"), ("HNL", "AKL")):
            for borns in PARTIES:
                for bags in (0, 3, 7):
                    o = offer(5_000, cur, "fee", 1, 0, z); a = K.ages(o, borns); prices.append({"offer": o, "borns": borns, "bags": bags, "fee": 475, "ages": a, "price": K.price(o, a, bags, 475)})
    for terms in ("all", "fee", "taxes"):
        for cut in (4_999, 90_000):
            for borns in PARTIES[1:2]:
                for flown in ([], [0]):
                    for right in (False, True):
                        for later in (3_600, 200_000):
                            o = offer(cut, "USD", terms, 1); a = K.ages(o, borns); p = K.price(o, a, 5, 475); credit = p["total"] // 3
                            r = {"offer": o, "ages": a, "bags": 5, "price": p, "made": T0, "right": right, "flown": flown, "paid": [{"amount": credit, "how": "credit"}, {"amount": p["total"] - credit, "how": "card"}]}
                            case = {"order": {k: v for k, v in r.items() if k != "price"}, "fee": 475, "now": T0 + later}
                            backs.append({**case, "out": K.cancelling(r, T0 + later)})
                            for fall in (1_000, 30_000): less.append({**case, "fall": fall, "cheaper": K.cheaper(r, offer(cut, "USD", terms, 1, fall), T0 + later, 475), "offer": offer(cut, "USD", terms, 1, fall)})
    return {"note": "Written by tools/travel_vectors.py. Do not edit by hand.", "prices": prices, "cancelling": backs, "cheaper": less}


def main():
    text = json.dumps(build(), sort_keys=True, separators=(",", ":")) + "\n"
    if "--check" in sys.argv:
        with open(OUT, encoding="utf-8") as f: ok = f.read() == text
        print("travel vectors agree" if ok else "contract/vectors/travel.v1.json is stale: run python3 tools/travel_vectors.py"); return 0 if ok else 1
    with open(OUT, "w", encoding="utf-8") as f: f.write(text)
    return 0


if __name__ == "__main__": sys.exit(main())

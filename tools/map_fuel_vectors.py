"""Writes contract/vectors/map-fuel.v1.json from core/map_rules.py fuel_price; ts/test/mapfuel.test.ts proves that the page's own rule
(ts/src/mapfuel.ts mfPrice) shows the same price. Run after a change to either.

    python3 tools/map_fuel_vectors.py [--check]"""
import json
import os
import random
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
from core import map_rules as R  # noqa: E402

OUT = os.path.join(ROOT, "contract", "vectors", "map-fuel.v1.json")


def main(check):
    r, now, cases = random.Random(729), 1_798_000_000, []
    for n in range(80):
        told = [{"fuel": r.choice(["petrol", "petrol", "diesel"]), "minor": r.choice([1600, 1605, 1610, 1650, 1700, 16, 160_000, 0]), "currency": r.choice(["KES", "KES", "KES", "USD"]), "t": now - r.randrange(0, 9 * 86_400), "by": f"p{r.randrange(8)}"} for _ in range(n % 16)]
        cases.append({"told": told, "price": R.fuel_price(told, "petrol", "KES", now)})
    text = json.dumps({"rule": "core/map_rules.py fuel_price", "now": now, "cases": cases}, indent=0) + "\n"
    if check: sys.exit(0 if os.path.exists(OUT) and open(OUT, encoding="utf-8").read() == text else "map-fuel.v1.json is stale: run python3 tools/map_fuel_vectors.py")
    with open(OUT, "w", encoding="utf-8") as f: f.write(text)
    print(sum(c["price"] is not None for c in cases), "of", len(cases), "have a price")


if __name__ == "__main__": main("--check" in sys.argv)

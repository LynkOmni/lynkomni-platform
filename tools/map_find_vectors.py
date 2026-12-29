"""Writes contract/vectors/map-find.v1.json from core/map_find.py; ts/test/map_find.test.ts proves that LynkMap's own search
(ts/src/maplive.ts LiveMap.search) orders the same places the same way. Run after a change to either.

    python3 tools/map_find_vectors.py [--check]"""
import json
import os
import random
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
from core import map_find as F  # noqa: E402

OUT = os.path.join(ROOT, "contract", "vectors", "map-find.v1.json")


def main(check):
    r = random.Random(720); first = ["Ama's", "Sunrise", "City", "Café", "Hill", "مخبز", "Bäckerei", "Old"]; last = ["Bakery", "Bread", "Pharmacy", "Bakehouse", "Loaf", "المدينة", "Market", "Baker"]
    places = [{"place_id": f"p{i:03}", "kind": r.choice(["branch", "shop", "pharmacy", "safe_place", "fuel"]), "name": f"{r.choice(first)} {r.choice(last)}", "landmark": r.choice(["", "", "behind the red bakery", "next to the bank"]), "at": [-1_950_000 + r.randrange(-40_000, 40_000), 30_060_000 + r.randrange(-40_000, 40_000)]} for i in range(120)]
    asks = [(w, [-1_950_000 + r.randrange(-30_000, 30_000), 30_060_000 + r.randrange(-30_000, 30_000)]) for w in ("bakery", "Bakrey", "bread", "city loaf", "cafe", "backerei", "مخبز", "safe", "old market", "baker", "nothing here", "pharmcy", "sunrise bakery") for _ in range(4)]
    text = json.dumps({"rule": "ts/src/maplive.ts LiveMap.search", "places": places, "finds": [{"text": w, "near": at, "ids": F.order(w, places, at)} for w, at in asks]}, ensure_ascii=False) + "\n"
    if check: sys.exit(0 if os.path.exists(OUT) and open(OUT, encoding="utf-8").read() == text else "map-find.v1.json is stale: run python3 tools/map_find_vectors.py")
    with open(OUT, "w", encoding="utf-8") as f: f.write(text)


if __name__ == "__main__": main("--check" in sys.argv)

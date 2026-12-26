"""Writes contract/vectors/benchmarks.v1.json from core/benchmarks.py for ts/src/feedbench.ts. Run after a change to either."""
import json
import os
import random
import sys

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."); sys.path.insert(0, ROOT)
from core import benchmarks as B                                          # noqa: E402

OUT = os.path.join(ROOT, "contract", "vectors", "benchmarks.v1.json")


def cases():
    rnd, out = random.Random(7), []
    for i in range(60):
        metric = rnd.choice(sorted(B.METRICS)); rows = []
        for k in range(rnd.choice((0, 5, 10, 11, 14, 23, 41))):
            n = rnd.randint(30, 4000); good = rnd.randint(0, n); rows.append({"id": f"b{k}", "field": rnd.choice(("retail", "retail", "hotel")) if i % 3 else "retail", "country": rnd.choice(("KE", "FR")) if i % 2 else "KE", "metric": metric, "good": good, "bad": rnd.randint(0, n - good), "n": n})
        out.append({"rows": rows, "me": "b0", "metric": metric, "field": "retail", "country": "KE", "seen": B.beside(rows, "b0", metric, "retail", "KE")})
    return out


def main(argv):
    text = json.dumps({"cases": cases()}, separators=(",", ":")) + "\n"
    if "--check" in argv:
        with open(OUT, encoding="utf-8") as f: return 0 if f.read() == text else (print("run python3 tools/benchmark_vectors.py") or 1)
    with open(OUT, "w", encoding="utf-8") as f: f.write(text)
    return 0


if __name__ == "__main__": sys.exit(main(sys.argv[1:]))

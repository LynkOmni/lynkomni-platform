#!/usr/bin/env python3
"""Tries the meaning finder as a shop would run it (services/rian_meaning.py Finder in the real llama.cpp, with the small file of the model): how many
questions it finds a ready answer for, how often it offers something for a question no answer covers, how long it takes and what memory it holds. Testing only.
  python3 tools/assist/near_try.py MODEL_FILE [LANG,LANG...]"""
import os, sys, time

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
sys.path.insert(0, ROOT)
from core import rian_zap as Z  # noqa: E402
from services.rian_meaning import Finder, Meaning  # noqa: E402
from tools.assist.find_try import cases, others  # noqa: E402


def main(model, langs):
    f = Finder(lambda: (model, 1), lambda: {"memory_gb": 16})
    total = [0] * 6
    try:
        for lang in langs:
            entries, asked = cases(lang)
            answer = {x["id"]: x["a"] if x["a"] is not None else x["id"] for x in entries}
            m = Meaning(f.encode, {lang: entries}, f.here, f.step)
            t = time.time()
            m.near(asked[0][0], lang)
            first, t, found, alone, off = time.time() - t, time.time(), 0, 0, 0
            ix = Z.index(entries, True)
            for q, who in asked:
                left = [{**x, "qs": [w for w in x["qs"] if w != q]} for x in entries]     # the question itself is taken out of the list
                near = [[i, next(y["qs"] for y in left if y["id"] == i).index(w), s] for i, n, s in m.near(q, lang) for w in [next(x["qs"][n] for x in entries if x["id"] == i)] if w != q]
                own = Z.index(left, True)
                hit = any(answer[i] == answer[who] for i in Z.meant(own, q, near))
                alone += hit
                said = Z.match(own, q)
                found += any(answer[i] == answer[who] for i in said["ids"]) or not said["ids"] and hit
            for q in others(lang):
                off += bool(Z.meant(ix, q, m.near(q, lang)))
            n = [len(asked), alone, found, len(others(lang)), off]
            total = [a + b for a, b in zip(total, n + [0])]
            print(f"NEAR {lang}: of {n[0]} asked, the finder alone {alone}, with Zap {found}; of {n[3]} not ours, offered {off}; first question {first:.1f} s, then {(time.time() - t) / max(1, n[0] + n[3]) * 1000:.0f} ms each", flush=True)
        with open(f"/proc/{f.program.process.pid}/status", encoding="utf-8") as p:
            print("MEMORY", next(line.strip() for line in p if line.startswith("VmRSS")), flush=True)
        print(f"NEAR all: of {total[0]} asked, the finder alone {total[1]}, with Zap {total[2]}; of {total[3]} not ours, offered {total[4]}", flush=True)
    finally:
        f.stop()


if __name__ == "__main__":
    if len(sys.argv) < 2:
        sys.exit(__doc__)
    every = ["en"] + sorted(x[:-5] for x in os.listdir(os.path.join(ROOT, "web", "rian", "i18n")))
    main(os.path.abspath(sys.argv[1]), sys.argv[2].split(",") if len(sys.argv) > 2 else every)

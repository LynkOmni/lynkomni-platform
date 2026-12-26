#!/usr/bin/env python3
"""Writes the shared cases contract/vectors/rian-desk.v1.json from core/rian_desk.py (--check only compares)."""
import json, os, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
from core import rian_desk as D  # noqa: E402

PATH = os.path.join(ROOT, "contract", "vectors", "rian-desk.v1.json")
STEPS = [["spend", "2027-01", 10], ["set", "mina", "assist_lead", 5000, "2027-01-02"], ["set", "ola", "owner", 5000, "2027-01-02"], ["spend", "2027-01", 3989], ["spend", "2027-01", 1], ["set", "ola", "owner", -1, "2027-01-03"], ["spend", "2027-01", 1000], ["spend", "2027-02", 1],
         ["set", "ola", "owner", 100_000_000_001, "2027-01-03"], ["set", "ola", "owner", 0, "2027-01-04"], ["set", "ola", "owner", 9000, "2027-01-05"]]


def body():
    c, out = D.Ceiling(), []
    for s in STEPS:
        r = c.set(*s[1:]) if s[0] == "set" else c.spend(*s[1:])
        out.append([s, r, c.state("2027-01"), c.now("2027-01")])
    lists = [[], ["all"], ["model:volt", "model:zap", "model:x", "language:sw", "country:RW", "stock"], ["language:zh-Hans", "model:crux"]]
    return json.dumps({"steps": out, "log": c.log, "off": [[x, D.off(x)] for x in lists]}, ensure_ascii=False, separators=(",", ":")) + "\n"


if __name__ == "__main__":
    if "--check" in sys.argv:
        if not os.path.isfile(PATH) or open(PATH, encoding="utf-8").read() != body():
            print("out of date: run python3 tools/rian_desk_vectors.py"); sys.exit(1)
    else:
        with open(PATH, "w", encoding="utf-8") as f:
            f.write(body())

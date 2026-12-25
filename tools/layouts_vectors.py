"""Checks core/layouts.py and ts/src/placeplan.ts against each other: contract/vectors/layouts.v1.json. Run after a change to either; --check only compares."""
import json
import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
from core import layouts as LY  # noqa: E402

OUT = os.path.join(ROOT, "contract", "vectors", "layouts.v1.json")
NOW = 1767225600                                                     # 1 January 2026


def part(i, kind, **x):
    return {"id": i, "kind": kind, "name": "", "x": 0, "y": 0, "turn": 0, "lock": False, "section": "s1", "seats": [], "walks": [], "bend": 0, "gap": 0, "by": "letter", "from": 0, "chairs": 0, "shape": "round", "size": 100, "whole": True, "room": 0, "w": 200, "h": 200, "what": "", "marks": {}, **x}


def book(parts, sections, **x):
    return {"kind": "concert", "name": "Hall", "answers": {"n": 9}, "priv": False, "ok": True, "parts": parts, "sections": [{"id": i, "name": n, "colour": 0, "price": 500} for i, n in sections], "guests": [], "at_table": {}, "most": 0, **x}


BOOKS = [
    book([part("p2", "rows", seats=[3, 4])], [("s1", "Stalls")]),
    book([part("p2", "rows", seats=[2, 2], marks={"0-1": "wheelchair", "0-2": "companion", "1-1": "gone"}), part("p3", "rows", seats=[2], section="s2")], [("s1", "Stalls"), ("s2", "Balcony")]),
    book([part("p2", "rows", seats=[2, 2]), part("p3", "rows", seats=[2, 2])], [("s1", "Stalls")]),
    book([part("p2", "rows", seats=[4, 4], by="vehicle")], [("s1", "")], kind="bus"),
    book([part("p2", "rows", seats=[2, 2], by="number", **{"from": 4}), part("p3", "table", name="Table 1", chairs=3, marks={"2": "closed"}), part("p4", "area", room=80, chairs=4), part("p5", "thing", what="stage")], [("s1", "Main")]),
    book([part("p2", "rows", seats=[3], marks={"0-1": "kept", "0-3": "kept"})], [("s1", "Stalls")], kept={"who": "Sponsors", "until": "2026-02-01"}),
    book([part("p2", "rows", seats=[3], marks={"0-1": "kept"})], [("s1", "Stalls")], kept={"who": "Sponsors", "until": "2025-12-01"}),
    book([part("p2", "rows", seats=[1] * 28)], [("s1", "Stalls")]),
]


def changed(b, **x):
    return {**json.loads(json.dumps(b)), **json.loads(json.dumps(x))}


def merges():
    """Two changes of one version: apart, the same part, one removed what the other changed, both added, a guest's table that went away, and a decision."""
    base = book([part("p2", "rows", seats=[3, 4]), part("p3", "table", name="Table 1", chairs=4), part("p4", "table", name="Table 2", chairs=4)], [("s1", "Stalls")], guests=[{"id": "g1", "name": "One"}, {"id": "g5", "name": "Two"}], at_table={"g1": "p3"})
    P = base["parts"]; new = lambda i, **x: part(i, "table", name="New", chairs=2, **x)
    l = [(base, changed(base, parts=[{**P[0], "x": 50}, *P[1:]]), changed(base, parts=[P[0], {**P[1], "chairs": 6}, P[2]], name="Big hall"), {}),
         (base, changed(base, parts=[{**P[0], "x": 50}, *P[1:]]), changed(base, parts=[{**P[0], "x": 90}, *P[1:]]), {}),
         (base, changed(base, parts=[{**P[0], "x": 50}, *P[1:]]), changed(base, parts=[{**P[0], "x": 90}, *P[1:]]), {"part:p2": "mine"}),
         (base, changed(base, parts=P[:2]), changed(base, parts=[*P[:2], {**P[2], "chairs": 8}]), {}),
         (base, changed(base, parts=[*P, new("p6", section="s2")], sections=[*base["sections"], {"id": "s2", "name": "Balcony", "colour": 1, "price": 900}], at_table={"g1": "p3", "g5": "p6"}), changed(base, parts=[*P, new("p6", x=70)]), {}),
         (base, changed(base, at_table={"g1": "p4"}), changed(base, parts=P[:2]), {}),
         (base, changed(base, at_table={"g1": "p4"}, ok=False), changed(base, at_table={}, guests=[{"id": "g1", "name": "Uno"}]), {})]
    return [{"base": b, "mine": m, "theirs": t, "keep": k, "out": LY.merge(b, m, t, k)} for b, m, t, k in l]


def build():
    return {"$comment": "Made by tools/layouts_vectors.py from core/layouts.py; ts/test/layoutvectors.test.ts holds ts/src/placeplan.ts against it.", "now": NOW, "cases": [
        {"book": b, "names": LY.names(b, NOW), "sellable": sorted(x["id"] for x in LY.places(b, NOW) if x["mark"] != "closed"), "capacity": LY.capacity(b, NOW), "gone": LY.gone(b, ["A1", "Stalls A1", "Nowhere 9"], NOW)} for b in BOOKS], "merges": merges()}


if __name__ == "__main__":
    text = json.dumps(build(), ensure_ascii=False, indent=1) + "\n"
    if "--check" in sys.argv:
        ok = os.path.exists(OUT) and open(OUT, encoding="utf-8").read() == text
        print("ok" if ok else "out of date (run python3 tools/layouts_vectors.py)"); sys.exit(0 if ok else 1)
    open(OUT, "w", encoding="utf-8").write(text); print("wrote", OUT)

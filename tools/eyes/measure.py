#!/usr/bin/env python3
"""Measures a model on a test set and says how well it did, the weakest group first. Nothing is written into the register by itself: a
person checks where the pictures came from and copies the rows. The folder holds set.json:
    {"source": "...", "licence": "...", "pictures": [{"file": "a.npy", "group": "night", "truth": [{"box": [l, t, r, b], "kind": "person"}]}]}
Pictures are saved as numpy arrays (rows, columns, blue-green-red). A set with no source or licence is refused.
    python3 tools/eyes/measure.py yolox-nano MODEL_FOLDER SET_FOLDER"""
import json
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))))
from core import eyes as E  # noqa: E402
from services.camera_eyes import Eyes  # noqa: E402


def main(mid, folder, where):
    import numpy as np
    with open(os.path.join(where, "set.json"), encoding="utf-8") as f:
        s = json.load(f)
    if not s.get("source") or not s.get("licence"):
        sys.exit("refused: say where the pictures come from and under which licence")
    eyes = Eyes(mid, folder)
    rows = E.measure([{"group": p["group"], "truth": p["truth"], "found": eyes.look(np.load(os.path.join(where, os.path.basename(p["file"]))))} for p in s["pictures"]])
    for k in sorted({r["kind"] for r in rows}):
        w = E.weakest(rows, k)
        print(f"{k}: weakest {w['group']} {w['found_bp'] / 100:.2f}% found of {w['there']}" if w else f"{k}: none in the set", "| may call" if not E.may_call(rows, k) else "| stays on trial: " + "; ".join(E.may_call(rows, k)))
    print(json.dumps([{**r, "model": mid, "source": s["source"], "licence": s["licence"]} for r in rows], indent=1))


if __name__ == "__main__":
    if len(sys.argv) != 4:
        sys.exit(__doc__)
    main(*sys.argv[1:])

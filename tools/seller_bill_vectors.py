"""Writes contract/vectors/seller-bill.v1.json, which holds core/seller_bill.py and ts/src/sellerbill.ts together. Run after a change to either; --check only compares."""
import json
import os
import random
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
from core import seller_bill as S  # noqa: E402

OUT, T = os.path.join(ROOT, "contract", "vectors", "seller-bill.v1.json"), 1_800_000_000


def build():
    r, runs = random.Random(17), []
    for _ in range(70):
        lines = [{"ref": f"r{i}", "source": r.choice(["layout", "saver"]), "amount": r.choice([r.randint(1, 900), r.randint(1, 900), -r.randint(1, 300)])} for i in range(r.randint(0, 6))]; least = r.choice([0, 500, 1000]); b = S.bill("s", "2026-12", "USD", lines, T); steps = []
        for k in range(8):
            what = r.choice(["dispute", "settle", "paid", "paid"]); a = {"dispute": [r.choice(["r0", "r1", "r2"]), r.choice(["no", "  "])], "settle": [r.choice(["r0", "r1", "r2"]), r.random() < .5, T + r.randint(0, 40) * 86400], "paid": [r.choice(["a", f"a{k}"]), S.due(b) if r.random() < .8 else 1]}[what]; why = ""; now = T + r.randint(0, 45) * 86400
            try: b = {"dispute": S.dispute, "settle": S.settle, "paid": S.paid}[what](b, *a)
            except S.Bad as e: why = str(e)
            steps.append([what, a, why, S.due(b), S.waits(b), now, S.state(b, now), S.remind(b, now)])
        runs.append({"lines": lines, "least": least, "close": S.close(lines, least), "steps": steps})
    return {"$comment": "Made by tools/seller_bill_vectors.py; ts/test/sellerbill.test.ts holds ts/src/sellerbill.ts against it.", "at": T, "runs": runs}


if __name__ == "__main__":
    text = json.dumps(build(), separators=(",", ":")) + "\n"
    if "--check" in sys.argv:
        good = os.path.exists(OUT) and open(OUT, encoding="utf-8").read() == text; print("ok" if good else "out of date (run python3 tools/seller_bill_vectors.py)"); sys.exit(0 if good else 1)
    open(OUT, "w", encoding="utf-8").write(text); print("wrote", len(text))

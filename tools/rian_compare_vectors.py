#!/usr/bin/env python3
"""Writes the shared cases contract/vectors/rian-compare.v1.json from core/rian_compare.py (--check only compares)."""
import json, os, random, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
from core import rian_compare as C  # noqa: E402

LEASE = """Lease agreement
The rent is 150,000 RWF a month, paid on the first day. The tenant gives 30 days of notice.
The deposit is 300,000 RWF. It is given back within 14 days.
Pets are allowed. The landlord repairs the roof.
The tenant pays for water."""
CHANGED = """Lease agreement
The rent is 165,000 RWF a month, paid on the first day. The tenant gives 30 days of notice.
The tenant pays for water.
The deposit is  300,000 RWF. It is given back within 41 days.
The landlord repairs the roof. A late payment costs 2 percent."""


def pairs():
    out = [(LEASE, CHANGED), (LEASE, LEASE.replace("\n", "\r\n")), ("", ""), ("", "One line."), ("A. A. A.", "A. A."), ("El alquiler es de 90.000 RWF.", "El alquiler es de 90,000 RWF."), ("家賃は9万円です。水道代は別です。", "家賃は8万円です。水道代は別です。"),
           ("Le délai est de 8 jours, sauf (cas 3).", "Le délai est de 9 jours sauf (cas 3)."), ("الإيجار ٥٠٠ دولار. الدفع شهري؟ نعم.", "الإيجار ٦٠٠ دولار. الدفع شهري؟ نعم."), ("At 9.30 we open", "At 9.30 we open."), ("One 😀 two", "One 😁 two")]
    r, words = random.Random(29), "rent is 90,000 RWF, paid on 5 May; the tenant (Ama) pays 家賃は9万円です。 no yes 3.50".split()
    for _ in range(60):
        a = [" ".join(r.choices(words, k=r.randint(1, 8))) + r.choice([".", "\n", "?"]) for _ in range(r.randint(1, 7))]
        b = list(a)
        for _ in range(r.randint(1, 3)):
            k = r.randrange(4)
            if k == 0 and b: b.pop(r.randrange(len(b)))
            elif k == 1: r.shuffle(b)
            elif k == 2: b.insert(r.randint(0, len(b)), "A new line of 5 words.")
            elif b: b[0] = "x " + b[0]
        out.append((" ".join(a), " ".join(b)))
    return out


def files():
    return {"contract/vectors/rian-compare.v1.json": json.dumps({"units": [[t, C.units(t), [[list(w) for w in C.words(u)] for u in C.units(t)]] for p in pairs()[:11] for t in p], "pairs": [[a, b, C.compare(a, b)] for a, b in pairs()]}, ensure_ascii=False, separators=(",", ":")) + "\n"}


if __name__ == "__main__":
    for path, body in files().items():
        full = os.path.join(ROOT, path)
        if "--check" in sys.argv:
            if not os.path.isfile(full) or open(full, encoding="utf-8").read() != body:
                print(path, "is out of date: run python3 tools/rian_compare_vectors.py"); sys.exit(1)
        else:
            with open(full, "w", encoding="utf-8") as f:
                f.write(body)

#!/usr/bin/env python3
"""LynkMarket's checks for fake goods (build section 12): checks catalog/goods-checks.v1.json and writes ts/src/goodschecks.generated.ts.

    python3 tools/goods_checks_register.py            writes the TypeScript copy
    python3 tools/goods_checks_register.py --check    fails when the copy is stale or the register is broken"""
import json
import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC, TS = os.path.join(ROOT, "catalog", "goods-checks.v1.json"), os.path.join(ROOT, "ts", "src", "goodschecks.generated.ts")


def whole(v): return isinstance(v, int) and not isinstance(v, bool) and v > 0


def problems(r, safety):
    out = []
    if not all(whole(s["points"]) and s["why"] for s in r["signs"].values()): out.append("every sign has whole points and says why")
    weak = [k for k, s in r["signs"].items() if s["points"] < r["opens_at"]]
    if not {"far_below", "same_picture", "removed_before"} <= set(weak): out.append("a price, a picture or an earlier offer alone never opens a case")
    f = r["far_below"]
    if not (whole(f["bp"]) and f["bp"] < 10_000 and whole(f["shops"]) and f["shops"] >= 5): out.append("a price is compared only with at least 5 other shops")
    if r["brands"]["approvals"] < 2 or not whole(r["brands"]["most_days"]): out.append("a brand needs two people and an end")
    d = r["decisions"]
    if d["reason"] not in safety["reasons"] or not set(d["two_people"]) <= {k for k, v in safety["decisions"].items() if v["told"]} or not {"hide", "remove", "limit"} <= set(d["two_people"]): out.append("two people decide against an offer called a copy")
    if any(w != w.lower() or not w.strip() for w in r["copy_words"]) or len(set(r["copy_words"])) != len(r["copy_words"]): out.append("copy words are in small letters, each once")
    return out


def text(r):
    keep = {k: r[k] for k in ("opens_at", "removed_days", "copy_words", "decisions")}
    keep |= {"signs": {k: v["points"] for k, v in r["signs"].items()}, "far_below": {k: r["far_below"][k] for k in ("bp", "shops")}, "brands": {k: v for k, v in r["brands"].items() if k != "rule"}}
    return ("/** Written by tools/goods_checks_register.py from catalog/goods-checks.v1.json. Never edit by hand. */\nexport const GOODS_CHECKS = "
            + json.dumps(keep, ensure_ascii=False) + " as const;\n")


def main():
    r = json.load(open(SRC, encoding="utf-8")); bad = problems(r, json.load(open(os.path.join(ROOT, "catalog", "safety.v1.json"), encoding="utf-8")))
    if bad: print("\n".join(bad)); return 1
    if "--check" in sys.argv:
        ok = os.path.isfile(TS) and open(TS, encoding="utf-8").read() == text(r); print("goods checks: ok" if ok else "stale: run python3 tools/goods_checks_register.py"); return 0 if ok else 1
    open(TS, "w", encoding="utf-8").write(text(r)); print("goods checks: written"); return 0


if __name__ == "__main__":
    sys.exit(main())

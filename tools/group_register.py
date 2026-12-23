#!/usr/bin/env python3
"""Group accounts register (enterprise build step 10, ERP-10): checks catalog/group.v1.json and writes it into ts/src/group.generated.ts.

    python3 tools/group_register.py            writes the TypeScript copy
    python3 tools/group_register.py --check    fails when the copy is stale or the register is broken"""
import glob
import json
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, "catalog", "group.v1.json")
TS = os.path.join(ROOT, "ts", "src", "group.generated.ts")


def newest_chart():
    files = glob.glob(os.path.join(ROOT, "contract", "chart-of-accounts.v*.json"))
    return max(files, key=lambda f: int(re.search(r"\.v(\d+)\.json$", f).group(1)))


def problems(r):
    out = []
    chart = json.load(open(newest_chart(), encoding="utf-8"))["accounts"]
    own = {k for k, v in r["accounts"].items() if isinstance(v, dict)}
    for k, v in r["accounts"].items():
        if k == "rule":
            continue
        if k in own:
            if v["code"] in chart:
                out.append(f"{v['code']} lives only in the group's statements, never in a company's chart")
        elif v not in chart:
            out.append(f"account {k}: {v} is not in the chart")
    b = r["between"]
    for k, a in b["kinds"].items():
        for side, typ in (("income", "income"), ("cost", "expense")):
            if a[side] and chart.get(a[side], {}).get("type") != typ:
                out.append(f"{k}: {side} {a[side]} is not an {typ} account")
    for k in ("receivable", "payable", "transit"):
        if b[k] not in chart:
            out.append(f"{k} is a real account")
    if "staff" in r["roles"]["prepare"] or "accountant" in r["roles"]["approve"]:
        out.append("accountants prepare, an owner or a manager approves, staff do neither")
    if r["structure"]["equity_from_bp"] != 2000:
        out.append("the equity method starts at 20%")
    for part, words in (("packs", ("never forced", "exact difference", "did not send it")), ("rates", ("never guessed", "closing rate", "average rate")),
                        ("structure", ("never edited", "did not enter it")), ("runs", ("worked out twice", "never changes", "did not prepare")), ("between", ("needs evidence", "Only matched items"))):
        for w in words:
            if w not in r[part]["rule"]:
                out.append(f"{part}: the rule says {w}")
    return out


def rendered(r):
    return ("// Made by tools/group_register.py from catalog/group.v1.json. Do not edit by hand.\n"
            f"export const GROUP = {json.dumps(r, ensure_ascii=False, separators=(',', ':'))} as const;\n")


def main():
    r = json.load(open(SRC, encoding="utf-8"))
    bad = problems(r)
    text = rendered(r)
    if "--check" in sys.argv:
        if not os.path.exists(TS) or open(TS, encoding="utf-8").read() != text:
            bad.append("ts/src/group.generated.ts is stale: run python3 tools/group_register.py")
        print("\n".join(bad) or "group register: fine")
        return 1 if bad else 0
    if bad:
        print("\n".join(bad))
        return 1
    open(TS, "w", encoding="utf-8").write(text)
    print("wrote ts/src/group.generated.ts")
    return 0


if __name__ == "__main__":
    sys.exit(main())

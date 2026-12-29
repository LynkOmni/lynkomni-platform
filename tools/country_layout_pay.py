#!/usr/bin/env python3
"""The two settings of LynkLayout's orders in every country pack (LL piece 6; owner 26 December 2026; earnings doc part 12). Rule 0.5: a country adds only data.

  layout_pay.fails  If A Supplier Fails: way A (the partner keeps the money until hand-over), B (only for keep_days) or C (a small deposit, the rest in person)
  layout_pay.parts  Pay In Parts: way A (allowed), B (inside most_parts, most_days, notice and withdraw_days), C (only through a licensed lender: partner) or D (a deposit
                    now and the rest at the venue)
  confirmed, source, on and by: who said so, where it is written, and the two people who approved it

Nothing is invented: every country starts on the last way of each, unconfirmed (ledger item booking_country_rules).
  python3 tools/country_layout_pay.py          writes the field into every pack (keeps what is confirmed)
  python3 tools/country_layout_pay.py --check  fails when a pack lacks it (tests/test_layout_ways.py)"""
import json
import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PACKS = os.path.join(ROOT, "contract", "country-packs")
DEFAULT = {"fails": {"way": "C", "keep_days": None}, "parts": {"way": "D", "most_parts": None, "most_days": None, "notice": None, "withdraw_days": None, "partner": None},
           "confirmed": False, "source": None, "on": None, "by": [], "note": "The last way of each until the lawyer and the payment partner confirm it (ledger item booking_country_rules)."}


def main(argv):
    names = sorted(n for n in os.listdir(PACKS) if n.endswith(".json")); lack = []
    for n in names:
        path = os.path.join(PACKS, n); p = json.load(open(path, encoding="utf-8"))
        if "layout_pay" in p: continue
        lack.append(n)
        if "--check" not in argv:
            p["layout_pay"] = DEFAULT
            with open(path, "w", encoding="utf-8") as f: f.write(json.dumps(p, indent=1, ensure_ascii=False) + "\n")
    if "--check" in argv: print(f"{len(lack)} packs lack layout_pay" if lack else "every pack has its two settings"); return 1 if lack else 0
    print(f"wrote layout_pay into {len(lack)} packs"); return 0


if __name__ == "__main__": sys.exit(main(sys.argv[1:]))

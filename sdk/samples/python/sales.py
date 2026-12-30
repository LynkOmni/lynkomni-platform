"""Adds up every sale since a day, for each currency. Money stays a whole number in the smallest unit."""
import os
import sys

from lynkomni import LynkOmni

kit = LynkOmni(base=os.environ.get("LYNKOMNI_BASE") or "https://api.lynkomni.com")
since = {"from": sys.argv[1]} if len(sys.argv) > 1 else {}
sums: dict[str, list[int]] = {}
for sale in kit.pos.sales.each(**since):
    if sale["voided"]:
        continue
    total = sums.setdefault(sale["currency"], [0, 0])
    total[0] += 1
    total[1] += sale["total_minor"]
for currency, (sales, total_minor) in sorted(sums.items()):
    print(f"{currency}: {sales} sales, {total_minor} in the smallest unit")

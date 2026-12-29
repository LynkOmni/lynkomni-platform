#!/usr/bin/env python3
"""LynkStation's register and shared cases (STATION UPDATE, master blueprint section 88): checks catalog/station.v1.json, writes it into
ts/src/station.generated.ts, and writes the cases core/station.py and ts/src/station.ts must agree on.
  python3 tools/station_vectors.py          writes contract/vectors/station.v1.json and ts/src/station.generated.ts
  python3 tools/station_vectors.py --check  fails when a file is stale or the register is broken (tests/test_station.py)"""
import json
import os
import random
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
from core import station as S  # noqa: E402

OUT = os.path.join(ROOT, "contract", "vectors", "station.v1.json")
TS = os.path.join(ROOT, "ts", "src", "station.generated.ts")


def problems(r):
    out = []

    def floats(x):
        return isinstance(x, float) or (isinstance(x, dict) and any(map(floats, x.values()))) or (isinstance(x, list) and any(map(floats, x)))
    if floats(r):
        out.append("no decimals in the register")
    for w in ("never blocked by the internet", "cash is always one of the ways", "only when the provider confirms it", "never needs a PIN", "never changes it", "never by LynkAssist", "never an accusation", "No event carries"):
        if w not in r["rule"]:
            out.append(f"the rule says: {w}")
    if "cash" not in r["pay"]["offline"] or set(r["pay"]["offline"]) & set(r["pay"]["confirmed_by_provider"]):
        out.append("cash works offline, and every electronic way waits for its provider")
    if not set(r["roles"]["decide"]) <= {"owner", "manager"} or r["prices"]["regulated_people"] < 2:
        out.append("prices are decided by an owner or a manager, a regulated one by two people")
    if any(u["nl"] is not None and u["nl"] <= 0 for u in r["units"].values()) or r["units"]["kwh"]["nl"] is not None:
        out.append("a unit of volume has its size, a kWh has none")
    if r["tanks"]["leak"]["days_min"] < 7:
        out.append("a leak is never told from a few days")
    return out


BANDS = [dict(from_min=360, to_min=1020, kwh=30000), dict(from_min=1020, to_min=1320, kwh=45500), dict(from_min=1320, to_min=360, kwh=15000)]
PLAN = dict(bands=BANDS, minute=1500, start=50, idle_minute=20000, idle_free_s=600)
ONE = dict(bands=[dict(from_min=0, to_min=0, kwh=39900)], minute=0, start=0, idle_minute=0, idle_free_s=0)
CHART = [[0, 0], [100, 312500], [1000, 9_800_000], [2000, 24_000_000], [2500, 30_000_000]]


def build():
    rnd = random.Random(88)
    am = [dict(qty=q, price=p, amount=S.amount(q, p)) for q, p in [(0, 1), (1, 1), (500, 1000), (499, 1000), (45_678, 1_849_000), (40_000_000, 15_000_000)] + [(rnd.randrange(200_000), rnd.randrange(1, 3_000_000)) for _ in range(60)]]
    stops = [dict(money=m, price=p, qty=S.stop_at(m, p)) for m in (0, 1, 1000, 2000, 5000, 999_999) for p in (1, 349_900, 1_700_000, 15_000_000)]
    conv = [dict(qty=q, a=a, b=b, out=S.convert(q, a, b)) for q in (1, 1000, 37_854, 12_345_678) for a in ("litre", "us_gallon", "imperial_gallon") for b in ("litre", "us_gallon", "imperial_gallon")]
    cash = [dict(total=t, step=s, out=S.cash_total(t, s)) for t in (0, 1, 2, 3, 7, 12, 13, 1250, -7) for s in (1, 5, 10, 100)]
    meters = [dict(a=a, b=b, digits=d, out=S.meter_moved(a, b, d)) for a, b, d in ((0, 0, 6), (5, 9, 6), (999_990, 12, 6), (999_999_000, 500, 9), (3, 2, 6))]
    disc = [dict(price=p, off=o, legal=l, out=S.discounted(p, o, l)) for p, o, l in ((1000, 100, None), (1000, 1100, None), (1000, 100, 950), (1000, 100, 1000), (900, 50, 1000))]
    base = [dict(qty=q, tenths=t, factor=f, out=S.at_base(q, t, f)) for q in (1, 33_000_000, 12_345_678) for t in (-100, 150, 151, 320) for f in (None, 840, 1240)]
    dips = [dict(mm=m, out=S.from_dip(CHART, m)) for m in (-1, 0, 1, 50, 100, 101, 999, 1000, 1777, 2500, 2501)]
    days = [dict(x=x, out=S.tank_day(*x)) for x in ([10_000_000, 0, 4_000_000, 0, 5_990_000], [10_000_000, 33_000_000, 9_000_000, 20_000, 33_954_999], [10_000_000, 33_000_000, 9_000_000, 20_000, 33_955_000], [1000, 0, 0, 0, 30_000])]
    even = [rnd.randrange(-20_000, 20_001) for _ in range(30)]
    leaks = [dict(diffs=d, out=S.leak(d)) for d in (even, [x - 8000 for x in even], [x - 12_000 for x in even], [-3000] * 13, [-3000] * 14, [-1999] * 30, [-50_000] + [0] * 29, [3000] * 30, [-4000, -2500] * 40)]
    parts = [dict(noted=10_000_000, noted_tenths=150, before=2_000_000, after=11_980_000, tenths=200, sold=30_000), dict(noted=8_000_000, noted_tenths=310, before=0, after=7_800_000, tenths=250, sold=0)]
    dels = [dict(factor=f, base=b, out=S.delivery(parts, f, b)) for f, b in ((None, False), (840, True), (1240, True))]
    share = []
    for _ in range(40):
        cars = [dict(id=f"c{i}", most=rnd.choice([1000, 3700, 7400, 11_000, 22_000, 50_000, 150_000]), **({"least": rnd.choice([1380, 4140])} if rnd.random() < .5 else {})) for i in range(rnd.randrange(0, 21))]; limit = rnd.randrange(0, 250_000)
        share.append(dict(limit=limit, cars=cars, out=S.share_power(limit, cars)))
    bills = []
    for _ in range(40):
        t, w = 1_798_500_000 + rnd.randrange(S.DAY), 0; rs = [[t, w]]
        for _ in range(rnd.randrange(1, 6)):
            t += rnd.randrange(1, 40_000); w += rnd.randrange(0, 30_000); rs.append([t, w])
        x = dict(plan=rnd.choice(["PLAN", "ONE"]), readings=rs, offset=rnd.choice([0, 3600, 20_700, -18_000]), left=rnd.choice([None, t, t + 600, t + 601, t + 9000]))
        bills.append(dict(x, out=S.charge_bill(rs, dict(PLAN=PLAN, ONE=ONE)[x["plan"]], x["offset"], x["left"])))
    for rs in ([[1_798_500_000, 0], [1_798_500_000, 12_400]], [[1_798_500_000, 0], [1_798_507_200, 9_000], [1_798_507_200, 11_000]]):      # two readings in the same second lose nothing
        bills.append(dict(plan="ONE", readings=rs, offset=0, left=None, out=S.charge_bill(rs, ONE, 0, None)))
    card = dict(state="on", grades=["diesel"], stations=None, days=[0, 1, 2, 3, 4], from_min=1200, to_min=300, fill=200_000, day=300_000, month=2_000_000, used_day=150_000, used_month=0, fuel=["diesel", "biodiesel"], tank=400_000)
    fleet = [dict(card=c, ask=a, out=S.fleet_why(c, a), left=S.fleet_left(c)) for c in (card, dict(card, state="lost", day=None, month=100_000, tank=None), dict(card, grades=None, days=None, from_min=None, to_min=None, fill=None, day=None, month=None, fuel=None, tank=None))
             for a in (dict(grade="diesel", station="s1", weekday=1, minute=1300, qty=100_000), dict(grade="petrol", station="s1", weekday=6, minute=299, qty=250_000), dict(grade="diesel", station="s1", weekday=1, minute=300, qty=150_001))]
    return dict(plans=dict(PLAN=PLAN, ONE=ONE), chart=CHART, amount=am, stops=stops, convert=conv, cash=cash, meters=meters, discounts=disc, base=base, dips=dips, days=days, leaks=leaks, parts=parts, deliveries=dels, share=share, bills=bills, fleet=fleet)


def main(argv):
    bad = problems(S.REG)
    files = {OUT: json.dumps(build(), ensure_ascii=False, indent=1) + "\n",
             TS: "// GENERATED by tools/station_vectors.py from catalog/station.v1.json. Do not edit by hand.\nexport const STATION_RULES = " + json.dumps({k: v for k, v in S.REG.items() if k not in ("rule", "cloud")}, ensure_ascii=False, separators=(",", ":")) + " as const;\n"}
    for p, text in files.items():
        if "--check" in argv:
            now = ""
            if os.path.exists(p):
                with open(p, encoding="utf-8") as f:
                    now = f.read()
            if now != text:
                bad.append(f"{os.path.relpath(p, ROOT)} is stale: run python3 tools/station_vectors.py")
        elif not bad:
            with open(p, "w", encoding="utf-8") as f:
                f.write(text)
    print("\n".join(bad) if bad else "station: register, TypeScript copy and shared cases agree")
    return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))

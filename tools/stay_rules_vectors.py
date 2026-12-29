"""What a hotel's taxes and agents' rooms, and a home's limits and long prices, do to a stay: contract/vectors/stay-rules.v1.json, made by core/stay_rules.py and played by
ts/test/stayrules.test.ts on ts/src/hotellive.ts and ts/src/homelive.ts. Run after a change to either; --check only compares."""
import json
import os
import random
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
from core import bookings as B  # noqa: E402
from core.stay_rules import StayRules  # noqa: E402

OUT = os.path.join(ROOT, "contract", "vectors", "stay-rules.v1.json")
T = 1796720400                                                                # Tuesday 8 December 2026, 09:00 UTC
HOWS = ("share", "guest_night", "night", "stay")


def tax(name, how, amount, **x): return {"id": "", "name": name, "how": how, "amount": amount, "from": "2026-01-01", "to": None, "free_under": 0, "most_nights": None, "counts": "night", **x}


def house(rec, zone):
    b = B.Bookings({"o": "owner"}, lambda: T, lambda: "C", lambda c: c, None); p = b.add_place("House", zone, "o")["id"]; rooms = [b.add_unit(p, f"R{i}", "room", "o", 4)["id"] for i in range(4)]
    s = b.add_service("o", p, "Room", "nights", "stay", 10001, "USD", needs=[rooms], seasons=[{"from": "2026-12-24", "to": "2027-01-02", "bp": 15000}], codes={"TEN": 1000})["id"]
    fill = lambda x: json.loads(json.dumps(x).replace("PLACE", p).replace("ROOM", s)); r = fill(rec); StayRules(b, lambda a, c: r.get(a, {}).get(c, {})); return b, s


def build():
    rnd, out = random.Random(8), []
    home = {"service": "ROOM", "owner": "h", "manager": "h", "kind": "flat", "at": {"lat": 0, "lon": 0}, "street": "x", "has": [], "licence": None, "limit": None, "hidden": None, "ends": None}
    recs = [{"hotel": {"taxes": {"PLACE": [tax("City", "guest_night", 250, free_under=16, most_nights=7), tax("VAT", "share", 1000)]}}},
            {"hotel": {"taxes": {"PLACE": [tax("Old", "night", 100, to="2026-12-31"), tax("New", "night", 175, **{"from": "2027-01-01"}), tax("Stay", "stay", 500, counts="arrival"), tax("Share", "share", 333, counts="arrival", to="2026-12-31")]},
                       "holds": {"ag1": {"id": "ag1", "agent": "Sun", "service": "ROOM", "rooms": 2, "from": "2026-12-10", "to": "2027-01-10", "release_days": 5}}}},
            {"homes": {"homes": {"ROOM": {**home, "limit": {"nights": 12, "per": "year"}}}, "long": {"ROOM": {"week_bp": 1000, "month_bp": 2500}}}},
            {"homes": {"homes": {"ROOM": {**home, "limit": {"nights": 20, "per": "any_365"}, "ends": "2027-02-01"}}, "long": {"ROOM": {"week_bp": 0, "month_bp": 2000}}}},
            {"homes": {"homes": {"ROOM": {**home, "hidden": "report"}}}}]
    for rec in recs:
        for zone in ("Europe/Paris", "America/New_York"):
            b, s = house(rec, zone); steps = []
            for k in range(28):
                a = {"date": B.day_plus("2026-12-08", rnd.randrange(0, 60)), "nights": rnd.choice([1, 2, 3, 5, 7, 8, 28, 30]), "guests": rnd.randrange(1, 5)}
                if rnd.random() < .4: a["young"] = [rnd.randrange(1, 18) for _ in range(rnd.randrange(1, a["guests"] + 1))]
                if rnd.random() < .3: a["code"] = "TEN"
                if rnd.random() < .3: a["agent"] = "Sun"
                q, why = b.quote(s, a), b.can(s, a); took = False
                if why is None and rnd.random() < .5: h = b.hold(s, a, f"cu{k}", "own_link"); took = h["ok"] and b.book(h["id"])["ok"]
                steps.append({"ask": a, "quote": q if isinstance(q, str) else {"total": q["total"], "lines": q["lines"]}, "can": why, "took": bool(took)})
            out.append({"zone": zone, "records": rec, "steps": steps})
    return {"t": T, "cases": out}


if __name__ == "__main__":
    text = json.dumps(build(), ensure_ascii=False, separators=(",", ":")) + "\n"
    if "--check" in sys.argv: sys.exit(0 if open(OUT, encoding="utf-8").read() == text else "contract/vectors/stay-rules.v1.json is not what tools/stay_rules_vectors.py makes")
    open(OUT, "w", encoding="utf-8").write(text); print("wrote", OUT)

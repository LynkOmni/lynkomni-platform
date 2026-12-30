"""What may be written about a place to sleep: one set of answers for the cloud (services/booking_houses.py) and the desk (ts/src/houserules.ts). `--check` only compares."""
import copy
import json
import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); sys.path.insert(0, ROOT)
from core import bookings as B  # noqa: E402
from services.booking_houses import BookingHouses  # noqa: E402

OUT = os.path.join(ROOT, "contract", "vectors", "booking-house.v1.json")


def build():
    e = B.Bookings({"m": "owner"}, lambda: 1_800_000_000, lambda: "C", lambda x: x); p = e.add_place("Inn", "UTC", "m")["id"]; u = [e.add_unit(p, f"R{i}", "room", "m", fits=4)["id"] for i in range(3)]
    sv = lambda n, need, way="nights", kind="stay": e.add_service("m", p, n, way, kind, 1000, "USD", needs=[need])["id"]; a, b, c, d = sv("A", u[:2]), sv("B", u[:2]), sv("C", u[2:]), sv("D", u[1:]); x, y = sv("X", u[:2], "thing", "space"), sv("Y", u[1:], "thing", "space")
    room = lambda i: {"id": i, "name": i, "beds": [{"kind": "double", "n": 1}], "m2": 20, "fits": 2, "young": 0, "view": "", "has": ["tv"]}
    good = {"kind": "hotel", "stars": 3, "city": "", "area": "Old Town", "about": "", "has": ["wifi"], "rules": {"children": True, "pets": False, "smoking": False, "parties": True, "quiet": None, "cards": True}, "near": [{"name": "Station", "m": 0}], "rooms": [room("r1"), room("r2")], "rates": [{"room": "r1", "service": a, "board": "none", "meal": 0}, {"room": "r1", "service": b, "board": "half", "meal": 900}, {"room": "r2", "service": c, "board": "breakfast", "meal": 0}]}
    cases = []
    def case(f): h = copy.deepcopy(good); f(h); cases.append({"house": h, "why": BookingHouses.why_not(None, e, p, h)})
    for f in (lambda h: None, lambda h: h.update(kind="palace"), lambda h: h.update(stars=6), lambda h: h.update(has=["wifi", "wifi"]), lambda h: h.update(area="x" * 81), lambda h: h["rules"].update(quiet=[1320, 420]), lambda h: h["rules"].update(quiet=[1320, 1440]), lambda h: h["near"].append({"name": " ", "m": 4}), lambda h: h.update(rooms=[]), lambda h: h["rooms"][1].update(id="r1"),
              lambda h: h["rooms"][0].update(beds=[]), lambda h: h["rooms"][0].update(fits=0), lambda h: h["rooms"][0].update(young=7), lambda h: h["rooms"][0].update(view="lake"), lambda h: h["rooms"][0].update(view="moon"), lambda h: h["rooms"][0]["beds"].append({"kind": "sofa", "n": 0}), lambda h: h["rates"].pop(), lambda h: h["rates"][0].update(meal=5), lambda h: h["rates"][1].update(service=a), lambda h: h["rates"][1].update(service="sv0"),
              lambda h: h["rates"][1].update(board="lunch"), lambda h: h["rates"][1].update(service=d), lambda h: h["rates"][2].update(service=d), lambda h: h["rates"][2].update(room="r3"),
              lambda h: h.update(later=True, regular_bp=500, days=[{"room": "r1", "service": x}]), lambda h: h.update(regular_bp=5001), lambda h: (h.update(chain="Sample Group", green="Sample Leaf"), h["rooms"][0].update(bedrooms=2, baths=1)), lambda h: h.update(chain="x" * 81), lambda h: h.update(green=3), lambda h: h.update(speaks=["en", "sw"], age=18), lambda h: h.update(speaks=["en", "en"]), lambda h: h.update(speaks=["xx"]), lambda h: h.update(age=31), lambda h: h["rooms"][0].update(bedrooms=31), lambda h: h["rooms"][0].update(baths=-1), lambda h: h.update(days=[{"room": "r2", "service": x}]), lambda h: h.update(days=[{"room": "r1", "service": a}]), lambda h: h.update(days=[{"room": "r1", "service": y}]), lambda h: h.update(days=[{"room": "r1", "service": x}] * 2)): case(f)
    return {"state": {"places": list(e.s["places"].values()), "units": list(e.s["units"].values()), "services": list(e.s["services"].values())}, "place": p, "cases": cases}


if __name__ == "__main__":
    s = json.dumps(build(), ensure_ascii=False, indent=1) + "\n"
    if "--check" in sys.argv: sys.exit(0 if open(OUT, encoding="utf-8").read() == s else "booking-house vectors are old")
    open(OUT, "w", encoding="utf-8").write(s); print(len(json.loads(s)["cases"]), "cases")

"""What LynkBooking's cloud (services/bookings.py) answers a customer's page, step by step: contract/vectors/booking-door.v1.json. ts/test/bookcloud.test.ts plays the page
(ts/src/bookcloud.ts) against it, so both sides mean the same. Run after a change to either; --check only compares."""
import json
import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
from services import bookings as S  # noqa: E402
from services.platform import Platform  # noqa: E402

OUT = os.path.join(ROOT, "contract", "vectors", "booking-door.v1.json")
M, T, H = "0192f0c1-0000-4000-8000-000000000001", 1796720400, 3600                    # Tuesday 8 December 2026, 09:00 UTC


def build():
    os.environ["LYNK_MODE"] = "sandbox"; n = {"i": 0, "c": 0}
    def new(kind):
        def f(): n["i"] += 1; return f"0192f0c1-0000-{kind}000-8000-{n['i']:012d}"
        return f
    was = S.uuid4, S.uuid7; S.uuid4, S.uuid7 = new(4), new(7)
    try:
        p = Platform(); p.business.create(M, "Salon", "shop", "US", "USD", now=T); b, t, steps = p.bookings, [T], []
        def code(): n["c"] += 1; return f"CODE{n['c']:06d}"
        b.code = code
        def own(op, **a): r = b.call(M, M, op, a, t[0]); assert r["ok"], (op, r); return r
        def step(who, op, wait=0, **a): t[0] += wait; steps.append({"t": t[0], "who": who, "op": op, "a": json.loads(json.dumps(a)), "out": json.loads(json.dumps(b.call(who, M, op, a, t[0])))}); return steps[-1]["out"]
        pl = own("place", name="Main", zone="America/New_York")["id"]; ann = own("unit", place=pl, name="Ann", kind="person")["id"]
        cut = own("service", place=pl, name="Cut", way="time", kind="appointment", price=5000, currency="USD", more={"minutes": 60, "needs": [[ann]], "late_bp": 5000, "long_hold_s": 7200})["id"]
        yoga = own("service", place=pl, name="Yoga", way="class", kind="class", price=1500, currency="USD")["id"]; ss = own("session", service=yoga, **{"from": T + 40 * H}, minutes=60, room=2)["id"]
        other = b.call("cu2", M, "hold", {"service": cut, "ask": {"start": T + 30 * H, "guests": 1}}, T)["id"]; b.call("cu2", M, "book", {"booking": other}, T); y = b.call("cu2", M, "hold", {"service": yoga, "ask": {"session": ss, "guests": 1}}, T)["id"]; b.call("cu2", M, "book", {"booking": y}, T)
        def seen(): step("cu1", "look"); step("cu1", "mine")
        seen(); r = step("cu1", "hold", service=cut, ask={"start": T + 32 * H, "guests": 1}, source="lynkbooking", key="k1"); seen()
        step("cu1", "book", booking=r["id"]); seen(); step("cu1", "change", booking=r["id"], ask={"start": T + 33 * H, "guests": 1}); seen()
        step("cu1", "hold", service=cut, ask={"start": T + 30 * H, "guests": 1}, source="lynkbooking", key="k2"); seen()
        q = step("cu1", "hold", service=yoga, ask={"session": ss, "guests": 1}, source="lynkbooking", key="k3"); seen(); steps_share = step("cu1", "pay", booking=q["id"], deposit=False); seen(); assert steps_share["ok"]
        step("cu1", "cancel", booking=r["id"]); seen()
        # the full pages: one order for two days, paid at once, something added, another day with the price first, and the exact money back
        tour = own("service", place=pl, name="Old town walk", way="tickets", kind="tour", price=3000, currency="USD", more={"minutes": 120, "cash": False, "rule": "standard", "late_bp": 5000, "groups": {"child": 5000}, "codes": {"TEN": 1000}, "adds": [{"kind": "photo", "name": "Photo", "price": 1500, "per": "order", "most": 2}]})["id"]; days = [own("session", service=tour, **{"from": T + d * 24 * H, "minutes": 120, "room": 6})["id"] for d in (3, 10, 17)]
        own("offer", service=tour, svc="tour"); own("page", service=tour, page={"cat": "walk", "area": "Old town", "about": "Two hours on foot.", "facts": ["guide"], "bring": ["Water"]}); p.account.identity_confirmed = lambda m: True
        def paid(code, ref): C = p.checkout; C.provider_answer(C.ask(code, now=t[0]), True, reference=ref, now=t[0])
        step("cu1", "shelf", svc="tour"); seen(); step("cu1", "price", service=tour, ask={"session": days[0], "guests": 2, "groups": {}, "code": "TEN"})
        a = {"guests": 3, "groups": {"child": 1}}; o = step("cu1", "order", list=[{"service": tour, "ask": {"session": days[0], **a, "adds": [{"kind": "photo", "n": 1}]}}, {"service": tour, "ask": {"session": days[1], **a}}], key="k4", source="lynkbooking"); seen(); i = o["order"]
        x = step("cu1", "order_pay", order=i, n=1); seen(); paid(x["pay"], "S-1"); seen(); [step("cu1", "ticket", booking=y["id"]) or seen() for y in o["bookings"]]
        x = step("cu1", "add", order=i, adds=[{"kind": "photo", "n": 2}]); x = step("cu1", "add", order=i, adds=[{"kind": "photo", "n": 2}], now=x["now"]); seen(); paid(x["pay"], "S-2"); seen()
        to = [{"session": days[1], "guests": 2, "groups": {}}, {"session": days[2], "guests": 2, "groups": {}}]; x = step("cu1", "seen_change", order=i, asks=to); step("cu1", "seen_change", order=i, asks=to, now=x["now"]); seen()
        x = step("cu1", "cost", order=i); step("cu1", "order_cancel", order=i, back=x["back"] + 1); seen(); step("cu1", "order_cancel", order=i, back=x["back"]); seen()
        step("cu1", "ask_first", service=tour, words="Is it flat?", key="k5", lang="en"); step("cu1", "answers_first", service=tour); step("cu1", "save", kind="tour", id=f"{M}.{tour}", on=True)
        # a hotel: the first price on the page has the town's tax and the week's lower price in it already
        r1 = own("unit", place=pl, name="Room 1", kind="room", fits=3)["id"]; room = own("service", place=pl, name="Room", way="nights", kind="stay", price=10000, currency="USD", more={"needs": [[r1]]})["id"]
        put = lambda app, c, i, data: p.desk_records.call(M, M, "write", {"app": app, "list": [{"c": c, "id": i, "v": 0, "by": M, "data": data}]}, t[0])["done"][0]
        x = put("hotel", "taxes", pl, [{"id": "tx1", "name": "City tax", "how": "guest_night", "amount": 250, "from": "2026-01-01", "to": None, "free_under": 16, "most_nights": 7, "counts": "night"}]); assert x["ok"], x
        x = put("homes", "long", room, {"week_bp": 1000, "month_bp": 2500}); assert x["ok"], x
        seen(); [step("cu1", "price", service=room, ask={"date": "2026-12-20", "nights": n, "guests": 3, "young": [9]}) for n in (2, 8)]
    finally: S.uuid4, S.uuid7 = was
    for x in steps:                                                                    # the code of LynkCart's page is new every time
        if x["out"].get("pay"): x["out"]["pay"] = "PAYCODE"
    return {"$comment": "Made by tools/booking_door_vectors.py from services/bookings.py; ts/test/bookcloud.test.ts plays ts/src/bookcloud.ts against it.", "business": M, "t": T, "services": {"cut": cut, "yoga": yoga, "tour": tour, "room": room}, "session": ss, "days": days, "steps": steps}


if __name__ == "__main__":
    text = json.dumps(build(), ensure_ascii=False, separators=(",", ":")) + "\n"
    if "--check" in sys.argv: sys.exit(0 if open(OUT, encoding="utf-8").read() == text else "contract/vectors/booking-door.v1.json is not what tools/booking_door_vectors.py makes")
    open(OUT, "w", encoding="utf-8").write(text); print("wrote contract/vectors/booking-door.v1.json", len(text) // 1024, "KB")

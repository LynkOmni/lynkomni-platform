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
    finally: S.uuid4, S.uuid7 = was
    for x in steps:                                                                    # the code of LynkCart's page is new every time
        if x["op"] in ("pay", "share") and x["out"]["ok"]: x["out"]["pay"] = "PAYCODE"
    return {"$comment": "Made by tools/booking_door_vectors.py from services/bookings.py; ts/test/bookcloud.test.ts plays ts/src/bookcloud.ts against it.", "business": M, "t": T, "services": {"cut": cut, "yoga": yoga}, "session": ss, "steps": steps}


if __name__ == "__main__":
    text = json.dumps(build(), ensure_ascii=False, separators=(",", ":")) + "\n"
    if "--check" in sys.argv: sys.exit(0 if open(OUT, encoding="utf-8").read() == text else "contract/vectors/booking-door.v1.json is not what tools/booking_door_vectors.py makes")
    open(OUT, "w", encoding="utf-8").write(text); print("wrote contract/vectors/booking-door.v1.json", len(text) // 1024, "KB")

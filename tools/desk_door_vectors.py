"""A desk of a business against LynkBooking's cloud (services/bookings.py): contract/vectors/booking-desk.v1.json. The acts are written here as ts/src/deskcloud.ts sends them;
ts/test/deskcloud.test.ts plays the desk and has to send exactly these. Run after a change to either; --check only compares."""
import hashlib
import json
import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
from services import bookings as S  # noqa: E402
from services.platform import Platform  # noqa: E402

OUT = os.path.join(ROOT, "contract", "vectors", "booking-desk.v1.json")
M, T, H = "0192f0c1-0000-4000-8000-000000000001", 1796720400, 3600                    # Tuesday 8 December 2026, 09:00 UTC


def build(also=None):
    was_mode = os.environ.get("LYNK_MODE"); os.environ["LYNK_MODE"] = "sandbox"; n = {"i": 0, "c": 0, "k": 0}
    def new(kind):
        def f(): n["i"] += 1; return f"0192f0c1-0000-{kind}000-8000-{n['i']:012d}"
        return f
    was = S.uuid4, S.uuid7; S.uuid4, S.uuid7 = new(4), new(7)
    try:
        p = Platform(); p.business.create(M, "Salon", "shop", "US", "USD", now=T); p.shared.set_role(M, "max", "manager", M); p.shared.set_role(M, "dee", "staff", M); b, steps = p.bookings, []
        def code(): n["c"] += 1; return f"CLOUD{n['c']:05d}"
        b.code = code
        def own(op, **a): r = b.call(M, M, op, a, T); assert r["ok"], (op, r); return r
        def digest(i): return hashlib.sha256(f"{M}|DESK{i:06d}".encode()).hexdigest()
        def ask(op, a, t): r = json.loads(json.dumps(b.call("dee", M, op, a, t))); steps.append({"t": t, "op": op, "a": json.loads(json.dumps(a)), "out": r}); return r
        def act(t, by, op, a, d=None): n["k"] += 1; return {"key": f"k{n['k']}", "t": t, "by": by, "op": op, "a": a, **({"digest": digest(d)} if d else {})}
        pl = own("place", name="Main", zone="America/New_York")["id"]; ann = own("unit", place=pl, name="Ann", kind="person")["id"]
        cut = own("service", place=pl, name="Cut", way="time", kind="appointment", price=5000, currency="USD", more={"minutes": 60, "needs": [[ann]], "late_bp": 5000})["id"]
        guest = b.call("cu1", M, "hold", {"service": cut, "ask": {"start": T + 2 * H, "guests": 1}}, T)["id"]; at_door = b.call("cu1", M, "book", {"booking": guest}, T)["code"]
        ask("desk", {}, T)
        # without internet: a guest at the desk pays cash, somebody comes in, a time moves, and an hour that a phone took meanwhile is sold too
        phone = b.call("cu2", M, "hold", {"service": cut, "ask": {"start": T + 6 * H, "guests": 1}}, T + 300)["id"]; b.call("cu2", M, "book", {"booking": phone}, T + 300)
        l = [act(T + 600, "dee", "sell", {"service": cut, "ask": {"start": T + 4 * H, "guests": 1}, "customer": "Rosa Diaz"}, 1), act(T + 600, "dee", "cash", {"id": "key:k1", "amount": 5000, "ref": "cash:1"}),
             act(T + 660, "dee", "door", {"digest": hashlib.sha256(f"{M}|{at_door}".encode()).hexdigest(), "place": pl}), act(T + 720, "dee", "change", {"id": "key:k1", "ask": {"start": T + 5 * H}}, 2),
             act(T + 780, "dee", "sell", {"service": cut, "ask": {"start": T + 6 * H, "guests": 1}, "customer": "Bo Li"}, 3), act(T + 840, "max", "block", {"unit": ann, "from": T + 9 * H, "to": T + 10 * H, "why": "break"})]
        first = ask("acts", {"list": l}, T + 3 * H); ask("desk", {}, T + 3 * H)
        # with internet again: a manager settles the hour that was sold twice, and the guest of the moved time is let in by name
        clash = next(x["id"] for x in first["done"] if x["clash"]); sold = first["done"][0]["id"]
        ask("acts", {"list": [act(T + 3 * H, "max", "clash", {"id": clash, "how": {"move": {"start": T + 7 * H}}}, 4)]}, T + 3 * H); ask("desk", {}, T + 3 * H)
        ask("acts", {"list": [act(T + 3 * H + 60, "dee", "door", {"digest": digest(2), "place": pl})]}, T + 3 * H + 60); ask("desk", {}, T + 3 * H + 60)
        # passes and gifts at the desk: a pass sold for cash pays for a place, a gift of 80.00 pays for one of 50.00 and 30.00 stays on a new code; a rule holds from now on
        q = T + 4 * H; gd = lambda c: hashlib.sha256(f"{M}|{c}".encode()).hexdigest()
        ask("acts", {"list": [act(q, "dee", "pass_sell", {"name": "Ten cuts", "services": [cut], "uses": 10, "days": 90, "price": 40000, "currency": "USD", "customer": "Rosa Diaz"}), act(q, "dee", "pass_cash", {"pass": f"key:k{n['k']}", "amount": 40000, "ref": "cash:ps1"}),
                              act(q, "dee", "sell", {"service": cut, "ask": {"start": T + 28 * H, "guests": 1}, "customer": "Rosa Diaz"}, 5), act(q, "dee", "use_pass", {"id": f"key:k{n['k']}", "pass": f"key:k{n['k'] - 2}"}),
                              act(q, "dee", "gift_sell", {"amount": 8000, "currency": "USD", "days": 365, "code": gd("GIFT0001")}), act(q, "dee", "gift_cash", {"gift": f"key:k{n['k']}", "amount": 8000, "ref": "cash:gf2"}),
                              act(q, "dee", "sell", {"service": cut, "ask": {"start": T + 30 * H, "guests": 1}, "customer": "Bo Li"}, 6), act(q, "dee", "use_gift", {"id": f"key:k{n['k']}", "code": gd("GIFT0001"), "rest": gd("GIFT0002")}),
                              act(q, "max", "rules", {"service": cut, "rules": {"notice_s": 7200}})]}, q); ask("desk", {}, q)
        if also: also(p, b, l, {"guest": guest, "phone": phone, "clash": clash, "sold": sold})
    finally:
        S.uuid4, S.uuid7 = was
        if was_mode is None: os.environ.pop("LYNK_MODE", None)
        else: os.environ["LYNK_MODE"] = was_mode
    return {"$comment": "Made by tools/desk_door_vectors.py from services/bookings.py; ts/test/deskcloud.test.ts plays ts/src/deskcloud.ts against it.", "business": M, "t": T, "place": pl, "unit": ann, "service": cut, "guest_code": at_door, "people": {"dee": "desk", "max": "manager"}, "sold": sold, "clash": clash, "steps": steps}


if __name__ == "__main__":
    text = json.dumps(build(), ensure_ascii=False, separators=(",", ":")) + "\n"
    if "--check" in sys.argv: sys.exit(0 if open(OUT, encoding="utf-8").read() == text else "contract/vectors/booking-desk.v1.json is not what tools/desk_door_vectors.py makes")
    open(OUT, "w", encoding="utf-8").write(text); print("wrote contract/vectors/booking-desk.v1.json", len(text) // 1024, "KB")

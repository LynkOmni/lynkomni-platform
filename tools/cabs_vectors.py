"""Local rides and airport transfers in the cloud and on the page: contract/vectors/cabs.v1.json. core/cabs.py plays days of a taxi desk with chance acts; ts/test/cabsvectors.test.ts plays the
same acts on ts/src/cablive.ts and ts/src/xferlive.ts and must get the same answers, rides, transfers and drivers. Run after a change to either; --check only compares."""
import json
import os
import random
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
from core.cabs import R, Cabs  # noqa: E402

OUT = os.path.join(ROOT, "contract", "vectors", "cabs.v1.json")
T, H = 1796720400, 3600                                                          # Tuesday 8 December 2026, 09:00 UTC
PEOPLE = {"o": "owner", "m": "manager", "d": "desk", "c": "staff"}
WAYS = [("Air", "Hotel", 13000, 1500), ("Hotel", "Market", 3100, 610), ("Market", "School", 2050, 333), ("Hotel", "School", 7000, 700), ("Market", "Lake", 9400, 1201), ("Air2", "Lake", 25001, 2222)]


def day(seed, zone):
    rnd = random.Random(seed); w = {"t": T, "c": 0}; steps = []
    def code(): w["c"] += 1; return f"K{w['c']}"
    e = Cabs(PEOPLE, lambda: w["t"], code)
    def act(op, *a):
        a = json.loads(json.dumps(a)); r = getattr(e, op)(*json.loads(json.dumps(a))); steps.append({"t": w["t"], "op": op, "a": a, "out": json.loads(json.dumps(r))}); return r
    for a, b, m, sec in WAYS: e.set_way(a, b, m, sec, "o")
    fare = lambda n, b: {"from": n, "base": b, "km": 63, "minute": 11, "least": 250}; rules = {"currency": "RWF", "fares": [fare(0, 100), fare(T + 9 * H, 133)], "law_most_bp": rnd.choice([None, 1500]), "own_most_bp": 5000, "detour_most_bp": 2000, "free_cancel_s": 120, "cancel_fee": 105, "kind_bp": {"moto": 6000, "minibus": 14000}, "share_bp": 3000, "airports": ["Air"], "xfer": {"base": 400, "big": 600, "km": 101, "step": 200}}
    act("set_rules", rules, "d"); act("set_rules", {**rules, "fares": []}, "o"); act("set_rules", {**rules, "cancel_fee": -1}, "o"); act("set_rules", {**rules, "kind_bp": {"moto": 0}}, "o"); act("set_rules", rules, "o")
    at = lambda: rnd.choice(["Hotel", "Market", "School", "Lake"]); ds = []
    for i, (k, seats, needs, helmets) in enumerate([("taxi", 4, ["child_seat"], 0), ("taxi", 4, [], 0), ("taxi", 6, [], 0), ("moto", 1, [], 1), ("moto", 1, [], 0), ("wheelchair", 4, ["ramp"], 0), ("minibus", 14, [], 0)]):
        ds.append(act("add_driver", {"name": f"D{i}", "plate": f"P{i}", "kind": k, "seats": seats, "needs": needs, "helmets": helmets, "at": at()}, "o")["id"]); x = ds[-1]
        if i != 1: act("paper", x, "licence", "ok")
        act("looked", x, "d", True); act("face", x, True, zone)
    act("paper", ds[1], "cover", "no") if seed % 2 else None; [act("add_xcar", {"id": n, "driver": n, "at": "Air", "seats": k, "bags": b, "has": h}, "o") for n, k, b, h in (("X1", 4, 4, []), ("X2", 7, 8, ["ramp"]), ("X3", 4, 3, ["child_seat"]))]
    act("add_xcar", {"id": "BUS", "driver": "Bea", "at": "Hotel", "seats": 3, "bags": 9, "own": True}, "o"); line = {"car": "BUS", "from": "Hotel", "to": "Air", "times": [600, 420, 1100]}
    for bad in ({**line, "car": "X1"}, {**line, "to": "Hotel"}, {**line, "times": []}, {**line, "times": [600, 600]}, {**line, "times": [1440]}): act("set_rules", {**rules, "shuttle": [bad]}, "o")
    act("set_rules", {**rules, "shuttle": [line, {**line, "from": "Air", "to": "Hotel", "times": [660]}]}, "o")
    rides, trips = [], []
    for n in range(300):
        if n % 6 == 5:                                                              # two who share a car, and one of them who may change their mind
            two = [r["id"] for j in range(2) if (r := act("ask", {"from": rnd.choice(["Hotel", "Market"]), "to": rnd.choice(["School", "Air", "Lake"]), "shared": True, "people": rnd.choice([1, 1, 2, 3])}, {"customer": f"s{n}{j}", "key": f"s{n}-{j}"}))["ok"]]; rides.extend(two); act("match")
            for i in two:
                x = e.s["rides"][i]; d = x["driver"]
                if not d: continue
                z = rnd.random(); act("change", i, {"to": "Hotel"}) if z < .1 else None
                if z < .15: act("cancel", i, x["customer"])
                elif z < .3: act("drop", i, d)
                else: act("at_door", i, d); act("start", i, d); w["t"] += 200
            for i in rnd.sample(two, len(two)): act("end", i, e.s["rides"][i]["driver"] or ds[0]); act("worked", e.s["rides"][i]["driver"] or ds[0]); w["t"] += 300
        w["t"] += rnd.choice([20, 60, 200, 500, 900]); k = rnd.random(); V = e.s["rides"]; some = lambda *st: rnd.choice([i for i in rides if V[i]["state"] in st][-6:] or rides[-1:] or ["r99"]); drv = lambda i: V[i]["driver"] or ds[0] if i in V else ds[0]
        if k < .22:
            a = {"from": at(), "to": rnd.choice(["Hotel", "Market", "School", "Lake", "Air", "Moon"]), "kind": rnd.choice(["taxi", "taxi", "taxi", "moto", "wheelchair", "minibus"]), "people": rnd.choice([1, 1, 2, 4, 5, 9]), "area": "Hotel"}
            if rnd.random() < .2: a["needs"] = [rnd.choice(["child_seat", "ramp"])]
            if rnd.random() < .2: a["stops"] = [at()]
            if (l := act("liked", f"p{n % 7}")) and rnd.random() < .8: a["again"] = rnd.choice(l)
            if rnd.random() < .4: a["shared"] = True; a.pop("stops", None) if rnd.random() < .8 else None
            r = act("ask", a, {"customer": f"p{n % 7}", "key": f"k{n - (rnd.random() < .05)}", "surge_bp": rnd.choice([0, 0, 1000, 9000]), "source": rnd.choice(["lynkbooking", "own_link"]), **({"pay_by": w["t"] + 600} if rnd.random() < .15 else {})})
            if r["ok"] and r["id"] not in rides: rides.append(r["id"]); act("use_credit", r["id"])
        elif k < .34: act("match")
        elif k < .36:
            l = act("runs", zone)
            for j in range(3): r = act("ride_along", {"key": f"b{n}-{j % 2}", "guest": f"g{rnd.randrange(5)}", "people": rnd.choice([1, 2, 3, 0]), **{q: (rnd.choice(l[:3]) if rnd.random() < .95 else {"car": "BUS", "from": "Air", "at": 5})[q] for q in ("car", "from", "at")}}, zone); trips.append(r["id"]) if r["ok"] else None
        elif k < .40: i = some("accepted"); act("drop", i, drv(i) if rnd.random() < .9 else "d99")
        elif k < .46: i = some("asked", "accepted"); act("cancel_fee", i) if i in V else None; act("cancel", i, V[i]["customer"] if i in V and rnd.random() < .9 else "x")
        elif k < .62: i = some("accepted"); act("at_door", i, drv(i)); act("start", i, drv(i))
        elif k < .72: i = some("on_way"); act("closed_road", i, rnd.choice([1000, 9000]), 300) if rnd.random() < .2 else None; act("end", i, drv(i))
        elif k < .77: i = some("asked", "accepted", "on_way"); act("change", i, rnd.choice([{"to": at()}, {"stops": [at()]}, {"to": "Moon"}])); act("agree", i, V[i]["customer"] if i in V else "x", rnd.random() < .7)
        elif k < .82: i = some("done"); due = V[i]["price"]["total"] - V[i]["credit"] if i in V else 5; act("cash", i, due + rnd.choice([0, 100, -5]), rnd.choice([0, 0, 40]))
        elif k < .88:
            i = some("done"); c = V[i]["customer"] if i in V else "x"; act("lose", i, rnd.choice(["medicine", "bag", "phone", "cat"]), rnd.choice([c, c, c, "x"])); act("bring", i, c) if rnd.random() < .3 else None; act("lost_seen", i, rnd.random() < .8, "c"); act("bring", i, rnd.choice([c, c, "x"])); act("lost_back", i, "c") if rnd.random() < .8 else None
            act("rate", i, c, rnd.choice([1, 4, 5, 5, 5, 6])); act("thanks", i, c, rnd.choice([0, 50, 75]))
            j = some("accepted", "on_way", "done"); act("split", j, V[j]["customer"] if j in V else "x", rnd.choice([1, 2, 3, 3, 7, 8])); act("split_in", j, 2); act("split_in", j, rnd.choice([1, 2, 3, 9]))
            act("say", i, rnd.choice(["came_late", "came_late", "rude", "longer_way", "sad"]), c); act("answered", i, rnd.choice([0, 100, 100, 10 ** 9, -1]), rnd.choice("dod"))
        elif k < .90: i = rnd.choice(ds); act("worked", i); act("can", i, rnd.choice([0, 300])); act("looked", i, rnd.choice("dc"), rnd.random() < .8); act("back_on", i, "d"); act("move", i, at(), "c"); act("face", i, rnd.random() < .9, zone); act("back_on", i, "m")
        elif k < .945:
            a, b = rnd.choice([("Air", at()), (at(), "Air")]); r = act("x_book", {"key": f"x{n}", "guest": f"g{n % 5}", "from": a, "to": b, "at": w["t"] + rnd.choice([H, 3 * H, 5 * H, 30 * H]), "price": rnd.choice([1500, 2001]), "people": rnd.choice([1, 2, 5, 9]), "bags": rnd.choice([0, 2, 7]), "needs": rnd.choice([[], [], ["ramp"], ["dog"]]), "flight": "LK 1", "step_price": 200, "paid": rnd.random() < .5, **({"car": rnd.choice(["X1", "X2"])} if rnd.random() < .2 else {})})
            if r["ok"]: trips.append(r["id"]); act("x_paid", r["id"]) if rnd.random() < .5 else None
        elif trips:
            i = rnd.choice(trips[-5:]); t = e.trip(i); g = t["guest"]; p = rnd.random()
            if p < .2: act("x_paid", i)
            elif p < .35: act("x_fee", i); act("x_cancel", i, g)
            elif p < .7: act("x_flight", i, t["at"] + rnd.choice([-H, H, 4 * H]), rnd.choice([t["from"], t["from"], "Air2"])); act("x_agree", i, g, rnd.random() < .7)
            elif p < .95: [act("x_go", i, y, "c") for y in ("waiting", "on_way", "done")]
            else: act("snow", w["t"] + 2 * H, 300)
    e.sweep(); return {"zone": zone, "ways": WAYS, "steps": steps, "end": {"rides": [[r["id"], r["state"], r["driver"], r["arrives"], r["price"]["total"], r["credit"], r["hold"], r.get("there"), r.get("split"), [x["what"] for x in r["steps"]]] for r in e.s["rides"].values()], "drivers": [[d["id"], d["at"], d["free_at"], d["idle_since"], d["stopped"]] for d in e.s["drivers"].values()], "trips": [[t["id"], t["state"], t["car"], t["at"], t["from"], t["price"], t["paid"], t["code"]] for t in e.s["trips"].values()], "credits": {k: v for k, v in e.s["credits"].items() if v}}}


def build(): return {"people": PEOPLE, "days": [day(i, z) for i, z in enumerate(["Africa/Kigali", "Pacific/Auckland", "America/New_York", "Asia/Kathmandu"])]}


if __name__ == "__main__":
    text = json.dumps(build(), ensure_ascii=False, separators=(",", ":")) + "\n"
    if "--check" in sys.argv: sys.exit(0 if open(OUT, encoding="utf-8").read() == text else "contract/vectors/cabs.v1.json is out of date: python3 tools/cabs_vectors.py")
    open(OUT, "w", encoding="utf-8").write(text); d, seen = json.loads(text)["days"], {}
    for x in d:
        for y in x["steps"]: k = (y["op"], (y["out"].get("why") or "ok") if isinstance(y["out"], dict) else "n"); seen[k] = seen.get(k, 0) + 1
    if "-v" in sys.argv: print(seen)
    print("cabs:", sum(len(x["steps"]) for x in d), "steps")

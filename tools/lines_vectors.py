"""Buses, trains and boats in the cloud and on the page: contract/vectors/lines.v1.json. core/lines.py plays days of lines with chance acts; ts/test/linesvectors.test.ts plays the same acts on
ts/src/linelive.ts and ts/src/lineops.ts and must get the same answers and the same tickets. Run after a change to either; --check only compares."""
import json
import os
import random
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
from core.lines import Lines  # noqa: E402

OUT = os.path.join(ROOT, "contract", "vectors", "lines.v1.json")
T, H = 1796720400, 3600                                                          # Tuesday 8 December 2026, 09:00 UTC
PEOPLE = {"o": "owner", "m": "manager", "d": "desk", "c": "staff"}


def day(seed, zone, rules):
    rnd = random.Random(seed); w = {"t": T, "c": 0}; steps = []
    def code(): w["c"] += 1; return f"C{w['c']}"
    e = Lines(PEOPLE, lambda: w["t"], code, lambda c: "#" + c)
    def act(op, *a):
        a = json.loads(json.dumps(a)); r = getattr(e, op)(*a); steps.append({"t": w["t"], "op": op, "a": a, "out": json.loads(json.dumps(r))}); return r
    stops = lambda names: [{"name": n, "min": i * 50, "zone": zone, "country": "RW" if i < 3 else "UG"} for i, n in enumerate(names)]
    seat = lambda i: {"no": str(i + 1), "kind": "wheelchair" if i == 0 else "women" if i in (1, 2) else "normal", "add": 150 if i == 3 else 0}
    names = ["Kigali", "Muhanga", "Huye", "Kabale"]
    r = [act("add_route", {"name": n, "company": c, "currency": "RWF", "stops": stops(l), "rules": rules, "fares": [{"from": 0, "upto": u}], "papers": {"RW": [], "*": ["passport"]} if n == "A" else None}, "o")["id"] for n, c, l, u in (("A", "Volta", names, [0, 1000, 2500, 6000]), ("B", "Other", names[1:], [0, 1600, 5200]))]
    act("add_route", {"name": "x", "company": "Volta", "currency": "RWF", "stops": stops(names[:1]), "rules": rules, "fares": [], "papers": None}, "o"); act("add_route", {"name": "x", "company": "Volta", "currency": "RWF", "stops": stops(names), "rules": rules, "fares": [{"from": 0, "upto": [0, 9, 8, 10]}], "papers": None}, "o")
    v = [act("add_vehicle", {"name": n, "owner": "Ada", "seats": [seat(i) for i in range(k) if lift or i], "lift": lift, "hold_kg": 90}, "m")["id"] for n, k, lift in (("Big", 9, True), ("Small", 6, True), ("NoLift", 8, False))]
    act("set_deck", v[0], 2000, 40000, "m"); act("set_deck", v[1], 900, 9000, "m"); act("set_deck", v[2], 1500, 35000, "c"); act("set_deck", v[2], 700, 35000, "m"); [act("set_cars", y, {"car": 150}, "m") for y in r[2:]]; act("set_cars", r[0], {"car": 200, "truck": 350, "motorbike": 700}, "m"); act("set_cars", r[1], {"car": 150}, "m"); act("set_cars", r[1], {"bus": 150}, "m")
    act("set_cabins", v[0], 2, "m"); act("set_cabins", v[1], 1, "m"); act("set_cabins", v[2], 2, "d"); [act("set_night", y, 900, 400, "m") for y in r[:2]]
    trips = [x["id"] for x in (act("add_trip", {"route": rnd.choice(r), "vehicle": v[i % 3], "driver": rnd.choice(["Eric", "Jean"]), "date": "2026-12-08", "minute": 11 * 60 + i * 37}, "o") for i in range(18)) if x["ok"]]
    # one train in two parts: driven once, and late together until they part
    ia, ib = (act("add_route", {"name": n, "company": "Rail", "currency": "RWF", "stops": stops(l), "rules": rules, "fares": [{"from": 0, "upto": [0, 10, 20, 30]}], "papers": None}, "o")["id"] for n, l in (("I1", ["Kigali", "Muhanga", "Huye", "Kabale"]), ("I2", ["Kigali", "Muhanga", "Goma", "Bukavu"])))
    for i, y in enumerate((ia, ib)): act("add_trip", {"route": y, "vehicle": v[i], "driver": "Kim", "date": "2026-12-10", "minute": 500 + seed % 2 * i, "number": " IC 7 "}, "o")
    pa = [t["id"] for t in e.s["trips"].values() if t.get("number")]
    if pa: act("late", pa[0], 600, "c"); act("late", pa[-1], 900, "c")
    orders, tickets, bags, passes, keys, codes = [], [], [], [], 0, {}
    def seen(x):
        for k, c in (x.get("codes") or {}).items(): codes[k] = "#" + c; tickets.append(k)
        if x.get("code"): codes[x["id"]] = "#" + x["code"]; tickets.append(x["id"])
        return x
    # two cars and a smaller ship: the second car stays behind; and a car whose owner goes on another trip that has no deck left
    nx = act("add_trip", {"route": r[1], "vehicle": v[0], "driver": "Ada", "date": "2026-12-09", "minute": 600}, "o"); n2 = act("add_trip", {"route": r[1], "vehicle": v[1], "driver": "Ben", "date": "2026-12-09", "minute": 900}, "o")
    if nx["ok"] and n2["ok"]:
        got = []
        for i, (tr, cm) in enumerate([(nx["id"], 480), (nx["id"], 500), (n2["id"], 600)]):
            h = act("hold", tr, 0, 1, [{"who": f"z{i}", "age": 40, "nation": "RW"}], f"z{i}", f"z{i}", "front_desk", None, "")
            if h["ok"]: k = e.order(h["id"])["tickets"][0]; act("put_car", k, "car", cm, "d"); act("put_bed", h["id"], "family", "d"); act("put_meal", h["id"], "d"); seen(act("agree", h["id"], "d")); got.append(k)
        act("measure", got[0], 610, "c"); act("measure", got[0], 480, "c"); act("refit", v[1], [seat(i) for i in range(6)], True, "Same", "m"); act("swap", nx["id"], v[2], "d", 0) if seed % 2 else None
        off = act("cancel_trip", nx["id"], "m")
        if off["ok"]: act("rescue", off["people"], [], w["t"] + 40 * H, "d")
    for n in range(220):
        w["t"] += rnd.choice([5, 30, 60, 200]); k = rnd.random(); trip = rnd.choice(([x for x in trips if e.trip(x)["state"] == "planned" and e.end(e.trip(x)) > w["t"]] or trips)[:3]); last = len(e.route(e.trip(trip))["stops"]) - 1; tk = rnd.choice(tickets) if tickets else "tk0"
        if k < .38:
            a = rnd.randrange(last); z = rnd.randrange(a + 1, last + 1); people = []
            for j in range(rnd.choice([1, 2, 3, 4])):
                p = {"who": f"p{n}-{j}", "age": rnd.choice([1, 8, 30, 41, 70])}
                if p["age"] == 1 and rnd.random() < .7: p["lap"] = True
                if rnd.random() < .4: p["woman"] = True
                if rnd.random() < .1: p["chair"] = True
                if rnd.random() < .3: p["seat"] = str(rnd.randrange(1, 10))
                if rnd.random() < .8: p["nation"] = rnd.choice(["RW", "UG"]); p["papers"] = rnd.choice([["passport"], []])
                people.append(p)
            keys += 1; h = act("hold", trip, a, z, people, f"cu{rnd.randrange(40)}", f"k{keys if rnd.random() < .95 else 1}", rnd.choice(["lynkbooking", "front_desk"]), None, rnd.choice(["", "", "TEN"]))
            if h["ok"]:
                orders.append(h["id"])
                if rnd.random() < .5: act("put_bed", h["id"], rnd.choice(["family", "women", "any", "any"]), rnd.choice(["c", "c", "c", "x"]))
                if rnd.random() < .2: act("put_meal", h["id"], "c")
                if rnd.random() < .8: kind = rnd.choice(["car", "car", "car", "truck", "motorbike"]); act("put_car", e.order(h["id"])["tickets"][0], kind, 100 if kind == "motorbike" else rnd.choice([430, 480, 700, 700, 50]), rnd.choice(["c", "c", "c", "c", "x"]))
                if rnd.random() < .8: seen(act("paid", h["id"], rnd.choice([h["total"], h["total"], max(1, h["total"] - 100)]) or 1, f"r{n}"))
                elif rnd.random() < .5: seen(act("agree", h["id"], rnd.choice(["d", "c"])))
        elif k < .46: c = e.ticket(tk); who = rnd.choice(["d", c["who"] if c else "x", "x"]); act("cancel", tk, "operator" if who == "d" else "customer", who)
        elif k < .54: c = e.ticket(tk); act("look", {"digest": codes.get(tk, "#none"), "trip": c["trip"] if c and rnd.random() < .85 else trip, "stop": rnd.randrange(last + 1), "by": "c", "t": w["t"]})
        elif k < .60:
            x = act("swap", trip, rnd.choice(v), "d", rnd.choice([0, 0, 1]))
            for y in x.get("left", []): seen(act("left_out", y["ticket"], rnd.choice(["next", "back"]), "d"))
        elif k < .615:
            x = act("close_stop", e.trip(trip)["route"], rnd.randrange(last + 1), w["t"], w["t"] + H, "d")
            for y in x.get("told", []): act("other_stop", y["ticket"], y["other"] if rnd.random() < .7 else None, "d")
        elif k < .625:
            x = act("cancel_trip", trip, "m"); must = [y for y in x.get("people", []) if rnd.random() < .3]
            if x["ok"]:
                for y in act("rescue", x["people"], must, w["t"] + 6 * H, "d")["placed"]: i = e.ticket(y["ticket"])["moved"]; codes[i] = "#" + y["code"]; tickets.append(i)
        elif k < .74:
            b = act("add_bag", tk, rnd.choice(["bag", "bag", "big", "bicycle", "goods"]), rnd.choice([12, 18, 25, 40]), rnd.choice(["c", "x"]))
            if b["ok"]: bags.append(b["id"])
        elif k < .80 and bags: act("hand", rnd.choice(bags), rnd.choice(["taken", "loaded", "moved", "unloaded", "given"]), "c", "Kigali")
        elif k < .83 and bags: b = rnd.choice(bags); act("claim", b, rnd.choice([500, 90000]), "d"); act("claim_yes", b, rnd.choice(["d", "m"]))
        elif k < .86: x = act("sell_pass", f"cu{n}", 2, 3000, "d"); passes.append(x["id"])
        elif k < .91 and passes: act(rnd.choice(["use_pass", "use_pass", "use_pass", "pass_back"]), rnd.choice(passes), rnd.choice(trips), rnd.choice(["a", "b"]))
        elif k < .911 and rnd.random() < .05: act("set_deck", rnd.choice(v), rnd.choice([0, 600, 3000]), 60000, "m")
        elif k < .913: act(*rnd.choice([("no_meal", trip, "d"), ("set_cabins", rnd.choice(v), rnd.choice([0, 1, 3]), "m"), ("put_meal", rnd.choice(orders) if orders else "or0", "c")]))
        elif k < .915: act("platform", trip, rnd.randrange(last), rnd.choice(["1", "2", "3a"]), "c")
        elif k < .92: act("set_help", rnd.choice(names), "2026-12-08", rnd.choice([0, 1, 3]), rnd.random() < .8, "c"); act("help_for", tk)
        elif k < .925: act("delay", trip, rnd.choice([30, 60, 130]), "d")
        elif k < .93: act("late", trip, rnd.choice([0, 1500, 4000]), "c")
        elif k < .95 and orders: o = rnd.choice(orders); act("refunded", o, rnd.choice([max(1, e.order(o)["owed_back"]), 5]), f"b{n}")
        elif k < .97 and len(tickets) > 1:
            pair = next(((x, y) for x in tickets for y in tickets if x != y and e._live(e.ticket(x)) and e.ticket(y)["state"] == "live" and 0 <= e.at(e.ticket(y)["trip"], e.ticket(y)["from"]) - e.at(e.ticket(x)["trip"], e.ticket(x)["to"]) and e.at(e.ticket(y)["trip"], e.ticket(y)["from"]) < w["t"] + 1500), (rnd.choice(tickets), tk))
            act("one_ticket", *pair); act("late", e.ticket(pair[0])["trip"], 9000, "c"); w["t"] += 1500; seen(act("missed", pair[1], "d"))
        elif k < .975: act("measure", rnd.choice([t["id"] for t in e.s["tickets"].values() if t.get("car")] or [tk]), rnd.choice([440, 510, 990, 1200]), rnd.choice(["c", "c", "x"]))
        elif k < .98: act("reseat", tk, rnd.choice([None, "5", "4"]), "c")
        elif k < .99: act("set_fares", r[0], w["t"] + 60, [0, 1100, 2600, 6100], "m"); act("refit", rnd.choice(v), [seat(i) for i in range(rnd.choice([5, 9]))], True, "New seats", "m")
        else:
            keys += 1; act("join_sales", [{"key": f"off{keys}-{j}", "trip": trip, "from": 0, "to": last, "people": [{"who": f"q{j}", "age": 30, "seat": "6", "nation": "RW"}], "customer": f"q{j}", "t": w["t"] - 60 + j, "amount": 6000} for j in range(2)])
    end = lambda: json.loads(json.dumps({"tickets": [[t["id"], t["trip"], t["from"], t["to"], t["seat"], t["price"], t["state"], t["moved"], t["fee"], (t.get("car") or {}).get("cm"), (t.get("bed") or {}).get("kind"), bool(t.get("meal"))] for t in e.s["tickets"].values()], "trips": [[t["id"], t["late_s"], t.get("number")] for t in e.s["trips"].values()], "orders": [[o["id"], o["state"], o["total"], o["owed_back"], o["extra"]] for o in e.s["orders"].values()], "bags": [[b["id"], b["ticket"], b["price"], len(b["steps"])] for b in e.s["bags"].values()]}))
    was = end(); again = Lines(PEOPLE, lambda: w["t"], code, lambda c: "#" + c, json.loads(json.dumps(e.s))); assert {k: {x: [y["id"] for y in l] for x, l in v.items() if l} for k, v in again.on.items() if any(v.values())} == {k: {x: sorted((y["id"] for y in l), key=lambda i: int(i[2:])) for x, l in v.items() if l} for k, v in e.on.items() if any(v.values())}, "a restart seats everybody as they were"
    return {"zone": zone, "steps": steps, "end": was}



def offer_day(seed, zone, rules):
    """Kinds of ticket, another trip at the price seen, and what giving it back costs."""
    rnd = random.Random(seed); w = {"t": T, "c": 0}; steps = []
    def code(): w["c"] += 1; return f"C{w['c']}"
    e = Lines(PEOPLE, lambda: w["t"], code, lambda c: "#" + c)
    def act(op, *a): a = json.loads(json.dumps(a)); r = getattr(e, op)(*json.loads(json.dumps(a))); steps.append({"t": w["t"], "op": op, "a": a, "out": json.loads(json.dumps(r))}); return r
    names = ["Kigali", "Muhanga", "Huye", "Kabale"]; stops = [{"name": n, "min": i * 50, "zone": zone, "country": "RW"} for i, n in enumerate(names)]
    r = [act("add_route", {"name": n, "company": c, "currency": "RWF", "stops": stops, "rules": rules, "fares": [{"from": 0, "upto": u}], "papers": None}, "o")["id"] for n, c, u in (("A", "Volta", [0, 1003, 2507, 6011]), ("B", "Volta", [0, 1503, 3001, 7001]), ("C", "Other", [0, 1, 2, 3]))]
    kinds = {"low": -1000, "free": 1500}; act("set_offer", r[0], {"kinds": kinds, "facts": ["wifi", "toilet"]}, "o"); act("set_offer", r[1], {"kinds": {"low": None, "free": 777}, "facts": []}, "m"); [act("set_offer", r[0], x, by) for x, by in (({"kinds": kinds, "facts": ["wifi", "toilet"], "codes": {"TEN": 1000}, "co2": 4100}, "o"), ({"kinds": kinds, "facts": [], "co2": 0}, "o"), ({"kinds": kinds, "facts": [], "codes": {"ten": 1000}}, "o"), ({"kinds": kinds, "facts": [], "codes": {"TEN": 0}}, "o"), ({"kinds": kinds, "facts": ["pool"]}, "o"), ({"kinds": {"low": 5, "free": 1}, "facts": []}, "o"), ({"kinds": {"low": None}, "facts": []}, "o"), ({"kinds": kinds, "facts": []}, "d"))]
    v = [act("add_vehicle", {"name": f"V{k}", "owner": "Ada", "seats": [{"no": str(i + 1), "kind": "wheelchair" if i == 0 else "normal", "add": 150 if i == 3 else 0} for i in range(k)], "lift": True, "hold_kg": 90}, "m")["id"] for k in (4, 7)]; act("set_night", r[0], 0, 401, "m"); act("set_deck", v[1], 2000, 40000, "m"); act("set_cars", r[1], {"car": 150}, "m")
    trips = [x["id"] for x in (act("add_trip", {"route": r[i % 5 // 2], "vehicle": v[i % 2], "driver": f"D{i}", "date": f"2026-12-{8 + i // 4:02d}", "minute": 12 * 60 + i % 4 * 95}, "o") for i in range(20)) if x["ok"]]; ids = []; O = e.s["orders"]
    for n in range(260):
        w["t"] += rnd.choice([60, 600, 1800, 3600]); k = rnd.random(); pool = [t for t in trips if e.at(t, 0) > w["t"]] or trips[-2:]; trip = rnd.choice(pool[:7]); some = lambda: rnd.choice(ids[-9:]) if ids else "or0"
        if k < .4:
            a = rnd.randrange(3); people = [{"who": f"p{n}-{j}", "age": rnd.choice([1, 8, 30, 70])} for j in range(rnd.choice([1, 1, 2, 3]))]
            for p in people:
                if p["age"] == 1 and len(people) > 1: p["lap"] = True
            h = act("hold", trip, a, rnd.randrange(a + 1, 4), people, f"cu{n}", f"k{n}", "lynkbooking", None, rnd.choice(["", "TEN"]), None, rnd.choice(["", "low", "free", "free"]))
            if h["ok"]:
                ids.append(h["id"]); x = e.ticket(O[h["id"]]["tickets"][0])
                if rnd.random() < .3: act("add_bag", x["id"], rnd.choice(["big", "bicycle"]), rnd.choice([15, 30]), "c")
                if rnd.random() < .25: act("put_meal", h["id"], "c")
                if rnd.random() < .06: act("put_car", x["id"], "car", 430, "c")
                act("paid", h["id"], max(1, e.due(O[h["id"]])), f"r{n}")
        elif k < .74:
            i = some(); to = {"trip": trip, "from": (a := rnd.choice([0, 0, 1])), "to": rnd.randrange(a + 1, 4)}; x = act("change", i, to, True)
            if x["ok"] and x["ask"]: act("wants", i, to, x["now"] if rnd.random() < .9 else 1); act("wants", i, None, 0) if rnd.random() < .1 else act("paid", i, x["ask"], f"c{n}")
            elif x["ok"]: act("change", i, to)
            if i in O and O[i]["owed_back"] and rnd.random() < .5: act("refunded", i, O[i]["owed_back"], f"b{n}")
        elif k < .86:                                                             # the prices fall, and who booked before may have the lower one; a ticket goes to somebody else
            i = rnd.choice([y for y in ids[-25:] if O[y]["state"] == "confirmed" and O[y]["free_until"] and O[y]["free_until"] > w["t"] and any(e.ticket(q)["state"] == "live" for q in O[y]["tickets"])] or [some()])
            if i in O:
                t = e.ticket(O[i]["tickets"][-1]); act("give", t["id"], rnd.choice(["Ama", "", " ", "x" * 81]), rnd.choice([O[i]["customer"]] * 4 + ["z"])); to = {"trip": t["trip"], "from": t["from"], "to": t["to"]}
                if rnd.random() < .5: act("set_fares", rnd.choice(r[:2]), w["t"], [0, *sorted(rnd.randrange(300, 5000) for _ in range(3))], "o")
                if act("change", i, to, True)["ok"]: act("change", i, to)
        elif k < .9: act("costs", some())
        else:
            i = some(); act("costs", i)
            for t in list(O[i]["tickets"]) if i in O else []: act("cancel", t, "customer", O[i]["customer"])
    e.follow(); return {"zone": zone, "steps": steps, "end": {"given": [[t["id"], t["given"]] for t in e.s["tickets"].values() if t.get("given")], "tickets": [[t["id"], t["trip"], t["from"], t["to"], t["seat"], t["price"], t["state"], t["moved"], t["fee"], (t.get("car") or {}).get("cm"), (t.get("bed") or {}).get("kind"), bool(t.get("meal"))] for t in e.s["tickets"].values()], "trips": [[t["id"], t["late_s"], t.get("number")] for t in e.s["trips"].values()], "orders": [[o["id"], o["state"], o["total"], o["owed_back"], o["extra"]] for o in e.s["orders"].values()], "bags": [[b["id"], b["ticket"], b["price"], len(b["steps"])] for b in e.s["bags"].values()]}}


def build():
    bags = {"free": 1, "free_kg": 20, "price": {"bag": 500, "big": 900, "bicycle": 2000}, "most_kg": {"bag": 30}, "lost_most": 20000}
    a = {"cancel": "flexible", "late_bp": 5000, "moved_bp": 1000, "ages": {"baby": 0, "child": 5000, "senior": 8000}, "early": {"days": 1, "bp": 1000}, "seasons": [{"from": "2026-12-01", "to": "2026-12-20", "bp": 11000}], "weekdays": {"1": 9500}, "codes": {"TEN": 1000}, "women": "choice", "per_person": 5, "drive_max_min": 540, "bags": bags}
    b = {**a, "cancel": "fixed", "women": "law", "early": None, "per_person": None, "drive_max_min": 900, "full": {"steps": [{"from_bp": 0, "bp": 8000}, {"from_bp": 5000, "bp": 10000}, {"from_bp": 8000, "bp": 15000}], "least_bp": 8500, "most_bp": 13000}}
    return {"people": PEOPLE, "days": [*(offer_day(i + 70, z, {**r, "seasons": [], "early": None}) for i, (z, r) in enumerate((("Africa/Kigali", a), ("Europe/Paris", {**b, "cancel": "standard"}), ("Asia/Kathmandu", b)))), *[day(i, z, r) for i, (z, r) in enumerate([("Africa/Kigali", a), ("Africa/Kigali", b), ("America/New_York", a), ("Asia/Kolkata", b), ("Europe/London", a), ("Africa/Lagos", b)])]]}


if __name__ == "__main__":
    text = json.dumps(build(), ensure_ascii=False, separators=(",", ":")) + "\n"
    if "--check" in sys.argv: sys.exit(0 if open(OUT, encoding="utf-8").read() == text else "contract/vectors/lines.v1.json is not what tools/lines_vectors.py makes")
    open(OUT, "w", encoding="utf-8").write(text); print("wrote", OUT, len(text))

"""Rented vehicles in the cloud and on the page: contract/vectors/cars.v1.json. core/cars.py plays days of a rental desk with chance acts; ts/test/carsvectors.test.ts plays the same acts on
ts/src/carlive.ts and ts/src/carcare.ts and must get the same answers and the same rentals. Run after a change to either; --check only compares."""
import json
import os
import random
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
from core.cars import C, Cars  # noqa: E402

OUT = os.path.join(ROOT, "contract", "vectors", "cars.v1.json")
T, H, D = 1796720400, 3600, 86400                                                # Tuesday 8 December 2026, 09:00 UTC
PEOPLE = {"o": "owner", "m": "manager", "d": "desk", "c": "staff"}


def day(seed, zone, way):
    rnd = random.Random(seed); w = {"t": T}; steps = []; e = Cars(PEOPLE, lambda: w["t"])
    def act(op, *a):
        a = json.loads(json.dumps(a)); r = getattr(e, op)(*json.loads(json.dumps(a))); steps.append({"t": w["t"], "op": op, "a": a, "out": json.loads(json.dumps(r))}); return r
    rules = {"currency": "RWF", "tax_bp": 1800, "young_day": 500, "seat_day": 300, "seat_most": 1500, "seasons": [{"from": "2026-12-20", "to": "2027-01-05", "bp": 13333}], "fuel_litre": 173, "charge_percent": 41, "clean_most": 8000, "late_grace_min": 30, "cancel_free_h": 24, "late_fee_bp": 3000, "way": way}
    branch = lambda n, c, o=420, z=1200, k=False: {"name": n, "country": c, "zone": zone, "open": o, "close": z, "keybox": k}
    act("set_branch", None, branch(" ", "RW"), "o"); act("set_branch", None, branch("Town", "RW", 900, 800), "o"); act("set_branch", None, branch("Town", "RW"), "d"); a, b, c = (act("set_branch", None, x, "m")["id"] for x in (branch(" Town ", "RW", k=True), branch("Lake", "RW"), branch("Border", "UG"))); act("set_branch", b, branch("Lake", "RW", 480, 1100), "o")
    act("set_rules", rules, {"car": 21, "van": 23, "bicycle": 16}, "d"); act("set_rules", {**rules, "tax_bp": 10001}, {}, "o"); act("set_rules", {**rules, "way": {"near": -1, "over": 0, "home_h": 3}}, {}, "o"); act("set_rules", rules, {"car": 210}, "o"); act("set_rules", rules, {"car": 21, "van": 23, "bicycle": 16, "motorbike": 0}, "o")
    rate = lambda d, dep: {"hour": d // 5 + 7, "day": d, "week": d * 6 + 1, "km_day": 200, "km_extra": 13, "deposit": dep, "excess": d * 15}
    act("set_rate", "car", 1, {**rate(3000, 0), "day": 0}, "o"); act("set_rate", "car", 1, rate(3000, 0), "c"); [act("set_rate", k, n, x, "m") for k, n, x in (("car", 1, rate(3001, 9000)), ("car", 2, rate(4205, 0)), ("car", 3, rate(6000, 20000)), ("van", 1, rate(5500, 0)), ("bicycle", 1, {**rate(805, 0), "km_day": None}))]
    cars = [act("add_car", {"branch": a, "cls": n, "kind": k, "name": f"{m} {i}", "plate": f"P{n}{k[0]}{i}", "model": m, "colour": "red" if i == 2 else "", "countries": ["RW", "UG"] if i != 1 else ["RW"], "fitted": {"hand_controls": "2026-01-01"} if i == 1 and n == 2 else {"tow_bar": "2026-12-12"} if i == 0 else {}, "electric": {"range_km": 300, "percent_h": 20} if m == "Heron" else None}, "o")["id"] for n, k, m, z in ((1, "car", "Kite", 3), (2, "car", "Lark", 2), (3, "car", "Heron", 1), (1, "van", "Mule", 2), (1, "bicycle", "Finch", 2)) for i in range(z)]
    act("add_car", {"branch": "b99", "cls": 1}, "o"); act("add_car", {"branch": a, "cls": 1}, "c"); ids, keys = [], 0
    meter = lambda km, fuel, marks=None, sides=(*C["sides"], "inside"): {"km": km, "fuel": fuel, "photos": [{"side": s, "at": w["t"], "by": "d", "digest": f"{s}{i}{w['t']}", "marks": (marks or {}).get(s, [])} for i, s in enumerate(sides)]}
    who = lambda n, x=False: {"who": n, "age": rnd.choice([17, 22, 30, 44, 70]), "licence": None if x and rnd.random() < .1 else {"kinds": rnd.choice([["B"], ["A", "B", "C"], ["B"], ["A"]]), "ends": rnd.choice(["2030-01-01", "2026-12-15"] if x else ["2030-01-01"]), "abroad": rnd.random() < .7}, "checked": None}
    for n in range(260):
        w["t"] += rnd.choice([60, 300, 900, 2400, 7200]); k = rnd.random(); R = e.s["rentals"]; some = lambda *st: (l := [i for i in ids if R[i]["state"] in st]) and rnd.choice(l[-9:]) or (rnd.choice(ids) if ids else "r99")
        if k < .34:
            kind = rnd.choice(["car", "car", "car", "van", "bicycle", "truck"]); start = w["t"] + rnd.choice([-60, 0, 1800, H, 5 * H, D, 2 * D]); a0 = {"cls": rnd.choice([1, 1, 2, 2, 3]) if kind == "car" else 1, "kind": kind, "out": a, "back": rnd.choice([a, a, a, a, b, c]), "from": start, "to": start + rnd.choice([0, 2 * H, 5 * H + 60, D, D + 1700, 3 * D, 3 * D + 4 * H, 8 * D, 15 * D + H]), "drivers": [who(f"p{n}", True), *([who(f"p{n}b")] if rnd.random() < .2 else [])]}
            if rnd.random() < .15: a0["seats"] = rnd.choice([1, 2])
            if rnd.random() < .12: a0["needs"] = [rnd.choice(["hand_controls", "tow_bar", "roof_box"])]
            if rnd.random() < .1: a0["colour"] = "red"
            if rnd.random() < .08: a0["chauffeur"] = True
            act("free", a0) if e.s["branches"].get(a0["back"]) and rnd.random() < .3 else None; keys += rnd.random() < .95; r = act("book", a0, {"customer": f"p{n}", "key": f"k{keys}", "source": rnd.choice(["lynkbooking", "front_desk"])})
            if r["ok"]: ids.append(r["id"]); act("paid", r["id"], r["total"] if rnd.random() < .9 else 5, f"x{n}") if rnd.random() < .85 else None
        elif k < .44: i = some("confirmed"); act("seen", i, rnd.choice("dddc")); act("deposit", i, rnd.choice([9000, 20000, 20000]), f"d{n}"); act("out", i, meter(12000 + n, rnd.choice([8, 8, 90, 6]), {"left": ["mark"]} if rnd.random() < .3 else None, C["sides"] if rnd.random() < .94 else ("front",)), "d", None if rnd.random() < .9 else rnd.choice(cars))
        elif k < .58:
            i = some("out"); r = R.get(i); m = (r["out"] or {"km": 100})["km"] + rnd.choice([-5, 80, 650, 3000]) if r else 5; x = {rnd.choice(C["sides"]): ["mark"], "inside": ["mud"]} if rnd.random() < .5 else None; act("back", i, meter(m, rnd.choice([8, 6, 3, 1]), x), "d")
            if r and r["in"]:
                for sd in ("left", "front"): act("damage", i, sd, "mark", rnd.choice([0, 2000, 30000]), "d")
                act("cleaning", i, rnd.choice([500, 9000]), [p for p in r["in"]["photos"] if p["side"] == "inside"], rnd.choice("dddc")); act("released", i, (r["deposits"] or [{"ref": "?"}])[-1]["ref"], "2026-12-20")
        elif k < .63: act("late", some("out"), w["t"] + rnd.choice([H, 5 * H, D]), rnd.choice("dddc"))
        elif k < .68: i = some("out"); r = R.get(i); to = (r["ask"]["to"] if r else w["t"]) + rnd.choice([-5, D, 3 * D]); o = act("longer", i, to); act("extend", i, to, rnd.choice([None, *(o.get("other_for_me") or [])]))
        elif k < .74: i = some("held", "confirmed"); act("cancel", i, rnd.choice(["d", R[i]["customer"], "x"]) if i in R else "d"); act("refunded", i, rnd.choice([1, 0, R[i]["owed_back"] if i in R else 5]), f"b{n}")
        elif k < .78: act("no_show", some("confirmed"), rnd.choice("dddc"))
        elif k < .82: act("flight", some("confirmed"), w["t"] + rnd.choice([H, 6 * H, 11 * H, 2 * D]))
        elif k < .86: act("add_driver", some("confirmed", "out"), who(f"q{n}", True))
        elif k < .90: act("toll", [{"ref": f"T{rnd.randrange(n + 1)}", "country": "RW", "plate": e.s["cars"][rnd.choice(cars)]["plate"], "at": w["t"] - rnd.choice([60, H, D]), "amount": rnd.choice([300, 0, 700]), "receipt": rnd.choice(["r", "r", ""])}], "d")
        elif k < .93: i = some("out"); [act("accident", i, y) for y in (C["accident"] if rnd.random() < .7 else [rnd.choice(C["accident"])])]
        elif k < .95: r = act("recall", rnd.choice(["Kite", "Lark", "Mule", "None"]), rnd.choice("mmc")); [act("swap", x["rental"], x["swap"], "d") for x in r.get("tell", []) if x["swap"]]
        elif k < .98: act("fixed", rnd.choice("omd")); act("again", a, rnd.choice(["car", "van"]))
        elif n > 200: act("stolen", rnd.choice(cars), rnd.choice(["", "PV 7"]), rnd.choice("dc"))
        else: act("swap", some("out"), rnd.choice(cars), "d")
    e.sweep(); return {"zone": zone, "steps": steps, "end": {"rentals": [[r["id"], r["state"], r["quote"]["total"], r["owed_back"], r["car"], r["due"], r["home"], [[u["what"], u["amount"], u["proof"]] for u in r["used"]]] for r in e.s["rentals"].values()], "plan": sorted(e.s["plan"].items()), "cars": [[c["id"], c["state"], c["km"], c["charge"]] for c in e.s["cars"].values()]}}



def shop_day(seed, zone, tax):
    """A business with a full page: covers, extras, codes, changes at the price seen, and paying at the desk."""
    rnd = random.Random(seed); w = {"t": T}; steps = []; e = Cars(PEOPLE, lambda: w["t"])
    def act(op, *a): a = json.loads(json.dumps(a)); r = getattr(e, op)(*json.loads(json.dumps(a))); steps.append({"t": w["t"], "op": op, "a": a, "out": json.loads(json.dumps(r))}); return r
    rules = {"currency": "RWF", "tax_bp": tax, "young_day": 500, "seat_day": 300, "seat_most": 1500, "seasons": [], "fuel_litre": 173, "charge_percent": 41, "clean_most": 8000, "late_grace_min": 30, "cancel_free_h": rnd.choice([12, 24, 48]), "late_fee_bp": 3333, "way": {"near": 2500, "over": None, "home_h": 24}}
    a, b = (act("set_branch", None, {"name": n, "country": "RW", "zone": zone, "open": 0, "close": 1440, "keybox": True}, "o")["id"] for n in ("Town", "Airport")); act("set_rules", rules, {"car": 21}, "o")
    for n in (1, 2, 3): act("set_rate", "car", n, {"hour": 400 * n + 7, "day": 2001 * n, "week": 12000 * n, **({"month": 41111} if n == 2 else {}), "km_day": 200 if n < 3 else None, "km_extra": 13, "deposit": 9000 * n, "excess": 30000 * n}, "o"); [act("add_car", {"branch": x, "cls": n, "kind": "car", "name": f"M{n} {x}{k}", "plate": f"P{n}{x}{k}", "model": f"M{n}", "countries": ["RW", "UG", "TZ"] if k else ["RW", "UG"]}, "o") for x in (a, b) for k in range(2)]
    ex = lambda k, p, per, cap, most: {"kind": k, "name": k, "price": p, "per": per, "cap": cap, "most": most}; model = lambda s: {"size": s, "seats": 5, "doors": 5, "bags": 2, "gear": "manual", "fuel": "petrol", "air": True, "range_km": None}
    shop = {"there": True, "quick": seed % 2 == 0, "low_deposit": 5000, "protect": {"glass": 301, "full": 907}, "extras": [ex("child_seat", 300, "day", 1100, 3), ex("unlimited_km", 700, "day", 7000, 1), ex("deliver", 1500, "stay", 1500, 1)], "codes": {"TEN10": 1000}, "abroad": {"fee": 6001, "countries": ["UG", "TZ"], "stay": ["car|3"]}, "club": "Blue Club", "person": False, "models": {"car|1": model("small"), "car|2": model("family")}, "where": {a: {"town": "Central", "place": "town"}, b: {"town": "Airport", "place": "terminal", "at": [-1290100, 36829000]}}}
    for bad in ({"low_deposit": -1}, {"extras": [ex("x", 5, "day", 4, 1)]}, {"extras": [shop["extras"][0]] * 2}, {"codes": {"ten": 5}}, {"club": " "}, {"club": "x" * 61}, {"abroad": {"fee": 5, "countries": []}}, {"abroad": {"fee": 5, "countries": ["ug"]}}, {"abroad": {"fee": 5, "countries": ["UG"], "stay": ["boat|1"]}}, {"models": {"car|9": model("small")}}, {"models": {"car|1": model("huge")}}, {"where": {"b99": {"town": "X", "place": "town"}}}, {"where": {a: {"town": "X", "place": "town", "at": [1, 200_000_000]}}}): act("set_shop", {**shop, **bad}, "o")
    act("set_shop", shop, "d"); act("set_shop", shop, "m"); ids = []; adds = lambda: rnd.choice([[], [], [{"kind": "child_seat", "n": rnd.choice([1, 2, 4])}], [{"kind": "unlimited_km", "n": 1}, {"kind": "child_seat", "n": 1}], [{"kind": "deliver", "n": 1}], [{"kind": "piano", "n": 1}], [{"kind": "deliver", "n": 1}] * 2])
    more = lambda: {**({"adds": x} if (x := adds()) else {}), **({"protect": p} if (p := rnd.choice(["basic", "glass", "full"])) != "basic" else {})}
    for n in range(170):
        w["t"] += rnd.choice([300, 900, 2400, 7200]); k = rnd.random(); R = e.s["rentals"]; some = lambda *st: (l := [i for i in ids if R[i]["state"] in st]) and rnd.choice(l[-6:]) or "r99"
        if k < .4:
            start = w["t"] + rnd.choice([H, 5 * H, D, 3 * D]); r = act("book", {"cls": rnd.choice([1, 1, 2, 3]), "kind": "car", "out": a, "back": rnd.choice([a, a, b]), "from": start, "to": start + rnd.choice([5 * H, D, 3 * D, 8 * D, 30 * D, 65 * D + 2 * H]) , **({"countries": rnd.choice([["UG"], ["TZ", "UG"], ["BI"], ["RW"]])} if rnd.random() < .3 else {}), "drivers": [{"who": f"p{n}", "age": rnd.choice([22, 40]), "licence": {"kinds": ["B"], "ends": "2030-01-01", "abroad": rnd.random() < .8}, "checked": None}], **more(), **({"flight": "LK412"} if rnd.random() < .2 else {}), **({"code": rnd.choice(["ten10", "TEN10", "NOPE"])} if rnd.random() < .3 else {})}, {"customer": f"p{n}", "key": f"k{n}"})
            if r["ok"]: ids.append(r["id"]); act("paid", r["id"], r["total"], f"x{n}") if rnd.random() < .7 else act("promise", r["id"])
        elif k < .75:
            i = some("confirmed"); r = R.get(i); f = (r["ask"]["from"] if r else w["t"]) + rnd.choice([0, 0, D, -D]); x = rnd.choice([{"cls": rnd.choice([1, 2, 3])}, {"from": f, "to": f + rnd.choice([D, 2 * D, 5 * D])}, {"back": rnd.choice([a, b])}, more() or {"protect": "full"}]); o = act("change", i, x, True)
            if o["ok"] and o["ask"]: act("wants", i, x, o["now"] if rnd.random() < .9 else 1); act("cancel", i, "d") if rnd.random() < .1 else None; act("wants", i, None, 0) if rnd.random() < .1 else act("paid", i, o["ask"], f"c{n}")
            elif o["ok"]: act("change", i, x); act("refunded", i, R[i]["owed_back"], f"b{n}")
        elif k < .88: i = some("confirmed", "held"); act("cancel", i, R[i]["customer"] if i in R else "x"); act("refunded", i, R[i]["owed_back"] if i in R else 5, f"b{n}")
        elif k < .94: act("ready", some("confirmed"), rnd.random() < .8)
        else: act("no_show", some("confirmed"), "d")
    e.sweep(); return {"zone": zone, "steps": steps, "end": {"rentals": [[r["id"], r["state"], r["quote"]["total"], r["owed_back"], r["car"], r["due"], r["home"], []] for r in e.s["rentals"].values()], "plan": sorted([k, v] for k, v in e.s["plan"].items()), "cars": [[c["id"], c["state"], c["km"], c["charge"]] for c in e.s["cars"].values()]}}


def build(): return {"people": PEOPLE, "days": [*(shop_day(i + 50, z, x) for i, (z, x) in enumerate((("Africa/Kigali", 1800), ("Europe/Paris", 0), ("Asia/Kathmandu", 1234)))), *[day(i, z, x) for i, (z, x) in enumerate([("Africa/Kigali", {"near": 2500, "over": 8001, "home_h": 48}), ("Pacific/Auckland", None), ("America/New_York", {"near": 0, "over": None, "home_h": 5}), ("Asia/Kathmandu", {"near": 990, "over": 100, "home_h": 0})])]]}


if __name__ == "__main__":
    text = json.dumps(build(), ensure_ascii=False, separators=(",", ":")) + "\n"
    if "--check" in sys.argv: sys.exit(0 if open(OUT, encoding="utf-8").read() == text else "contract/vectors/cars.v1.json is out of date: python3 tools/cars_vectors.py")
    open(OUT, "w", encoding="utf-8").write(text); d = json.loads(text)["days"]; seen = {}
    for x in d:
        for y in x["steps"]: k = (y["op"], y["out"].get("why") or "ok" if isinstance(y["out"], dict) else y["out"]); seen[k] = seen.get(k, 0) + 1
    if "-v" in sys.argv: print(seen)
    print("cars:", sum(len(x["steps"]) for x in d), "steps")

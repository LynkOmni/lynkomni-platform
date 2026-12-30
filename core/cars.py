"""Rented cars, vans, trucks, motorbikes and bicycles, for the cloud (section 8; blueprint 64.12.12; catalog/cars.v1.json): the fleet by class, one price that holds, the plan that promises a
vehicle to one person at a time with the fewest upgrades, handing out and taking back, deposits, damage with proof, tolls, a recall and a theft. The twin of ts/src/carlive.ts and of what
ts/src/carcare.ts changes on a rental; both must agree on every case of contract/vectors/cars.v1.json (python3 tools/cars_vectors.py after a change). Everything is plain dicts, a person is only
a reference and money is whole minor units."""
import json
import os

from core.bookings import SAFE, date_of, day_plus, minute_of, no, share

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
C = json.load(open(os.path.join(ROOT, "catalog", "cars.v1.json"), encoding="utf-8"))
KINDS = ("branches", "cars", "rentals")
SMALL = ("rates", "ages", "plan", "tolls", "reports", "shop")                              # small notes of a business, kept together
H, DAY, WASH = 3600, 86400, C["wash_min"] * 60
SHOP = C["shop"]; LONG = SHOP["long_from_days"]
RULES = {"currency": "", "tax_bp": 0, "young_day": 0, "seat_day": 0, "seat_most": 0, "seasons": [], "fuel_litre": 0, "charge_percent": 0, "clean_most": 0, "late_grace_min": C["grace_min"], "cancel_free_h": 24, "late_fee_bp": 0}
LIVE, INF = ("held", "confirmed", "out"), float("inf")


def whole(n, least=0): return isinstance(n, int) and not isinstance(n, bool) and least <= n <= SAFE
def num(i): d = "".join(c for c in str(i) if c.isdigit()); return int(d) if d else INF


class Cars:
    """touched names every record an act changed, as (kind, id)."""

    def __init__(s, people, now, state=None):
        s.people, s.now = people, now
        s.s = state or {"n": 0, "rules": dict(RULES), **{k: {} for k in KINDS}, **{k: {} for k in SMALL}}
        s.made, s.touched, s.keys, s.by_customer = [], set(), {}, {}
        for r in s.s["rentals"].values(): s.keys[r["key"]] = r["id"]; s.by_customer.setdefault(r["customer"], []).append(r)

    # ---- small things
    def id(s, p):
        """A new name. A desk that worked without internet brings its own numbers, so one that is taken is passed over."""
        while True:
            s.s["n"] += 1; i = f"{p}{s.s['n']}"
            if all(i not in s.s[k] for k in KINDS): s.made.append(i); return i
    def may(s, who, what): return s.people.get(who) in C["roles"][what]
    def _t(s, kind, i): s.touched.add((kind, i))
    def rental(s, i): return s.s["rentals"].get(i)
    def car(s, i): return s.s["cars"].get(i)

    # ---- setting up
    def set_branch(s, i, x, by):
        if not s.may(by, "set_up"): return no("not_allowed")
        if not str(x["name"]).strip() or not (whole(x["open"]) and whole(x["close"]) and x["open"] < x["close"] <= 1440): return no("hours")
        i = i or s.id("b"); had = s.s["branches"].get(i, {}); s.s["branches"][i] = {**had, "id": i, "name": str(x["name"]).strip(), "country": x["country"], "zone": x["zone"], "open": x["open"], "close": x["close"], "keybox": x["keybox"] is True}; s._t("branches", i); return {"ok": True, "id": i}
    def set_rules(s, x, ages, by):
        """What the business asks for around a rental. Rentals that were booked keep the rules they were shown."""
        if not s.may(by, "set_up"): return no("not_allowed")
        if any(not whole(x[k]) for k in ("tax_bp", "young_day", "seat_day", "seat_most", "fuel_litre", "charge_percent", "clean_most", "late_grace_min", "cancel_free_h", "late_fee_bp")) or x["tax_bp"] > 10000 or x["late_fee_bp"] > 10000: return no("not_whole")
        if any(not whole(n) or n > 99 for n in ages.values()): return no("not_whole")
        w = x.get("way")
        if w and (any(w[k] is not None and not whole(w[k]) for k in ("near", "over")) or not whole(w["home_h"]) or w["home_h"] > 720): return no("not_whole")
        s.s["rules"] = json.loads(json.dumps(x)); s.s["ages"] = {k: n for k, n in ages.items() if n}; return {"ok": True}
    def set_rate(s, kind, cls, r, by):
        if not s.may(by, "set_up"): return no("not_allowed")
        if any(not whole(r[k]) for k in ("hour", "day", "week", "km_extra", "deposit", "excess")) or r["day"] < 1 or (r["km_day"] is not None and not whole(r["km_day"])) or (r.get("month") is not None and not whole(r["month"], 1)): return no("not_whole")
        s.s["rates"][f"{kind}|{cls}"] = dict(r); return {"ok": True}
    def set_shop(s, x, by):
        """What the full page of a rental business needs beside its prices: covers and extras with their price, the deposit left with the full cover, paying at the desk, codes, and what each class is."""
        if not s.may(by, "set_up"): return no("not_allowed")
        own = lambda k: isinstance(k, str) and 0 < len(k) <= 40
        if not whole(x["low_deposit"]) or x.get("later", False) not in (True, False) or x["there"] not in (True, False) or x["quick"] not in (True, False) or set(x["protect"]) != {"glass", "full"} or any(n is not None and not whole(n) for n in x["protect"].values()): return no("not_whole")
        if len(x["extras"]) > 30 or len({e["kind"] for e in x["extras"]}) != len(x["extras"]) or any(not own(e["kind"]) or not str(e.get("name", "")).strip() or len(e["name"]) > 80 or e["per"] not in ("day", "stay") or not whole(e["price"]) or not whole(e["cap"]) or e["cap"] < e["price"] or not whole(e["most"], 1) or e["most"] > 9 for e in x["extras"]): return no("extras")
        if len(x["codes"]) > 50 or any(not (k.isascii() and k.isalnum() and k == k.upper() and 4 <= len(k) <= 20) or not whole(n, 1) or n > 9000 for k, n in x["codes"].items()): return no("codes")
        for k, m in x["models"].items():
            if k not in s.s["rates"] or m["size"] not in SHOP["sizes"] or not (m["gear"] is None or m["gear"] in SHOP["gears"]) or not (m["fuel"] is None or m["fuel"] in SHOP["fuels"]) or any(not whole(m[n]) or m[n] > 99 for n in ("seats", "doors", "bags")) or m["air"] not in (True, False) or not (m["range_km"] is None or whole(m["range_km"])): return no("models")
        if any(b not in s.s["branches"] or w["place"] not in SHOP["places"] or not str(w["town"]).strip() or len(w["town"]) > 80 or not (w.get("at") is None or (len(w["at"]) == 2 and all(isinstance(n, int) and not isinstance(n, bool) and abs(n) <= 180_000_000 for n in w["at"]))) for b, w in x["where"].items()): return no("no_branch")
        w = x.get("abroad")                                          # into which countries it may be driven, and what the papers and the cover there cost for one rental
        if w and (not whole(w["fee"]) or not 1 <= len(w["countries"]) <= 60 or len(set(w["countries"])) != len(w["countries"]) or any(not (isinstance(c, str) and len(c) == 2 and c.isascii() and c.isupper()) for c in w["countries"]) or any(k not in s.s["rates"] for k in w.get("stay") or [])): return no("abroad")
        if x.get("person") not in (None, True, False) or not (x.get("club") is None or (isinstance(x["club"], str) and 0 < len(x["club"].strip()) and len(x["club"]) <= 60)): return no("name")      # a person's own vehicles, not a company's; and the name of its own club
        s.s["shop"] = json.loads(json.dumps(x)); return {"ok": True}
    def add_car(s, x, by):
        if not s.may(by, "set_up"): return no("not_allowed")
        b = s.s["branches"].get(x["branch"])
        if b is None: return no("no_branch")
        i = x.get("id") or s.id("c")
        s.s["cars"][i] = {"name": i, "plate": i, "kind": "car", "model": "", "colour": "", "fitted": {}, "countries": [b["country"]], "km": 0, "litres": 50, "electric": None, "charge": 100, "owner": None, "state": "ok", "busy": [], **x, "id": i}; s._t("cars", i); return {"ok": True, "id": i}
    def fixed(s, by):
        """The stopped vehicles are safe again."""
        if not s.may(by, "set_up"): return no("not_allowed")
        for c in s.s["cars"].values():
            if c["state"] == "stopped": c["state"] = "ok"; s._t("cars", c["id"])
        return {"ok": True}

    # ---- one price that holds
    def quote(s, a):
        """Weeks and days at the season's share, then the hours that are left, never dearer than one more day; and the way home when it is given back somewhere else."""
        r, R, b = s.s["rates"].get(f"{a.get('kind') or 'car'}|{a['cls']}"), s.s["rules"], s.s["branches"].get(a["out"])
        if not r or not b: return "no_class"
        if not a["to"] > a["from"]: return "time"
        left = a["to"] - a["from"]; days = left // DAY; left -= days * DAY; hours = 0 if left <= C["grace_min"] * 60 and days else -(-left // H)
        if hours * r["hour"] >= r["day"]: hours = 0; days += 1
        months = days // LONG if r.get("month") else 0; weeks, first, by = (days - months * LONG) // 7, date_of(a["from"], b["zone"]), {}; bp_on = lambda d: next((x["bp"] for x in R["seasons"] if x["from"] <= d <= x["to"]), 10000)
        for i in range(months * LONG, days): x = by.setdefault(bp_on(day_plus(first, i)), [0, 0]); x[0 if i < months * LONG + weeks * 7 else 1] += 1
        base = sum(((r["week"] * w + 7 * r["day"] * d) * bp * 2 + 70000) // 140000 for bp, (w, d) in by.items()); lines = []
        if months: lines.append({"what": "months", "n": months, "amount": months * r["month"]})      # 28 days at one price, whatever the season
        if days - months * LONG: lines.append({"what": "days", "n": days - months * LONG, "amount": base})
        if hours: lines.append({"what": "hours", "n": hours, "amount": share(hours * r["hour"], bp_on(day_plus(first, days)))})
        charged, young = days + (1 if hours else 0), sum(1 for d in a["drivers"] if d["age"] < C["young_under"])
        if young and not a.get("chauffeur") and R["young_day"]: lines.append({"what": "young", "n": young, "amount": young * charged * R["young_day"]})
        if a.get("seats"): lines.append({"what": "child_seat", "n": a["seats"], "amount": a["seats"] * min(R["seat_most"], charged * R["seat_day"])})
        fee = s.way_fee(a)
        if fee is not None and a["back"] != a["out"]: lines.append({"what": "one_way", "n": 1, "amount": fee})
        far = s.abroad(a)
        if far is None: return "abroad"
        if far: lines.append({"what": "abroad", "n": 1, "amount": s.s["shop"]["abroad"]["fee"]})
        net = sum(x["amount"] for x in lines); tax = share(net, R["tax_bp"]); S, add, rate = s.s["shop"], [], dict(r)
        for x in a.get("adds") or []:                                               # the price of an extra and of a cover is the whole price, never above its most
            k = next((e for e in S.get("extras", []) if e["kind"] == x["kind"]), None)
            if k is None or not whole(x["n"], 1) or x["n"] > k["most"] or any(y["tag"] == x["kind"] for y in add): return "adds"
            add.append({"what": "add", "tag": x["kind"], "n": x["n"], "amount": x["n"] * (k["price"] if k["per"] == "stay" else min(k["cap"], k["price"] * charged))})
        p = a.get("protect") or "basic"
        if p != "basic":
            if S.get("protect", {}).get(p) is None: return "adds"
            add.append({"what": "protect", "tag": p, "n": 1, "amount": S["protect"][p] * charged})
        more = sum(x["amount"] for x in add)
        if a.get("code"):
            bp = S.get("codes", {}).get(str(a["code"]).upper())
            if not bp: return "code"
            add.append({"what": "code", "tag": str(a["code"]).upper(), "n": 1, "amount": -share(net + tax, bp)})
        lines += add; all_km = any(x["tag"] == "unlimited_km" for x in add)
        if "excess" in SHOP["protect"].get(p, []): rate["excess"], rate["deposit"] = 0, min(rate["deposit"], S["low_deposit"])
        return {"weeks": weeks, "days": days, "hours": hours, "lines": lines, "tax": tax, "total": net + tax + sum(x["amount"] for x in add), "km": None if r["km_day"] is None or all_km else r["km_day"] * charged, "rate": rate, **({"adds": more} if add else {}), "rules": json.loads(json.dumps(R)), "currency": R["currency"]}
    def abroad(s, a):
        """The countries it is driven into beside those of its two branches; None: this business does not let it go there."""
        own = {(s.s["branches"].get(a[k]) or {}).get("country") for k in ("out", "back")}; far = [c for c in a.get("countries") or [] if c not in own]; may = ((s.s["shop"] or {}).get("abroad") or {}).get("countries", []) if far else []
        L = (s.s["shop"] or {}).get("abroad") or {}; stays = f'{a.get("kind") or "car"}|{a["cls"]}' in (L.get("stay") or [])     # a class that stays in the country
        return None if s.s["shop"] and (any(c not in may for c in far) or (far and stays)) else far if s.s["shop"] else []
    def way_fee(s, a):
        """What it costs to give it back at another branch; None: this business does not do it. 0 where it started."""
        if a["back"] == a["out"]: return 0
        o, b, w = s.s["branches"].get(a["out"]), s.s["branches"].get(a["back"]), s.s["rules"].get("way")
        return w["near" if o["country"] == b["country"] else "over"] if o and b and w else None

    # ---- who may drive
    def problems(s, a):
        """Everything that stands in the way, seen at booking and not at the desk."""
        kind, b, out = a.get("kind") or "car", s.s["branches"].get(a["back"]), []; k = C["kinds"][kind]
        if b is None: return ["no_branch"]
        last = date_of(a["to"], b["zone"]); add = lambda w: w in out or out.append(w)
        if a.get("chauffeur"): return out
        if not a["drivers"]: add("no_driver")
        for d in a["drivers"]:
            if d["age"] < s.s["ages"].get(kind, 0): add("too_young")
            if not k["licence"]: continue
            if not d.get("licence"): add("no_licence"); continue
            if k["licence"] not in d["licence"]["kinds"]: add("wrong_licence")
            if d["licence"]["ends"] < last: add("licence_ends")
            if any(c != (s.s["branches"].get(a["out"]) or {}).get("country") for c in a.get("countries") or []) and not d["licence"]["abroad"]: add("licence_abroad")
        return out

    # ---- the plan: one vehicle, one person at a time
    def sweep(s):
        out = []
        for r in s.s["rentals"].values():
            if r["state"] == "held" and r["until"] <= s.now(): r["state"] = "cancelled"; r["owed_back"] = s.paid_in(r); s.s["plan"].pop(r["id"], None); s._t("rentals", r["id"]); out.append(r["id"])
        return out
    def _job(s, r):
        """A vehicle is taken until it is washed, and one that ends elsewhere until it is home again."""
        a = r["ask"]; z = s.s["branches"][a["out"]]["zone"]; end, day = max(r["due"], s.now() if r["state"] == "out" else 0), date_of(a["from"], z); needs, colour, lands = a.get("needs") or [], a.get("colour"), a.get("countries") or []; may = ((s.s["shop"] or {}).get("abroad") or {}).get("countries", [])
        return {"id": r["id"], "cls": a["cls"], "from": r["out"]["at"] if r["out"] else a["from"], "to": max(end + WASH, r["home"] or 0), "pin": r["car"] if r["state"] == "out" else None, "hard": bool(needs or colour or lands),
                "fits": lambda c: all(c["fitted"].get(n, "9") <= day for n in needs) and (not colour or c["colour"] == colour) and all(x in c["countries"] or x in may for x in lands)}
    def _place(s, jobs, cars):
        """Places each job in a class; what does not fit is the least that has to go up."""
        used = {c["id"]: [(b["from"], b["to"], None) for b in c["busy"]] for c in cars}; on, over, rest = {}, [], []; opened = lambda c, j: all(u[1] <= j["from"] or u[0] >= j["to"] for u in used[c["id"]])
        def put(c, j): used[c["id"]].append((j["from"], j["to"], j)); on[j["id"]] = c["id"]
        for j in jobs:
            if not j["pin"]: rest.append(j); continue
            c = next((x for x in cars if x["id"] == j["pin"]), None)
            if c: put(c, j)
        for j in sorted(rest, key=lambda j: (0 if j["hard"] else 1, j["from"], j["to"], num(j["id"]))):
            may = [c for c in cars if c["state"] == "ok" and j["fits"](c)]; free = [c for c in may if opened(c, j)]; before = lambda c: max([0, *(u[1] for u in used[c["id"]] if u[1] <= j["from"])])
            if free: put(min(free, key=lambda c: (len(c["fitted"]), -before(c), c["id"])), j); continue
            swap = []                                                              # full: the one that ends last goes up, because it blocks the most
            for c in may:
                hit = [u for u in used[c["id"]] if u[1] > j["from"] and u[0] < j["to"]]
                if len(hit) == 1 and hit[0][2] and not hit[0][2]["pin"] and not hit[0][2]["hard"] and hit[0][1] > j["to"]: swap.append((c, hit[0]))
            if swap and not j["hard"]: c, u = max(swap, key=lambda x: x[1][1]); used[c["id"]].remove(u); del on[u[2]["id"]]; over.append(u[2]); put(c, j)
            else: over.append(j)
        return on, over
    def work(s, branch, kind, extra=None):
        """Who gets which vehicle at one branch for one kind. `least` is the fewest upgrades anyone could reach. When there are too few, whoever was promised one first keeps it."""
        s.sweep(); l = [r for r in [*(r for r in s.s["rentals"].values() if r["state"] in LIVE), *([extra] if extra else [])] if r["ask"]["out"] == branch and (r["ask"].get("kind") or "car") == kind]; fleet = [c for c in s.s["cars"].values() if c["branch"] == branch and c["kind"] == kind]; p = s._solve([s._job(r) for r in l], fleet)
        if p["ok"] or extra: return p
        keep, left = [], []
        for r in sorted(l, key=lambda r: (0 if r["state"] == "out" else 1, r["made"], num(r["id"]))): j = s._job(r); (keep if s._solve([*keep, j], fleet)["ok"] else left).append(j)
        return {**s._solve(keep, fleet), "ok": False, "without": [j["id"] for j in left]}
    def _solve(s, jobs, fleet):
        classes = sorted({c["cls"] for c in fleet}); at = lambda j: next((c["cls"] for c in fleet if c["id"] == j["pin"]), j["cls"]) if j["pin"] else j["cls"]; held, up, without, least, upgrades, cars, of = {}, [], [], 0, 0, {}, lambda k: [c for c in fleet if c["cls"] == k]
        for k in classes:
            mine = [j for j in jobs if at(j) == k]; _, over = s._place(mine, of(k)); gone = {j["id"] for j in over}; held[k] = [j for j in mine if j["id"] not in gone]; least += len(over); up += over
        up += [j for j in jobs if at(j) not in classes]
        for j in sorted(up, key=lambda j: j["from"]):
            k = next((c for c in classes if c > at(j) and not s._place([*held[c], j], of(c))[1]), None)
            if k is None: without.append(j["id"])
            else: held[k].append(j); upgrades += 1
        for k in classes: cars.update(s._place(held[k], of(k))[0])
        return {"ok": not without, "cars": cars, "without": without, "upgrades": upgrades, "least": least}
    def again(s, branch, kind="car"):
        """Works the plan again after a change and says whose vehicle is another one now, and who has none."""
        p, moved = s.work(branch, kind), []
        for r, c in p["cars"].items():
            was = s.s["plan"].get(r)
            if was and was != c: moved.append({"rental": r, "from": was, "to": c, "up": s.car(c)["cls"] - s.rental(r)["ask"]["cls"]})
            s.s["plan"][r] = c
        for w in p["without"]: s.s["plan"].pop(w, None)
        return {"moved": moved, "without": p["without"]}
    def free(s, a):
        """Whether one more like this fits, without promising it to anybody."""
        return not isinstance(s.quote(a), str) and s.work(a["out"], a.get("kind") or "car", s._new("?", a, None, {"customer": "", "key": ""}, s._home(a)))["ok"]

    # ---- booking
    def _home(s, a): return a["to"] + s.s["rules"]["way"]["home_h"] * H if a["back"] != a["out"] and s.s["rules"].get("way") else None
    def _new(s, i, a, q, x, home):
        return {"id": i, "key": x["key"], "customer": x["customer"], "payer": x.get("payer") or x["customer"], "source": x.get("source") or "lynkbooking", "ask": a, "quote": q, "state": "held", "until": s.now() + C["hold_s"], "made": s.now(), "car": None, "out": None, "in": None, "due": a["to"], "used": [], "deposits": [], "paid": [], "drive": [], "accident": None, "home": home, "why": "", "keep": "flight" if a.get("flight") else None, "group": x.get("group"), "owed_back": 0, "back": []}
    def book(s, a, x):
        """Holds a class for these days, or refuses it: nobody is promised a vehicle that is not there."""
        seen = s.keys.get(x["key"])
        if seen: return {"ok": True, "id": seen, "total": s.rental(seen)["quote"]["total"]}
        if a["from"] < s.now(): return no("past")
        o, b = s.s["branches"].get(a["out"]), s.s["branches"].get(a["back"])
        if not o or not b: return no("no_branch")
        if o["country"] != b["country"]: a = {**a, "countries": list(dict.fromkeys([o["country"], b["country"], *(a.get("countries") or [])]))}
        bad = s.problems(a)
        if bad: return no(bad[0], problems=bad)
        q = s.quote(a)
        if isinstance(q, str): return no(q)
        if s.way_fee(a) is None: return no("way_home")
        n, made = s.s["n"], list(s.made); r = s._new(s.id("r"), a, q, x, s._home(a)); p = s.work(a["out"], a.get("kind") or "car", r)
        if not p["ok"]: s.s["n"], s.made = n, made; return no("not_fitted" if a.get("needs") and r["id"] not in p["cars"] else "full")
        s.s["rentals"][r["id"]] = r; s.keys[r["key"]] = r["id"]; s.by_customer.setdefault(r["customer"], []).append(r); s.s["plan"].update(p["cars"]); s._t("rentals", r["id"]); return {"ok": True, "id": r["id"], "total": q["total"]}
    def stand(s, a, x):
        """A promise a desk already made while somebody else took the last vehicle: it stays, without a vehicle in the plan yet."""
        q = s.quote(a)
        if isinstance(q, str): return no(q)
        r = s._new(s.id("r"), a, q, x, s._home(a)); s.s["rentals"][r["id"]] = r; s.keys[r["key"]] = r["id"]; s.by_customer.setdefault(r["customer"], []).append(r); s._t("rentals", r["id"]); return {"ok": True, "id": r["id"], "total": q["total"]}
    def paid_in(s, r): return sum(p["amount"] for p in r["paid"])
    def paid(s, i, amount, ref):
        """The provider's answer, or cash at the desk. Only this confirms."""
        r = s.rental(i)
        if not r: return no("no_booking")
        if any(p["ref"] == ref for p in r["paid"]): return {"ok": True, "id": i}
        s.sweep(); r["paid"].append({"amount": amount, "ref": ref}); s._t("rentals", i)
        if r["state"] == "cancelled": r["owed_back"] += amount; return no("time_over")
        if r["state"] == "held" and s.paid_in(r) >= r["quote"]["total"]: r["state"] = "confirmed"
        elif r["state"] == "confirmed" and r.get("want"):                            # a dearer change that waited for its money: done now, or the money goes back
            w = r.pop("want"); x = s.change(i, w["ask"], True)
            if x["ok"] and x["now"] == w["now"]: s.change(i, w["ask"])
            else: r["owed_back"] += amount
        return {"ok": True, "id": i}
    def fee(s, r):
        """The share of the rental that was shown at booking; what was added comes back in full until a day before."""
        q, more = r["quote"], r["quote"].get("adds", 0); late = 0 if s.now() <= r["ask"]["from"] - q["rules"]["cancel_free_h"] * H else share(q["total"] - more, q["rules"]["late_fee_bp"]); return late + (more if s.now() > r["ask"]["from"] - DAY else 0)
    def promise(s, i):
        """Booked without paying online: the money is taken at the desk."""
        s.sweep(); r = s.rental(i)
        if not r or r["state"] != "held": return no("state")
        r["state"] = "confirmed"; s._t("rentals", i); return {"ok": True, "id": i}
    def pay_by(s, r, start=None):
        """When the money of a rental that is paid later is due; None: this business does not offer it, or free cancelling ends too soon."""
        t = (start or r["ask"]["from"]) - r["quote"]["rules"]["cancel_free_h"] * H - SHOP["later_before_s"]; return t if s.s["shop"].get("later") and t > s.now() else None
    def change(s, i, x, look=False):
        """Other days, another class, another place to give it back, or something more with it, for the same rental. All of it fits, or nothing changes; `look` only tells the price."""
        r = s.rental(i)
        if not r or r["state"] != "confirmed": return no("state")
        a = {**r["ask"], **x}; o, b = s.s["branches"].get(a["out"]), s.s["branches"].get(a["back"])
        if not o or not b: return no("no_branch")
        if a["from"] < s.now(): return no("past")
        if o["country"] != b["country"]: a["countries"] = list(dict.fromkeys([o["country"], b["country"], *(a.get("countries") or [])]))
        bad = s.problems(a); q = s.quote(a)
        if bad: return no(bad[0])
        if isinstance(q, str): return no(q)
        if s.way_fee(a) is None: return no("way_home")
        was, had = {k: r[k] for k in ("ask", "quote", "due", "home")}, s.paid_in(r) - sum(y["amount"] for y in r["back"]) - r["owed_back"]; r.update(ask=a, quote=q, due=a["to"], home=s._home(a)); p = s.work(a["out"], a.get("kind") or "car"); tell = {"was": was["quote"]["total"], "now": q["total"], "ask": max(0, q["total"] - had) if had else 0}
        if not p["ok"] or look: r.update(was)
        if not p["ok"]: return no("full")
        if not look: s.s["plan"].update(p["cars"]); r.pop("ready", None); r["owed_back"] = max(0, s.paid_in(r) - sum(y["amount"] for y in r["back"]) - q["total"]); s._t("rentals", i)
        return {"ok": True, "id": i, **tell}
    def wants(s, i, x, now):
        """A dearer change waits for its money; None: it was put aside."""
        r = s.rental(i)
        if not r or r["state"] != "confirmed": return no("state")
        r.pop("want", None)
        if x is not None: r["want"] = {"ask": x, "now": now}
        s._t("rentals", i); return {"ok": True}
    def beg(s, i, x, now):
        """After free cancelling has ended the business has to say yes first; None: the person takes it back."""
        r = s.rental(i)
        if not r or r["state"] != "confirmed": return no("state")
        r.pop("beg", None)
        if x is not None: r["beg"] = {"ask": x, "now": now, "ok": None, "t": s.now()}
        s._t("rentals", i); return {"ok": True}
    def begged(s, i, yes, by):
        """The business's answer; a yes stands for a day."""
        r = s.rental(i)
        if not s.may(by, "desk"): return no("not_allowed")
        if not r or r["state"] != "confirmed" or (r.get("beg") or {"ok": 0})["ok"] is not None or yes not in (True, False): return no("state")
        r["beg"] |= {"ok": yes, "t": s.now()}; s._t("rentals", i); return {"ok": True}
    def ready(s, i, stated):
        """Checking in from home in the last three days, once the terms are read. Where the business has it, the key waits without a desk."""
        r = s.rental(i)
        if not r or r["state"] != "confirmed" or not r["ask"]["from"] - 3 * DAY <= s.now() <= r["ask"]["from"] + H: return no("state")
        if stated is not True: return no("not_read")
        r["ready"] = r.get("ready") or ("key_box" if s.s["shop"].get("quick") else "desk"); s._t("rentals", i); return {"ok": True, "ready": r["ready"]}
    def _end(s, r, fee): r["state"] = "cancelled"; s.s["plan"].pop(r["id"], None); had = s.paid_in(r) - sum(y["amount"] for y in r["back"]); r["owed_back"] = max(0, had - fee); s._t("rentals", r["id"]); return {"ok": True, "fee": min(fee, had), "owed_back": r["owed_back"]}
    def cancel(s, i, who):
        r = s.rental(i)
        if not r or r["state"] not in ("held", "confirmed"): return no("state")
        own = s.may(who, "desk")
        if not own and who != r["customer"]: return no("not_allowed")
        return s._end(r, 0 if own else s.fee(r))
    def no_show(s, i, by):
        """Nobody came for it within an hour: it ends by the rule that was shown, and the vehicle is free for somebody else."""
        r = s.rental(i)
        if not s.may(by, "desk"): return no("not_allowed")
        if not r or r["state"] != "confirmed" or r["keep"] or s.now() < r["ask"]["from"] + H: return no("state")
        r["why"] = "no_show"; return s._end(r, s.fee(r))
    def refunded(s, i, amount, ref):
        r = s.rental(i)
        if not r or any(b["ref"] == ref for b in r["back"]): return {"ok": bool(r)}
        if not whole(amount, 1) or amount > r["owed_back"]: return no("not_whole")
        r["back"].append({"amount": amount, "ref": ref}); r["owed_back"] -= amount; s._t("rentals", i); return {"ok": True}

    # ---- deposits: only the bank's answer counts
    def deposit(s, i, amount, ref):
        r = s.rental(i)
        if not r: return no("no_booking")
        if any(d["ref"] == ref for d in r["deposits"]): return {"ok": True, "id": i}
        had = any(d["state"] == "held" for d in r["deposits"]); r["deposits"].append({"ref": ref, "amount": amount, "state": "held", "free_on": None}); s._t("rentals", i); return {"ok": True, "id": i, **({"twice": ref} if had else {})}
    def released(s, i, ref, free_on):
        d = next((x for x in (s.rental(i) or {"deposits": []})["deposits"] if x["ref"] == ref), None)
        if not d or d["state"] != "held": return no("state")
        d["state"], d["free_on"] = "released", free_on; s._t("rentals", i); return {"ok": True}

    # ---- handing out and taking back
    def seen(s, i, by):
        """The licences of everybody who will drive were looked at."""
        r = s.rental(i)
        if not s.may(by, "desk"): return no("not_allowed")
        if not r or r["state"] not in ("confirmed", "out"): return no("state")
        for d in r["ask"]["drivers"]:
            if d["checked"] is None: d["checked"] = s.now()
        s._t("rentals", i); return {"ok": True}
    def add_driver(s, i, d):
        r = s.rental(i)
        if not r or r["state"] not in ("confirmed", "out"): return no("state")
        bad = s.problems({**r["ask"], "drivers": [d]})
        if bad: return no(bad[0])
        r["ask"]["drivers"].append({**d, "checked": None}); s._t("rentals", i); return {"ok": True}
    def out(s, i, m, by, car=None):
        r, at = s.rental(i), s.now()
        if not s.may(by, "desk"): return no("not_allowed")
        if not r or r["state"] != "confirmed": return no("state")
        c = s.car(car or s.s["plan"].get(i) or ""); dep = r["quote"]["rate"]["deposit"]
        if not c or c["state"] != "ok": return no("car_stopped")
        if not r["ask"].get("chauffeur") and not any(d["checked"] is not None for d in r["ask"]["drivers"]): return no("driver_check")
        if dep and not any(d["state"] == "held" and d["amount"] >= dep for d in r["deposits"]): return no("deposit")
        if any(all(p["side"] != x for p in m["photos"]) for x in C["sides"]): return no("photos")
        if c["cls"] < r["ask"]["cls"] or any(o["state"] == "out" and o["car"] == c["id"] for o in s.s["rentals"].values()): return no("car_taken")
        r["state"], r["car"], r["out"] = "out", c["id"], {**m, "at": at}; r["drive"] = [{"who": next((d["who"] for d in r["ask"]["drivers"] if d["checked"] is not None), "chauffeur"), "from": at}]; c["km"] = m["km"]; s.s["plan"][i] = c["id"]; s._t("rentals", i); s._t("cars", c["id"]); return {"ok": True, "id": c["id"]}
    def late_fee(s, q, late):
        if late <= q["rules"]["late_grace_min"] * 60: return 0
        d = late // DAY; h = -(-(late - d * DAY) // H); return d * q["rate"]["day"] + min(q["rate"]["day"], h * q["rate"]["hour"])
    def back(s, i, m, by):
        r, at = s.rental(i), s.now()
        if not s.may(by, "desk"): return no("not_allowed")
        if not r or r["state"] != "out": return no("state")
        c, q = s.car(r["car"]), r["quote"]
        if m["km"] < r["out"]["km"]: return no("km")
        r["in"], r["state"], r["due"], c["km"] = {**m, "at": at}, "back", at, m["km"]; s.s["plan"].pop(i, None)
        if c["electric"]: c["charge"] = m["fuel"]
        def add(what, amount, proof): r["used"].append({"what": what, "amount": amount, "proof": proof}) if amount > 0 else None
        km, f = m["km"] - r["out"]["km"], r["out"]["fuel"] - m["fuel"]
        if q["km"] is not None: add("km", max(0, km - q["km"]) * q["rate"]["km_extra"], f"{km} - {q['km']}")
        if f > 0: add("charge", f * q["rules"]["charge_percent"], f"{f}%") if c["electric"] else add("fuel", (2 * f * c["litres"] * q["rules"]["fuel_litre"] + C["fuel_parts"]) // (2 * C["fuel_parts"]), f"{f}/{C['fuel_parts']} x {c['litres']}")
        add("late", s.late_fee(q, at - r["ask"]["to"]), str(at - r["ask"]["to"])); s._t("rentals", i); s._t("cars", c["id"]); return {"ok": True, "used": r["used"]}
    def bill(s, i):
        """The first price, and only what was used after it, each with its proof."""
        r = s.rental(i); total, paid = r["quote"]["total"] + sum(u["amount"] for u in r["used"]), s.paid_in(r); return {"first": r["quote"]["total"], "used": r["used"], "total": total, "paid": paid, "open": total - paid}

    # ---- late, longer, a flight
    def late(s, i, until, by):
        r = s.rental(i)
        if not s.may(by, "desk"): return no("not_allowed")
        if not r or r["state"] != "out" or not whole(until): return no("state")
        r["due"] = max(r["due"], until); s._t("rentals", i); g = s.again(r["ask"]["out"], r["ask"].get("kind") or "car"); return {"ok": True, "moved": [{"rental": m["rental"], "to": m["to"], "up": m["up"]} for m in g["moved"]], "without": g["without"]}
    def _to(s, r, to):
        """The price until another day, with the way home it was booked with."""
        q, had = s.quote({**r["ask"], "to": to}), next((x for x in r["quote"]["lines"] if x["what"] == "one_way"), None)
        if isinstance(q, str) or not had: return q
        lines = [*(x for x in q["lines"] if x["what"] != "one_way"), dict(had)]; net = sum(x["amount"] for x in lines); tax = share(net, q["rules"]["tax_bp"]); return {**q, "lines": lines, "tax": tax, "total": net + tax}
    def longer(s, i, to):
        r = s.rental(i)
        if not r or r["state"] != "out" or not whole(to) or to <= r["ask"]["to"]: return no("state")
        q = s._to(r, to)
        if isinstance(q, str): return no(q)
        car, pays = r["car"], q["total"] - r["quote"]["total"]; wait = [o for o in s.s["rentals"].values() if o["state"] == "confirmed" and s.s["plan"].get(o["id"]) == car and o["ask"]["from"] < to + WASH]
        def free(a, but): return [c["id"] for c in s.s["cars"].values() if c["id"] != but and c["kind"] == (a.get("kind") or "car") and c["branch"] == a["out"] and c["cls"] >= a["cls"] and c["state"] == "ok" and not any(o["state"] in LIVE and (o["car"] or s.s["plan"].get(o["id"])) == c["id"] and o["ask"]["from"] < a["to"] + WASH and o["due"] + WASH > a["from"] for o in s.s["rentals"].values())]
        if not wait: return {"ok": True, "pays": pays, "same": True, "other_for_me": [], "other_for_them": []}
        return {"ok": True, "pays": pays, "same": False, "other_for_me": free({**r["ask"], "from": r["ask"]["to"], "to": to}, car), "other_for_them": [{"rental": o["id"], "cars": free(o["ask"], car)} for o in wait]}
    def extend(s, i, to, car=None):
        """The customer chose: the same vehicle, or another one that is free."""
        o, r = s.longer(i, to), s.rental(i)
        if not o["ok"]: return o
        if not o["same"]:
            if not car or car not in o["other_for_me"]: return no("choose")
            r["keep"], r["car"] = r["car"], car; s.s["plan"][i] = car
        r["quote"] = s._to(r, to); r["home"] = r["home"] and r["home"] + to - r["ask"]["to"]; r["ask"] = {**r["ask"], "to": to}; r["due"] = to; s._t("rentals", i); return {"ok": True, "pays": o["pays"]}
    def flight(s, i, lands):
        """The flight is late: the vehicle is kept, and handed over at the desk, by key box, or in the morning."""
        r = s.rental(i)
        if not r or r["state"] != "confirmed" or not whole(lands): return no("state")
        if lands - r["ask"]["from"] > C["flight_keep_h"] * H: return no("too_late")
        b = s.s["branches"][r["ask"]["out"]]; m = minute_of(lands, b["zone"]); r["keep"] = "flight"; s._t("rentals", i)
        if b["open"] <= m < b["close"]: return {"ok": True, "how": "desk", "at": lands}
        if b["keybox"] and any(d["checked"] is not None for d in r["ask"]["drivers"]) and any(d["state"] == "held" for d in r["deposits"]): return {"ok": True, "how": "key_box", "at": lands}
        return {"ok": True, "how": "morning", "at": lands + ((b["open"] - m + 1440) % 1440) * 60}

    # ---- damage and cleaning: photos decide
    def _shot(s, l, side, t): return next((p for p in reversed(l) if p["side"] == side and abs(p["at"] - t) <= C["photo_max_min"] * 60), None)
    def damage(s, i, side, mark, cost, by):
        """Charged only when the photo at the start shows the place whole and the one at the return shows the mark. Otherwise the customer is right."""
        r = s.rental(i)
        if not s.may(by, "desk"): return no("not_allowed")
        if not r or not r["out"] or not r["in"]: return no("state")
        if not whole(cost, 1): return no("not_whole")
        a, b = s._shot(r["out"]["photos"], side, r["out"]["at"]), s._shot(r["in"]["photos"], side, r["in"]["at"])
        if not a or not b: return no("no_proof")
        if mark in a["marks"]: return no("was_there")
        if mark not in b["marks"]: return no("not_seen")
        proof = f"{a['digest']}|{b['digest']}|{mark}"
        if any(u["what"] == "damage" and u["proof"] == proof for u in r["used"]): return no("twice")
        before = sum(u["amount"] for u in r["used"] if u["what"] == "damage"); charge = min(cost, max(0, r["quote"]["rate"]["excess"] - before)); r["used"].append({"what": "damage", "amount": charge, "proof": proof}); dep = next((d["amount"] for d in r["deposits"] if d["state"] == "held"), 0); take = min(dep, charge); s._t("rentals", i); return {"ok": True, "charge": charge, "from_deposit": take, "deposit_back": dep - take}
    def cleaning(s, i, cost, proof, by):
        r = s.rental(i)
        if not s.may(by, "desk"): return no("not_allowed")
        if not r or not r["out"] or not r["in"]: return no("state")
        if not whole(cost, 1): return no("not_whole")
        if any(u["what"] == "cleaning" for u in r["used"]): return no("twice")
        good = [p for p in proof if p["marks"] and 0 <= p["at"] - r["in"]["at"] <= C["photo_max_min"] * 60]
        if len(good) < C["clean_proof"] or any(p["side"] == "inside" and any(m in g["marks"] for m in p["marks"] for g in good) for p in r["out"]["photos"]): return no("no_proof")
        charge = min(cost, r["quote"]["rules"]["clean_most"]); r["used"].append({"what": "cleaning", "amount": charge, "proof": "|".join(p["digest"] for p in good)}); s._t("rentals", i); return {"ok": True, "charge": charge}

    # ---- tolls, a theft, a recall, an accident
    def driver_at(s, car, t):
        """Who drove at that minute, with the hand-over as proof, and never guessed."""
        for r in s.s["rentals"].values():
            if r["out"] and (r["car"] == car) and r["out"]["at"] <= t <= (r["in"]["at"] if r["in"] else s.now()):
                d = next((x for x in reversed(r["drive"]) if x["from"] <= t), None); return {"rental": r["id"], "who": d["who"], "proof": {"out": r["out"]["at"], "back": r["in"]["at"] if r["in"] else 0, "from": d["from"]}} if d else None
        return None
    def toll(s, l, by):
        if not s.may(by, "desk"): return no("not_allowed")
        added = again = 0; nobody = []
        for t in l:
            k = f"{t['country']}|{t['ref']}"
            if k in s.s["tolls"]: again += 1; continue
            car = next((c for c in s.s["cars"].values() if c["plate"] == t["plate"]), None); d = car and s.driver_at(car["id"], t["at"])
            if not d or not t["receipt"] or not whole(t["amount"], 1): nobody.append(k); continue
            s.s["tolls"][k] = {"rental": d["rental"], "amount": t["amount"], "country": t["country"]}; s.rental(d["rental"])["used"].append({"what": "toll", "amount": t["amount"], "proof": t["receipt"]}); s._t("rentals", d["rental"]); added += 1
        return {"ok": True, "added": added, "again": again, "nobody": nobody}
    def stolen(s, car, ref, by):
        """Reported with the number of the police report: the vehicle is promised to nobody any more."""
        c = s.car(car)
        if not c or not s.may(by, "desk"): return no("not_allowed")
        if not str(ref).strip(): return no("no_proof")
        c["state"] = "stolen"; i = s.id("s"); s.s["reports"][i] = {"car": car, "at": s.now(), "steps": ["stopped", "police"], "ref": str(ref).strip()}; r = next((x for x in s.s["rentals"].values() if x["state"] == "out" and x["car"] == car), None)
        if r: r["why"], r["due"] = "stolen", s.now(); s._t("rentals", r["id"])
        s._t("cars", car); g = s.again(c["branch"], c["kind"]); return {"ok": True, "id": i, "without": g["without"]}
    def _spare(s, r, but=()):
        busy = {o["car"] or s.s["plan"].get(o["id"]) for o in s.s["rentals"].values() if o["state"] in LIVE and o["ask"]["from"] < r["due"] + WASH}
        return next((c["id"] for c in sorted((c for c in s.s["cars"].values() if c["state"] == "ok" and c["id"] not in but and c["kind"] == (r["ask"].get("kind") or "car") and c["branch"] == r["ask"]["out"] and c["cls"] >= r["ask"]["cls"] and c["id"] not in busy and all(n in c["fitted"] for n in r["ask"].get("needs") or [])), key=lambda c: c["cls"])), None)
    def recall(s, model, by):
        """The maker calls a model back. Every one is found, none goes out again, and whoever drives one is told with a safe one ready."""
        if not s.may(by, "set_up"): return no("not_allowed")
        hit = [c for c in s.s["cars"].values() if c["model"] == model and c["state"] != "sold"]; ids, tell, given, later, was = {c["id"] for c in hit}, [], set(), [], dict(s.s["plan"])
        for c in hit: c["state"] = "stopped"; s._t("cars", c["id"])
        for r in s.s["rentals"].values():
            if r["state"] != "out" or r["car"] not in ids: continue
            f = s._spare(r, given)
            if f: given.add(f)
            tell.append({"rental": r["id"], "customer": r["customer"], "swap": f})
        for g in dict.fromkeys((c["branch"], c["kind"]) for c in hit): s.again(*g)
        for r, c in was.items():
            if c in ids and s.rental(r)["state"] == "confirmed": later.append({"rental": r, "to": s.s["plan"].get(r)})
        return {"ok": True, "stopped": [c["id"] for c in hit], "tell": tell, "later": later}
    def swap(s, i, car, by):
        """The safe one is taken; the old one stays where it stands."""
        r, c = s.rental(i), s.car(car)
        if not s.may(by, "desk"): return no("not_allowed")
        if not r or r["state"] != "out" or not c or c["state"] != "ok": return no("car_stopped")
        if any(o["state"] == "out" and o["car"] == car for o in s.s["rentals"].values()): return no("car_taken")
        r["keep"], r["car"] = r["car"], car; s.s["plan"][i] = car; s._t("rentals", i); return {"ok": True}
    def accident(s, i, step):
        """Help first. Until everybody is safe there is no form and no question about money."""
        r, l = s.rental(i), C["accident"]
        if not r or r["state"] != "out": return no("state")
        n = -1 if r["accident"] is None else l.index(r["accident"])
        if step not in l or l.index(step) != n + 1: return no("order", next=l[n + 1] if n + 1 < len(l) else None)
        if step == "replacement":
            f = s._spare(r)
            if not f: return no("full", next=step)
            s.car(r["car"])["state"] = "stopped"; s._t("cars", r["car"]); r["car"] = f; s.s["plan"][i] = f
        r["accident"] = step; s._t("rentals", i); return {"ok": True, "next": l[n + 2] if n + 2 < len(l) else None}

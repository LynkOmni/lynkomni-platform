"""One station's record read again in the cloud (LynkStation, STATION UPDATE, master blueprint section 88; catalog/station.v1.json): the
fills, what is owed, what goes back, the prices, the tanks and the deliveries, worked out from the entries the station's devices wrote.
The station's own engine is ts/src/stationlive.ts and stationstock.ts; both give the same answer on contract/vectors/station-record.v1.json
(tests/test_station_cloud.py, ts/test/station_record.test.ts; `node tools/station_record_vectors.mjs` after a change). Nothing here
decides anything new: an entry is a fact, and each counts once."""
from core import station as S

OFFLINE = tuple(S.REG["pay"]["offline"])


class Record:
    """`setup` is the station as it was set up: {"digits", "prices", "no_discount", "regulated", "pumps": [{"id", "nozzles": [{"id", "grade",
    "tank", "meter"}]}], "tanks": [{"id", "size", "level", "factor", "base"}]}."""
    def __init__(s, setup):
        s.set = setup; s.live = dict(setup["prices"]); s.fills, s.manual, s.flags, s.prices, s.days, s.trucks, s.shifts = [], [], [], {}, [], {}, {}
        s.nz = {n["id"]: {**n, "pump": p["id"]} for p in setup["pumps"] for n in p["nozzles"]}
        s.meters = {i: n["meter"] for i, n in s.nz.items()}; s.seen, s.no_floor = set(), not setup.get("no_discount")
        s.bays, s.outside = {}, {}; s.uses, s.wait, s.charges, s.food, s.washes, s.orders = [], {}, {}, {}, {}, {}
        s.now = {p["id"]: s._fresh() for p in setup["pumps"]}
        s.tanks = {t["id"]: t for t in setup.get("tanks", [])}; s.got = {i: 0 for i in s.tanks}
        s.start = {i: {"sold": 0, "back": 0, "got": 0, "level": t["level"]} for i, t in s.tanks.items()}

    def _fresh(s): return {"state": "free", "price": dict(s.live), "nozzle": None, "stop": None, "off": 0, "from": 0, "held": False, "before": None, "need": None}

    # ---- reading -----------------------------------------------------------------------------------------------------------------
    def fill(s, i): return next((f for f in s.fills if f["id"] == i), None)
    def pay(s, i): return next(((f, p) for f in s.fills for p in f["pays"] if p["id"] == i), (None, None))
    def due(s, f): return f["amount"] - sum(p["amount"] for p in f["pays"] if p["state"] == "paid") if f["kind"] == "sale" else 0
    def takings(s):
        out = {}
        for f in s.fills:
            for p in f["pays"]:
                if p["state"] == "paid": out[p["way"]] = out.get(p["way"], 0) + p["amount"]
        return out

    def drawn(s, tank, until=None):
        mine = {i for i, n in s.nz.items() if n["tank"] == tank}; near = [f for f in s.fills if f["nozzle"] in mine and (until is None or f["t"] <= until)]
        return (sum(f["qty"] for f in near) + sum(m["qty"] for m in s.manual if m["nozzle"] in mine and (until is None or m["t"] <= until)), sum(f["qty"] for f in near if f["kind"] == "test"))

    def book(s, tank):
        a, (sold, back) = s.start[tank], s.drawn(tank)
        return a["level"] + s.got[tank] - a["got"] - (sold - a["sold"]) + (back - a["back"])
    def low(s, tank): return s.book(tank) * 10_000 < s.tanks[tank]["size"] * S.REG["tanks"]["low_bp"]

    def asked(s):
        """Everything that waits for the provider's answer: {id: what it is for}."""
        out = {p["need"]["pay"]: "pay" for p in s.now.values() if p["need"] and not p["held"] and p["need"]["way"] not in OFFLINE}
        out.update({p["id"]: "pay" for x in [*s.fills, *s.charges.values()] for p in x["pays"] if p["state"] == "waiting"})
        out.update({i: "food" for i, x in s.food.items() if x["state"] == "waiting"}); out.update({i: "wash" for i, x in s.washes.items() if x["state"] == "waiting"})
        out.update({i: "order" for i, x in s.orders.items() if x["state"] == "delivered"}); return out
    def owed_back(s):
        """What the provider must send back: {id: {"what", "pay", "amount"}}."""
        out = {f["id"]: {"what": "fill", "pay": f["back"]["pay"], "amount": f["back"]["amount"]} for f in s.fills if f["back"] and f["back"]["state"] == "due" and f["back"]["way"] not in OFFLINE}
        out.update({i: {"what": "food", "pay": i, "amount": x["total"]} for i, x in s.food.items() if x["state"] == "refund_due"})
        out.update({i: {"what": "wash", "pay": i, "amount": x["price"]} for i, x in s.washes.items() if x["state"] == "refund_due"}); return out
    def taken(s):
        """Money that is there, by what it was for."""
        paid = lambda xs: sum(p["amount"] for x in xs for p in x["pays"] if p["state"] == "paid")
        return {"fuel": paid(s.fills), "charging": paid(s.charges.values()), "food": sum(x["total"] for x in s.food.values() if x["state"] in ("paid", "ready", "handed")), "wash": sum(x["price"] for x in s.washes.values() if x["state"] == "paid"), "orders": sum(x["amount"] for x in s.orders.values() if x["state"] == "paid")}

    def truth(s):
        """What the record comes to, in the plain form both engines are compared in (ts/src/stationtruth.ts)."""
        b = lambda x: [x["back"]["amount"], x["back"]["way"], x["back"]["state"]] if x["back"] else None
        return {"fills": [{**{k: x[k] for k in ("id", "kind", "grade", "qty", "price", "amount")}, "due": s.due(x), "back": b(x), "pays": [[p["id"], p["way"], p["amount"], p["state"]] for p in x["pays"]]} for x in s.fills],
                "meters": dict(s.meters), "takings": s.takings(), "live": dict(s.live), "prices": {i: x["state"] for i, x in s.prices.items()}, "pumps": {i: x["state"] for i, x in s.now.items()},
                "flags": [[x["flag"], x["of"]] for x in s.flags], "book": {i: s.book(i) for i in s.tanks}, "low": [i for i in s.tanks if s.low(i)], "days": [[d["tank"], d["expected"], d["diff"], d["check"], d["leak"]] for d in s.days],
                "charges": [[i, c["bill"]["total"] if c["bill"] else None, c["left"] is not None, [[p["id"], p["way"], p["amount"], p["state"]] for p in c["pays"]]] for i, c in s.charges.items()], "food": [[i, x["state"], x["total"]] for i, x in s.food.items()],
                "washes": [[i, x["state"], x["price"]] for i, x in s.washes.items()], "orders": [[i, x["state"], x["amount"], x["way"]] for i, x in s.orders.items()], "outside": [[i, x["what"], x["at"], x["state"], x["charge"]] for i, x in s.outside.items()],
                "trucks": {i: [x["state"], x["short"], x["pay"]] for i, x in s.trucks.items()}, "uses": [[u["id"], u["card"], u["qty"], u["amount"]] for u in s.uses]}

    # ---- writing -----------------------------------------------------------------------------------------------------------------
    def take(s, e):
        """One entry; the same key a second time changes nothing."""
        if e["key"] in s.seen: return False
        s.seen.add(e["key"]); d, p = e["d"], s.now.get(e["d"].get("pump")); f = getattr(s, "_" + e["kind"].replace(".", "_"), None)
        if f: f(e, d, p)
        if e["kind"] in ("nozzle_down", "power_back"): s._used(e); s._outside_filled(e)
        return True

    # ---- fleet cards: what each card and vehicle took; the station keeps the limits ------------------------------------------------
    def _fleet_begin(s, e, d, p): s.wait[d["pump"]] = {k: d.get(k) for k in ("card", "vehicle", "odometer", "allowed_by")}
    def _fleet_heard(s, e, d, p):
        if not any(u["id"] == d["use"]["id"] for u in s.uses): s.uses.append(d["use"])
    def _used(s, e):
        for pump, w in list(s.wait.items()):
            if s.now[pump]["nozzle"] or e["d"].get("pump", pump) != pump: continue
            del s.wait[pump]; f = next((x for x in reversed(s.fills) if x["id"].startswith(f"{pump}:{e['key']}")), None)
            if not f or not f["qty"]: continue
            if w["card"]: f["pays"].append({"id": f"{f['id']}/account", "way": "account", "amount": f["amount"], "state": "paid"})
            s.uses.append({"id": f"{s.set['id']}/{f['id']}", "station": s.set["id"], "grade": f["grade"], "qty": f["qty"], "amount": f["amount"], "t": e["t"], **w})

    def _begin(s, p):
        if p["nozzle"] and p["state"] == "nozzle_up": p["state"] = "filling"
    def _free(s, p):
        was = p["before"]; p.update(s._fresh(), state="stopped" if was == "stopped" else "free")
    def _mark(s, t, flag, of): s.flags.append({"t": t, "flag": flag, "of": of})

    def _authorised(s, e, d, p):
        if p: p.update(stop=d["stop"], off=d["off"], held=True); s._begin(p)
    def _prepaid(s, e, d, p):
        if not p: return
        p["need"] = {"pay": d["pay"], "money": d["money"], "way": d["way"], "grade": d["grade"], "driver": not e["by"]}          # driver: paid at the pump itself, by nobody of the station
        if d["way"] in OFFLINE: p.update(held=True, stop=S.stop_at(d["money"], p["price"][d["grade"]])); s._begin(p)
    def _confirmed(s, e, d, p):
        q = next((x for x in s.now.values() if x["need"] and x["need"]["pay"] == d["pay"] and not x["held"]), None)
        if q:
            if d["ok"]: q.update(held=True, stop=S.stop_at(q["need"]["money"], q["price"][q["need"]["grade"]])); s._begin(q)
            else: q["need"] = None
            return
        pay = s.pay(d["pay"])[1] or next((x for c in s.charges.values() for x in c["pays"] if x["id"] == d["pay"]), None)
        if pay and pay["state"] == "waiting": pay["state"] = "paid" if d["ok"] else "failed"
    def _nozzle_up(s, e, d, p):
        if not p: return
        z = d["nozzle"]
        if d["meter"] != s.meters[z]: s._gap(e, d["pump"], z, s.meters[z], d["meter"])
        s.meters[z] = d["meter"]; p.update(nozzle=z); p["from"] = d["meter"]
        p["state"] = "stopped" if p["state"] == "stopped" else "filling" if p["held"] else "nozzle_up"
    def _nozzle_down(s, e, d, p):
        if p and p["nozzle"]: s._close(e, d["pump"], d["meter"])
    def _close(s, e, pump, meter):
        p = s.now[pump]; z = s.nz[p["nozzle"]]; g, need = z["grade"], p["need"]; qty = S.meter_moved(p["from"], meter, s.set["digits"]); full = p["price"].get(g, 0); s.meters[z["id"]] = meter
        base = {"id": f"{pump}:{e['key']}", "pump": pump, "nozzle": z["id"], "to": meter, "t": e["t"], "kind": "sale", "pays": [], "back": None, "driver": bool(need and need["driver"])}
        if not qty:
            s._free(p)
            if need: s.fills.append({**base, "grade": need["grade"], "qty": 0, "price": s.live.get(need["grade"], 0), "amount": 0, "prepaid": need["money"], "back": {"amount": need["money"], "way": need["way"], "state": "due", "pay": need["pay"]}})
            return
        price = S.discounted(full, p["off"], None if s.no_floor else full); f = {**base, "grade": g, "qty": qty, "price": price, "amount": S.amount(qty, price), "prepaid": 0}
        if need:
            took = min(f["amount"], need["money"]); f["prepaid"] = need["money"]; f["pays"].append({"id": need["pay"], "way": need["way"], "amount": took, "state": "paid"})
            if need["money"] > took: f["back"] = {"amount": need["money"] - took, "way": need["way"], "state": "due", "pay": need["pay"]}
        s.fills.append(f); s._free(p)
    def _gap(s, e, pump, nozzle, a, b):
        g = s.nz[nozzle]["grade"]; qty = S.meter_moved(a, b, s.set["digits"]); price = s.live.get(g, 0); i = f"{pump}:{e['key']}:{nozzle}"
        s.fills.append({"id": i, "pump": pump, "nozzle": nozzle, "grade": g, "qty": qty, "price": price, "amount": S.amount(qty, price), "to": b, "t": e["t"], "kind": "sale", "prepaid": 0, "back": None, "pays": []}); s._mark(e["t"], "meter_gap", i)
    def _paid(s, e, d, p):
        f = s.fill(d["fill"])
        if f: f["pays"].append({"id": d["pay"], "way": d["way"], "amount": d["amount"], "state": "paid" if d["way"] in OFFLINE else "waiting"})
    def _given_back(s, e, d, p):
        f = s.fill(d["fill"])
        if f and f["back"]: f["back"]["state"] = "done"
    def _drive_off(s, e, d, p):
        f = s.fill(d["fill"])
        if f: f["kind"] = "drive_off"; s._mark(e["t"], "drive_off", f["id"])
    def _test(s, e, d, p):
        f = s.fill(d["fill"])
        if f: f["kind"] = "test"
    def _stop(s, e, d, p):
        for i, x in s.now.items():
            if not d.get("pump") or i == d["pump"]: x.update(before="stopped", state="stopped")
    def _go_on(s, e, d, p):
        for i, x in s.now.items():
            if not d.get("pump") or i == d["pump"]:
                x["before"] = None
                if not x["nozzle"]: x["state"] = "free"
    def _power_back(s, e, d, p):
        for z, m in d["meters"].items():
            pump = s.nz[z]["pump"]
            if s.now[pump]["nozzle"] == z: s._close(e, pump, m)
            elif m != s.meters[z]: s._gap(e, pump, z, s.meters[z], m); s.meters[z] = m
    def _price(s, e, d, p): s.prices[d["id"]] = {"grade": d["grade"], "price": d["price"], "at": d["at"], "state": "waiting" if s.set.get("regulated") else "planned"}
    def _price_agreed(s, e, d, p):
        x = s.prices.get(d["id"])
        if x and x["state"] == "waiting": x["state"] = "planned"
    def _price_live(s, e, d, p):
        x = s.prices.get(d["id"])
        if not x or x["state"] != "planned": return
        for y in s.prices.values():
            if y["grade"] == x["grade"] and y["state"] == "live": y["state"] = "replaced"
        x["state"] = "live"; s.live[x["grade"]] = x["price"]
        for q in s.now.values():
            if not q["nozzle"] and not q["need"] and not q["held"]: q["price"] = dict(s.live)

    # ---- shifts by the meters, for pumps that say nothing themselves --------------------------------------------------------------
    def _shift_open(s, e, d, p): s.shifts[d["id"]] = {"start": d["meters"], "from": e["t"], "parts": [], "drops": 0}
    def _shift_price(s, e, d, p):
        if d["id"] in s.shifts: s.shifts[d["id"]]["parts"].append((d["meters"], d["before"]))
    def _shift_drop(s, e, d, p):
        if d["id"] in s.shifts: s.shifts[d["id"]]["drops"] += d["amount"]
    def _shift_close(s, e, d, p):
        x = s.shifts.pop(d["id"], None)
        if not x: return
        at, total, sold = x["start"], 0, {z: 0 for z in x["start"]}
        for meters, price in [*x["parts"], (d["meters"], d["price"])]:
            for z in sold: qty = S.meter_moved(at[z], meters[z], s.set["digits"]); sold[z] += qty; total += S.amount(qty, price.get(s.nz[z]["grade"], 0))
            at = meters
        for z, n in sold.items():
            qty = n - sum(f["qty"] for f in s.fills if f["nozzle"] == z and x["from"] <= f["t"] <= e["t"])
            if qty > 0: s.manual.append({"t": e["t"], "nozzle": z, "qty": qty}); s.meters[z] = d["meters"][z]
        if d["cash"] + x["drops"] != total - d["others"]: s._mark(e["t"], "cash_difference", d["id"])
    def _order_loaded(s, e, d, p):
        s.manual.append({"t": e["t"], "nozzle": d["nozzle"], "qty": d["qty"]}); s.meters[d["nozzle"]] = (s.meters[d["nozzle"]] + d["qty"]) % 10 ** s.set["digits"]

    # ---- tanks and deliveries ------------------------------------------------------------------------------------------------------
    def _tank_day(s, e, d, p):
        i = d["tank"]; a, (sold, back) = s.start[i], s.drawn(i, e["t"]); r = S.tank_day(a["level"], s.got[i] - a["got"], sold - a["sold"], back - a["back"], d["qty"]); before = [x for x in s.days if x["tank"] == i]
        leak = S.leak([*(x["diff"] for x in before), r["diff"]]); s.days.append({"tank": i, "t": e["t"], "opening": a["level"], "delivered": s.got[i] - a["got"], "sold": sold - a["sold"], "back": back - a["back"], "reading": d["qty"], "leak": leak, **r}); s.start[i] = {"sold": sold, "back": back, "got": s.got[i], "level": d["qty"]}
        if r["check"]: s._mark(e["t"], "short_day", i)
        if leak and not (before and before[-1]["leak"]): s._mark(e["t"], "leak", i)
        if d["water"] > S.REG["tanks"]["water_max_mm"]: s._mark(e["t"], "water", i)
    def _tank_truck(s, e, d, p): s.trucks[d["id"]] = {"state": "on_the_way", "comps": {c["id"]: {**c, "passed": None, "before": None, "after": None, "tenths": 150, "sold": 0} for c in d["comps"]}, "short": 0, "pay": 0}
    def _comp(s, d): return s.trucks[d["truck"]]["comps"][d["comp"]]
    def _tank_quality(s, e, d, p):
        s.trucks[d["truck"]]["state"] = "arrived"; s._comp(d)["passed"] = d["passed"]
        if not d["passed"]: s._mark(e["t"], "quality_failed", f"{d['truck']}:{d['comp']}")
    def _tank_begin(s, e, d, p): c = s._comp(d); sold, back = s.drawn(c["tank"], e["t"]); c.update(before=d["qty"], sold_at=sold - back)
    def _tank_end(s, e, d, p):
        c = s._comp(d); sold, back = s.drawn(c["tank"], e["t"]); c.update(after=d["qty"], tenths=d["tenths"], sold=sold - back - c["sold_at"]); s.got[c["tank"]] += c["after"] - c["before"] + c["sold"]
    def _tank_done(s, e, d, p):
        x = s.trucks[d["truck"]]; x["state"] = "done"
        for i, c in x["comps"].items():
            if c["after"] is None: continue
            t = s.tanks[c["tank"]]; r = S.delivery([c], t.get("factor"), t.get("base", False)); x["short"] += r["short"]; x["pay"] += r["pay"]
            if r["parts"][0]["check"]: s._mark(e["t"], "delivery_short", f"{d['truck']}:{i}")

    # ---- somebody else's customers: the station asks, the partner's answer comes from the cloud alone --------------------------------
    def _outside_asked(s, e, d, p): s.outside.setdefault(d["id"], {**{k: d.get(k) for k in ("what", "ref", "at", "grade", "odometer")}, "t": e["t"], "state": "asked", "charge": None, "fill": None})
    def _outside_said(s, e, d, p): s._go(s.outside, d["id"], "asked", "allowed" if d["ok"] else "refused")
    def _outside_open(s, e, d, p):
        if d["id"] in s.outside: s.outside[d["id"]].update(state="open", charge=d.get("charge"))
    def _outside_done(s, e, d, p):
        if d["id"] in s.outside: s.outside[d["id"]]["state"] = "done"
    def _outside_ended(s, e, d, p):
        if d["id"] in s.outside and s.outside[d["id"]]["state"] != "open": s.outside[d["id"]]["state"] = "ended"
    def _outside_filled(s, e):
        for i, x in s.outside.items():
            if x["state"] != "open" or x["what"] != "fleet_card" or s.now[x["at"]]["nozzle"] or e["d"].get("pump", x["at"]) != x["at"]: continue
            f = next((f for f in reversed(s.fills) if f["id"].startswith(f"{x['at']}:{e['key']}")), None)
            if f is None:
                if not s.now[x["at"]]["held"]: x["state"] = "ended"
                continue
            f["pays"].append({"id": f"{i}/pay", "way": "fleet_card", "amount": f["amount"], "state": "waiting"}); x.update(state="done", fill=f["id"])

    # ---- charging ------------------------------------------------------------------------------------------------------------------
    def _charge_start(s, e, d, p): s.charges[d["id"]] = {"readings": [[d.get("t", e["t"]), d["meter"]]], "plan": d["plan"], "bill": None, "left": None, "pays": []}
    def _charge_meter(s, e, d, p):
        if d["id"] in s.charges: s.charges[d["id"]]["readings"].append([d.get("t", e["t"]), d["wh"]])
    def _charge_end(s, e, d, p):
        s._charge_meter(e, d, p); c = s.charges.get(d["id"])
        if c: c["bill"] = S.charge_bill(c["readings"], c["plan"], s.set["offset"])
    def _charge_left(s, e, d, p):
        c = s.charges.get(d["id"])
        if c: c["left"] = d.get("t", e["t"]); c["bill"] = S.charge_bill(c["readings"], c["plan"], s.set["offset"], c["left"])
    def _charge_paid(s, e, d, p):
        if d["id"] in s.charges: s.charges[d["id"]]["pays"].append({"id": d["pay"], "way": d["way"], "amount": d["amount"], "state": "paid" if d["way"] in OFFLINE else "waiting"})

    # ---- food, the wash and what is brought to a customer --------------------------------------------------------------------------
    def _go(s, box, i, a, b):
        if i in box and box[i]["state"] == a: box[i]["state"] = b
    def _food_ordered(s, e, d, p): s.food.setdefault(d["id"], {"state": "waiting", "total": sum(x["qty"] * x["price"] for x in d["lines"])})
    def _food_paid(s, e, d, p): s._go(s.food, d["id"], "waiting", "paid" if d["ok"] else "failed")
    def _food_ready(s, e, d, p): s._go(s.food, d["id"], "paid", "ready")
    def _food_cannot(s, e, d, p): s._go(s.food, d["id"], "paid", "refund_due")
    def _food_handed(s, e, d, p): s._go(s.food, d["id"], "ready", "handed")
    def _food_refunded(s, e, d, p): s._go(s.food, d["id"], "refund_due", "refunded")
    def _wash_buy(s, e, d, p): s.washes[d["id"]] = {"state": "waiting", "price": d["price"]}
    def _wash_set(s, i, to):
        if i in s.washes: s.washes[i]["state"] = to
    def _wash_paid(s, e, d, p): s._wash_set(d["id"], "paid" if d["ok"] else "failed")
    def _wash_owed(s, e, d, p): s._wash_set(d["id"], "refund_due")
    def _wash_back(s, e, d, p): s._wash_set(d["id"], "refunded")
    def _wash_begin(s, e, d, p): s.bays[d["bay"]] = d["mark"]
    def _wash_done(s, e, d, p): s.bays.pop(d["bay"], None)
    def _wash_broke(s, e, d, p):
        mark = s.bays.pop(d["bay"], None) or ""
        if mark.startswith("buy:"): s._go(s.washes, mark[4:], "paid", "refund_due")
    def _order_placed(s, e, d, p): s.orders[d["id"]] = {"state": "placed", "kind": d["kind"], "price": d["price"], "fee": d["fee"], "deposit": d["deposit"], "each": d.get("each"), "count": d.get("count") or 0, "empties": d.get("empties") or 0, "amount": 0, "way": None}
    def _order_set(s, i, **o):
        if i in s.orders: s.orders[i].update(o)
    def _order_answered(s, e, d, p): s._order_set(d["id"], state="accepted" if d["yes"] else "refused")
    def _order_cancelled(s, e, d, p): s._order_set(d["id"], state="cancelled")
    def _order_left(s, e, d, p): s._order_set(d["id"], state="on_the_way")
    def _order_paid(s, e, d, p): s._order_set(d["id"], state="paid", way=d["way"])
    def _order_delivered(s, e, d, p):
        o = s.orders.get(d["id"])
        if not o: return
        o["state"] = "delivered"; o["amount"] = o["fee"] + (S.amount(d["given"], o["price"]) if o["kind"] == "fuel" else o["price"] * d["given"] + o["each"] * (d["given"] - d["back"]))


def open_tanks(r, start, end):
    """The tanks that were not closed on the last day: a month with one of these is not worked out."""
    return [i for i in r.tanks if not any(d["tank"] == i and max(start, end - 86400) < d["t"] <= end for d in r.days)]


def month(r, terms, start, end):
    """One station's month: its fuel at cost, its sales, its losses and a dealer's commission, as lines of a journal that adds up to nothing.
    terms: {"kind": company, dealer or consignment, "commission": thousandths of a minor unit for each unit sold, "cost": {grade: price},
    "tax_bp"}. The same answer as FuHeadOffice in ts/src/stationbasket.ts."""
    inn = lambda x: start < x["t"] <= end; out = {k: 0 for k in ("sold", "delivered", "diff", "closing")}; before = came = lost = stock = 0
    for i, t in r.tanks.items():
        days = [d for d in r.days if d["tank"] == i and inn(d)]; c = terms["cost"].get(t["grade"], 0)
        val = lambda q: -S.amount(-q, c) if q < 0 else S.amount(q, c); add = lambda k: sum(d[k] for d in days); last = days[-1]["reading"]
        out["sold"] += add("sold") - add("back"); out["delivered"] += add("delivered"); out["diff"] += add("diff"); out["closing"] += last
        before += val(days[0]["opening"]); came += val(add("delivered")); lost -= val(add("diff")); stock += val(last)
    cost = before + came - lost - stock; fills = [f for f in r.fills if f["kind"] == "sale" and inn(f)]; gross = sum(f["amount"] for f in fills)
    net = S.half_up(gross * 10_000, 10_000 + terms["tax_bp"]); tax = gross - net; theirs = terms["kind"] == "consignment"
    fee = S.amount(sum(f["qty"] for f in fills), terms["commission"]) if terms["kind"] == "dealer" else 0
    lines = [("1100" if terms["kind"] == "dealer" else "1000", gross), ("4000", -net), ("2100", -tax), ("5000", cost), ("5010", lost), ("2000" if theirs else "1200", -(cost + lost)), ("6370", fee), ("2460", -fee)]
    return {**out, "gross": gross, "net": net, "tax": tax, "cost": cost, "lost": lost, "stock": 0 if theirs else stock, "commission": fee, "lines": [[a, n] for a, n in lines if n]}

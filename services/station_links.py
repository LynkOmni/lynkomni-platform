"""LynkStation and its partners at work (STATION UPDATE, blueprint 88; services/station_partners.py): what a station's record asks for goes
to the partner once, and only the partner's clear answer comes back into the record. Nothing is asked where the partner is not signed
("Coming to your country soon."); a station then sells for cash, on account and with its own cards.

- A card at the pump, paid by the driver there (a card at the till goes with the till's own payment): the amount is held before the pump starts; afterwards only what was filled is taken and the rest let go.
- Somebody else's customers (another company's fuel card, a driver of another charging network, a car that pays by itself): asked once,
  a yes is for one fill or one charge, and what was filled or charged is sent once to the one who pays.
- An order for fuel: sent once to the supplier; its delivery note opens the tanker at the station, compartment by compartment. A fuel on
  the note that nobody ordered waits for a person."""
import time

from core import station as S
from core.regions import enabled
from services import station_partners as P
from services.improvements import Table
from services.station_cloud import StationRefused

SANDBOX = {"pay_at_pump": P.SandboxPumpPayment, "charge_roaming": P.SandboxChargeRoaming, "plug_and_charge": P.SandboxPlugAndCharge, "fleet_cards": P.SandboxFleetCards, "fuel_suppliers": P.SandboxFuelSuppliers}

PART = {"fleet_card": "fleet_cards", "roaming": "charge_roaming", "plug_and_charge": "plug_and_charge"}


class StationLinks:
    def __init__(s, cloud, partners=None, enabled=enabled, now=time.time):
        s.c, s.on, s.now = cloud, enabled, now
        s.with_ = {**{k: v() for k, v in SANDBOX.items()}, **(partners or {})}; s.orders = Table(cloud.db, "station_orders"); s.taken = Table(cloud.db, "station_taken")

    def open(s, m, part):
        """Whether this part works in the business's country."""
        return bool(s.on(s.c.p.c.profile(m)["country"], part))

    # ---- a card at the pump --------------------------------------------------------------------------------------------------------
    def pump_cards(s, m, station, now=None):
        """Everything the station's record waits for at the card partner. It may run as often as it likes: each thing is asked once, and one
        that is not clear is asked again next time. Returns what still waits."""
        site = s.c._site(m, station)
        if not s.open(m, "pay_at_pump"): return {"state": "soon"}
        t, card, r, waits = int(s.now() if now is None else now), s.with_["pay_at_pump"], s.c.record(station), []
        for pump, p in list(r.now.items()):
            q = p["need"]
            if q and q["driver"] and not p["held"] and q["way"] == "card":
                a = card.hold(f"{station}/{q['pay']}", q["money"], site["setup"]["currency"], pump)["state"]
                if a == "unknown": waits.append(q["pay"])
                else: s.c.provider_answer(station, q["pay"], a == "yes", t)
        for f in list(r.fills):
            k = f"{station}|{f['id']}"
            if not f["prepaid"] or not f.get("driver") or k in s.taken: continue
            pay = f["pays"][0] if f["pays"] else f["back"]
            if pay["way"] != "card": continue
            if card.take(f"{station}/{pay.get('id') or pay['pay']}", min(f["amount"], f["prepaid"]))["state"] != "yes": waits.append(f["id"]); continue
            s.taken.put(k, {"t": t})
            if f["back"] and f["back"]["state"] == "due": s.c.provider_returned(station, f["id"], t)
        return {"state": "done", "waits": waits}

    # ---- somebody else's customers -------------------------------------------------------------------------------------------------
    def outside(s, m, station, now=None):
        """Every question the station asked and nobody answered yet goes to its partner, and everything finished goes to the one who pays.
        No partner here, or an ask that is too old, is a no: the driver is never left waiting. Returns what still waits."""
        site = s.c._site(m, station); t, cur, r, waits = int(s.now() if now is None else now), site["setup"]["currency"], s.c.record(station), []
        for i, x in list(r.outside.items()):
            k, part = f"{station}/{i}", PART[x["what"]]
            if x["state"] == "asked":
                if t - x["t"] > S.REG["outside"]["valid_s"]: a = {"state": "no", "why": "too_late"}
                elif not s.open(m, part): a = {"state": "no", "why": "soon"}
                elif part == "fleet_cards": a = s.with_[part].may_fill(k, x["ref"], {"grade": x["grade"], "place": x["at"], "odometer": x["odometer"]})
                elif part == "charge_roaming": a = s.with_[part].may_charge(k, x["ref"], x["at"])
                else: a = s.with_[part].contract(k, x["ref"], x["at"])
                if a["state"] == "unknown": waits.append(i)
                else: s.c._write(station, "outside.said", {"id": i, "ok": a["state"] == "yes", "most": a.get("most"), "why": a.get("why", "")}, "provider", f"outside:{i}/said", t)
            elif x["state"] == "done" and x["fill"]:
                f = r.fill(x["fill"]); p = next(p for p in f["pays"] if p["id"] == f"{i}/pay")
                if p["state"] == "waiting": s._ends(station, p["id"], s.with_[part].filled(k, f["grade"], f["qty"], f["amount"], cur), waits, t)
            elif x["state"] == "done" and x["charge"]:
                c = r.charges[x["charge"]]
                for p in c["pays"]:
                    if p["state"] == "waiting" and p["way"] == "network": s._ends(station, p["id"], s.with_["charge_roaming"].finished(k, {"id": x["charge"], "ref": x["ref"], "currency": cur, "place": x["at"], "start": c["readings"][0][0], "charged_until": c["readings"][-1][0], "end": c["left"], "bill": c["bill"], "amount": p["amount"]}), waits, t)
        return waits

    def _ends(s, station, pay, a, waits, t):
        if a["state"] == "unknown": waits.append(pay)
        else: s.c.provider_answer(station, pay, a["state"] == "yes", t)

    # ---- fuel from a supplier ------------------------------------------------------------------------------------------------------
    def order_fuel(s, m, station, oid, supplier, lines, day, by):
        """lines: [{"tank", "qty"}]. Only somebody who may receive fuel orders it; a tank is never asked to hold more than its size."""
        x, r = s.c._site(m, station), s.c.record(station); k = f"{station}|{oid}"
        if not s.c._may(x, by, "receive"): raise StationRefused("fu_why_role")
        if not s.open(m, "fuel_suppliers"): return {"state": "soon"}
        if not lines or any(l["tank"] not in r.tanks or type(l["qty"]) is not int or l["qty"] <= 0 for l in lines): raise StationRefused("fu_why_amount")
        if any(sum(l["qty"] for l in lines if l["tank"] == i) > r.tanks[i]["size"] for i in r.tanks): raise StationRefused("fu_why_room")
        o = {"supplier": supplier, "lines": [{**l, "grade": r.tanks[l["tank"]]["grade"]} for l in lines], "day": day, "by": by, "state": "unknown"}; had = s.orders.get(k)
        if had is not None and {f: had[f] for f in ("supplier", "lines", "day")} != {f: o[f] for f in ("supplier", "lines", "day")}: raise StationRefused("fu_why_twice")
        if had is None: s.orders.put(k, o)
        return {"state": s._ask(k)}

    def _ask(s, k):
        o = s.orders[k]
        if o["state"] == "unknown": o["state"] = {"yes": "accepted", "no": "refused"}.get(s.with_["fuel_suppliers"].order(k, o["supplier"], [{"grade": l["grade"], "qty": l["qty"]} for l in o["lines"]], o["day"])["state"], "unknown")
        return o["state"]

    def fuel_orders(s, m, station, now=None):
        """Asks again where an answer was not clear, and opens the tanker once its note is there: {order: its state}."""
        s.c._site(m, station)
        if not s.open(m, "fuel_suppliers"): return {}
        out, t = {}, int(s.now() if now is None else now)
        for k, o in s.orders.items():
            if k.split("|", 1)[0] != station: continue
            oid = k.split("|", 1)[1]; s._ask(k); o = s.orders[k]
            if o["state"] in ("accepted", "check") and (note := s.with_["fuel_suppliers"].note(k)):
                comps, left = [], {i: l for i, l in enumerate(o["lines"])}
                for c in note:                                               # each compartment to the ordered tank of its own fuel with most still to come
                    fit = [i for i, l in left.items() if l["grade"] == c["grade"]]
                    if not fit or type(c["qty"]) is not int or c["qty"] <= 0: comps = None; break
                    i = max(fit, key=lambda i: left[i]["qty"]); comps.append({"id": c["id"], "tank": left[i]["tank"], "noted": c["qty"], "noted_tenths": c["tenths"]}); left[i] = {**left[i], "qty": left[i]["qty"] - c["qty"]}
                if comps and len({c["id"] for c in comps}) == len(comps):
                    s.c._write(station, "tank.truck", {"id": oid, "supplier": o["supplier"], "comps": comps}, o["by"], f"truck:{oid}", t); o["state"] = "on_the_way"
                else: o["state"] = "check"
            out[oid] = o["state"]
        return out

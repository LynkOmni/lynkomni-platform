"""LynkBooking's flights in the cloud (section 8, blueprint 64.12) on core/travel.py and catalog/travel.v1.json. platform.travel.

The cloud alone writes what the fraud partner, the payment provider, the airline and the screening partner answer; a repeated answer changes
nothing. A trip is confirmed only by a ticket number for every traveller; paid with no ticket in time is owed back in full. LynkOmni never
holds the fare: the airline or the licensed partner takes it and owes every refund of it.

A trip keeps vault references, ages on each flight, amounts and references. A date of birth is used to work out an age and is not kept. No
name, contact, passport detail or card detail is ever here. Travel events join the contract with its next version (Lynk Build M gives the
number); until then the trip's own history is kept here and nothing of it is in the event log except LynkAcc's journals."""
import hashlib
import threading
import time

from core import flights as F
from core import travel as K
from services import travel_partners as P
from services.improvements import Table

T = K.TRAVEL
OPEN = ("held", "ready", "asks_yes")


def _now(n): return time.time() if n is None else n


class Travel:
    def __init__(s, platform):
        s.p, db = platform, platform.c.store.db
        s.t, s.n, s.seen, s.hits, s.staff = Table(db, "tv_trips"), Table(db, "tv_n"), Table(db, "tv_seen"), Table(db, "tv_hits"), Table(db, "tv_staff")
        s.lock = threading.RLock()                          # two people never get the last seat, two answers never count twice
        # Doors to signed partners; none is signed, so tests hand in samples.
        s.offer = lambda offer_id: None                     # the offer as the supplier has it at this moment, or None
        s.partner_pay = False                               # a licensed partner that may hold the fare is signed (option B)
        s.fee = lambda offer: 0                             # LynkOmni's own fee: 0 until the owner sets it
        s.quote = lambda amount, currency, to: None         # the provider's own amount in the payer's currency: {"amount", "until"}

    # ---- keeping
    def _save(s, r): s.t.put(r["id"], r); return r

    def _get(s, trip, person=None):
        r = s.t.get(trip)
        if r is None or (person is not None and r["person"] != person): raise KeyError("no such trip")
        return dict(r)

    def _to(s, r, state, what, now):
        if state not in T["moves"][r["state"]]: raise ValueError(f"{r['state']} cannot become {state}")
        r["state"] = state; r["log"].append({"t": now, "what": what})

    def _once(s, key):
        """True the first time a partner's answer arrives."""
        if key in s.seen: return False
        s.seen.put(key, 1); return True

    def _tell(s, r, what, now, facts=None):
        s.p.notifier.notify("booking_trip_changed", r["person"], f"travel:{r['id']}:{what}", now, record=r["id"], facts=facts or {})

    def trip(s, person, trip): return s._get(trip, person)

    def trips(s, person): return [dict(r) for _, r in s.t.items() if r["person"] == person]

    # ---- buying
    def start(s, person, offer_id, travellers, bags=0, merchant=None, pay_currency=None, agency=None, now=None):
        """travellers: [{"ref": "vault:...", "born": "YYYY-MM-DD"}]. merchant: the organisation that pays, whose LynkAcc gets the trip.
        agency: {"merchant", "fee"}: an agent's own fee, always its own line and its own paper."""
        t, o = _now(now), s.offer(offer_id)
        if o is None or o["ends"] <= t: raise ValueError("that offer is gone")
        route = "supplier" if o["card"] else "partner" if s.partner_pay else None
        if route is None: raise ValueError("nobody can take the fare: this offer is not sold")
        refs = [x["ref"] for x in travellers]
        if not refs or len(refs) > T["party_max"] or len(set(refs)) != len(refs) or not all(P._ref(x) for x in refs): raise ValueError("travellers are vault references, at most nine")
        if not K.whole(bags) or (agency and not K.whole(agency["fee"])): raise ValueError("whole numbers only")
        kinds = K.ages(o, [x["born"] for x in travellers])
        return s.record(person, o, route, refs, kinds, bags, merchant, agency, pay_currency, t)["id"]

    def record(s, person, o, route, refs, kinds, bags, merchant, agency, pay_currency, t, adds=(), covers=()):
        """One new trip as it is kept. adds, covers: seats, extras and cover at the airline's and the insurer's own prices (core/flights.py)."""
        with s.lock:
            i = (s.n.get("trip") or {"n": 0})["n"] + 1; s.n.put("trip", {"n": i})
            r = {"id": s.p.ids.assign("TRP", f"travel-{i}"), "person": person, "merchant": merchant, "offer": o, "people": refs, "ages": kinds, "bags": bags, "price": K.price(o, kinds, bags, s.fee(o), adds, covers), "adds": list(adds), "covers": list(covers),
                 "agency": agency, "route": route, "state": "held" if o["hold"] else "ready", "made": t, "until": min(o["hold"]["until"], o["ends"]) if o["hold"] else o["ends"], "next": None, "fraud": "none", "tries": 0,
                 "names": None, "pay": None, "ask": None, "paid": [], "paid_at": None, "tickets": [], "reference": "", "right": False, "flown": [], "back": [], "owed": None, "changes": [], "log": [], "mistake": None, "stopped": None}
            r["pay"] = s._quoted(r, pay_currency)
            return s._save(r)

    def _price(s, r, o): return K.price(o, r["ages"], r["bags"], r["fee"] if r.get("fee") is not None else s.fee(o), r.get("adds") or (), r.get("covers") or ())

    def _in(s, r): return sum(x["amount"] for x in r["paid"])                              # what was paid already: credit, a gift, parts of a shared cost

    def _now(s, r):
        """The offer as the supplier has it at this moment, with the code that was taken."""
        o = s.offer(r["offer"]["id"]); return {**o, "off": r["offer"]["off"]} if o and r["offer"].get("off") else o

    def _total(s, r): return r["price"]["total"] + (r["agency"]["fee"] if r["agency"] else 0)

    def _quoted(s, r, currency):
        total = s._total(r)
        if currency in (None, r["price"]["currency"]): return {"currency": r["price"]["currency"], "amount": total, "until": None}
        q = s.quote(total, r["price"]["currency"], currency)
        if q is None: raise ValueError("the provider gives no price in that currency")           # never a rate of our own
        return {"currency": currency, "amount": q["amount"], "until": q["until"]}

    def ready(s, person, trip, now=None):
        """The price of this moment. Anything but the amount the person has seen waits for a new yes: {"ok", "ask", "was"}."""
        t, r = _now(now), s._get(trip, person)
        if r["state"] not in OPEN: raise ValueError("not now")
        if t >= r["until"]: s._to(r, "ended", "over", t); s._save(r); return {"ok": False, "why": "over"}
        kept = r["offer"]["hold"] and r["offer"]["hold"]["price_kept"]
        o = r["offer"] if kept else s._now(r)
        if o is None: s._to(r, "ended", "gone", t); s._save(r); return {"ok": False, "why": "gone"}
        seen, r["offer"], r["price"] = r["pay"], o, s._price(r, o)
        same_total = s._quoted(r, None)["amount"]
        if seen["currency"] == r["price"]["currency"]: new = s._quoted(r, None)
        elif seen["until"] and seen["until"] > t and same_total == r.get("seen_total", same_total): new = seen
        else: new = s._quoted(r, seen["currency"])
        r["seen_total"] = same_total
        if new["amount"] == seen["amount"] and r["state"] != "asks_yes": r["pay"] = new; s._save(r); return {"ok": True, "ask": new["amount"], "currency": new["currency"]}
        r["next"] = new
        if r["state"] != "asks_yes": s._to(r, "asks_yes", "price_changed", t)
        s._save(r); return {"ok": False, "why": "price_changed", "was": seen["amount"], "ask": new["amount"], "currency": new["currency"], "bp": K.fall_bp(seen["amount"], new["amount"])}

    def accept(s, person, trip, amount, now=None):
        t, r = _now(now), s._get(trip, person)
        if r["state"] != "asks_yes" or not r["next"] or r["next"]["amount"] != amount: raise ValueError("the price changed again")
        r["pay"], r["next"] = r["next"], None; s._to(r, "ready", "said_yes", t); s._save(r)

    # ---- the fraud partner, and honest travellers
    def fraud_answer(s, trip, answer, key, now=None):
        """The partner's word. A first doubt asks the traveller to prove who they are; only a second one ends the order, with nothing charged."""
        if answer not in T["trust"]["answers"]: raise ValueError("unknown answer")
        t, r = _now(now), s._get(trip)
        if not s._once(f"fraud:{key}") or r["state"] not in OPEN: return r["fraud"]
        r["tries"] += 1
        if answer == "approved": r["fraud"] = "approved"
        elif r["tries"] < T["trust"]["tries"]: r["fraud"] = "prove"; s._tell(r, "prove", t)
        else: r["fraud"] = "declined"; s._to(r, "ended", "declined", t); s._tell(r, "declined", t)
        s._save(r); return r["fraud"]

    def proved(s, trip, passed, now=None):
        """LynkCheck's answer: is this the person whose card it is. Passed: the partner is asked again. Not passed: it ends, nothing charged."""
        t, r = _now(now), s._get(trip)
        if r["fraud"] != "prove": return r["fraud"]
        if passed: r["fraud"] = "again"
        else: r["fraud"] = "declined"; s._to(r, "ended", "not_proved", t)
        s._save(r); return r["fraud"]

    # ---- a possible match on a sanctions list
    def may_match(s, trip, who, key, now=None):
        """The screening partner found a name that is close. Nothing is charged, nobody is accused, a trained person looks before the hold ends."""
        t, r = _now(now), s._get(trip)
        if who not in r["people"]: raise KeyError("not on this trip")
        if not s._once(f"names:{key}") or r["state"] not in OPEN: return
        r["names"] = {"who": who, "state": "waiting", "due": r["until"] - T["names_check"]["hold_margin_s"], "by": None, "reason": None}; r["log"].append({"t": t, "what": "names_waiting"}); s._save(r)

    def train(s, staff): s.staff.put(staff, {"trained": True})

    def decide_match(s, staff, trip, reason, now=None):
        t, r = _now(now), s._get(trip)
        if not s.staff.get(staff): raise PermissionError("a trained person decides this")
        if not r["names"] or r["names"]["state"] != "waiting": raise ValueError("nothing waits")
        if reason not in T["names_check"]["reasons"]: raise ValueError("a reason is needed")
        same = reason == "same_person"
        r["names"] = {**r["names"], "state": "matched" if same else "cleared", "by": staff, "reason": reason, "at": t}
        if same: s._to(r, "ended", "names", t)
        s._save(r); return r["names"]["state"]

    def matches_due(s, now=None):
        """Every waiting match, the one that must be answered first at the top; late ones are marked."""
        t = _now(now)
        return sorted(({"trip": r["id"], "due": r["names"]["due"], "late": r["names"]["due"] <= t} for _, r in s.t.items() if r["names"] and r["names"]["state"] == "waiting" and r["state"] in OPEN), key=lambda x: x["due"])

    # ---- paying
    def ask_payment(s, person, trip, how="card", now=None):
        """One request to the provider, whatever the network does: asking again gives the same request back."""
        if how not in T["books"]["paid_from"]: raise ValueError("unknown way to pay")
        with s.lock:
            t, r = _now(now), s._get(trip, person)
            if r["state"] in ("paying", "ticketing", "ticketed"): return {**r["ask"], "state": T["shown_state"][r["state"]]}
            if r["names"] and r["names"]["state"] == "waiting": raise ValueError("a person is checking a name; the seat is kept")
            if r["fraud"] != "approved": raise ValueError("the payment check is not finished")
            x = s.ready(person, trip, t)
            if not x["ok"]: return x
            r = s._get(trip, person); s._to(r, "paying", "asked", t)
            r["asks"] = r.get("asks", 0) + 1
            r["ask"] = {"key": hashlib.sha256(f"{r['id']}|{r['asks']}".encode()).hexdigest()[:24], "amount": r["pay"]["amount"] - s._in(r), "currency": r["pay"]["currency"], "how": how}
            s._save(r); return {**r["ask"], "state": "sent"}

    def payment_answer(s, trip, key, ok, ref, now=None):
        """The provider's answer to the request `key`."""
        with s.lock:
            t, r = _now(now), s._get(trip)
            if not r["ask"] or r["ask"]["key"] != key: raise ValueError("not a request of this trip")
            if not s._once(f"pay:{ref}"): return r["state"]
            if not ok:
                if r["state"] == "paying" and not any(x["how"] == "card" for x in r["paid"]): r["state"] = "held" if r["offer"]["hold"] else "ready"; r["log"].append({"t": t, "what": "not_paid"}); s._save(r)
                return r["state"]
            r["paid"].append({"amount": s._total(r) - s._in(r), "charged": r["ask"]["amount"], "currency": r["ask"]["currency"], "ref": ref, "how": "card", "from": r["ask"]["how"], "t": t})
            s._books(r, "paid", r["paid"][-1]["charged"], t)
            if r["state"] != "paying": s._owe(r, "late", t); return s._save(r)["state"]                  # it came after the end: all of it goes back
            r["paid_at"] = t; s._to(r, "ticketing", "paid", t); return s._save(r)["state"]

    def airline_answer(s, trip, reference, tickets, now=None):
        """tickets: {traveller: number} for everyone, or None when the airline gave none."""
        with s.lock:
            t, r = _now(now), s._get(trip)
            if r["state"] == "ticketed": return "ticketed" if r["reference"] == reference else "second_answer"
            if r["state"] != "ticketing": return "not_paid" if r["state"] in OPEN + ("paying",) else r["state"]
            if tickets is None: s._owe(r, "no_ticket", t); return s._save(r)["state"]
            if not reference or set(tickets) != set(r["people"]) or not all(tickets.values()) or len(set(tickets.values())) != len(tickets): raise ValueError("a ticket number for every traveller")
            r["reference"], r["tickets"] = reference, [{"who": w, "number": n} for w, n in tickets.items()]
            s._to(r, "ticketed", "ticket", t); s._save(r); s._books(r, "ticket", r["paid"][0]["charged"], t); s._tell(r, "ticket", t); return "ticketed"

    # ---- money back
    def _owe(s, r, why, now, amount=None, credit=None):
        """credit: how much of it goes back to credit or a gift; by itself, all of that which was paid with it."""
        paid = sum(x["amount"] for x in r["paid"]) - sum(x["amount"] for x in r["back"])
        if credit is None: credit = sum(x["amount"] for x in r["paid"] if x["how"] == "credit") - sum(x["amount"] for x in r["back"] if x.get("how") == "credit")
        r["owed"] = {"credit": credit, "amount": paid if amount is None else amount, "of": paid, "by": now + r["offer"]["terms"]["refund_days"] * 86400, "who": "airline" if r["route"] == "supplier" else "partner", "why": why}
        if r["state"] == "refunded": r["state"] = "refund_due"; r["log"].append({"t": now, "what": f"refund_due:{why}"})
        elif r["state"] != "refund_due": r["state"] = "refund_due"; r["log"].append({"t": now, "what": f"refund_due:{why}"})
        s._tell(r, f"owed:{why}", now, {"amount_minor": r["owed"]["amount"], "currency": r["price"]["currency"]})

    def cancelling(s, person, trip, now=None):
        r = s._get(trip, person)
        return K.cancelling(r, _now(now)) if r["state"] == "ticketed" else None

    def cancel(s, person, trip, back, now=None):
        """The person's yes to exactly this amount."""
        t, r = _now(now), s._get(trip, person)
        c = K.cancelling(r, t) if r["state"] == "ticketed" else None
        if c is None or c["back"] != back: raise ValueError("the amount changed")
        s._to(r, "cancelled", "cancelled", t)
        if back:
            s._owe(r, "cancelled", t, back, c["credit"]); s._books(r, "owed", s._charged(r, back), t)
        s._save(r); return r["state"]

    def _charged(s, r, amount):
        """A part of the fare in the money that was really taken: the same share of it, so all parts together are the whole."""
        x = r["paid"][0]; return amount if x["currency"] == r["price"]["currency"] else x["charged"] * amount // x["amount"]

    def refunded(s, trip, amount, ref, now=None, how=None):
        """The provider confirmed that money went back; never more than is owed."""
        with s.lock:
            t, r = _now(now), s._get(trip)
            if ref in [b["ref"] for b in r["back"]]: return r["state"]
            if r["state"] != "refund_due" or not K.whole(amount) or not 0 < amount <= r["owed"]["amount"]: raise ValueError("more than is owed")
            left = {"credit": r["owed"]["credit"], "card": r["owed"]["amount"] - r["owed"]["credit"]}
            if how and amount > left[how]: raise ValueError("more than is owed")
            r["back"].append({"amount": amount, "ref": ref, "t": t, "how": how or "card"}); r["owed"] = {**r["owed"], "amount": r["owed"]["amount"] - amount, "credit": left["credit"] - (amount if how == "credit" else 0)}
            s._books(r, "back", s._charged(r, amount), t)
            if not r["owed"]["amount"]: s._to(r, "refunded", "refunded", t); s._tell(r, "back", t)
            s._save(r); return r["state"]

    def late(s, now=None):
        """Refunds whose day has passed: a person at LynkSupport asks for them, and the traveller sees that."""
        t = _now(now); return [r["id"] for _, r in s.t.items() if r["state"] == "refund_due" and r["owed"]["by"] < t]

    def tick(s, now=None):
        t, out = _now(now), {"refund_due": [], "ended": []}
        for i, _ in s.t.items():
            r = s._get(i)
            if r["state"] == "ticketing" and t - r["paid_at"] > T["ticketing_wait_s"]: s._owe(r, "no_ticket", t); s._save(r); out["refund_due"].append(i)
            elif r["state"] in OPEN and t >= r["until"]:
                s._to(r, "ended", "over", t); out["ended"].append(i)
                if r["paid"]: s._owe(r, "not_all_paid", t)                                       # a shared cost that not everybody paid
                s._save(r)
        return out

    # ---- an airline changes a flight
    def flight_changed(s, airline, number, dep, new=None, options=(), now=None):
        """The airline cancelled a flight (new is None) or moved it ({"dep", "arr"}). Everybody on it is told once, with the choices that are
        there: options are the airline's other flights [{"id", "dep", "arr", "seats"}]. Returns the ids of the trips told."""
        t, key, told = _now(now), f"{airline}{number}@{dep}", []
        with s.lock:
            old = s.hits.get(key)
            s.hits.put(key, {"options": {o["id"]: dict(o) for o in options}, "taken": dict(old["taken"]) if old else {}, "new": new, "t": t})
            for i, _ in s.t.items():
                r = s._get(i)
                leg = next(((a, b, x) for a, b, x in K.flights(r["offer"]) if (x["airline"], x["number"], x["dep"]) == (airline, number, dep)), None)
                if r["state"] != "ticketed" or leg is None or leg[0] in r["flown"]: continue
                if F.times(r, leg[0], leg[1]) == ((new["dep"], new["arr"]) if new else (None, None)): continue       # nothing new
                if new is None or max(abs(new["dep"] - leg[2]["dep"]), abs(new["arr"] - leg[2]["arr"])) >= r["offer"]["terms"]["moved_min"] * 60: r["right"] = True
                r["changes"].append({"key": key, "slice": leg[0], "leg": leg[1], "new": new, "t": t, "answer": None, "option": None}); s._save(r)
                s._tell(r, f"flight:{key}:{len(r['changes'])}", t); told.append(i)
        return told

    def _opens(s, r):
        """The changes the traveller has not answered, in the order of the flights: the last word on each flight that is not as it was booked."""
        last = {}
        for n, c in enumerate(r["changes"]):
            if not F.replaced(c): last[c["slice"], c["leg"]] = n
        out = []
        for (i, j), n in sorted(last.items()):
            c, x = r["changes"][n], r["offer"]["slices"][i]["legs"][j]
            if i not in r["flown"] and c["answer"] is None and c["new"] != {"dep": x["dep"], "arr": x["arr"]}: out.append(n)
        return out

    def _sent(s, r): return next((n for n, c in enumerate(r["changes"]) if c["answer"] == "sent"), None)

    def others(s, r):
        """The airline's other flights for the first change that is open: with seats for everyone who travels together, and time enough after the flight before and before the one after."""
        n = next(iter(s._opens(r)), None)
        if n is None or s._sent(r) is not None: return None, []
        c = r["changes"][n]; h = s.hits.get(c["key"])
        return n, [(k, o, l) for k, o in h["options"].items() if s._left(h, k) >= s._size(r) and (l := F.fits(r, c, {**o, "number": o.get("number", o["id"])}))]

    def choices(s, person, trip):
        """What this group can really choose now. A flight without seats for everyone who travels together is not in it."""
        r = s._get(trip, person); n, l = s.others(r)
        if n is None: return []
        return sorted(({"id": k, "dep": o["dep"], "arr": o["arr"]} for k, o, _ in l), key=lambda o: o["arr"]) + ([{"id": "keep"}] if all(r["changes"][x]["new"] for x in s._opens(r)) else []) + ([{"id": "money_back"}] if r["right"] else [])

    def _size(s, r): return sum(1 for a in r["ages"] if a[0] != "infant")                  # an infant sits on a lap

    def _left(s, h, k): return h["options"][k]["seats"] - sum(n for o, n in h["taken"].values() if o == k)

    def choose(s, person, trip, option, now=None):
        """The person's own choice. The last seats go to whoever chose first; the next group is told so and sees what is left."""
        t = _now(now)
        with s.lock:
            if option not in [x["id"] for x in s.choices(person, trip)]: return {"ok": False, "why": "not_there", "choices": s.choices(person, trip)}
            r = s._get(trip, person); n = s._opens(r)[0]; c = r["changes"][n]
            if option == "money_back":
                back = K.cancelling(r, t)["back"]; r["changes"][n] = {**c, "answer": "confirmed", "option": option}; s._save(r); s.cancel(person, trip, back, t); return {"ok": True, "state": "confirmed", "back": back}
            if option == "keep": return s.keep(r)
            h = s.hits.get(c["key"]); h["taken"] = {**h["taken"], trip: [option, s._size(r)]}; s.hits.put(c["key"], h)
            r["changes"][n] = {**c, "answer": "sent", "option": option}; s._save(r); return {"ok": True, "state": "sent"}

    def keep(s, r):
        """The traveller takes the trip as it is now."""
        r["changes"] = [{**x, "answer": "confirmed", "option": "keep"} if x["answer"] is None else x for x in r["changes"]]; r["right"] = False; s._save(r); return {"ok": True, "state": "confirmed"}

    def let_go(s, r):
        """The trip goes another way: a flight that was asked for is free for others again."""
        if (n := s._sent(r)) is not None: h = s.hits.get(r["changes"][n]["key"]); h["taken"].pop(r["id"], None); s.hits.put(r["changes"][n]["key"], h)

    def seat_answer(s, trip, ok, now=None):
        """The airline's own answer to the flight chosen. Only then is it theirs; a no gives the seats back and the choice again."""
        t, r = _now(now), s._get(trip); n = s._sent(r)
        if n is None: return r["changes"][-1]["answer"]
        c = r["changes"][n]; h = s.hits.get(c["key"])
        if ok:
            o, sl = h["options"][c["option"]], [dict(x) for x in r["offer"]["slices"]]; legs = [dict(x) for x in sl[c["slice"]]["legs"]]
            legs[c["leg"]] = {**legs[c["leg"]], "dep": o["dep"], "arr": o["arr"], "number": o.get("number", o["id"])}; sl[c["slice"]]["legs"] = legs
            r["offer"] = {**r["offer"], "slices": sl}
            r["changes"] = [{**x, "answer": "confirmed", "option": c["option"]} if (x["slice"], x["leg"]) == (c["slice"], c["leg"]) else x for x in r["changes"]]; r["right"] = any(r["changes"][x]["new"] is None for x in s._opens(r))
        else:
            h["taken"] = {k: v for k, v in h["taken"].items() if k != trip}; s.hits.put(c["key"], h); r["changes"][n] = {**c, "answer": None, "option": None}
        s._save(r); s._tell(r, f"seat:{len(r['changes'])}:{ok}:{t}", t); return r["changes"][n]["answer"]

    # ---- an airline stops flying
    def airline_stopped(s, airline, now=None):
        """Every trip with a flight of it that was not flown: the exact unused amount, who took the money, and the next steps."""
        t, out = _now(now), []
        for i, _ in s.t.items():
            r = s._get(i)
            if r["state"] not in ("ticketed", "ticketing") or r["stopped"]: continue
            hit = sorted({a for a, _, x in K.flights(r["offer"]) if x["airline"] == airline and a not in r["flown"] and x["dep"] > t})
            if not hit: continue
            sl = r["offer"]["slices"]; bags = next((x["amount"] for x in r["price"]["lines"] if x["what"] == "bags"), 0) // len(sl) * len(hit)
            amount = bags + sum(sum(sl[h]["fare"][a[h]].values()) for a in r["ages"] for h in hit)
            who = "airline" if r["route"] == "supplier" else "partner"
            r["stopped"] = {"airline": airline, "slices": hit, "amount": amount, "currency": r["price"]["currency"], "who": who, "steps": list(T["stopped"]["steps"][who]), "t": t}
            s._save(r); s._tell(r, f"stopped:{airline}", t, {"amount_minor": amount, "currency": r["price"]["currency"]}); out.append({"trip": i, **r["stopped"]})
        return out

    # ---- a fare sold by mistake
    def sold_by_mistake(s, offer_id, now=None):
        t, out = _now(now), []
        for i, _ in s.t.items():
            r = s._get(i)
            if r["offer"]["id"] != offer_id or r["mistake"]: continue
            if r["state"] in OPEN: s._to(r, "ended", "mistake", t); s._save(r); continue          # nothing was charged yet
            if r["state"] not in ("ticketing", "ticketed"): continue
            r["mistake"] = {"answer": None, "t": t}; s._save(r); s._tell(r, "mistake", t); out.append(i)
        return out

    def mistake_answer(s, trip, answer, now=None):
        """The airline's own word for this ticket, kept as it came. Cancelled by the airline: every cent is owed back, LynkOmni's fee too."""
        if answer not in T["mistake"]["choices"]: raise ValueError("unknown answer")
        t, r = _now(now), s._get(trip)
        if not r["mistake"] or r["mistake"]["answer"]: return r["mistake"] and r["mistake"]["answer"]
        r["mistake"] = {**r["mistake"], "answer": answer, "at": t}
        if answer == "cancels": s._owe(r, "mistake", t); s._books(r, "owed", s._charged(r, r["owed"]["amount"]), t)
        else: s._tell(r, "mistake_kept", t)
        s._save(r); return answer

    # ---- papers, books and the daily check
    def papers(s, trip):
        """One paper for each receiver; their amounts are never on one another's paper."""
        r = s._get(trip); c = r["price"]["currency"]
        out = [{"from": "airline" if r["route"] == "supplier" else "partner", "what": "fare", "amount": r["price"]["fare"], "currency": c}]
        if r["price"]["fee"]: out.append({"from": "lynkomni", "what": "fee", "amount": r["price"]["fee"], "currency": c})
        if r["agency"] and r["agency"]["fee"]: out.append({"from": r["agency"]["merchant"], "what": "agency_fee", "amount": r["agency"]["fee"], "currency": c})
        return out

    def _books(s, r, what, amount, now):
        """An organisation's own trip in its own LynkAcc, each fact once. An agency's books get only its own fee."""
        B = T["books"]; src = B["paid_from"][r["paid"][0]["from"]]
        lines = {"paid": [(B["waiting"], amount, 0), (src, 0, amount)], "ticket": [(B["trip"], amount, 0), (B["waiting"], 0, amount)],
                 "owed": [(B["waiting"], amount, 0), (B["trip"], 0, amount)], "back": [(src, amount, 0), (B["waiting"], 0, amount)]}[what]
        had_ticket = any(x["what"] == "ticket" for x in r["log"])
        if what == "owed" and not had_ticket: return                                       # still paid in advance: nothing to turn back
        if r["merchant"] and amount:
            if s._currency(r["merchant"]) == r["paid"][0]["currency"]: s.p.books._post_journal(r["merchant"], "travel", lines, "lynkbooking")
            else: r["log"].append({"t": now, "what": f"books_wait:{what}"}); s._save(r)
        a = r["agency"]
        if not a or not a["fee"] or s._currency(a["merchant"]) != r["price"]["currency"]: return
        if what == "ticket": s.p.books._post_journal(a["merchant"], "travel", [("1010", a["fee"], 0), ("4000", 0, a["fee"])], "lynkbooking")
        elif what == "back" and had_ticket and r["owed"]["why"] == "mistake" and not r["owed"]["amount"]:
            s.p.books._post_journal(a["merchant"], "travel", [("4000", a["fee"], 0), ("1010", 0, a["fee"])], "lynkbooking")

    def _currency(s, merchant): return s.p.c.profile(merchant)["currency"]

    def reconcile(s, start, end, provider, airline):
        """The day's check: LynkOmni's own records beside the provider's report [{"ref", "amount"}] (a refund is below nothing) and the airlines'
        [{"reference", "amount"}] (the fare). Every difference is named; nothing is put right by itself."""
        ours, tickets, out = {}, {}, []
        for _, r in s.t.items():
            ours.update({x["ref"]: (x["amount"], r["id"]) for x in r["paid"] if start <= x["t"] < end}); ours.update({x["ref"]: (-x["amount"], r["id"]) for x in r["back"] if start <= x["t"] < end})
            if r["reference"] and any(x["what"] == "ticket" and start <= x["t"] < end for x in r["log"]): tickets[r["reference"]] = (r["price"]["fare"], r["id"])
        for name, mine, rows, key in (("provider", ours, provider, "ref"), ("airline", tickets, airline, "reference")):
            seen = {}
            for x in rows:
                if x[key] in seen: out.append({"with": name, "what": "twice", "ref": x[key], "amount": x["amount"]}); continue
                seen[x[key]] = x["amount"]
                if x[key] not in mine: out.append({"with": name, "what": "unknown", "ref": x[key], "amount": x["amount"]})
                elif mine[x[key]][0] != x["amount"]: out.append({"with": name, "what": "amount", "ref": x[key], "trip": mine[x[key]][1], "amount": x["amount"] - mine[x[key]][0]})
            out += [{"with": name, "what": "missing", "ref": k, "trip": i, "amount": a} for k, (a, i) in mine.items() if k not in seen]
        return {"differences": out, "taken": sum(a for a, _ in ours.values() if a > 0), "given_back": -sum(a for a, _ in ours.values() if a < 0), "fares": sum(a for a, _ in tickets.values())}

"""A cardholder's own side of LynkVCard (section 7; rules in catalog/card-side.v1.json and core/card_side.py): what takes money regularly,
stopping one shop, a trip told to the issuer, the person's own spending rules and disputes. The card itself, its freeze and its limits
stay with services/vcard.py, which asks `guard` before it approves a payment. Only the person who holds the card acts here."""
import time, uuid

from core import card_side as K
from core import person_side as P
from core.regions import COUNTRIES
from services.person_side import _day


def _now(n): return time.time() if n is None else n
def _shop(name): return " ".join(str(name).casefold().split())


class CardSide:
    def __init__(s, platform):
        s.p = platform; s.rules, s.stopped, s.trips, s.cases = {}, {}, {}, {}           # card -> rules; card -> {shop: name}; trip -> row; case -> row
        platform.vcard.guards.append(s.guard)

    def _card(s, person, card):
        c = s.p.vcard._row(card)
        if s.p.person_side.holder_of(c["account"], card) != person: raise PermissionError("the person who holds the card does this")
        return c
    def _said(s, c, what, state, t): s.p.cloud.signal(c["account"], "CardSideChanged", {"card": c["card"], "what": what, "state": state}, now=t)

    # ---- the person's own rules
    def rules_of(s, card): return dict(s.rules.get(card, K.OPEN))
    def set_rules(s, person, card, rules, stepped_up=False, now=None):
        c = s._card(person, card)
        if not K.rules_ok(rules): raise ValueError("each way is on or off, and a limit is a whole amount or none")
        if K.looser(s.rules_of(card), rules) and not stepped_up: raise PermissionError("step_up")
        s.rules[card] = dict(rules); s._said(c, "rules", "confirmed", _now(now))

    def guard(s, card, shop, amount, how, place, now):
        """Asked by services/vcard.py before a payment is approved."""
        if _shop(shop) in s.stopped.get(card, {}): return "stopped by the cardholder"
        if card not in s.rules: return None
        c = s.p.vcard._row(card); home = s.p.c.profile(c["account"])["country"]; first = _day(now)[:8] + "01"
        spent = sum(a for a, at in s.p.vcard.db.execute("select amount, created from vtxns where card=? and state in ('authorized','settled','disputed')", (card,)) if first <= _day(at) <= _day(now))
        why = K.refused(s.rules[card], amount, spent, how, place is not None and place != home); return why and f"cardholder's rule: {why}"

    # ---- what takes money regularly
    def regular(s, person, card, now=None):
        s._card(person, card); seen, out, today = {}, [], _day(_now(now))
        for shop, amount, cur, at in s.p.vcard.db.execute("select merchant, amount, currency, created from vtxns where card=? and state in ('authorized','settled') order by created", (card,)): seen.setdefault(_shop(shop), []).append((shop, amount, cur, _day(at)))
        for key, xs in sorted(seen.items()):
            n = P.renewal([x[3] for x in xs]); off = key in s.stopped.get(card, {})
            if n and (off or n["day"] >= today): out.append({"shop": xs[-1][0], "period": n["period"], "next": None if off else n["day"], "amount": xs[-1][1], "currency": xs[-1][2], "rose": K.price_rise([x[1] for x in xs]), "stopped": off, "estimate": True})
        return out

    def stop_shop(s, person, card, shop, now=None):
        """This shop takes nothing more from this card. It does not end what the person agreed with the shop, and the screen says so."""
        c = s._card(person, card); mine = s.stopped.setdefault(card, {})
        if len(mine) >= K.R["shops_most"] and _shop(shop) not in mine: raise ValueError("too many shops are stopped on this card")
        mine[_shop(shop)] = shop; s._said(c, "shop_stopped", "confirmed", _now(now))
    def allow_shop(s, person, card, shop, now=None):
        c = s._card(person, card)
        if s.stopped.get(card, {}).pop(_shop(shop), None) is not None: s._said(c, "shop_allowed", "confirmed", _now(now))

    # ---- a trip
    def tell_trip(s, person, card, countries, start, end, now=None):
        c = s._card(person, card); t = _now(now); why = K.trip_problem(countries, start, end, _day(t), COUNTRIES)
        if why: raise ValueError(why)
        i = str(uuid.uuid4()); s.trips[i] = {"id": i, "card": card, "countries": list(countries), "start": start, "end": end, "state": "sent"}; s._said(c, "trip", "sent", t); return i
    def trip_answer(s, i, ok, now=None):
        """The issuer's answer, written by the cloud alone. A repeat changes nothing."""
        x = s.trips[i]
        if x["state"] == "sent": x["state"] = "confirmed" if ok else "failed"; s._said(s.p.vcard._row(x["card"]), "trip", x["state"], _now(now))
        return x["state"]
    def end_trip(s, person, i, now=None):
        x = s.trips[i]; c = s._card(person, x["card"]); del s.trips[i]; s._said(c, "trip_ended", "confirmed", _now(now))
    def trips_of(s, person, card, now=None):
        s._card(person, card); return [dict(x) for x in s.trips.values() if x["card"] == card and x["end"] >= _day(_now(now))]

    # ---- a dispute
    def dispute(s, person, key, card, txn, reason, words="", now=None):
        c = s._card(person, card); D = K.R["dispute"]; r = s.p.vcard.db.execute("select state, created from vtxns where txn=? and card=?", (txn, card)).fetchone()
        old = next((x for x in s.cases.values() if x["txn"] == txn), None)
        if old: return old["id"]
        if r is None: raise KeyError("no such payment on this card")
        if reason not in D["reasons"] or len(words) > D["words_most"]: raise ValueError("choose a reason, with at most 500 letters")
        if not K.may_dispute(r[0], _day(r[1]), _day(_now(now))): raise PermissionError("too_late")
        case = s.p.vcard.request_dispute(c["account"], key, card, txn, reason)["case"]; s.cases[case] = {"id": case, "card": card, "txn": txn, "reason": reason, "words": words, "state": "sent", "outcome": None}; return case
    def dispute_answer(s, case, step, outcome=None):
        """The issuer took the case (accepted) or closed it (confirmed, with what came of it). The cloud alone writes this."""
        x = s.cases[case]
        if step == "accepted" and x["state"] == "sent": x["state"] = "accepted"
        elif step == "confirmed" and x["state"] in ("sent", "accepted"):
            if outcome not in K.R["dispute"]["outcomes"]: raise ValueError("a closed case says what came of it")
            x["state"], x["outcome"] = "confirmed", outcome; s.p.vcard.resolve_dispute(s.p.vcard._row(x["card"])["account"], case, outcome)
        return x["state"]
    def cases_of(s, person, card): s._card(person, card); return [{k: x[k] for k in ("id", "txn", "reason", "state", "outcome")} for x in s.cases.values() if x["card"] == card]

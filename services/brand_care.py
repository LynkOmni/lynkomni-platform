"""Brand protection on LynkMarket in the cloud, on core/brand_care.py: a holder's brand, the check when an item is listed, a report, the
shop's answer, the decision by people at LynkOmni and asking again once.

- A brand counts only after two different people at LynkOmni saw its record, and only in the countries and until the day it names.
- The shop sees whose brand it is and what was said; the holder never sees more of the shop than its public page shows.
- Words and documents stay with the case (documents in LynkFiles, here only their reference) and are never in an event.
- Removing an item is the only thing a decision does by itself. A shop is never closed here: a person looks at it."""
import time

from core import brand_care as B
from core import market as M
from contract.tools.validate_contract import uuid7


def _now(n): return time.time() if n is None else n


class BrandCare:
    def __init__(s, platform):
        s.p = platform; s.brands, s.cases, s.removals, s.refused = {}, {}, [], []          # removals: (at, shop, brand); refused: (at, holder)

    def _signal(s, m, type_, payload, t): s.p.market._signal(m, type_, payload, t)

    # ---- the holder's brands
    def add(s, holder, name, kind, countries, document, number=None, office=None, until=None, now=None):
        t = _now(now); x = {"name": str(name).strip(), "kind": kind, "countries": sorted(set(countries)), "document": document, "number": number, "office": office, "until": until}
        why = B.brand_problem(x, int(t // B.DAY))
        if why: raise ValueError(f"the record still needs its {why}")
        if any(b["holder"] == holder and b["name"].casefold() == x["name"].casefold() and b["kind"] == kind and b["state"] in ("waiting", "confirmed") for b in s.brands.values()): raise ValueError("this brand is already on your list")
        i = uuid7(); s.brands[i] = {**x, "id": i, "holder": holder, "state": "waiting", "votes": {}, "sellers": set(), "at": t, "why": None}
        return i

    def _own(s, holder, brand):
        b = s.brands.get(brand)
        if not b or b["holder"] != holder: raise ValueError("unknown brand")
        return b

    def saw(s, staff, brand, yes, why="", now=None):
        """One person at LynkOmni compared the record with its document and the office's own list."""
        b = s.brands[brand]
        if b["state"] != "waiting": raise ValueError("not_now")
        if staff in b["votes"]: raise ValueError("somebody else looks at it next")
        if not yes and not str(why).strip(): raise ValueError("say why")
        b["votes"][staff] = bool(yes); out = B.decided(list(b["votes"].values()))
        if not yes: b["why"] = why
        if out is None: return None
        b["state"] = "confirmed" if out else "refused"; s._signal(b["holder"], "BrandRecordAnswered", {"brand_id": brand, "state": b["state"]}, _now(now))
        return out

    def end(s, holder, brand):
        """The holder takes the brand off. Reports nobody decided yet end with it."""
        b = s._own(holder, brand); b["state"] = "ended"
        for c in s.cases.values():
            if c["brand"] == brand and B.may(c["step"], "withdrawn"): s._back(c); c["step"] = "withdrawn"

    def allow(s, holder, brand, shop, on=True):
        """A shop the holder names as its own seller is never checked for this brand."""
        b = s._own(holder, brand); (b["sellers"].add if on else b["sellers"].discard)(shop)

    def _counts(s, b, country, t): return b["state"] == "confirmed" and country in b["countries"] and (b["until"] is None or b["until"] >= int(t // B.DAY))

    # ---- when an item is listed
    def stop(s, m, name, listing=None, now=None):
        """Why this shop cannot list this now, before anything is kept: the item was removed for a brand, or the shop had this brand's items removed too often."""
        t = _now(now); country = s.p.market._biz(m)["country"]
        if listing and any(c["listing"] == listing and c["step"] in ("removed", "again", "removed_for_good") for c in s.cases.values()): return "removed"
        for b in s.brands.values():
            if m != b["holder"] and m not in b["sellers"] and s._counts(b, country, t) and B.finds(name, b["name"]) in ("named", "look_alike") and s._state(m, b["id"], t)["stopped"]: return "stopped"
        return None

    def listed(s, listing, now=None):
        """Checks a listed item's name. Returns what the shop is told: keep_proof, ask or wait, with the brand's name; None when nothing was found."""
        t, x = _now(now), s.p.market.listings[listing]; m = x["merchant"]; country = s.p.market._biz(m)["country"]; rank = ("ask", "keep_proof", "wait"); best = None
        for b in s.brands.values():
            if b["kind"] != "trademark" or m == b["holder"] or m in b["sellers"] or not s._counts(b, country, t): continue
            found = B.finds(x["name"], b["name"]); do = B.next_for(found)
            if do and (best is None or rank.index(do) > rank.index(best["do"])): best = {"do": do, "brand": b["name"], "brand_id": b["id"]}
        old = next((c for c in s.cases.values() if c["listing"] == listing and c["origin"] == "check" and c["step"] in ("asked", "answered")), None)
        if old and (not best or best["do"] != "wait"): s._back(old); old["step"] = "withdrawn"                       # the shop wrote the name properly
        elif old: x["live"] = False
        elif best and best["do"] == "wait" and not any(c["listing"] == listing and c["step"] == "kept" and c["name"] == x["name"] for c in s.cases.values()): s._case("check", best["brand_id"], x, "look_alike", "", None, t)
        x["brand_note"] = {k: best[k] for k in ("do", "brand")} if best else None
        return x["brand_note"]

    # ---- a report
    def _case(s, origin, brand, x, reason, text, bought, t):
        i = uuid7(); hide = B.waits(origin, reason, bought)
        s.cases[i] = {"id": i, "origin": origin, "brand": brand, "listing": x["id"], "name": x["name"], "shop": x["merchant"], "reason": reason, "text": text, "bought": bought, "step": "asked", "at": t, "since": t, "answer": None, "votes": {}, "first": [],
                      "again_votes": {}, "why": None, "hidden": hide}
        if hide: x["live"] = False
        s._signal(x["merchant"], "BrandQuestionAsked", {"case_id": i, "listing": x["id"], "reason": reason, "hidden": hide}, t)
        return i

    def report(s, holder, brand, listing, reason, text, sure, bought=None, now=None):
        """The holder says what is wrong with one item. `sure`: its own word that this is true to the best of its knowledge; `bought`: the reference of a test purchase's proof."""
        t, b, x = _now(now), s._own(holder, brand), s.p.market.listings.get(listing)
        if not x or not x["live"]: raise ValueError("this item is not on LynkMarket now")
        if B.CARE["reasons"].get(reason) != b["kind"]: raise ValueError("this reason does not fit this record")
        if not s._counts(b, s.p.market._biz(x["merchant"])["country"], t): raise ValueError("this record does not count in the shop's country now")
        if x["merchant"] == holder: raise ValueError("this is your own item")
        if sure is not True: raise ValueError("say that this is true to the best of your knowledge")
        if not str(text).strip() or len(text) > B.CARE["longest_text"]: raise ValueError("say what is wrong, in fewer words")
        until = s.paused(holder, t)
        if until: raise ValueError("paused")
        if any(c["listing"] == listing and c["step"] in ("asked", "answered") for c in s.cases.values()): raise ValueError("this item is already being looked at")
        return s._case("report", brand, x, reason, text, bought, t)

    def paused(s, holder, now=None): return B.holder_paused_until([a for a, h in s.refused if h == holder], _now(now))

    def withdraw(s, holder, case, now=None):
        c = s.cases[case]; s._own(holder, c["brand"])
        if c["origin"] != "report" or not B.may(c["step"], "withdrawn"): raise ValueError("not_now")
        s._back(c); c["step"], c["since"] = "withdrawn", _now(now)

    # ---- the shop
    def _mine(s, m, case):
        c = s.cases.get(case)
        if not c or c["shop"] != m: raise ValueError("unknown question")
        return c

    def answer(s, m, case, text, document=None, now=None):
        """The shop's side: where it bought the item, or that it may use the name."""
        c = s._mine(m, case)
        if not B.may(c["step"], "answered"): raise ValueError("not_now")
        if not str(text).strip() or len(text) > B.CARE["longest_text"]: raise ValueError("say where the item comes from, in fewer words")
        c.update(answer={"text": text, "document": document}, step="answered", since=_now(now))

    def again(s, m, case, text, document=None, now=None):
        """The shop asks once more, within the days for it. Other people look."""
        t, c = _now(now), s._mine(m, case)
        if not B.may(c["step"], "again") or t > c["since"] + B.CARE["again_days"] * B.DAY: raise ValueError("not_now")
        if not str(text).strip() or len(text) > B.CARE["longest_text"]: raise ValueError("say what was missed, in fewer words")
        c.update(more={"text": text, "document": document}, step="again", since=t)

    # ---- people decide
    def decide(s, staff, case, remove, why, now=None):
        """One person's look. Enough people of one mind decide; the second time only people who had no part in the first."""
        t, c = _now(now), s.cases[case]; second = c["step"] == "again"; votes = c["again_votes"] if second else c["votes"]
        if not B.may_decide(c["step"], c["at"], t): raise ValueError("not_now")
        if staff in votes or (second and staff in c["votes"]): raise ValueError("somebody else looks at it next")
        if not str(why).strip(): raise ValueError("say why")
        votes[staff] = bool(remove); out = B.decided(list(votes.values()))
        if out is not None and votes[staff] == out: c["why"] = why
        if out is None: return None
        c["since"] = t
        if out and second: c["step"] = "removed_for_good"
        elif out: s._remove(c, t)
        else:
            c["step"] = "kept"; s._back(c)
            if second: s._undo(c)
            if c["origin"] == "report": s.refused.append((t, s.brands[c["brand"]]["holder"]))
        for m, ask in ((c["shop"], True), (s.brands[c["brand"]]["holder"], c["origin"] == "report")):
            if ask: s._signal(m, "BrandQuestionDecided", {"case_id": case, "listing": c["listing"], "state": c["step"]}, t)
        return out

    def _back(s, c):
        x = s.p.market.listings.get(c["listing"])
        if c["hidden"] and x: x["live"], c["hidden"] = c["shop"] not in s.p.market.closed and not x.get("down"), False

    def _remove(s, c, t):
        c["step"], c["hidden"] = "removed", True; s.p.market.listings[c["listing"]]["live"] = False; c["removal"] = (t, c["shop"], c["brand"]); s.removals.append(c["removal"])
        for o in s._buyers(c, t): o.setdefault("late", {})[c["listing"]] = t + B.CARE["buyers"]["money_back_days"] * B.DAY                 # a buyer of it may still ask for the money back

    def _undo(s, c):
        s.removals.remove(c["removal"])
        for o in s.p.market.orders.values(): (o.get("late") or {}).pop(c["listing"], None)

    def _buyers(s, c, t):
        n = t - B.CARE["buyers"]["told_days"] * B.DAY
        return [o for o in s.p.market.orders.values() if o["step"] == "received" and (o["received_at"] or 0) > n and any(l["listing"] == c["listing"] for l in o["lines"])]

    def buyers_to_tell(s, now=None, shop=None):
        """Orders whose buyer is told, once, that an item was removed and that the money can be asked back. Only fakes and misused names, and only once the shop's time to ask again is over or used."""
        t, out = _now(now), []
        for c in s.cases.values():
            if shop and c["shop"] != shop: continue
            over = c["step"] == "removed_for_good" or (c["step"] == "removed" and t > c["since"] + B.CARE["again_days"] * B.DAY)
            if not over or c.get("told") or c["reason"] not in ("fake", "look_alike", "name_misused"): continue
            c["told"] = True
            for o in s._buyers(c, c["removal"][0]):
                o.setdefault("late", {})[c["listing"]] = t + B.CARE["buyers"]["money_back_days"] * B.DAY; out.append({"case": c["id"], "shop": c["shop"], "buyer": o["buyer"], "order": o["id"], "listing": c["listing"], "name": c["name"]})
        return out

    def _state(s, m, brand, t): return B.shop_state([a for a, h, _ in s.removals if h == m], [a for a, h, b in s.removals if h == m and b == brand], t)

    # ---- what each one sees
    def shop_view(s, m, now=None):
        """The shop's own questions, the newest first, with whose brand it is and what was said."""
        t = _now(now); g = B.CARE
        return [{"id": c["id"], "listing": c["listing"], "name": c["name"], "brand": s.brands[c["brand"]]["name"], "reason": c["reason"], "text": c["text"], "step": c["step"], "hidden": c["hidden"], "why": c["why"],
                 "answer_by": c["at"] + g["answer_hours"] * B.HOUR if c["step"] == "asked" else None, "again_by": c["since"] + g["again_days"] * B.DAY if c["step"] == "removed" and t <= c["since"] + g["again_days"] * B.DAY else None}
                for c in sorted((c for c in s.cases.values() if c["shop"] == m), key=lambda c: -c["at"])]

    def holder_view(s, holder, now=None):
        mine = [b for b in s.brands.values() if b["holder"] == holder]; ids = {b["id"] for b in mine}
        return {"paused_until": s.paused(holder, now), "brands": [{**{k: b[k] for k in ("id", "name", "kind", "number", "office", "countries", "until", "state", "why")}, "sellers": sorted(b["sellers"])} for b in mine],
                "reports": [{"id": c["id"], "brand": c["brand"], "listing": c["listing"], "name": c["name"], "reason": c["reason"], "step": c["step"], "at": c["at"], "why": c["why"] if c["step"] in ("kept", "removed", "removed_for_good") else None}
                            for c in sorted(s.cases.values(), key=lambda c: -c["at"]) if c["brand"] in ids and c["origin"] == "report"]}

    def staff_view(s, now=None):
        """What waits for people at LynkOmni: records first asked first, then cases, the late ones first; and shops a person should look at."""
        t = _now(now); w = [c for c in s.cases.values() if B.may_decide(c["step"], c["at"], t)]
        return {"records": [b["id"] for b in sorted(s.brands.values(), key=lambda b: b["at"]) if b["state"] == "waiting"],
                "cases": [{"id": c["id"], "late": B.late(c["step"], c["since"], c["at"], t), "second": c["step"] == "again"} for c in sorted(w, key=lambda c: (not B.late(c["step"], c["since"], c["at"], t), c["since"]))],
                "shops": sorted(m for m in {h for _, h, _ in s.removals} if s._state(m, None, t)["person"])}

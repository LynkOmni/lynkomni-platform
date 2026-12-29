"""Each country's own way for LynkLayout's orders in the cloud (LL piece 6: F11, F12; owner locked 26 December 2026; section 8), on core/layout_ways.py. The setting comes from the
country pack, or from a change that two different people at LynkOmni approved, which works from that moment without new code. An agreement keeps the terms it was made with. The
host gives a standing instruction with its dates and highest total, which the licensed partner holds and the host can stop; LynkOmni only asks for a part on its day and never
more than was agreed. Until a partner is signed the practice partner answers, and nothing real moves."""
import time

from core import layout_ways as Y
from core.regions import country
from services.improvements import Table
from services.layouts import Refused


class LayoutWays:
    def __init__(s, platform):
        db = platform.c.store.db; s.p, s.c, s.w, s.a = platform, Table(db, "lw_countries"), Table(db, "lw_wishes"), Table(db, "lw_agreed")

    # ---- the setting of a country
    def setting(s, code):
        x = s.c.get(code); return Y.setting(dict(x) if x is not None else country(code).get("layout_pay"))

    def of(s, buyer, seller): return s.setting(buyer) if buyer == seller else Y.stricter(s.setting(buyer), s.setting(seller))

    def propose(s, code, x, by, now=None):
        """Staff only. The source and the day must be there; nothing changes before a second person approves it."""
        country(code)
        if not x.get("source") or not x.get("on"): raise Refused("source")
        if not Y.ok({**x, "confirmed": True}): raise Refused("number")
        s.w.put(code, {**x, "asked_by": by, "at": int(time.time() if now is None else now)}); return code

    def approve(s, code, by, now=None):
        w = s.w.get(code)
        if w is None: raise Refused("none")
        if by == w["asked_by"]: raise Refused("same_person")
        x = {k: v for k, v in w.items() if k not in ("asked_by", "at")}; s.c.put(code, {**x, "confirmed": True, "by": [w["asked_by"], by], "since": int(time.time() if now is None else now)}); s.w.pop(code); return dict(s.c.get(code))

    # ---- an agreement for one part of an order
    def plan(s, buyer, seller, amount, today, day, parts=0, may_split=False):
        """parts: how many the host wishes (0: not in parts). may_split: the seller switched Pay In Parts on."""
        x = s.of(buyer, seller); limit = min((v for v in ((country(c).get("booking") or {}).get("deposit_max_bp") for c in (buyer, seller)) if v is not None), default=None); l = None
        if parts and may_split: l = Y.in_parts(x, amount, today, day, parts, None, limit)
        return {"setting": x, "takes": l or Y.once(x, amount, today, day, limit), "in_parts": bool(l) and x["parts"]["way"] != "D"}

    def agree(s, ref, who, plan, share, notice_seen=False, now=None):
        """The host's yes to these dates and this total. A country's notice must have been on the screen."""
        need = plan["setting"]["parts"]["notice"] if plan["in_parts"] else None
        if need and not notice_seen: raise Refused("notice")
        if s.a.get(ref) is not None: raise Refused("used")
        sh = Y.shares(share, plan["takes"]); t = int(time.time() if now is None else now)
        s.a.put(ref, {"ref": ref, "who": who, "at": t, "most": sum(x["amount"] for x in plan["takes"]), "takes": [{**x, "share": n, "state": "open", "told": False} for x, n in zip(plan["takes"], sh)], "setting": plan["setting"], "in_parts": plan["in_parts"], "stopped": False, "ended": False}); return dict(s.a.get(ref))

    def _a(s, ref):
        r = s.a.get(ref)
        if r is None: raise Refused("none")
        return r

    def due(s, now=None):
        """What the partner is asked to take today, by the host's own instruction: never more than agreed, never after it was stopped."""
        d = int(time.time() if now is None else now) // 86400; out = []
        for ref, r in s.a.items():
            if not r["stopped"] and not r["ended"]: out += [{"ref": ref, "i": i, "amount": x["amount"], "keep": x["keep"]} for i, x in enumerate(r["takes"]) if x["state"] == "open" and x["how"] == "online" and x["day"] <= d]
        return out

    def _set(s, r, i, **k): l = [dict(x) for x in r["takes"]]; l[i].update(k); r["takes"] = l

    def taken(s, ref, i, amount, by_hand=False):
        """The partner's yes for one part, or a part that the host paid by hand after stopping. The same one again changes nothing."""
        r = s._a(ref); x = r["takes"][i]
        if x["state"] == "taken": return dict(r)
        if amount != x["amount"] or r["ended"]: raise Refused("amount")
        s._set(r, i, state="taken"); return dict(r)

    def stop(s, ref, who):
        """The host ends its own instruction. What was agreed is still to be paid, by hand, on the same days."""
        r = s._a(ref)
        if r["who"] != who: raise Refused("none")
        r["stopped"] = True; return dict(r)

    def end(s, ref):
        """The part was cancelled or never paid: the instruction ends with it."""
        r = s.a.get(ref)
        if r is not None: r["ended"] = True

    def drop(s, ref): s.a.pop(ref)

    def withdraw(s, ref, who, now=None):
        """A country's right to step back from paying in parts within its days: all that was taken goes back."""
        r = s._a(ref); days = r["setting"]["parts"]["withdraw_days"]
        if r["who"] != who: raise Refused("none")
        if not r["in_parts"] or not days or int(time.time() if now is None else now) > r["at"] + days * 86400: raise Refused("late")
        r["ended"] = True; return sum(x["amount"] for x in r["takes"] if x["state"] == "taken")

    def late(s, now=None):
        """Every minute's look: who is reminded once of a missed part, and whose three days are over, so that the seller's cancelling rule applies."""
        d = int(time.time() if now is None else now) // 86400; remind, over = [], []
        for ref, r in s.a.items():
            if r["ended"]: continue
            for i, x in enumerate(r["takes"]):
                if x["state"] != "open" or x["how"] != "online": continue
                w = Y.missed(x["day"], d)
                if w == "remind" and not x["told"]: s._set(r, i, told=True); remind.append([ref, i])
                if w == "over": r["ended"] = True; over.append([ref, i]); break
        return remind, over

    def tick(s, now):
        """Tells a host once about a missed part, and ends what stayed unpaid for three days by the rule that was shown before paying."""
        remind, over = s.late(now)
        for ref, i in remind: s.p.notifier.notify("layout_part_missed", s.a.get(ref)["who"], f"part:{ref}:{i}", now, record=ref, facts={"days": Y.W["miss_days"]})
        for ref, _ in over:
            order, part = ref.rsplit("|", 1)
            if s.p.layout_orders.o.get(order) is not None: s.p.layout_orders.lapsed(order, part, now)
        return len(remind) + len(over)

    def failed(s, ref):
        """The seller cannot do it: what the partner still keeps goes back at once, and what the seller already has is its own debt to the host."""
        r = s._a(ref); n = Y.safe([x for x in r["takes"] if x["state"] == "taken"], len(r["takes"])); r["ended"] = True; return n

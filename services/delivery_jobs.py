"""Deliveries for a delivery company's own system (blueprint 104.6; build section 11), on core/delivery_jobs.py. A job follows the shop's order in
services/market.py by itself and moves it only through that service's own functions: out with a checked rider, received on the buyer's code, or not handed over
with a reason. What a company sees: the tracking code, the shop's name, how many items, the fee and what cash to take; never the buyer or the address."""
import time

from core import delivery_jobs as J
from services.improvements import Table

ENDED = {"cancelled", "refused", "lapsed", "failed", "received"}
def _now(n): return int(time.time() if n is None else n)


class DeliveryJobs:
    def __init__(s, platform):
        s.p, db = platform, platform.c.store.db
        s.links, s.jobs = Table(db, "dj_links"), Table(db, "dj_jobs")
        platform.c.store.observers.append(s._follow)

    def link(s, m, did, role):
        """LynkOmni's checkers join a checked company to its business account, once; its jobs then go only there."""
        if role not in ("verifier", "verifier_lead"): raise PermissionError("LynkOmni's checkers join a company to its account")
        r = s.p.deliverers.rows.get(did)
        if not r or r["kind"] == "company_rider": raise ValueError("no such company")
        if did in s.links and s.links[did]["m"] != m: raise ValueError("this company is joined to another account")
        s.links.put(did, {"m": m}); return True

    def _tell(s, x, t, **more): s.p.cloud.signal(x["m"], "DeliveryJobMoved", {"job": x["id"], "state": x["state"], **more}, now=t)
    def _put(s, x, state, t, **more):
        x = {**dict(x), **more, "state": state, "changed_at": t}; s.jobs.put(x["id"], x); s._tell(x, t); return x

    def _follow(s, m, type_, payload, ts):
        """The shop's order opens the job when the shop says yes to it, and ends it when the order ends without the company."""
        if type_ not in ("MarketOrderMoved", "MarketOrderReceived"): return
        o = s.p.market.orders.get(payload["order_id"]); c = (o or {}).get("choice") or {}
        if not o or o["way"] != "delivery" or c.get("by") != "matched" or c.get("id") not in s.links: return
        x, t = s.jobs.get(o["code"]), _now(s.p.market._at)
        if x is None:
            if o["step"] == "accepted": s._put({"id": o["code"], "order": o["id"], "shop": o["merchant"], "did": c["id"], "m": s.links[c["id"]]["m"], "rider": None, "arrives_at": None, "reason": None, "made_at": t}, "offered", t)
        elif o["step"] in ENDED and J.REG["steps"][x["state"]]: s._put(x, "delivered" if o["step"] == "received" else "ended", t)

    def _mine(s, m, i):
        x = s.jobs.get(i)
        if not x or x["m"] != m: raise KeyError("there is no such delivery")
        return x

    def view(s, x):
        o = s.p.market.orders[x["order"]]; c = o["choice"]
        return {"id": x["id"], "state": x["state"], "ready": o["step"] in ("ready", "on_the_way", "received"), "shop": s.p.market.shop_name(x["shop"]), "items": len(o["lines"]), "fee_minor": c["fee"], "share_minor": c["share"], "cash_minor": o["total"] if o["pay"] == "cash" else 0,
                "currency": o["currency"], "rider": x["rider"], "arrives_at": x["arrives_at"], "reason": x["reason"], "made_at": x["made_at"], "changed_at": x["changed_at"]}
    def all(s, m): return [s.view(x) for _, x in s.jobs.items() if x["m"] == m]

    def move(s, m, i, b, now=None):
        t, x = _now(now), s._mine(m, i); why = J.problem(x["state"], b, t)
        if why: raise ValueError(J.SAYS[why])
        to, o, k = b["to"], s.p.market.orders[x["order"]], s.p.market; more = {"arrives_at": b["arrives_at"]} if b.get("arrives_at") is not None else {}
        if to in ("taken", "on_the_way") and not s.p.deliverers.may_deliver(x["did"], t): raise ValueError(J.SAYS["checks"])
        if b.get("rider") and to in ("taken", "on_the_way"):
            if not s.p.deliverers.may_ride(x["did"], b["rider"], t): raise ValueError(J.SAYS["rider"])
            more["rider"] = b["rider"]
        if to == "turned_down":
            x = s._put(x, to, t, reason=b["reason"]); s.p.cloud.signal(x["shop"], "DeliveryTurnedDown", {"order_id": x["order"], "reason": b["reason"]}, now=t); return s.view(x)
        if to == "on_the_way":
            if o["step"] == "ready": k.shop_moves(x["shop"], x["order"], "on_the_way", now=t)
            elif o["step"] != "on_the_way": raise ValueError(J.SAYS["not_ready"])
        elif to == "delivered":
            r = k.hand_over(x["shop"], x["order"], b["code"], t)
            if not r["ok"]: raise ValueError(J.SAYS[r["why"]])
            return s.view(s.jobs.get(i))                                                          # the order's own event has already moved the job
        elif to == "failed":
            s.jobs.put(i, {**dict(x), "state": "failed", "reason": b["reason"]})                  # said by the company, so the order's end does not show as somebody else's
            k.shop_moves(x["shop"], x["order"], "failed", b["reason"], t)
        return s.view(s._put(s.jobs.get(i), to, t, **more, **({"reason": b["reason"]} if to == "failed" else {})))

    def tick(s, now=None):
        t = _now(now)
        for i, x in s.jobs.items():
            if not J.REG["steps"][x["state"]] and t - x["changed_at"] > J.REG["keep_days"] * 86400: s.jobs.pop(i)

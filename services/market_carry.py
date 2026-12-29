"""The buyer and whoever brings the order reach each other without a number, in the cloud (LynkMarket options, piece 7), on
core/market_carry.py. Lines live only while the order is on its way."""
import time

from core import market_carry as MC


class MarketCarry:
    def __init__(s, platform): s.p, s.said = platform, {}              # order -> [{by, line, at}]

    def _side(s, oid, who):
        """The buyer of the order, or its shop for whoever brings it (the shop's own rider and the matched deliverer work through it)."""
        o = s.p.market.orders.get(oid); by = None if not o else "buyer" if who == o["buyer"] else "carrier" if who in (o["merchant"], (o["choice"] or {}).get("id")) and o["way"] == "delivery" else None
        if by is None: raise ValueError("unknown order")
        return o, by

    def say(s, oid, who, line, now=None):
        """{said} or {refused}: not_now, full, twice."""
        t = time.time() if now is None else now; o, by = s._side(oid, who); had = s.said.get(oid, [])
        why = MC.line_problem(by, line, o["step"], had)
        if why == "unknown": raise ValueError("unknown line")
        if why: return {"refused": why}
        s.said.setdefault(oid, []).append({"by": by, "line": line, "at": t}); s.p.market._signal(o["merchant"], "CarryLineSaid", {"order_id": oid, "by": by, "n": len(s.said[oid])}, t); return {"said": line}

    def lines(s, oid, who): s._side(oid, who); return [dict(x) for x in s.said.get(oid, [])]
    def ended(s, oid): s.said.pop(oid, None)

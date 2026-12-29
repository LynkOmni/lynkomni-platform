"""What a shop says goes well with an item, in the cloud (LynkMarket options, piece 4), on core/market_helps.py. The shop says it; nothing
is worked out from what people bought."""
from core import market_helps as MH


class MarketHelps:
    def __init__(s, platform): s.p = platform

    def _own(s, m): return [x for x in s.p.market.listings.values() if x["merchant"] == m]

    def set_goes(s, m, item, ids, role="owner"):
        if role not in ("owner", "manager"): raise ValueError("an owner or a manager says what goes together")
        no = MH.goes_problem(s._own(m), item, ids)
        if no: raise ValueError(no)
        x = s.p.market.listings[item]
        for y in s.p.market._same_item(item) if x.get("group") else [x]: y["goes"] = list(ids)       # said once for every size and colour

    def goes(s, item):
        x = s.p.market.listings.get(item)
        return MH.goes(s._own(x["merchant"]), item) if x else []

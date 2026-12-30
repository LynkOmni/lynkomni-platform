"""What LynkQuery takes from the business's own shop in LynkMarket: words that people searched for when they found its items, the reviews
everybody can read there, and items that are out of stock, so nobody is told to advertise them.

Only totals from five people up arrive here, LynkMarket keeps the rest to itself; never who searched, bought or wrote. These are searches that
found this shop, not all searches in LynkMarket."""
from services import query as Q
from services.query_keep import _today, fault, norm

R = Q.REG["shop"]


class MarketDoor:
    """market: services/market.py Market, read only through what it gives a shop or everybody."""
    def __init__(s, market): s.m = market

    def _items(s, owner):
        from core import market as M
        return [i for i, x in s.m.listings.items() if x["merchant"] == owner and M.shown(x)]

    def words(s, owner, now):
        if not s._items(owner): return []
        return [(w["word"], w["visits"]) for w in s.m.figures(owner, now)["words"]]

    def reviews(s, owner):
        """Newest first, only the words."""
        l = sorted((r for i in s._items(owner) for r in s.m.reviews_of(i)), key=lambda r: (-r["at"], r["id"]))
        return [t for t in (" ".join(r["text"].split()) for r in l) if t]

    def out(s, owner, now):
        return sorted({s.m.listings[i]["name"] for i in s._items(owner) if s.m.quote(owner, [{"listing": i, "qty_milli": 1}], "", now=now).get("why") == "out_of_stock"})


class QueryMarket:
    def __init__(s, cloud, shop=None): s.q, s.db, s.shop = cloud, cloud.db, shop

    def _mine(s, owner, site):
        """The shop belongs to the business itself, never to a client whose website it looks after."""
        return s.shop is not None and s.db.execute("select 1 from qy_site where owner=? and site=? and client is null", (owner, site)).fetchone() is not None

    def week(s, owner, now=None):
        """Searches of the last weeks that found this shop, as one more source beside the business's own file and search box."""
        t = Q._now(now)
        if s.shop is None or not s.q.sites(owner): return 0
        l = [(norm(w), n) for w, n in s.shop.words(owner, t) if n >= Q.REG["privacy"]["min_group"] and not fault(w)]
        s.db.execute("delete from qy_fig where owner=? and source='lynkomni_searches'", (owner,))
        s.db.executemany("insert or replace into qy_fig values(?,?,'lynkomni_searches',?,?,'')", [(owner, w, _today(t), n) for w, n in l]); s.db.commit()
        return len(l)

    def reviews(s, owner, role, site):
        if role not in Q.REG["roles"]["research"]: raise PermissionError("not_allowed")
        if not s._mine(owner, site): raise LookupError("not_found")
        return [r[:R["review_letters"]] for r in s.shop.reviews(owner)[:R["reviews"]]]

    def report(s, owner, site, now=None):
        if not s._mine(owner, site): return None
        return {"reviews": len(s.shop.reviews(owner)[:R["reviews"]]), "out": s.shop.out(owner, Q._now(now))[:R["out"]]}

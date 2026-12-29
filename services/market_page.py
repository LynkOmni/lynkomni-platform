"""An item's own page on LynkMarket, in the cloud (LynkMarket options, piece 10), on core/market_page.py. The item itself stays in
services/market.py and its pictures in services/images.py. While two versions take turns, only totals are kept: how often each was
opened and ordered, never by whom."""
import time

from core import market as M
from core import market_page as MG

MAY = ("owner", "manager", "stock_staff")


class MarketPage:
    def __init__(s, platform): s.p, s.pages, s.tests = platform, {}, {}      # listing -> {details, parts}; listing -> the comparison, kept until another starts

    def _mine(s, m, listing, role):
        if role not in MAY: raise PermissionError("an owner, a manager or the person of the stock changes items")
        x = s.p.market.listings.get(listing)
        if not x or x["merchant"] != m or x.get("down"): raise ValueError("unknown listing")
        return x

    def pictures(s, x): return s.p.images.shown(x["merchant"], "product_photo", x["product"] or x["id"])

    def keep(s, m, listing, details, parts, role="owner"):
        """{kept: True} or {why: [[where, why]]}: nothing is kept while anything is wrong."""
        x = s._mine(m, listing, role); why = MG.page_problems(details, parts, s.pictures(x))
        if why: return {"why": why}
        s.pages[listing] = {"details": {k: str(details[k]).strip() for k in MG.R["details"] if str(details.get(k) or "").strip()}, "parts": [{"head": p["head"].strip(), "text": str(p.get("text") or "").strip(), "picture": p.get("picture")} for p in parts]}
        return {"kept": True}

    def draft(s, m, listing, labels, role="owner"):
        """LynkAssist's words for the item, from its own facts only, and what buyers look for that the shop has not said. Nothing is changed."""
        x = s._mine(m, listing, role); d = s.pages.get(listing, {}).get("details", {})
        return {**MG.draft(x["name"], d, labels), "missing": MG.missing(x["category"], d), "label": "suggestion", "kept": False}

    def seen(s, listing, now=None):
        """What a buyer's page shows beside the listing. A picture that was taken down is simply not there."""
        x = s.p.market.listings[listing]; g = s.pages.get(listing) or {"details": {}, "parts": []}; pics = s.pictures(x); v = s._on(listing); name = x["name"]
        if v and MG.turn(v["from"], time.time() if now is None else now) == "b":
            if v["what"] == "name": name = v["name"]
            elif v["picture"] in pics: pics = [v["picture"], *[p for p in pics if p != v["picture"]]]
        return {"name": name, "pictures": pics, "details": g["details"], "parts": [q for q in ({**p, "picture": p["picture"] if p["picture"] in pics else None} for p in g["parts"]) if q["text"] or q["picture"]]}

    # ---- two versions
    def _on(s, listing): v = s.tests.get(listing); return v if v and v["until"] is None else None

    def start(s, m, listing, version, role="owner", now=None):
        x = s._mine(m, listing, role); why = MG.version_problem(version, x["name"], s.pictures(x))
        if why: return {"why": why}
        if s._on(listing): return {"why": "running"}
        s.tests[listing] = {"what": version["what"], "name": " ".join(version["name"].split()) if version["what"] == "name" else None, "picture": version.get("picture") if version["what"] == "picture" else None,
                            "from": time.time() if now is None else now, "until": None, "a": {"seen": 0, "orders": 0}, "b": {"seen": 0, "orders": 0}}
        return {"started": True}

    def result(s, m, listing, role="owner"):
        s._mine(m, listing, role); v = s.tests.get(listing)
        if not v: return None
        few = min(v["a"]["seen"], v["b"]["seen"]) < MG.R["versions"]["visits_least"]
        return {"what": v["what"], "name": v["name"], "picture": v["picture"], "from": v["from"], "until": v["until"], "a": None if few else dict(v["a"]), "b": None if few else dict(v["b"]), **MG.compare(v["a"], v["b"])}

    def stop(s, m, listing, use, role="owner", now=None):
        """The shop decides which one stays: a (as it was) or b. Nothing changes by itself."""
        x = s._mine(m, listing, role); v = s.tests.get(listing)
        if not v or use not in ("a", "b"): raise ValueError("nothing to end")
        if use == "b" and v["what"] == "name": s.p.market.put(m, v["name"], x["category"], x["price"], text=x["text"], ways=x["ways"], unit=x["unit"], on_hand_milli=x["on_hand_milli"], listing=listing, product=x["product"], code=x["code"], now=now)
        if use == "b" and v["what"] == "picture":
            pics = s.pictures(x)
            if v["picture"] in pics: s.p.images.reorder(m, x["product"] or x["id"], [v["picture"], *[p for p in pics if p != v["picture"]]])
        del s.tests[listing]; return use

    def count(s, listing, what, now):
        """One more time opened, or ordered, for the version everybody sees in this hour."""
        v = s._on(listing)
        if v: v[MG.turn(v["from"], now)][what] += 1

    def tick(s, t):
        for v in s.tests.values():
            if v["until"] is None and t >= v["from"] + MG.R["versions"]["days_most"] * M.DAY: v["until"] = t       # it ends by itself and shows the item as it was

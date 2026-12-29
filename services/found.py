"""How people find you, in the cloud (blueprint 97; build table 97.6): counts openings of a Storefront's public pages and what was done
there, only as totals a day, on core/found.py. No event is written, because a visit is not a business fact and nobody may be followed."""
import time
from collections import Counter

from core import found as F


class Found:
    def __init__(s, platform):
        s.p, s.texts = platform, {}                      # texts: the languages a shop says it writes its items in
        s.rows = {}                      # merchant -> Counter of (day, what, way, page, country, lang)

    def opened(s, m, page="", tag=None, referrer="", country="", lang="", agent="", now=None):
        """One opening of the shop ("") or of an item (its id). A robot is not counted; what came with the visit is not kept."""
        if F.is_robot(agent): return False
        s._add(m, "open", F.way(tag, referrer), page, country, lang, now); return True

    def acted(s, m, act, page="", now=None):
        if act not in F.RULES["acts"]: raise ValueError("unknown act")
        s._add(m, act, "", page, "", "", now)

    def _add(s, m, what, way, page, country, lang, now):
        day = int((time.time() if now is None else now) // 86400); c = s.rows.setdefault(m, Counter()); c[(day, what, way, page, country, lang)] += 1

    def tick(s, now):
        """Totals older than keep_days go."""
        first = int(now // 86400) - F.RULES["keep_days"]
        for c in s.rows.values():
            for k in [k for k in c if k[0] < first]: del c[k]

    def forget(s, m): s.rows.pop(m, None); s.texts.pop(m, None)

    def writes(s, m, role, languages):
        """The languages the shop writes its items in, said by the owner or a manager, so the report can say which one is missing."""
        if role not in F.RULES["may"]: raise PermissionError("the owner or a manager says this")
        s.texts[m] = sorted({str(x) for x in languages})

    def report(s, m, role, period="month", now=None):
        if role not in F.RULES["may"]: raise PermissionError("the owner or a manager sees this")
        P, live = s.p.market_pages, s.p.market_pages._live(m); rows = [dict(zip(("day", "what", "way", "page", "country", "lang"), k), n=n) for k, n in s.rows.get(m, {}).items()]
        facts = {"languages": s.texts.get(m, []), "search_on": P._on(m, "search"), "no_picture": sum("picture" in P.lacks(x) for x in live)}
        return F.report(rows, s.p.billing.tier(m, "lynkgrow"), period, int((time.time() if now is None else now) // 86400), facts)

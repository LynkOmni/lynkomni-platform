"""A Storefront's public side for people, search engines and AI readers (blueprint 110.9 and 97.6; section 7), on services/market.py.

- Everything here is the seller's own choice and starts off: being found in search, the product feed, and AI readers.
- One item has one main address, on the seller's own domain while its record is found. An old one moves once; an item no longer sold, and
  every address of a deleted Storefront, answers gone; the handle is never given to anyone else.
- A category page of LynkMarket joins search only from five live items.
- The feed and the page data say only what the page shows: the name, the price, whether it can be had now, reviews that were written."""
import json
import secrets
from xml.sax.saxutils import escape

from core import market as M
from providers.connect import major_string

HOST, LEAST = "shop.lynkomni.com", 5
SWITCHES = ("search", "feed", "ai")
FULL = ("picture", "text", "code")                 # what a complete item has besides its name and price: easier to find, never required
OVER = ("received", "refused", "cancelled", "lapsed", "failed", "payment_failed")
MAY = ("owner", "manager")
# The names AI readers give themselves in a robots file, as they publish them.
AI_READERS = ("Amazonbot", "Applebot-Extended", "Bytespider", "CCBot", "ChatGPT-User", "ClaudeBot", "Google-Extended", "GPTBot", "Meta-ExternalAgent", "PerplexityBot")


class MarketPages:
    def __init__(s, platform, media=None):
        s.p, s.k, s.media = platform, platform.market, media or (lambda picture_id: None)      # media: a checked picture's public address, once pictures have a host (later item picture_storage)
        s.on, s.deleted, s.links = {}, {}, {}                      # links: shop -> [{id, name, url, days: {day: how often it was opened}}]

    # ---- the seller's choices
    def switch(s, m, role, name, on, now=None):
        if role not in MAY: raise PermissionError("the owner or a manager decides this")
        if name not in SWITCHES: raise ValueError("unknown choice")
        if m in s.deleted: raise ValueError("deleted")
        now_on = s.on.setdefault(m, dict.fromkeys(SWITCHES, False))
        if now_on[name] != bool(on): now_on[name] = bool(on); s.p.cloud.signal(m, "ShopPublicSet", {"choice": name, "on": bool(on), "role": role}, now=now)
        return dict(now_on)

    def view(s, m, role):
        """What the seller's screen shows: the address buyers see, the three choices and which live items could say more."""
        if role not in MAY: raise PermissionError("the owner or a manager decides this")
        live = sorted(s._live(m), key=lambda x: (x["name"], x["id"])); lacks = [(x, s.lacks(x)) for x in live]
        return {"address": s.home(m), "on": {n: s._on(m, n) for n in SWITCHES}, "in_search": s.indexed(m), "feed": s.home(m).rstrip("/") + "/feed.xml" if s._on(m, "feed") else None,
                "live": len(live), "complete": sum(not l for _, l in lacks), "lacks": [{"listing": x["id"], "name": x["name"], "lacks": l} for x, l in lacks if l],
                "waiting": s._open(m)}

    def lacks(s, x):
        has = {"picture": bool(s.p.images.shown(x["merchant"], "product_photo", x["product"] or x["id"])), "text": bool(x["text"]), "code": bool(x.get("code"))}
        return [k for k in FULL if not has[k]]

    def _open(s, m):
        """What buyers still wait for: orders, problems not settled and returns on their way."""
        mine = lambda rows, over: sum(x["merchant"] == m and x["step"] not in over for x in rows.values()); ends = lambda k: [a for a, b in M.MARKET[k]["steps"].items() if not b]
        return mine(s.k.orders, OVER) + mine(s.k.problems, ends("problems")) + mine(s.k.returns, ends("returns"))

    def _on(s, m, name): return s.on.get(m, {}).get(name, False) and m not in s.deleted

    def delete(s, m, role, person, stepup_token, now=None):
        """Deletes the Storefront for good, after the step-up card. Refused while a buyer still waits for something."""
        if role != "owner": raise PermissionError("only the owner deletes the Storefront")
        if m in s.deleted: return
        if s._open(m): raise ValueError("buyers_wait")
        if not s.p.account.ways.step_up_valid(stepup_token, "storefront_delete", now=now, person=person): raise PermissionError("step_up")
        s.k.close(m, now)
        s.deleted[m] = s._handle(m); s.p.cloud.signal(m, "StorefrontDeleted", {"role": role}, now=now)

    # ---- the links page (catalog/market.v1.json links)
    def add_link(s, m, role, name, address, now=None):
        """The owner or a manager puts one of the shop's own links on its page: {"link": id} or {"why": full, name or address}."""
        if role not in MAY: raise PermissionError("the owner or a manager decides this")
        if m in s.deleted: raise ValueError("deleted")
        held = s.links.setdefault(m, []); why = M.link_problem([x["name"] for x in held], name, address)
        if why: return {"why": why}
        x = {"id": secrets.token_hex(4), "name": str(name).strip(), "url": M.link_address(address), "days": {}}; held.append(x)
        s.p.cloud.signal(m, "ShopLinksChanged", {"change": "added", "links": len(held), "role": role}, now=now); return {"link": x["id"]}

    def drop_link(s, m, role, link, now=None):
        if role not in MAY: raise PermissionError("the owner or a manager decides this")
        held = s.links.get(m, []); left = [x for x in held if x["id"] != link]
        if len(left) < len(held): s.links[m] = left; s.p.cloud.signal(m, "ShopLinksChanged", {"change": "removed", "links": len(left), "role": role}, now=now)

    def links_page(s, handle):
        """What anybody sees at /(username)/links, from A to Z; None when there is no such shop."""
        m = s._merchant(handle)
        if not m or m in s.deleted: return None
        return {"name": s.k._biz(m)["name"], "handle": handle, "links": [{k: x[k] for k in ("id", "name", "url")} for x in sorted(s.links.get(m, []), key=lambda x: x["name"].casefold())]}

    def link_opened(s, handle, link, now):
        """One more opening of a link: a number for the day and nothing about who."""
        for x in s.links.get(s._merchant(handle), []):
            if x["id"] == link: d = now // 86400; x["days"][d] = x["days"].get(d, 0) + 1; x["days"] = {k: n for k, n in x["days"].items() if k > d - M.LINKS["days"]}

    def link_figures(s, m, role, now):
        """How often each link was opened lately; None while it is fewer than `least`."""
        if role not in MAY: raise PermissionError("the owner or a manager sees this")
        first = now // 86400 - M.LINKS["days"]; total = lambda x: sum(n for d, n in x["days"].items() if d > first)
        return {x["id"]: n if (n := total(x)) >= M.LINKS["least"] else None for x in s.links.get(m, [])}

    # ---- addresses
    def _handle(s, m): return s.p.business.db.execute("select username from biz where lynkoid=?", (m,)).fetchone()[0]
    def _merchant(s, handle):
        r = s.p.business.db.execute("select lynkoid from biz where username=?", (handle,)).fetchone(); return r[0] if r else None

    def main(s, listing):
        """The one main address of an item: the seller's own domain while it is on, without the handle there."""
        x = s.k.listings[listing]; path = s.k.address(listing); own = s.p.domains.host(x["merchant"], "shop")
        return f"https://{own}/{path.split('/', 2)[2]}" if own else f"https://{HOST}{path}"

    def home(s, m):
        own = s.p.domains.host(m, "shop"); return f"https://{own}/" if own else f"https://{HOST}/{s._handle(m)}"

    def answer(s, path, host=HOST):
        """What an address answers: {status 200, listing | shop | feed}, {status 301, to}, {status 410} or {status 404}."""
        parts = [p for p in str(path).split("?")[0].split("#")[0].strip("/").split("/") if p]
        if host != HOST:
            m = next((k[0] for k, x in s.p.domains.rows.items() if k[1] == "shop" and x["host"] == host and x["on"]), None)
            if not m: return {"status": 404}
            parts = [s._handle(m), *parts]
        m = s._merchant(parts[0]) if parts else None
        if m in s.deleted: return {"status": 410}
        if not m: return {"status": 404}
        own = s.p.domains.host(m, "shop")
        if own and host == HOST: return {"status": 301, "to": f"https://{own}/" + "/".join(parts[1:])}          # one main address, never two
        if len(parts) == 1: return {"status": 200, "shop": m}
        if parts[1:] == ["links"]: return {"status": 200, "links": m}
        if parts[1:] == ["feed.xml"]: return {"status": 200, "feed": m} if s._on(m, "feed") else {"status": 404}
        got = s.k.at_address("/" + "/".join(parts))
        if not got: return {"status": 404}
        if "gone" in got: return {"status": 410}
        return {"status": 301, "to": s.main(s.k.at_address(got["moved"])["listing"])} if "moved" in got else {"status": 200, "listing": got["listing"]}

    # ---- search engines and AI readers
    def _live(s, m=None): return [x for x in s.k.listings.values() if M.shown(x) and (m is None or x["merchant"] == m)]

    def indexed(s, m=None, category=None):
        """May this page be in search? A shop's by its own choice, once it has something to show; a category's from five live items of shops
        that chose to be found."""
        if m: return s._on(m, "search") and bool(s._live(m))
        return sum(x["category"] == category and s._on(x["merchant"], "search") for x in s._live()) >= LEAST

    def sitemap(s):
        """The main addresses that may be in search, sorted."""
        out = []
        for m in s.on:
            if s.indexed(m): out += [s.home(m), *(s.main(x["id"]) for x in s._live(m))]
        return sorted(out + [f"https://{HOST}/explore/{c.replace('_', '-')}" for c in {x["category"] for x in s._live()} if s.indexed(category=c)])

    def robots(s):
        """AI readers are kept out of every Storefront that did not let them in."""
        lines = [f"User-agent: {a}" for a in AI_READERS] + ["Disallow: /"] + [f"Allow: /{h}" for h in sorted(s._handle(m) for m in s.on if s._on(m, "ai"))]
        return "\n".join(["User-agent: *", "Allow: /", "Disallow: /track/", "", *lines, "", f"Sitemap: https://{HOST}/sitemap.xml"]) + "\n"

    def page_data(s, listing):
        """Structured data for an item's page: what the page shows and nothing more. Stars only where people wrote reviews."""
        x = s.k.listings[listing]; url = s.main(listing); pics = [u for u in (s.media(i) for i in s.p.images.shown(x["merchant"], "product_photo", x["product"] or x["id"])) if u]
        d = {"@context": "https://schema.org", "@type": "Product", "name": x["name"], "url": url, "sku": x["id"],
             "offers": {"@type": "Offer", "url": url, "price": major_string(x["price"], x["currency"]), "priceCurrency": x["currency"], "availability": "https://schema.org/InStock" if x["in_stock"] else "https://schema.org/OutOfStock", "seller": {"@type": "Organization", "name": s.k._biz(x["merchant"])["name"]}}}
        if x["text"]: d["description"] = x["text"]
        if x.get("code"): d["gtin"] = x["code"]
        if pics: d["image"] = pics
        n = x.get("reviews", 0)
        if n: tenth = (20 * x["stars_sum"] + n) // (2 * n); d["aggregateRating"] = {"@type": "AggregateRating", "ratingValue": f"{tenth // 10}.{tenth % 10}", "reviewCount": n}
        return json.dumps(d, ensure_ascii=False).replace("<", "\\u003c")

    def shop_data(s, m):
        """Structured data for the shop's own page: its name, its page, what it sells and, when the shop shows where it is, the place."""
        p = (s.k.shops.get(m) or {}).get("place"); six = lambda n: f"{'-' if n < 0 else ''}{abs(n) // 1_000_000}.{abs(n) % 1_000_000:06d}"
        d = {"@context": "https://schema.org", "@type": "Store" if p else "OnlineStore", "name": s.k._biz(m)["name"], "url": s.home(m), "currenciesAccepted": s.k._biz(m)["currency"]}
        if p: d["geo"] = {"@type": "GeoCoordinates", "latitude": six(p[0]), "longitude": six(p[1])}
        logo = next((u for u in (s.media(i) for i in s.p.images.shown(m, "logo", m)) if u), None)
        if logo: d["logo"] = d["image"] = logo
        return json.dumps(d, ensure_ascii=False).replace("<", "\\u003c")

    def feed(s, m):
        """The product feed other sales channels read, in the open RSS form with the usual product fields; None while it is off."""
        if not s._on(m, "feed"): return None
        e = lambda k, v: f"<{k}>{escape(str(v))}</{k}>"
        items = "".join("<item>" + e("g:id", x["id"]) + e("g:title", x["name"]) + (e("g:description", x["text"]) if x["text"] else "") + e("g:link", s.main(x["id"])) + e("g:price", f"{major_string(x['price'], x['currency'])} {x['currency']}")
                        + e("g:availability", "in_stock" if x["in_stock"] else "out_of_stock") + (e("g:condition", x["condition"]) if x.get("condition") else "") + (e("g:gtin", x["code"]) if x.get("code") else e("g:identifier_exists", "no")) + "</item>" for x in sorted(s._live(m), key=lambda x: x["id"]))
        return f'<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0" xmlns:g="http://base.google.com/ns/1.0"><channel>{e("title", s.k._biz(m)["name"])}{e("link", s.home(m))}{items}</channel></rss>\n'

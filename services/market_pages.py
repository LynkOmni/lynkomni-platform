"""A Storefront's public side for people, search engines and AI readers (blueprint 110.9 and 97.6; section 7), on services/market.py.

- Everything here is the seller's own choice and starts off: being found in search, the product feed, and AI readers.
- One item has one main address, on the seller's own domain while its record is found. An old one moves once; an item no longer sold, and
  every address of a deleted Storefront, answers gone; the handle is never given to anyone else.
- A category page of LynkMarket joins search only from five live items.
- The feed and the page data say only what the page shows: the name, the price, whether it can be had now, reviews that were written."""
import json
from xml.sax.saxutils import escape

from core import market as M
from providers.connect import major_string

HOST, LEAST = "shop.lynkomni.com", 5
SWITCHES = ("search", "feed", "ai")
MAY = ("owner", "manager")
# The names AI readers give themselves in a robots file, as they publish them.
AI_READERS = ("Amazonbot", "Applebot-Extended", "Bytespider", "CCBot", "ChatGPT-User", "ClaudeBot", "Google-Extended", "GPTBot", "Meta-ExternalAgent", "PerplexityBot")


class MarketPages:
    def __init__(s, platform, media=None):
        s.p, s.k, s.media = platform, platform.market, media or (lambda picture_id: None)      # media: a checked picture's public address, once pictures have a host (later item picture_storage)
        s.on, s.deleted = {}, {}

    # ---- the seller's choices
    def switch(s, m, role, name, on):
        if role not in MAY: raise PermissionError("the owner or a manager decides this")
        if name not in SWITCHES: raise ValueError("unknown choice")
        s.on.setdefault(m, dict.fromkeys(SWITCHES, False))[name] = bool(on); return dict(s.on[m])

    def _on(s, m, name): return s.on.get(m, {}).get(name, False) and m not in s.deleted

    def delete(s, m, role, now=None):
        """Deletes the Storefront for good. Refused while an order is open: buyers get what they paid for first."""
        if role != "owner": raise PermissionError("only the owner deletes the Storefront")
        if any(o["merchant"] == m and o["step"] not in ("received", "refused", "cancelled", "lapsed", "failed", "payment_failed") for o in s.k.orders.values()): raise ValueError("open_orders")
        for x in s.k.listings.values():
            if x["merchant"] == m: x["live"] = False
        s.deleted[m] = s._handle(m)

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

    def feed(s, m):
        """The product feed other sales channels read, in the open RSS form with the usual product fields; None while it is off."""
        if not s._on(m, "feed"): return None
        e = lambda k, v: f"<{k}>{escape(str(v))}</{k}>"
        items = "".join("<item>" + e("g:id", x["id"]) + e("g:title", x["name"]) + (e("g:description", x["text"]) if x["text"] else "") + e("g:link", s.main(x["id"])) + e("g:price", f"{major_string(x['price'], x['currency'])} {x['currency']}")
                        + e("g:availability", "in_stock" if x["in_stock"] else "out_of_stock") + (e("g:condition", x["condition"]) if x.get("condition") else "") + (e("g:gtin", x["code"]) if x.get("code") else e("g:identifier_exists", "no")) + "</item>" for x in sorted(s._live(m), key=lambda x: x["id"]))
        return f'<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0" xmlns:g="http://base.google.com/ns/1.0"><channel>{e("title", s.k._biz(m)["name"])}{e("link", s.home(m))}{items}</channel></rss>\n'

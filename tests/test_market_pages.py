"""A Storefront's public side (blueprint 110.9 and 97.6; section 7): one main address, gone for good, the feed, search and AI readers."""
import json
import os
import unittest
import uuid
from xml.etree import ElementTree
from unittest import mock

T0 = 1_800_000_000


class Pages(unittest.TestCase):
    def setUp(self):
        os.environ["LYNK_MODE"] = "sandbox"; self.addCleanup(lambda: os.environ.pop("LYNK_MODE", None))
        from services.platform import Platform
        self.p = Platform(); self.k, self.g = self.p.market, self.p.market_pages; self.p.domains.may = lambda m: True
        self.m = self.shop("mamas.kitchen"); self.a = self.k.put(self.m, "Café crème & co <1 kg>", "pantry", 1250, "Fresh & strong", on_hand_milli=3000, now=T0)

    def shop(self, handle, cur="USD"):
        m = str(uuid.uuid4()); self.p.business.create(m, "Mama's Kitchen", "shop", "XX", cur, now=T0); self.p.business.db.execute("update biz set username=? where lynkoid=?", (handle, m)); return m

    def test_everything_starts_off_and_only_the_owner_or_a_manager_decides(self):
        self.assertFalse(self.g.indexed(self.m)); self.assertIsNone(self.g.feed(self.m)); self.assertEqual(self.g.sitemap(), []); self.assertEqual(self.g.answer("/mamas.kitchen/feed.xml"), {"status": 404})
        with self.assertRaises(PermissionError): self.g.switch(self.m, "cashier", "feed", True)
        with self.assertRaises(ValueError): self.g.switch(self.m, "owner", "ads", True)

    def test_an_item_has_one_main_address(self):
        path = self.k.address(self.a); self.assertEqual(self.g.answer(path), {"status": 200, "listing": self.a}); self.assertEqual(self.g.main(self.a), "https://shop.lynkomni.com" + path)
        old = path.replace("cafe", "coffee"); self.assertEqual(self.g.answer(old), {"status": 301, "to": self.g.main(self.a)}); self.assertEqual(self.g.answer("/mamas.kitchen/pantry/nothing-LOLST-0000-0000-0000")["status"], 404)
        self.k.take_down(self.m, self.a); self.assertEqual(self.g.answer(path), {"status": 410})

    def test_the_seller_s_own_domain_becomes_the_main_address_and_never_a_second_one(self):
        r = self.p.domains.ask(self.m, "shop", "www.mamas.example"); self.assertEqual(r["name"], "_lynkomni-shop.www.mamas.example"); self.assertIn("shop.lynkomni.com", self.g.main(self.a))
        self.assertTrue(self.p.domains.check(self.m, "shop", [r["value"]])); path = self.k.address(self.a); mine = path.split("/", 2)[2]
        self.assertEqual(self.g.main(self.a), "https://www.mamas.example/" + mine); self.assertEqual(self.g.answer(path), {"status": 301, "to": "https://www.mamas.example/" + mine})
        self.assertEqual(self.g.answer("/" + mine, "www.mamas.example"), {"status": 200, "listing": self.a}); self.assertEqual(self.g.answer("/", "www.other.example"), {"status": 404})
        with self.assertRaises(ValueError): self.p.domains.ask(self.m, "pay", "www.mamas.example")                      # one domain, one use
        self.p.domains.check(self.m, "shop", []); self.assertEqual(self.g.answer(path)["status"], 200)                    # the record is gone: back to LynkOmni's address

    def test_a_deleted_storefront_is_gone_for_good_but_not_while_a_buyer_waits(self):
        o = self.k.order("ana", self.m, [{"listing": self.a, "qty_milli": 1000}], "pickup", "cash", 1250, "k1", now=T0)["order"]; end = lambda role="owner", tok="ok": self.g.delete(self.m, role, "mama", tok, now=T0)
        ok = lambda tok, act, now=None, person=None: (tok, act, person) == ("ok", "storefront_delete", "mama")
        with mock.patch.object(self.p.account.ways, "step_up_valid", ok):
            with self.assertRaises(PermissionError): end("manager")
            self.assertEqual(self.g.view(self.m, "owner")["waiting"], 1)
            with self.assertRaises(ValueError) as e: end()
            self.assertEqual(str(e.exception), "buyers_wait"); self.k.shop_moves(self.m, o, "refused", reason="closed", now=T0)
            for n in ("search", "feed", "ai"): self.g.switch(self.m, "owner", n, True)
            path = self.k.address(self.a)
            with self.assertRaises(PermissionError) as e: end(tok=None)
            self.assertEqual((str(e.exception), self.g.answer(path)["status"]), ("step_up", 200)); end(); end()                # asking twice changes nothing
        for x in ("/mamas.kitchen", path, "/mamas.kitchen/feed.xml", "/mamas.kitchen/anything/else"): self.assertEqual(self.g.answer(x), {"status": 410})
        self.assertEqual((self.g.sitemap(), self.g.feed(self.m)), ([], None)); self.assertNotIn("mamas.kitchen", self.g.robots())
        with self.assertRaises(ValueError): self.k.put(self.m, "New", "pantry", 100, now=T0)
        with self.assertRaises(ValueError): self.g.switch(self.m, "owner", "search", True)
        self.assertEqual(sum(e["type"] == "StorefrontDeleted" for e in self.events()), 1)

    def test_a_deleted_storefront_ends_its_regular_orders(self):
        self.k.set_shop(self.m, regular_off_bps=500); r = self.k.start_regular("ana", self.m, [{"listing": self.a, "qty_milli": 1000}], "pickup", "cash", "week", T0 // 86400 + 7, 5000, now=T0); self.assertIn("regular", r)
        with mock.patch.object(self.p.account.ways, "step_up_valid", lambda *a, **k: True): self.g.delete(self.m, "owner", "mama", "ok", now=T0)
        self.assertEqual(self.k.regular[r["regular"]]["state"], "stopped")

    def events(self): return [e for e in self.p.c.store.since(self.m)]

    def test_the_screen_says_what_is_on_and_which_items_could_say_more(self):
        self.k.put(self.m, "Bread", "pantry", 100, now=T0); v = self.g.view(self.m, "manager")
        self.assertEqual((v["address"], v["on"], v["in_search"], v["feed"], v["live"], v["complete"]), ("https://shop.lynkomni.com/mamas.kitchen", {"search": False, "feed": False, "ai": False}, False, None, 2, 0))
        self.assertEqual([(x["name"], x["lacks"]) for x in v["lacks"]], [("Bread", ["picture", "text", "code"]), ("Café crème & co <1 kg>", ["picture", "code"])])
        self.g.switch(self.m, "manager", "feed", True, now=T0); self.g.switch(self.m, "manager", "feed", True, now=T0); self.assertEqual(self.g.view(self.m, "owner")["feed"], "https://shop.lynkomni.com/mamas.kitchen/feed.xml")
        self.assertEqual([e["payload"] for e in self.events() if e["type"] == "ShopPublicSet"], [{"choice": "feed", "on": True, "role": "manager"}])       # written once, and only what changed
        with self.assertRaises(PermissionError): self.g.view(self.m, "cashier")

    def test_the_links_page_holds_the_shop_s_own_links_and_counts_without_anybody(self):
        g, m = self.g, self.m
        with self.assertRaises(PermissionError): g.add_link(m, "cashier", "Our blog", "blog.example")
        b = g.add_link(m, "manager", " Our blog ", "blog.example/a", now=T0)["link"]; a = g.add_link(m, "owner", "Around town", "https://town.example", now=T0)["link"]
        self.assertEqual([g.add_link(m, "owner", n, u, now=T0) for n, u in (("our blog", "https://x.example"), ("Bank", "https://lynkornni.com/pay"), ("Mine", "https://account.lynkomni.com/orders"))], [{"why": "name"}, {"why": "address"}, {"why": "address"}])
        page = g.links_page("mamas.kitchen"); self.assertEqual([(x["name"], x["url"]) for x in page["links"]], [("Around town", "https://town.example"), ("Our blog", "https://blog.example/a")]); self.assertNotIn("days", str(page))
        self.assertEqual(g.answer("/mamas.kitchen/links"), {"status": 200, "links": m}); self.assertIsNone(g.links_page("nobody"))
        for i in range(5): g.link_opened("mamas.kitchen", b, T0 + i)
        g.link_opened("mamas.kitchen", a, T0); g.link_opened("mamas.kitchen", "none", T0)
        self.assertEqual(g.link_figures(m, "owner", T0), {b: 5, a: None}); self.assertEqual(g.link_figures(m, "owner", T0 + 30 * 86400), {b: None, a: None})
        g.drop_link(m, "owner", a, now=T0); g.drop_link(m, "owner", a, now=T0)
        said = [e["payload"] for e in self.events() if e["type"] == "ShopLinksChanged"]; self.assertEqual(said, [{"change": "added", "links": 1, "role": "manager"}, {"change": "added", "links": 2, "role": "owner"}, {"change": "removed", "links": 1, "role": "owner"}])

    def test_the_feed_says_what_the_page_says(self):
        self.g.switch(self.m, "manager", "feed", True); b = self.k.put(self.m, "Bread", "pantry", 5, on_hand_milli=0, now=T0); ns = {"g": "http://base.google.com/ns/1.0"}
        rows = {i.find("g:id", ns).text: i for i in ElementTree.fromstring(self.g.feed(self.m).split("\n", 1)[1]).iter("item")}
        self.assertEqual((rows[self.a].find("g:title", ns).text, rows[self.a].find("g:price", ns).text, rows[self.a].find("g:availability", ns).text), ("Café crème & co <1 kg>", "12.50 USD", "in_stock"))
        self.assertEqual((rows[b].find("g:price", ns).text, rows[b].find("g:availability", ns).text), ("0.05 USD", "out_of_stock")); self.assertIsNone(rows[b].find("g:condition", ns))      # not known: not said
        self.assertEqual(rows[self.a].find("g:link", ns).text, self.g.main(self.a))

    def test_a_currency_without_cents_shows_none(self):
        m = self.shop("kigali.shop", "RWF"); i = self.k.put(m, "Tea", "pantry", 1500, now=T0); self.assertEqual(json.loads(self.g.page_data(i))["offers"]["price"], "1500")

    def test_page_data_cannot_break_out_and_never_invents_stars(self):
        d = self.g.page_data(self.a); self.assertNotIn("<", d); x = json.loads(d); self.assertEqual((x["name"], x["offers"]["price"]), ("Café crème & co <1 kg>", "12.50")); self.assertNotIn("aggregateRating", x); self.assertNotIn("image", x)
        self.k.listings[self.a].update(stars_sum=14, reviews=3); self.assertEqual(json.loads(self.g.page_data(self.a))["aggregateRating"]["ratingValue"], "4.7")          # 14 / 3 = 4.67

    def test_a_category_joins_search_from_five_items_of_shops_that_chose_it(self):
        self.g.switch(self.m, "owner", "search", True)
        for n in range(3): self.k.put(self.m, f"Item {n}", "pantry", 100, now=T0)
        other = self.shop("quiet.shop"); self.k.put(other, "Hidden", "pantry", 100, now=T0); self.assertFalse(self.g.indexed(category="pantry"))      # 4 of ours; the fifth shop did not choose search
        self.k.put(self.m, "Item 4", "pantry", 100, now=T0); self.assertTrue(self.g.indexed(category="pantry")); urls = self.g.sitemap()
        self.assertEqual(len(urls), 1 + 5 + 1); self.assertIn("https://shop.lynkomni.com/explore/pantry", urls); self.assertFalse(any("quiet" in u for u in urls))

    def test_ai_readers_are_kept_out_unless_the_seller_lets_them_in(self):
        self.assertNotIn("Allow: /mamas.kitchen", self.g.robots()); self.g.switch(self.m, "owner", "ai", True); r = self.g.robots(); i = r.index("User-agent: Amazonbot"); self.assertIn("Disallow: /\nAllow: /mamas.kitchen", r[i:]); self.assertIn("User-agent: *\nAllow: /", r)


if __name__ == "__main__": unittest.main()

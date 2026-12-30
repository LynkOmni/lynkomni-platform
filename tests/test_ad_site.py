"""Orders on a business's own website (ADS piece 6; improvement 183). ADS-46: refused consent, returns and two devices, with the real file run for every
visitor in a browser of its own (tests/ad_site_play.mjs). Every figure is worked out by hand below."""
import json, os, subprocess

from core import ad_choices as C
from services.ad_site import R, host
from tests.test_ad_automations import World as Base
from tests.test_ad_who import PHOTO

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); SHOP = "https://bakery.example"; DAY = 20_000


def play(visits): return json.loads(subprocess.run(["node", os.path.join(ROOT, "tests", "ad_site_play.mjs")], input=json.dumps(visits), capture_output=True, text=True, check=True).stdout)


class Site(Base):
    def setUp(self):
        super().setUp(); self.now = DAY * 86400; self.s = self.x.site; self.s.clock = lambda: self.now
        self.i, bad, _ = self.x.campaign("una", {"name": "Bread", "goal": "sales", "total": 60_000, "start": 100, "end": 106, "groups": [{"formats": ["meta_feed", "google_search"], "weight": 1, "hours": [], "who": {"countries": ["RW"]}}]}, PHOTO, link=SHOP + "/", today=100)
        self.assertEqual(bad, []); self.code, why = self.s.add("una", "https://www.Bakery.example/shop"); self.assertEqual(why, "")
    def hear(self, out, many=False):
        said = []
        for n, (origin, to, body) in enumerate(out["sent"]):
            if n % 500 == 0: self.now += 60                                                                                    # not all in one minute
            self.assertEqual(to, R["to"]); said.append(self.s.page(origin, body))
        return said
    def got(self): o = [v for k, v in self.x.orders["m1"].items() if k.startswith("site:")]; return o, [v for v in o if v["code"] == f"{self.i}.meta"]

    def test_ads_46(self):
        """300 orders of $10.00. By hand:
        100 came by the ad on Facebook, said yes and ordered there: 100 for the ad. 20 of them opened the last page again, and 10 opened it in another browser.
        60 refused and 40 never answered: nothing is sent, so 100 orders are not heard from the page.
        50 said yes on the phone, where the ad was, and ordered at a computer: 50 orders without an ad. 30 came without any ad: 30.
        20 ordered 31 days after the ad: 20 without an ad. From the page: 100 + 50 + 30 + 20 = 200 orders, 100 for the ad.
        Then the shop's own server speaks: all 300 orders, 12 of the ad's come back whole and 8 in part ($6.00 stays): 88 for the ad, 80 x $10.00 + 8 x $6.00 = $848.00."""
        ad, site = f"{SHOP}/?ad={self.i}.meta", self.code; v = []; yes = ["yes", None]; order = lambda n: ["order", {"id": str(n), "value": 1_000, "currency": "USD"}]  # noqa: E731
        for n in range(100): v += [[f"a{n}", ad, DAY, site, [yes]], [f"a{n}", f"{SHOP}/thanks", DAY + n % 29, site, [order(n)]]]
        for n in range(20): v.append([f"a{n}", f"{SHOP}/thanks", DAY + 29, site, [order(n)]])
        for n in range(30, 40): v.append([f"other{n}", f"{SHOP}/thanks", DAY, site, [yes, order(n)]])
        for n in range(100, 160): v.append([f"b{n}", ad, DAY, site, [["no", None], order(n)]])
        for n in range(160, 200): v.append([f"c{n}", ad, DAY, site, [order(n)]])
        for n in range(200, 250): v += [[f"phone{n}", ad, DAY, site, [yes]], [f"computer{n}", SHOP, DAY, site, [yes, order(n)]]]
        for n in range(250, 280): v.append([f"d{n}", SHOP, DAY, site, [yes, order(n)]])
        for n in range(280, 300): v += [[f"e{n}", ad, DAY, site, [yes]], [f"e{n}", SHOP, DAY + 31, site, [order(n)]]]
        out = play(v); self.assertEqual(len(out["sent"]), 210); self.assertEqual(set(self.hear(out)), {""})                         # 200, and 10 from the other browser
        every, mine = self.got(); self.assertEqual((len(every), len(mine)), (200, 100)); self.x.look(self.i); self.assertEqual(self.x.truth("una", self.i)["platforms"]["meta"]["counted"], 100)
        for d, k in out["kept"].items(): self.assertEqual(k == {}, d[0] in "bc" and d[1].isdigit(), d)                                 # who refused or never answered keeps nothing
        for _, _, b in out["sent"]: self.assertEqual(set(json.loads(b)), {"site", "id", "ad", "yes", "value", "currency"})
        for o in every: self.assertEqual(set(o), {"kind", "id", "code", "state", "value"}); self.assertNotIn(o["id"].split(":")[1], map(str, range(300)))         # nobody's number, device or name
        key = self.s.connect("una", self.code); tell = lambda n, **m: self.s.server(key, json.dumps({"id": str(n), "value": 1_000, "currency": "USD", **m}))  # noqa: E731
        self.now += 60; self.assertEqual({tell(n) for n in range(300)}, {""}); self.assertEqual({tell(n, state="returned") for n in range(12)}, {""}); self.assertEqual({tell(n, value=600) for n in range(12, 20)}, {""}); self.assertEqual(tell(0), "")      # an old call, late
        every, mine = self.got(); good = [o for o in mine if o["state"] == "confirmed"]; self.assertEqual((len(every), len(mine), len(good), sum(o["value"] for o in good)), (300, 100, 88, 84_800)); self.assertEqual(self.x.truth("una", self.i)["platforms"]["meta"]["counted"], 88)
        self.assertEqual(self.x.kinds("una", self.i)["sale"], 88)

    def test_the_server_decides_once_it_is_there(self):
        key = self.s.connect("una", self.code); page = lambda n: self.s.page(SHOP, json.dumps({"site": self.code, "id": n, "yes": True, "ad": f"{self.i}.meta"}))  # noqa: E731
        self.assertEqual(page("7"), ""); self.assertEqual(self.got()[0][0]["state"], "waiting"); self.assertEqual(self.x.kinds("una", self.i)["sale"], 0)
        self.s.server(key, json.dumps({"id": "7"})); self.assertEqual((self.got()[1][0]["state"], self.x.kinds("una", self.i)["sale"]), ("confirmed", 1))                          # the ad's code came with the page's yes
        self.s.server(key, json.dumps({"id": "8", "ad": f"{self.i}.meta"})); self.assertEqual(len(self.got()[1]), 1)                                                          # no yes: the order counts, without an ad
        new = self.s.connect("una", self.code); self.assertEqual((self.s.server(key, '{"id": "9"}'), self.s.server(new, '{"id": "9"}')), ("key", "")); self.assertNotIn(new, repr(vars(self.s)))
        self.s.disconnect("una", self.code); self.assertEqual(self.s.server(new, '{"id": "9"}'), "key"); self.s.server("", "{}")

    def test_what_is_refused(self):
        ok = {"site": self.code, "id": "1", "yes": True, "ad": f"{self.i}.meta"}; say = lambda origin=SHOP, **m: self.s.page(origin, json.dumps({**ok, **m}))  # noqa: E731
        self.assertEqual([say(yes=False), say(yes="true"), say("https://bakery.example.evil.example"), say(None), say(site="web_x"), say(id=""), say(id=5), say(id="x" * 81), self.s.page(SHOP, "[]"), self.s.page(SHOP, "{" * 3_000), self.s.page(SHOP, None)], ["yes", "yes", "origin", "origin", "site"] + ["form"] * 6)
        self.assertNotIn("m1", self.x.orders); self.assertEqual(say("https://www.bakery.example"), "")
        self.assertEqual(say(id="2", ad="no-such-ad"), ""); self.assertEqual(say(id="3", ad=f"{self.i}.tiktok"), ""); self.assertEqual(len(self.got()[1]), 1)                    # an ad that is not this business's is no ad
        say(id="4", value=4500, currency="RWF"); say(id="5", value=4500, currency="ZZZ"); say(id="6", value=1.5, currency="USD"); say(id="7", value=-1, currency="USD"); self.assertEqual([("value" in o) for o in self.got()[0]], [False, False, False, True, False, False, False])      # no rate, no value: never a guess
        self.assertEqual([say(id=f"n{n}") for n in range(R["a_minute"])].count("many"), 7); self.now += 60; self.assertEqual(say(id="later"), "")

    def test_websites_and_who_may(self):
        self.assertEqual([host(t) for t in ("bakery.example", "HTTPS://www.Bakery.example:443/x?y", "bäckerei.example", "localhost", "lynkomni.com", "shop.lynkomni.com", "a b", "", "http://[::1", "-x.example")], ["bakery.example", "bakery.example", "xn--bckerei-5wa.example", "", "", "", "", "", "", ""])
        self.assertEqual(self.s.add("una", "bakery.example"), (self.code, "")); self.assertEqual(self.s.add("una", "https://app.lynkomni.com"), (None, "website"))
        self.assertRaises(PermissionError, self.s.connect, "nia", self.code); self.p.ad_sales.team("mak", "m1"); self.x.control.roles["mak"] = "maker"; self.assertRaises(PermissionError, self.s.add, "mak", "x.example")
        self.s.drop("una", self.code); self.assertEqual((self.s.state("una"), self.s.page(SHOP, json.dumps({"site": self.code, "id": "1", "yes": True}))), ([], "site"))

    def test_visitors_of_the_website_only_where_the_platforms_own_tag_stands(self):
        who = lambda *h: {"countries": ["RW"], "knows": {"how": list(h), "days": 30}}; turned = lambda w: self.x.lists.turned("m1", "meta", w, "visits")  # noqa: E731
        self.assertEqual(turned(who("website"))[2], [["knows", "tag"]]); own, less, no = turned(who("website", "video")); self.assertEqual((own["knows"]["how"], less, no), (["video"], [["knows", "tag", ["video"]]], []))
        self.s.tag("una", "meta", True); self.assertEqual(turned(who("website"))[2], []); self.s.tag("una", "meta", False); self.assertEqual(turned(who("website"))[2], [["knows", "tag"]]); self.assertRaises(ValueError, self.s.tag, "una", "tiktok", True)

    def test_the_file_is_published_as_it_is_and_never_on_our_own_pages(self):
        subprocess.run(["node", os.path.join(ROOT, "sdk", "orders", "build.mjs"), "--check"], check=True); js = open(os.path.join(ROOT, "web", "site", "developers", "orders", "lynk-orders.js"), encoding="utf-8").read(); self.assertLess(len(js), 5_000)
        for w in ("document.cookie", "userAgent", "referrer", "canvas", "sessionStorage", "screen."): self.assertNotIn(w, js)
        out = play([["p", f"{SHOP}/?ad={self.i}.meta", DAY, self.code, [["yes", None]]], ["p", SHOP, DAY + 1, self.code, []], ["p", SHOP, DAY + 1, self.code, [["no", None]]], ["p", SHOP, DAY + 1, self.code, [["order", {"id": "1"}]]], ["q", f"{SHOP}/?ad=<b>.meta", DAY, self.code, [["yes", None]]]])
        self.assertEqual((out["codes"], out["sent"], out["kept"]["p"]), ([f"{self.i}.meta", f"{self.i}.meta", "", "", ""], [], {}))
    def test_other_results(self):
        """By hand: 3 accounts opened by the ad (one page opened twice), 2 baskets, 1 form and 1 call asked for, 1 order. An account number equal to an order's number is another thing."""
        ad, site = f"{SHOP}/?ad={self.i}.meta", self.code; yes = ["yes", None]
        v = [[f"v{n}", ad, DAY, site, [yes, ["did", ["sign_up", str(n)]]]] for n in range(3)] + [["v0", SHOP, DAY, site, [["did", ["sign_up", "0"]]]], ["w", ad, DAY, site, [yes, ["did", ["basket", "1"]], ["did", ["basket", "2"]], ["did", ["form", "1"]], ["did", ["call", "1"]], ["did", ["moon", "1"]], ["order", {"id": "1", "value": 1_000, "currency": "USD"}]]], ["no", ad, DAY, site, [["did", ["sign_up", "9"]]]]]
        out = play(v); self.assertEqual(len(out["sent"]), 8); self.assertEqual(set(self.hear(out)), {""}); k = self.x.kinds("una", self.i)
        self.assertEqual({x: k[x] for x in ("sale", "sign_up", "basket", "form", "call")}, {"sale": 1, "sign_up": 3, "basket": 2, "form": 1, "call": 1})
        for _, _, b in out["sent"]: self.assertLessEqual(set(json.loads(b)), {"site", "id", "ad", "yes", "value", "currency", "what"})
        self.x.look(self.i); self.assertEqual(self.x.truth("una", self.i)["orders"], 1)                                            # an order by itself
        self.assertEqual(self.x.lead_.change("una", self.i, {"counts": "sign_up"}), []); self.assertEqual(self.x.truth("una", self.i)["platforms"]["meta"]["counted"], 3)
        c = self.x.camps[self.i]; self.assertNotIn("counts", self.x.lead_._of(c, "meta", "meta_feed")); self.s.tag("una", "meta", True); self.assertEqual(self.x.lead_._of(c, "meta", "meta_feed")["counts"], "sign_up")   # it can aim only with its own tag there
        self.assertEqual(self.x.lead_.change("una", self.i, {"counts": "moon"}), [[-1, "lead", "counts", "word"]])
        key = self.s.connect("una", self.code); self.now += 60; self.assertEqual(self.s.page(SHOP, json.dumps({"site": site, "id": "7", "what": "basket", "yes": True})), ""); self.assertEqual(self.s.server(key, json.dumps({"id": "8", "what": "form", "yes": True})), "")
        self.assertEqual({o["state"] for o in self.x.orders["m1"].values() if o["kind"] in ("basket", "form")}, {"confirmed"}); self.assertEqual(self.s.page(SHOP, json.dumps({"site": site, "id": "7", "what": ["x"], "yes": True})), "form")


for n in [n for n in dir(Base) if n.startswith("test_")]: setattr(Site, n, None)

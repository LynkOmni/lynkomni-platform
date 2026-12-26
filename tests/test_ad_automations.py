"""LynkAds' automations on the real services (stock, the queue, prices, orders, LynkCRM, LynkAcc; build section 12). Worked by hand."""
import json, os, time, unittest

from core import build_sections as bs
from services.ad_automations import AdAutomations
from services.platform import Platform

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
REG = [a for a in json.load(open(os.path.join(ROOT, "catalog", "automations.v1.json"), encoding="utf-8"))["automations"] if a["id"].startswith("ads-")]
T0 = int(time.time()); DAY = 86400
BRIEF = {"files": [], "words": {"text": ["Bread at 500"], "headline": ["Fresh bread"], "description": ["Baked at six"]}, "products": []}


def ran(out, aid): return next((r for r in out if r["automation"] == aid), None)


class World(unittest.TestCase):
    def setUp(self):
        os.environ["LYNK_MODE"] = "sandbox"; self.p = p = Platform(); self.x, self.f, self.a = p.ad_outside, p.flow, p.ad_auto
        p.register("m1", "RW"); self.x.business("m1", "max")
        p.ad_sales.team("una", "m1"); p.ad_sales.team("nia", "staff")
        for k in ("google", "meta", "microsoft"): self.assertEqual(self.x.connect("una", k, f"a-{k}"), "")
        self.i, left = self.x.start("una", "Bread", BRIEF, ["google_search", "microsoft_search"], 20_000, link="https://bakery.example/"); self.assertEqual(left, {})
        self.x.look(self.i)
    def tearDown(self): os.environ.pop("LYNK_MODE", None)

    def tick(self, kind="hourly", at=T0): return self.f.tick(kind, ["m1"], now=at)
    def item(self, price=500, on_hand=3_000):
        self.p.market.listings["L1"] = {"id": "L1", "merchant": "m1", "name": "Bread", "price": price, "live": True, "listed": T0 - 9 * DAY, "on_hand_milli": on_hand, "slug": "bread"}
        self.x.watch("una", self.i, listing="L1", price=price); return self.p.market.listings["L1"]
    def why(self): return self.x.camps[self.i]["why"]

    def test_every_registered_one_has_its_code_and_every_handler_is_registered(self):
        built = {a["id"] for a in REG if a["implemented_by"].endswith("AdAutomations")}
        self.assertEqual(built, set(self.a.handlers())); self.assertEqual(len(REG), 50)                       # 44 here, with the two that were there before
        self.assertFalse([a["id"] for a in REG if a["implemented_by"].startswith("planned") and bs.status(a["build_section"]) == "locked"])

    def test_a_link_that_leads_elsewhere_waits_for_a_person(self):
        there = {"a": "https://www.bakery.example/bread/?visit=1"}; self.a.lands = lambda link: there["a"]; self.tick(); self.assertEqual(self.why(), [])
        there["a"] = "https://bakery.example/bread?visit=2#top"; self.tick(at=T0 + 3600); self.assertEqual(self.why(), [])                                  # the same page: only what follows "?" changed
        there["a"] = None; self.tick(at=T0 + 7200); self.assertEqual(self.why(), [])                                                                           # it could not be read: nobody is accused
        there["a"] = "https://prizes.example/win"; r = ran(self.tick(at=T0 + 10800), "ads-page-broken"); self.assertEqual((r["rested"], self.why()), ([self.i], ["link"]))
        there["a"] = "https://bakery.example/bread"; self.tick(at=T0 + 14400); self.assertEqual(self.why(), ["link"]); self.assertEqual(self.x.run_anyway("una", self.i, "link"), "link")       # changed back, and still a person looks
        self.assertEqual(self.x.link_waiting(), [{"campaign": self.i, "was": "bakery.example/bread", "now": "prizes.example/win"}]); self.assertEqual(self.x.link_look("una", self.i, True), "role")
        self.assertEqual(self.x.link_look("nia", self.i, False), "why"); self.assertEqual(self.x.link_look("nia", self.i, False, "a prize page"), ""); self.assertTrue(self.x.camps[self.i]["reach"].stopping); self.assertEqual(self.x.not_stopped(self.i), [])

    def test_a_new_page_that_is_fine_goes_on(self):
        there = ["https://bakery.example/a"]; self.a.lands = lambda link: there[0]; self.tick(); there[0] = "https://bakery.example/b"; self.tick(at=T0 + 3600); self.assertEqual(self.why(), ["link"])
        self.assertEqual(self.x.link_look("nia", self.i, True), ""); self.tick(at=T0 + 7200); self.assertEqual(self.why(), []); self.assertEqual(self.x.link_look("nia", self.i, True), "nothing")

    def test_new_customers_apart_from_old_ones_and_never_a_small_group(self):
        m = self.p.market.orders
        def buys(n, who, at): m[n] = {"pay": "cash", "buyer": who, "merchant": "m1", "at": at, "placed_at": at, "step": "received"}; return m[n]
        from services.ad_automations import _first
        for k in range(6): buys(f"old{k}", f"b{k}", 10)
        for k in range(11): self.x.from_advert("m1", f"o{k}", f"{self.i}.google"); self.assertEqual(_first(m, buys(f"o{k}", f"b{k}", 20)), k >= 6)
        m["old0"]["step"] = "cancelled"; self.assertTrue(_first(m, m["o0"])); m["old0"]["step"] = "received"; self.assertIsNone(_first(m, {"pay": "cash"}))
        for k in range(10): self.x.order("m1", f"o{k}", f"{self.i}.google", first=k >= 6)
        self.assertIsNone(self.x.customers("una")); self.x.order("m1", "o10", f"{self.i}.google", first=True); self.assertEqual(self.x.customers("una"), [5, 6, 0])      # 4 new customers were too few to show
        self.x.order("m1", "o10", f"{self.i}.google", "returned"); self.assertIsNone(self.x.customers("una"))

    def test_sold_out_and_back(self):
        l = self.item(); self.tick(); self.assertEqual(self.why(), [])
        l["on_hand_milli"] = 0; r = ran(self.tick(at=T0 + 3600), "ads-sold-out"); self.assertEqual((r["rested"], self.why()), ([self.i], ["sold_out"]))
        self.assertEqual({c["limit"] for w in self.x.world.values() for c in getattr(w, "camps", {}).values()}, {0})
        l["on_hand_milli"] = 2_000; r = ran(self.tick(at=T0 + 7200), "ads-sold-out"); self.assertEqual((r["awake"], self.why()), ([self.i], []))
        self.assertEqual(sum(c["limit"] for w in self.x.world.values() for c in getattr(w, "camps", {}).values()), 20_000)

    def test_it_wakes_only_when_no_reason_is_left_and_the_owner_can_undo(self):
        l = self.item(); l["on_hand_milli"], l["price"] = 0, 600; self.tick(); self.assertEqual(sorted(self.why()), ["price", "sold_out"])
        l["on_hand_milli"] = 1_000; self.tick(at=T0 + 3600); self.assertEqual(self.why(), ["price"]); self.assertIsNotNone(self.x.camps[self.i]["reach"].kept)
        self.assertEqual(self.x.run_anyway("una", self.i, "price"), ""); self.assertIsNone(self.x.camps[self.i]["reach"].kept)
        self.tick(at=T0 + 7200); self.assertEqual(self.why(), [])                     # the owner said go on, so it is not rested again for this
        l["price"] = 500; self.tick(at=T0 + 10800); l["price"] = 700; self.tick(at=T0 + 14400); self.assertEqual(self.why(), ["price"])       # a new wrong price is a new reason

    def test_gone_rights_loss_and_the_page(self):
        l = self.item(); l["live"] = False; self.tick(); self.assertIn("gone", self.why()); l["live"] = True; self.tick(at=T0 + 3600); self.assertEqual(self.why(), [])
        self.x.watch("una", self.i, rights=T0 // DAY + 1); self.tick("hourly"); self.assertNotIn("rights", self.why()); self.tick("hourly", T0 + DAY); self.assertIn("rights", self.why())
        self.x.run_anyway("una", self.i, "rights"); self.x.watch("una", self.i, loss=300, page=True); self.a.page = lambda link: False
        self.x.camps[self.i]["reach"].spent("google", 299); self.tick(at=T0 + 2 * DAY); self.assertEqual(self.why(), ["page"]); self.a.page = lambda link: True
        self.x.camps[self.i]["reach"].spent("google", 300); self.tick(at=T0 + 3 * DAY); self.assertEqual(self.why(), ["loss"])

    def test_too_busy(self):
        self.x.watch("una", self.i, queue={"place": "PL", "section": "A", "most": 30}); wait = {"m": 45}
        self.p.queue.see_wait = lambda place: [{"section": "A", "waiting": 9, "about_minutes": wait["m"]}]
        self.tick(); self.assertEqual(self.why(), ["busy"]); wait["m"] = 30; self.tick(at=T0 + 3600); self.assertEqual(self.why(), [])

    def test_a_switch_off_is_respected(self):
        self.item()["on_hand_milli"] = 0; self.f.set_off("m1", "ads-sold-out"); self.tick(); self.assertEqual(self.why(), [])

    def test_the_freeze_needs_the_owner(self):
        sign = {"new_device": True, "new_payment_way": True, "big_budget": False}
        self.assertEqual(self.f.metric("ads_sign_in_risk", "m1", sign, "a", now=T0), [])
        self.f.metric("ads_sign_in_risk", "m1", {**sign, "big_budget": True}, "b", now=T0); self.assertEqual(self.why(), ["security"])
        with self.assertRaises(PermissionError): self.x.start("una", "More", BRIEF, ["google_search"], 5_000)
        self.assertEqual(self.x.run_anyway("una", self.i, "security"), "security"); self.assertEqual(self.x.thaw("una", "made-up"), "step_up"); self.assertEqual(self.why(), ["security"])
        self.p.account.ways.step_up_valid = lambda token, action, now=None, person=None: (token, action, person) == ("good", "unlock_everything", "una")
        self.assertEqual(self.x.thaw("una", "good"), ""); self.assertEqual(self.why(), [])

    def test_a_contact_goes_to_lynkcrm_only_with_a_yes(self):
        self.assertFalse(self.x.lead("m1", "n0", f"{self.i}.google", name="Aline", phone="+250788000111", agreed=False)); n = len(list(self.p.crm.recs.items()))
        self.assertTrue(self.x.lead("m1", "n1", f"{self.i}.google", name="Aline", phone="+250788000111", agreed=True)); self.assertFalse(self.x.lead("m1", "n1", "", agreed=True))
        self.assertEqual(len(list(self.p.crm.recs.items())), n + 1); self.assertIsNone(self.x.leads["n1"]["phone"])
        log = "".join(str(r[0]) for r in self.p.c.store.db.execute("select payload from events"))
        self.assertNotIn("788000111", log); self.assertNotIn("Aline", log)

    def test_orders_count_by_our_own_books(self):
        self.p.market.orders["o1"] = {"pay": "cash"}; self.x.from_advert("m1", "o1", f"{self.i}.google")
        ev = lambda t, id_, **pl: self.f.on_event("m1", {"id": id_, "type": t, "payload": {"order_id": "o1", **pl}}, now=T0)  # noqa: E731
        ev("MarketOrderPlaced", "e1", state="placed"); self.assertEqual(self.x.truth("una", self.i)["orders"], 0)        # cash is not paid yet
        ev("MarketOrderMoved", "e2", state="received", to="received"); t = self.x.truth("una", self.i); self.assertEqual((t["orders"], t["not_from_adverts"]), (1, 0))
        ev("MarketOrderMoved", "e3", state="returned", to="returned"); t = self.x.truth("una", self.i); self.assertEqual((t["orders"], t["taken_off"]), (0, 1))

    def test_money_is_told_and_drafted_never_spent(self):
        w = self.x.world["google"]; w.spend(9_000, 9); self.x.look(self.i); self.assertIsNone(ran(self.tick(), "ads-budget-nearly-used"))
        w.spend(1_000, 1); self.x.world["microsoft"].spend(6_000, 3); self.x.look(self.i); self.assertIsNotNone(ran(self.tick(at=T0 + 3600), "ads-budget-nearly-used")); self.assertIsNone(ran(self.tick(at=T0 + 7200), "ads-budget-nearly-used"))
        r = ran(self.tick("month_end"), "ads-platform-bills"); self.assertEqual([(d["platform"], d["cents"]) for d in r["drafts"]], [("google", 10_000), ("microsoft", 6_000)])
        self.assertIsNone(ran(self.tick("month_end", T0 + 31 * DAY), "ads-platform-bills"))                    # the same spending is never drafted twice
        self.assertEqual(self.f.drafts("m1")[0]["state"] if self.f.drafts("m1") else "waiting", "waiting")

    def test_an_unusual_day_and_a_tired_advert(self):
        c, w = self.x.camps[self.i], next(iter(self.x.world["google"].camps.values()))
        c["days"] = {0: [0, 0], 1: [100, 10], 2: [200, 20], 3: [300, 30]}; w.update(spent=700, results=31)              # 100 a day, then 400; the morning's look adds today
        r = ran(self.tick("daily"), "ads-spending-unusual"); self.assertEqual((r["campaigns"][0]["today"], r["campaigns"][0]["usual"]), (400, 100))
        c["days"] = {0: [500, 0], 1: [600, 10], 2: [700, 20], 3: [800, 32], 4: [900, 33], 5: [1_000, 34]}; w.update(spent=1_000, results=34)      # 10 cents each at first, then 200 cents for 2
        self.assertEqual(ran(self.tick("daily", T0 + DAY), "ads-tired")["drafts"][0]["now"], (200, 2))

    def test_the_money_paid_ahead_is_told_and_offered_back(self):
        from tests.test_ad_sales import plan
        s = self.p.ad_sales; day = T0 // DAY; i = s.draft("una", plan(start=day, end=day + 2)); s.send("una", i, T0); s.look("nia", i, "approved", now=T0)
        self.assertEqual(ran(self.tick("daily"), "ads-balance-nearly-used")["balances"], [{"left": 0}]); s.add_money("una", "k", 2_000); s.money_answer("m1", "k", True); self.assertIsNone(ran(self.tick("daily", T0 + DAY), "ads-balance-nearly-used"))
        self.assertIsNone(ran(self.tick("month_end"), "ads-balance-back")); s.end("una", i); s.close_month("m1", "x", T0)
        self.assertIsNone(ran(self.tick("month_end", T0 + 20 * DAY), "ads-balance-back")); self.assertEqual(ran(self.tick("month_end", T0 + 40 * DAY), "ads-balance-back")["drafts"], [{"cents": 2_000}]); self.assertEqual(s.balance("m1")["left"], 2_000)

    def test_the_watchers(self):
        w = self.x.world["google"]; ref = next(iter(w.camps)); w.camps[ref]["adverts"]["google_search"] = "capital letters"; w.camps[ref]["limit"] = 5; self.x.look(self.i)
        self.assertEqual(ran(self.tick(), "ads-refused-fix")["drafts"][0]["reason"], "capital letters"); self.assertEqual(ran(self.tick("daily"), "ads-settings-compared")["differences"][0]["there"], 5)
        w.down = True; self.x.look(self.i); self.assertEqual(ran(self.tick(at=T0 + 3600), "ads-platform-down")["platforms"][0]["platform"], "google"); w.down = False
        self.x.orgs["m1"]["accounts"]["meta"]["until"] = T0 // DAY + 14; self.assertEqual(ran(self.tick("daily", T0 + DAY), "ads-connection-ends")["connections"][0]["platform"], "meta")
        w.camps[ref].update(results=9, claimed=9); self.x.look(self.i); w.camps[ref].update(results=7, claimed=7); self.x.look(self.i)
        self.assertEqual(ran(self.tick("daily", T0 + 2 * DAY), "ads-figures-corrected")["corrected"][0]["to"], [7, 7])

    def test_none_of_them_ever_raises_a_total(self):
        import random
        r = random.Random(4); l = self.item(); self.x.watch("una", self.i, loss=4_000); total = self.x.camps[self.i]["reach"].total
        for n in range(200):
            l["on_hand_milli"] = r.choice([0, 1_000]); l["price"] = r.choice([500, 600]); w = self.x.world[r.choice(["google", "microsoft"])]; w.spend(r.randrange(300), r.randrange(6)); w.lose_answers = r.randrange(2)
            self.tick(r.choice(["hourly", "daily"]), T0 + n * DAY)
            self.assertLessEqual(sum(c["limit"] for w in self.x.world.values() for c in getattr(w, "camps", {}).values()), total, n); self.assertEqual(self.x.camps[self.i]["reach"].total, total)


if __name__ == "__main__":
    unittest.main()

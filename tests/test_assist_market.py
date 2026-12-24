"""LynkAssist helps a person shop (section 7, services/assist_market.py): it finds, buys again and fills in, and never orders, pays or sends."""
import json
from services import assist_register as AR
from services.assist_market import MARKET_ACTIONS, MarketAssist, market_words
from services import translation
from tests._signup import confirm_contacts
from tests.test_market_care import Care, H, T0


class Shopping(Care):
    def setUp(self):
        super().setUp(); a = self.p.account; self.who = a.begin_sign_up("grace.k", "en", T0, adult_confirmed=True)["person"]; confirm_contacts(a, self.who, T0)
        a.finish_sign_up(self.who, "pk-1", "Grace's phone", "pii_1", "pii_2", password="river stones under moonlight", now=T0); self.x = MarketAssist(a, self.k)

    def ask(self, text, **k): return self.x.do(self.who, "market_find", text=text, currency="USD", now=T0, **k)["result"]

    def test_every_action_is_registered_built_and_for_the_person(self):
        for a in MARKET_ACTIONS: self.assertEqual((AR.ACTIONS[a]["status"], AR.ACTIONS[a]["roles"], AR.ACTIONS[a]["touches"]), ("built", ["person"], []), a)

    def test_it_finds_from_the_shops_own_listings_with_the_price_and_the_shop(self):
        r = self.ask("I would like some rice, up to 350"); self.assertEqual((r["read"], r["mode"]), ({"terms": ["rice"], "price_to": 35000, "way": None}, "all"))
        self.assertEqual([(i["listing"], i["price"], i["shop"]) for i in r["items"]], [(self.rice, 30000, self.k.shop_name(self.m))])
        r = self.ask("rice up to 200"); self.assertEqual((r["mode"], len(r["items"])), ("over", 1)); r = self.ask("rice and oil"); self.assertEqual((r["mode"], [i["listing"] for i in r["items"]]), ("each", [self.rice, self.oil]))
        self.assertEqual(self.ask("a flying carpet")["mode"], "none")

    def test_what_cannot_be_bought_is_never_suggested(self):
        self.k.put(self.m, "Rice", "pantry", 30000, on_hand_milli=0, listing=self.rice, now=T0); self.assertEqual(self.ask("rice")["mode"], "none")

    def test_what_was_asked_is_kept_nowhere(self):
        self.ask("oil for my sick aunt"); e = self.x.everything_done(self.who)[0]; self.assertEqual(e["result"], {"items": 1})
        self.assertNotIn("aunt", json.dumps(self.x.history)); self.assertNotIn("aunt", json.dumps(self.p.account.db.execute("select * from acct_events").fetchall() if self.p.account.db.execute("select 1 from sqlite_master where name='acct_events'").fetchone() else [], default=str))

    def test_buying_again_waits_for_a_yes_and_orders_nothing(self):
        o, theirs = self.bought(buyer=self.who), self.bought(buyer="b1"); self.k.put(self.m, "Rice", "pantry", 33000, on_hand_milli=9000, listing=self.rice, now=T0); self.k.take_down(self.m, self.oil); n = len(self.k.orders)
        self.assertEqual(self.x.do(self.who, "market_reorder", order=o, now=T0)["needs"], "confirm"); r = self.x.do(self.who, "market_reorder", confirmed=True, order=o, now=T0)
        self.assertEqual(r["result"]["items"], [{"listing": self.rice, "qty_milli": 2000, "price": 33000, "then": 30000}]); self.assertEqual(r["result"]["left_out"], [{"listing": self.oil, "why": "gone"}]); self.assertEqual(len(self.k.orders), n)
        self.assertTrue(self.x.undo(self.who, r["entry"], now=T0 + 5)); self.assertFalse(self.x.undo(self.who, r["entry"], now=T0 + 6))
        with self.assertRaises(ValueError): self.x.do(self.who, "market_reorder", confirmed=True, order=theirs, now=T0)          # never someone else's order

    def test_a_problem_form_is_filled_in_and_never_sent(self):
        o = self.bought(buyer=self.who); r = self.x.do(self.who, "market_report", order=o, text="The oil came damaged", now=T0 + H)["result"]
        self.assertEqual((r["kind"], r["items"], r["sent"]), ("damaged", [self.oil], False)); self.assertEqual(self.k.problems, {})
        self.assertIsNone(self.x.do(self.who, "market_report", order=o, text="I am not happy", now=T0 + H)["result"]["kind"])

    def test_it_reads_every_language_the_market_speaks(self):
        """In each language, the category's own name finds what is in it and a one-word way of receiving is understood."""
        for lang in translation.languages():
            w = market_words(lang); r = self.ask(w["mk_c_pantry"], lang=lang); self.assertTrue(r["items"], lang)
            if len(w["mk_w_delivery"].split()) == 1 and "-" not in w["mk_w_delivery"]: self.assertEqual(self.ask(f'{w["mk_c_pantry"]} {w["mk_w_delivery"]}', lang=lang)["read"]["way"], "delivery", lang)


for _n in [n for n in dir(Care) if n.startswith("test_") and n not in vars(Shopping)]: setattr(Shopping, _n, None)          # they run in tests/test_market_care.py

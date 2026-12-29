"""LynkMarket after the order (section 7): problems, returns and reviews. Every figure is worked by hand beside it."""
import json, os, unittest, uuid
from core import market as M

T0, H, D = 1_800_000_000, 3600, 86400


class Care(unittest.TestCase):
    def setUp(self):
        os.environ["LYNK_MODE"] = "sandbox"; self.addCleanup(lambda: os.environ.pop("LYNK_MODE", None))
        from services.platform import Platform
        self.p = Platform(); self.k = self.p.market; self.m = str(uuid.uuid4()); self.p.business.create(self.m, "Shop", "shop", "XX", "USD", now=T0)
        self.shop(14); self.rice = self.k.put(self.m, "Rice", "pantry", 30000, on_hand_milli=9000, now=T0); self.oil = self.k.put(self.m, "Oil", "pantry", 50000, now=T0); self.stew = self.k.put(self.m, "Stew", "restaurants", 10000, now=T0); self.n = 0

    def shop(self, days, own=1500): self.k.set_shop(self.m, own={"rule": "fixed", "fee": own, "by": "own_rider"}, show_offers=True, returns={"days": days, "who_pays": "buyer"} if days else None)
    def of(self, t): return [e["payload"] for e in self.p.c.store.of(self.m, t)]
    def bought(self, pay="online", upto="received", items=None, way="delivery", total=111500, buyer="b1", **k):
        """2 rice at 300.00 + 1 oil at 500.00 = 1,100.00, delivery 15.00: 1,115.00."""
        self.n += 1; v = self.k.order(buyer, self.m, items or [{"listing": self.rice, "qty_milli": 2000}, {"listing": self.oil, "qty_milli": 1000}], way, pay, total, f"k{self.n}", now=T0, **k); o = v["order"]
        if pay == "online": self.k.provider_answer(v["payment"], True, now=T0)
        for to in ("accepted", "ready", "on_the_way"):
            self.k.shop_moves(self.m, o, to, now=T0)
            if to == upto: return o
        self.assertTrue(self.k.hand_over(self.m, o, self.k.hand_code(buyer, o), now=T0)["ok"]); return o

    def test_a_damaged_item_is_paid_back_through_the_provider(self):
        o = self.bought(); p = self.k.report("b1", o, "damaged", [self.oil], "refund", "The bottle leaked.", T0 + H); self.assertEqual(self.k.most_back(p), 50000)        # the oil alone, not the delivery
        with self.assertRaises(ValueError): self.k.offer(self.m, p, "refund", 50001)
        self.assertEqual(self.k.offer(self.m, p, "refund", 50000, T0 + 2 * H), "settled")            # what was asked, in full: nobody waits
        b = self.of("MarketBackDue")[0]; self.assertEqual((b["amount"], b["by_hand"]), (50000, False)); pay = self.k.give_back(self.m, b["back_id"])
        self.k.provider_answer(pay, False); self.assertEqual(self.k.backs[b["back_id"]]["state"], "due")
        self.k.provider_answer(self.k.give_back(self.m, b["back_id"]), True); self.assertEqual(self.k.backs[b["back_id"]]["state"], "returned")
        with self.assertRaises(ValueError): self.k.give_back(self.m, b["back_id"])
        self.assertNotIn("leaked", json.dumps(self.p.c.store.since(self.m)))

    def test_never_more_than_was_paid_however_often(self):
        o = self.bought(); a = self.k.report("b1", o, "damaged", [self.oil], "refund", now=T0 + H); self.k.offer(self.m, a, "refund", 50000, T0 + H)
        b = self.k.report("b1", o, "wrong_item", [self.rice, self.oil], "refund", now=T0 + 2 * H); self.assertEqual(self.k.most_back(b), 61500)              # 1,115.00 - 500.00
        self.k.offer(self.m, b, "refund", 61500, T0 + 3 * H); self.assertEqual(self.k.orders[o]["back"], 111500)
        with self.assertRaises(ValueError): self.k.offer(self.m, self.k.report("b1", o, "damaged", [self.oil], "refund", now=T0 + 4 * H), "refund", 1)

    def test_less_than_asked_waits_for_the_buyer_and_a_no_goes_to_a_person(self):
        o = self.bought(); p = self.k.report("b1", o, "not_as_described", [self.oil], "refund", now=T0 + H); self.assertEqual(self.k.offer(self.m, p, "refund", 10000, T0 + H), "offered"); self.assertEqual(self.of("MarketBackDue"), [])
        self.assertEqual(self.k.answer_offer("b1", p, False), "with_support")
        for who, why in ((self.m, "x"), ("b1", "x"), ("staff1", " ")):
            with self.assertRaises(ValueError): self.k.decide(who, p, "refund", 30000, why)
        self.k.decide("staff1", p, "refund", 30000, "Photos show half was missing."); self.assertEqual(self.of("MarketBackDue")[0]["amount"], 30000)
        with self.assertRaises(ValueError): self.k.decide("staff1", p, "refund", 30000, "again")

    def test_a_shop_that_does_not_answer_loses_its_turn(self):
        p = self.k.report("b1", self.bought(), "damaged", [self.oil], "replace", now=T0 + H)
        self.k.tick(T0 + H + 48 * H - 1); self.assertEqual(self.k.problems[p]["step"], "open"); self.k.tick(T0 + H + 48 * H); self.assertEqual(self.k.problems[p]["step"], "with_support")
        self.assertEqual([x["step"] for x in self.of("TrackingStepReached") if x["kind"] == "market_problem"], ["raised", "in_progress"])
        with self.assertRaises(ValueError): self.k.offer(self.m, p, "replace")

    def test_not_arrived_gives_back_everything_and_only_after_a_day(self):
        o = self.bought(upto="on_the_way")
        with self.assertRaises(ValueError): self.k.report("b1", o, "not_arrived", [], "refund", now=T0 + 23 * H)
        with self.assertRaises(ValueError): self.k.report("b1", o, "damaged", [self.oil], "refund", now=T0 + 30 * H)          # nothing was handed over yet
        p = self.k.report("b1", o, "not_arrived", [], "refund", now=T0 + 24 * H); self.k.offer(self.m, p, "refund", now=T0 + 25 * H)
        v = self.k.view("b1", o); self.assertEqual((v["step"], v["owed_back"]), ("failed", 111500)); self.assertEqual(self.of("MarketBackDue"), [])   # owed once, not twice

    def test_cash_goes_back_by_hand_and_counts_when_the_buyer_says_so(self):
        o = self.bought(pay="cash"); p = self.k.report("b1", o, "damaged", [self.oil], "refund", now=T0 + H); self.k.offer(self.m, p, "refund", 50000, T0 + H); b = self.of("MarketBackDue")[0]; self.assertTrue(b["by_hand"])
        with self.assertRaises(ValueError): self.k.give_back(self.m, b["back_id"])
        with self.assertRaises(ValueError): self.k.got_back("b2", b["back_id"])
        self.k.got_back("b1", b["back_id"]); self.assertEqual(self.k.backs[b["back_id"]]["state"], "returned")

    def test_lynkomni_keeps_nothing_of_a_delivery_given_back(self):
        from services.deliverers import verify_in_sandbox; verify_in_sandbox(self.p.deliverers, "r", now=T0)
        o = self.bought(total=130000, offers=[{"id": "r", "verified": True, "fee": 20000}], choice="r"); self.assertEqual(self.k.orders[o]["share"], 2000)       # 10% of 200.00
        p = self.k.report("b1", o, "damaged", [self.rice, self.oil], "refund", now=T0 + H); self.k.offer(self.m, p, "refund", 130000, T0 + H); self.assertEqual(self.of("MarketBackDue")[0]["delivery_share"], 0)

    def test_an_item_goes_back_by_the_rule_of_the_day_it_was_bought(self):
        o = self.bought(); self.shop(0); left = self.k.listings[self.rice]["on_hand_milli"]; self.assertEqual(left, 7000)
        r = self.k.ask_return("b1", o, self.rice, T0 + 14 * D - 1)                                  # the shop's new "no returns" does not reach back
        with self.assertRaises(ValueError): self.k.ask_return("b1", o, self.rice, T0 + D)
        with self.assertRaises(ValueError): self.k.ask_return("b1", o, self.oil, T0 + 14 * D)
        with self.assertRaises(ValueError): self.k.move_return("b1", r, "accepted")
        self.k.move_return(self.m, r, "accepted"); self.k.move_return(self.m, r, "back"); self.assertEqual(self.of("MarketBackDue")[0]["amount"], 60000)     # 2 x 300.00, the delivery was done
        self.assertEqual(self.k.listings[self.rice]["on_hand_milli"], 9000)
        with self.assertRaises(ValueError): self.k.move_return(self.m, r, "back")

    def test_food_is_not_returned_but_a_problem_with_it_is_heard(self):
        o = self.bought(items=[{"listing": self.stew, "qty_milli": 1000}], total=11500)
        with self.assertRaisesRegex(ValueError, "not_this_kind"): self.k.ask_return("b1", o, self.stew, T0 + 1)
        self.assertEqual(self.k.most_back(self.k.report("b1", o, "wrong_item", [self.stew], "refund", now=T0 + 1)), 11500)

    def test_a_refusal_needs_a_reason(self):
        r = self.k.ask_return("b1", self.bought(), self.oil, T0 + 1)
        with self.assertRaises(ValueError): self.k.move_return(self.m, r, "refused", "because")
        self.k.move_return(self.m, r, "refused", "used"); self.assertEqual(self.of("MarketBackDue"), [])

    def test_a_reported_review_waits_for_a_person_at_lynkomni(self):
        o = self.bought(); rid = self.k.review("b1", o, self.rice, 1, "Call me on the number at the door.", T0 + 1)
        self.assertTrue(self.k.report_review(rid, "contact_details", "eve", T0 + 2)); self.assertFalse(self.k.report_review(rid, "insult", "eve", T0 + 3), "one person counts once")
        self.assertTrue(self.k.report_review(rid, "insult", "ama", T0 + 4))
        with self.assertRaises(ValueError): self.k.report_review(rid, "too_low", "eve", T0 + 5)                                                                   # a low review is no reason
        self.assertEqual([(x["id"], x["people"], x["why"]) for x in self.k.reported_reviews()], [(rid, 2, {"contact_details": 1, "insult": 1})])
        self.assertEqual(len(self.k.reviews_of(self.rice)), 1, "it stays until a person decided"); self.assertNotIn("eve", str(self.k.reviews[rid]))
        self.assertNotIn("reported", str(self.k.reviews_of(self.rice)))
        self.k.remove_review("staff1", rid, "contact_details", T0 + 6); self.assertEqual((self.k.reported_reviews(), self.k.reviews_of(self.rice)), ([], []))
        with self.assertRaises(ValueError): self.k.report_review(rid, "insult", "bob", T0 + 7)

    def test_pictures_in_a_review(self):
        import sys, os; sys.path.insert(0, os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "tools")); import picture_samples as PSM
        from services import images as I
        pic = lambda n: PSM.png_bytes(PSM.scene(600 + n, 600 + n, seed=10 + n)); im = self.k.p.images
        o = self.bought(); rid = self.k.review("b1", o, self.rice, 4, "Good.", T0 + 1); add = lambda n, who="b1", at=T0 + 2, **k: self.k.add_review_picture(who, rid, pic(n), now=at, **k)["picture_id"]
        for f in (lambda: add(0, "b2"), lambda: add(0, at=T0 + 90 * D), lambda: self.k.add_review_picture("b1", "LOREV-none", pic(0))):                       # only the writer, only while they may review
            with self.assertRaisesRegex(ValueError, "not_now"): f()
        ids = [add(n) for n in range(4)]; shown = lambda: self.k.reviews_of(self.rice)[0]["pictures"]; self.assertEqual(shown(), ids)
        with self.assertRaises(I.PictureRefused) as e: add(4)                                                                                                    # 4 at most
        self.assertEqual(e.exception.reason, "too_many"); self.assertEqual(e.exception.problems[0]["limit"], 4)
        with self.assertRaises(ValueError): self.k.remove_review_picture("b2", rid, ids[0])
        self.k.remove_review_picture("b1", rid, ids[0]); self.assertEqual(shown(), ids[1:])
        with self.assertRaises(I.PictureRefused) as e: self.k.add_review_picture("b1", rid, b"<svg xmlns='x'></svg>", now=T0 + 2)
        self.assertEqual(e.exception.reason, "svg_or_markup"); self.assertEqual(shown(), ids[1:])                                                               # a refused one keeps nothing
        with self.assertRaises(ValueError): self.k.report_review_picture(rid, ids[1], "ugly")
        self.assertFalse(self.k.report_review_picture(rid, ids[1], "other")["held"]); self.assertEqual(shown(), ids[1:])                                         # one report waits, a copied brand hides at once
        self.assertTrue(self.k.report_review_picture(rid, ids[2], "copies_a_brand")["held"]); self.assertEqual(shown(), [ids[1], ids[3]])
        with self.assertRaises(ValueError): self.k.report_review_picture(rid, ids[2], "other")
        im.decide(ids[2], True, by_staff="staff1"); self.assertEqual(shown(), ids[1:])                                                                           # a person at LynkOmni decides
        self.assertFalse([e for e in self.k.p.c.store.since("b1") if e["type"].startswith("Picture")])                                                          # never a brand event
        self.assertEqual({x["result"] for x in self.of("MarketReviewPictureAdded")}, {"shown"}); self.assertTrue(all("b1" not in x.values() for x in self.of("MarketReviewPictureAdded")))
        self.k.remove_review("staff1", rid, "insult"); self.assertEqual([k for k, x in im.pics.items() if x["kind"] == "review_photo" and not x.get("removed")], [])   # and its pictures go with it

    def test_a_review_shows_who_wrote_it_only_by_their_own_choice(self):
        a = self.p.account; who = a.begin_sign_up("grace.u", "en", T0, adult_confirmed=True)["person"]; a.set_legal_name(who, "Grace Uwase", self.p.vault.put(who, "legal_name", "Grace Uwase")); a.set_display_name(who, "Grace", now=T0)
        o = self.bought(buyer=who); rid = self.k.review(who, o, self.rice, 4, "Good rice.", T0 + 1); by = lambda: self.k.reviews_of(self.rice)[0].get("by")
        self.assertIsNone(by()); self.k.name_review(who, rid, True); self.assertEqual((by()["name"], by()["username"], by()["checked"]), ("Grace", "grace.u", False))
        a.set_display_name(who, "Gigi", now=T0 + D); self.assertEqual(by()["name"], "Gigi")                                                  # a changed name shows here too
        with self.assertRaises(ValueError): self.k.name_review("b2", rid, False)
        self.k.name_review(who, rid, False); self.assertIsNone(by()); self.assertNotIn("Uwase", json.dumps(self.k.reviews_of(self.rice)))
        for e in ("Grace", "Gigi", "Uwase"): self.assertNotIn(e, json.dumps(self.p.c.store.since(self.m)))

    def test_only_a_person_who_received_it_reviews_it_once(self):
        o = self.bought(upto="on_the_way")
        with self.assertRaises(ValueError): self.k.review("b1", o, self.rice, 5, now=T0 + 1)
        o = self.bought(); rid = self.k.review("b1", o, self.rice, 2, "Not fresh.", T0 + 1); self.assertRegex(rid, r"^LOREV-")
        for f in (lambda: self.k.review("b1", o, self.rice, 5, now=T0 + 2), lambda: self.k.review("b2", o, self.oil, 5, now=T0 + 2), lambda: self.k.review("b1", o, self.stew, 5, now=T0 + 2), lambda: self.k.review("b1", o, self.oil, 6, now=T0 + 2), lambda: self.k.review("b1", o, self.oil, 5, now=T0 + 90 * D)):
            with self.assertRaises(ValueError): f()
        with self.assertRaisesRegex(ValueError, "contact_details"): self.k.review("b1", o, self.oil, 5, "Call 0788 123 456", T0 + 2)
        self.k.put(self.m, "Rice, new bag", "pantry", 31000, on_hand_milli=5000, listing=self.rice, now=T0); x = self.k.listings[self.rice]; self.assertEqual((x["stars_sum"], x["reviews"]), (2, 1))   # a changed listing keeps it
        self.assertEqual(set(self.k.reviews_of(self.rice)[0]), {"id", "stars", "text", "at", "answer", "pictures"}); self.k.answer_review(self.m, rid, "Sorry, we changed the supplier.")
        with self.assertRaises(ValueError): self.k.answer_review(self.m, rid, "Again")
        with self.assertRaises(ValueError): self.k.remove_review(self.m, rid, "insult")
        with self.assertRaises(ValueError): self.k.remove_review("staff1", rid, "too_low")
        self.k.remove_review("staff1", rid, "insult"); self.assertEqual((self.k.reviews_of(self.rice), x["stars_sum"], x["reviews"]), ([], 0, 0))


if __name__ == "__main__":
    unittest.main()
